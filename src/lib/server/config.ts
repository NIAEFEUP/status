import fs from 'node:fs';
import path from 'node:path';
import type { AppConfig, GroupConfig, Locale, SiteConfig, SiteFileConfig } from '#lib/types';

export const LOCALES: Locale[] = ['pt', 'en'];

type Env = Record<string, string | undefined>;

function integer(value: string | number | undefined, fallback: number, min: number, max: number): number {
	const parsed = typeof value === 'number' ? Math.trunc(value) : Number.parseInt(value ?? '', 10);
	if (!Number.isFinite(parsed)) return fallback;
	return Math.min(max, Math.max(min, parsed));
}

function list(value: string | undefined): string[] {
	return String(value ?? '')
		.split(',')
		.map((item) => item.trim())
		.filter(Boolean);
}

function validateConfig(input: unknown): asserts input is SiteFileConfig {
	if (!input || typeof input !== 'object') throw new Error('status.config.json must contain a JSON object.');
	const config = input as Partial<SiteFileConfig>;
	if (!config.site || typeof config.site !== 'object') {
		throw new Error('status.config.json is missing the "site" section.');
	}
	if (!Array.isArray(config.groups) || config.groups.length === 0) {
		throw new Error('status.config.json needs at least one group in "groups".');
	}
	const groupIds = new Set<string>();
	const serviceIds = new Set<string>();
	for (const group of config.groups) {
		if (!group || typeof group.id !== 'string' || !group.id.trim()) throw new Error('Every group needs an id.');
		if (groupIds.has(group.id)) throw new Error(`Duplicate group id "${group.id}".`);
		groupIds.add(group.id);
		if (!Array.isArray(group.services) || group.services.length === 0) {
			throw new Error(`Group "${group.id}" needs at least one service.`);
		}
		for (const service of group.services) {
			if (!service || typeof service.monitor !== 'string' || !service.monitor.trim()) {
				throw new Error(`A service in group "${group.id}" is missing its Hetrix monitor id or name.`);
			}
			const id = service.id ?? service.monitor;
			if (typeof id !== 'string' || !id.trim()) throw new Error('Every service needs a non-empty id.');
			if (serviceIds.has(id)) throw new Error(`Duplicate service id "${id}".`);
			serviceIds.add(id);
			if (!service.name) throw new Error(`Service "${id}" is missing its display name.`);
		}
	}
}

export interface LoadConfigOptions {
	env?: Env;
	rootDir?: string;
}

/**
 * Reads status.config.json and merges environment overrides. Kept independent
 * of SvelteKit's `$env` so it can be unit tested with plain objects.
 */
export function loadConfig({ env = {}, rootDir = process.cwd() }: LoadConfigOptions = {}): AppConfig {
	const configFile = env.STATUS_CONFIG ? path.resolve(rootDir, env.STATUS_CONFIG) : path.join(rootDir, 'status.config.json');
	let raw: unknown;
	try {
		raw = JSON.parse(fs.readFileSync(configFile, 'utf8'));
	} catch (error) {
		throw new Error(`Could not read ${configFile}: ${error instanceof Error ? error.message : String(error)}`);
	}
	validateConfig(raw);

	const site: SiteConfig = raw.site;
	const groups: GroupConfig[] = raw.groups;
	const requestedLocale = String(env.SITE_LOCALE || site.locale || 'pt').toLowerCase();
	const locale: Locale = LOCALES.includes(requestedLocale as Locale) ? (requestedLocale as Locale) : 'pt';

	const refreshSeconds = integer(env.REFRESH_SECONDS ?? site.refreshSeconds, 60, 30, 3600);
	const historyTtlSeconds = integer(env.HISTORY_TTL_SECONDS, Math.max(300, refreshSeconds * 5), refreshSeconds, 86_400);
	const staleAfterSeconds = Math.max(180, refreshSeconds * 3);
	const historyDays = integer(site.historyDays, 7, 1, 14);

	const apiKey = String(env.HETRIX_API_KEY ?? '').trim();
	const requestedSource = String(env.DATA_SOURCE ?? '')
		.trim()
		.toLowerCase();
	if (requestedSource && requestedSource !== 'demo' && requestedSource !== 'hetrix') {
		throw new Error('DATA_SOURCE must be either "demo" or "hetrix".');
	}
	if (requestedSource === 'hetrix' && !apiKey) {
		throw new Error('DATA_SOURCE=hetrix requires HETRIX_API_KEY.');
	}
	const source: AppConfig['source'] = requestedSource === 'demo' || requestedSource === 'hetrix' ? requestedSource : apiKey ? 'hetrix' : 'demo';

	const configuredIds = Array.isArray(raw.hetrix?.monitorIds) ? raw.hetrix.monitorIds : [];
	const monitorIds = env.HETRIX_MONITOR_IDS !== undefined ? list(env.HETRIX_MONITOR_IDS) : list(configuredIds.join(','));
	const snapshotPath = env.SNAPSHOT_PATH
		? path.resolve(rootDir, env.SNAPSHOT_PATH)
		: path.join(rootDir, '.cache', 'status-snapshot.json');

	return {
		rootDir,
		snapshotPath,
		locale,
		source,
		refreshSeconds,
		historyTtlSeconds,
		staleAfterSeconds,
		staleAfterMs: staleAfterSeconds * 1000,
		historyDays,
		site,
		groups,
		hetrix: {
			apiKey,
			baseUrl: String(env.HETRIX_API_BASE || 'https://api.hetrixtools.com/v3/').replace(/\/?$/, '/'),
			statusPageId: String(env.HETRIX_STATUS_PAGE_ID ?? raw.hetrix?.statusPageId ?? '').trim(),
			statusPageName: String(env.HETRIX_STATUS_PAGE_NAME ?? raw.hetrix?.statusPageName ?? '').trim(),
			monitorIds
		}
	};
}
