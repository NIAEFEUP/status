import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { AppConfig, HealthResponse, StatusResponse } from '#lib/types';
import { buildDemoView } from './demo';
import { HetrixClient, HetrixError } from './hetrix';
import type { HetrixDowntime, HetrixMonitor, HetrixReport, HetrixStatusPage } from './hetrix-types';
import { buildView, selectConfiguredMonitors, DAY_MS } from './transform';

type Logger = Pick<Console, 'warn' | 'error'>;

interface StatusServiceOptions {
	config: AppConfig;
	logger?: Logger;
	now?: () => number;
	client?: HetrixClient;
}

interface SnapshotFile {
	fetchedAt: number;
	configHash: string;
	view: StatusResponse;
}

interface DetailCacheEntry {
	report: HetrixReport | null;
	downtimes: HetrixDowntime[] | null;
	fetchedAt: number;
}

export interface StatusService {
	readonly live: boolean;
	init(): Promise<void>;
	warm(): Promise<void>;
	getStatus(): Promise<StatusResponse>;
	refresh(): Promise<StatusResponse>;
	health(): HealthResponse;
}

function fingerprint(value: unknown): string {
	return createHash('sha1').update(JSON.stringify(value)).digest('hex');
}

async function mapLimit<T>(items: T[], limit: number, worker: (item: T) => Promise<void>): Promise<void> {
	let cursor = 0;
	const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
		while (cursor < items.length) {
			const item = items[cursor];
			cursor += 1;
			await worker(item);
		}
	});
	await Promise.all(runners);
}

/**
 * Owns the upstream cache. Visitors never talk to HetrixTools directly:
 * - live mode refreshes monitors at most once per refreshSeconds, and reports /
 *   downtimes once per historyTtlSeconds (default 5 minutes);
 * - a good snapshot is persisted so a restart can serve data immediately;
 * - stale data is served while a background refresh runs.
 */
export function createStatusService({ config, logger = console, now = () => Date.now(), client }: StatusServiceOptions): StatusService {
	const live = config.source === 'hetrix';
	const hetrix = live ? (client ?? new HetrixClient({ apiKey: config.hetrix.apiKey, baseUrl: config.hetrix.baseUrl })) : null;
	const staleAfterMs = config.staleAfterMs;
	const refreshAfterMs = config.refreshSeconds * 1000;
	const historyTtlMs = config.historyTtlSeconds * 1000;
	const configHash = fingerprint({
		locale: config.locale,
		historyDays: config.historyDays,
		site: config.site,
		groups: config.groups
	});

	let snapshot: StatusResponse | null = null;
	let fetchedAt = 0;
	let lastError: Error | null = null;
	let refreshing: Promise<StatusResponse> | null = null;
	let initPromise: Promise<void> | null = null;
	const details = new Map<string, DetailCacheEntry>();

	async function loadSnapshot(): Promise<void> {
		if (!live) return;
		try {
			const parsed = JSON.parse(await fs.readFile(config.snapshotPath, 'utf8')) as Partial<SnapshotFile> | null;
			const view = parsed?.view;
			const valid =
				parsed?.configHash === configHash &&
				view?.source === 'hetrix' &&
				typeof parsed.fetchedAt === 'number' &&
				Number.isFinite(parsed.fetchedAt) &&
				Array.isArray(view.groups) &&
				view.locale === config.locale;
			if (valid && view) {
				snapshot = view;
				fetchedAt = parsed.fetchedAt as number;
			}
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
				logger.warn(`[status] Ignoring unreadable snapshot: ${error instanceof Error ? error.message : String(error)}`);
			}
		}
	}

	function init(): Promise<void> {
		if (!initPromise) initPromise = loadSnapshot();
		return initPromise;
	}

	async function saveSnapshot(): Promise<void> {
		try {
			await fs.mkdir(path.dirname(config.snapshotPath), { recursive: true });
			const temporary = `${config.snapshotPath}.${process.pid}.tmp`;
			const payload: SnapshotFile = { fetchedAt, configHash, view: snapshot as StatusResponse };
			await fs.writeFile(temporary, JSON.stringify(payload), 'utf8');
			await fs.rename(temporary, config.snapshotPath);
		} catch (error) {
			logger.warn(`[status] Could not save snapshot: ${error instanceof Error ? error.message : String(error)}`);
		}
	}

	function present(at: number): StatusResponse {
		const ageMs = Math.max(0, at - fetchedAt);
		return {
			...(snapshot as StatusResponse),
			stale: ageMs > staleAfterMs,
			cached: true,
			ageSeconds: Math.round(ageMs / 1000)
		};
	}

	async function loadDetail(monitor: HetrixMonitor, at: number): Promise<DetailCacheEntry> {
		const cached = details.get(monitor.id);
		if (cached && at - cached.fetchedAt < historyTtlMs) return cached;
		if (!hetrix) throw new Error('HetrixTools client is not configured.');

		const [reportResult, downtimeResult] = await Promise.allSettled([
			hetrix.getReport(monitor.id, { days: config.historyDays }),
			hetrix.getDowntimes(monitor.id, { startAfter: at - config.historyDays * DAY_MS })
		]);

		let report = cached?.report ?? null;
		let downtimes = cached?.downtimes ?? null;
		let anySuccess = false;

		if (reportResult.status === 'fulfilled') {
			report = reportResult.value;
			anySuccess = true;
		} else {
			const reason = reportResult.reason instanceof Error ? reportResult.reason.message : String(reportResult.reason);
			logger.warn(`[status] Uptime report failed for "${monitor.name}": ${reason}`);
		}
		if (downtimeResult.status === 'fulfilled') {
			downtimes = downtimeResult.value;
			anySuccess = true;
		} else {
			const reason = downtimeResult.reason instanceof Error ? downtimeResult.reason.message : String(downtimeResult.reason);
			logger.warn(`[status] Downtimes failed for "${monitor.name}": ${reason}`);
		}

		const next: DetailCacheEntry = {
			report,
			downtimes,
			fetchedAt: anySuccess ? at : (cached?.fetchedAt ?? 0)
		};
		if (anySuccess || !cached) details.set(monitor.id, next);
		return next;
	}

	async function fetchLive(at: number): Promise<StatusResponse> {
		if (!hetrix) throw new Error('HetrixTools client is not configured.');

		let statusPage: HetrixStatusPage | null = null;
		if (config.hetrix.statusPageId || config.hetrix.statusPageName) {
			statusPage = await hetrix.findStatusPage({
				id: config.hetrix.statusPageId,
				name: config.hetrix.statusPageName
			});
			if (!statusPage) {
				const wanted = config.hetrix.statusPageId || `"${config.hetrix.statusPageName}"`;
				throw new Error(`HetrixTools status page ${wanted} was not found. Check HETRIX_STATUS_PAGE_ID / HETRIX_STATUS_PAGE_NAME.`);
			}
			if (statusPage.type && statusPage.type !== 'uptime') {
				throw new Error(`HetrixTools status page "${statusPage.name}" is not an uptime status page.`);
			}
		}

		const allMonitors = await hetrix.listMonitors();
		let universe = allMonitors;
		if (statusPage) {
			const allowed = new Set(Array.isArray(statusPage.monitors) ? statusPage.monitors : []);
			universe = allMonitors.filter((monitor) => allowed.has(monitor.id));
		} else if (config.hetrix.monitorIds.length > 0) {
			const allowed = new Set(config.hetrix.monitorIds);
			universe = allMonitors.filter((monitor) => allowed.has(monitor.id));
		}

		const { entries, missing } = selectConfiguredMonitors(config, universe);
		if (entries.length === 0) {
			throw new Error('None of the services in status.config.json matched a HetrixTools monitor available to this API key.');
		}
		if (missing.length > 0) {
			logger.warn(`[status] No HetrixTools monitor matched: ${missing.map((item) => `"${item.monitor}"`).join(', ')}`);
		}

		const uniqueMonitors = [...new Map(entries.map((entry) => [entry.monitor.id, entry.monitor])).values()];
		await mapLimit(uniqueMonitors, 4, (monitor) => loadDetail(monitor, at).then(() => undefined));

		const reports = new Map<string, HetrixReport | null>();
		const downtimesByMonitor = new Map<string, HetrixDowntime[] | null>();
		for (const monitor of uniqueMonitors) {
			const detail = details.get(monitor.id);
			if (detail) {
				reports.set(monitor.id, detail.report);
				downtimesByMonitor.set(monitor.id, detail.downtimes);
			}
		}

		return buildView({
			config,
			locale: config.locale,
			now: at,
			source: 'hetrix',
			monitors: uniqueMonitors,
			reports,
			downtimesByMonitor,
			statusPage,
			refreshSeconds: config.refreshSeconds,
			staleAfterMs
		});
	}

	function refresh(): Promise<StatusResponse> {
		if (!live) return getStatus();
		if (refreshing) return refreshing;
		refreshing = (async () => {
			const startedAt = now();
			try {
				const view = await fetchLive(startedAt);
				const completedAt = now();
				view.generatedAt = completedAt;
				snapshot = view;
				fetchedAt = completedAt;
				lastError = null;
				await saveSnapshot();
				return present(completedAt);
			} catch (error) {
				lastError = error instanceof Error ? error : new Error(String(error));
				logger.error(`[status] HetrixTools refresh failed: ${lastError.message}`);
				throw lastError;
			} finally {
				refreshing = null;
			}
		})();
		return refreshing;
	}

	async function getStatus(): Promise<StatusResponse> {
		const at = now();
		if (!live) {
			return {
				...buildDemoView({
					config,
					locale: config.locale,
					now: at,
					refreshSeconds: config.refreshSeconds,
					staleAfterMs
				}),
				stale: false,
				cached: false,
				ageSeconds: 0
			};
		}

		await init();
		if (!snapshot) {
			await refresh();
			return present(now());
		}
		if (at - fetchedAt > refreshAfterMs) {
			refresh().catch(() => {
				// The error is logged and surfaced via /api/health; keep serving the snapshot.
			});
		}
		return present(at);
	}

	async function warm(): Promise<void> {
		await init();
		if (live && (!snapshot || now() - fetchedAt > refreshAfterMs)) {
			await refresh().catch(() => {});
		}
	}

	function health(): HealthResponse {
		if (!live) {
			return {
				ok: true,
				source: 'demo',
				hasSnapshot: true,
				ageSeconds: 0,
				stale: false,
				refreshing: false,
				lastError: null
			};
		}
		const at = now();
		const ageSeconds = snapshot ? Math.max(0, Math.round((at - fetchedAt) / 1000)) : null;
		return {
			ok: Boolean(snapshot) || !lastError,
			source: 'hetrix',
			hasSnapshot: Boolean(snapshot),
			ageSeconds,
			stale: ageSeconds === null ? true : ageSeconds * 1000 > staleAfterMs,
			refreshing: Boolean(refreshing),
			lastError: lastError
				? lastError instanceof HetrixError && lastError.status
					? `upstream_http_${lastError.status}`
					: 'upstream_unreachable'
				: null
		};
	}

	return { live, init, warm, getStatus, refresh, health };
}
