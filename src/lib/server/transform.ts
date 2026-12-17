/**
 * Turns HetrixTools API payloads into the small, presentation-ready view model
 * returned by GET /api/status. Kept pure so the same code can be exercised
 * with demo data and with fixtures in tests.
 */
import type {
	AnnouncementType,
	AnnouncementView,
	BarView,
	GroupConfig,
	GroupView,
	IncidentAffected,
	IncidentKind,
	IncidentView,
	Locale,
	Localizable,
	LocationView,
	ServiceConfig,
	ServiceView,
	SiteFileConfig,
	Status,
	StatusResponse,
	StatusSummary
} from '#lib/types';
import type { HetrixDowntime, HetrixMonitor, HetrixReport, HetrixStatusPage } from './hetrix-types';

export const DAY_MS = 86_400_000;
export const HOUR_MS = 3_600_000;
export const BUCKET_MS = 3 * HOUR_MS;
export const MOBILE_DAYS = 3;
export const MOBILE_BUCKETS = Math.round((MOBILE_DAYS * DAY_MS) / BUCKET_MS);
export const STATUSES: Status[] = ['operational', 'degraded', 'outage', 'unknown'];
const GROUP_WINDOW_MS = 2 * 60_000;

const LOCATION_NAMES: Record<string, Record<Locale, string>> = {
	new_york: { pt: 'Nova Iorque', en: 'New York' },
	san_francisco: { pt: 'São Francisco', en: 'San Francisco' },
	dallas: { pt: 'Dallas', en: 'Dallas' },
	amsterdam: { pt: 'Amesterdão', en: 'Amsterdam' },
	london: { pt: 'Londres', en: 'London' },
	frankfurt: { pt: 'Frankfurt', en: 'Frankfurt' },
	singapore: { pt: 'Singapura', en: 'Singapore' },
	sydney: { pt: 'Sydney', en: 'Sydney' },
	sao_paulo: { pt: 'São Paulo', en: 'São Paulo' },
	tokyo: { pt: 'Tóquio', en: 'Tokyo' },
	mumbai: { pt: 'Mumbai', en: 'Mumbai' },
	warsaw: { pt: 'Varsóvia', en: 'Warsaw' }
};

export function localize(value: Localizable | null | undefined, locale: Locale): string {
	if (value == null) return '';
	if (typeof value === 'string') return value;
	const preferred = value[locale];
	if (typeof preferred === 'string') return preferred;
	const fallback = value.pt ?? value.en;
	if (typeof fallback === 'string') return fallback;
	const first = Object.values(value).find((item): item is string => typeof item === 'string');
	return first ?? '';
}

function normalizeName(name: unknown): string {
	return String(name ?? '')
		.trim()
		.toLowerCase();
}

function finiteNumber(value: unknown): number | null {
	if (value === null || value === undefined || value === '') return null;
	const number = Number(value);
	return Number.isFinite(number) ? number : null;
}

/** Hetrix timestamps are Unix seconds. Accept milliseconds too, for convenience in fixtures. */
export function toMs(value: unknown, fallback: number | null = null): number | null {
	const number = finiteNumber(value);
	if (number === null || number <= 0) return fallback;
	return number > 1e12 ? number : number * 1000;
}

function round(value: number, places = 2): number | null {
	if (!Number.isFinite(value)) return null;
	const factor = 10 ** places;
	return Math.round(value * factor) / factor;
}

export function utcDayKey(ms: number): string {
	return new Date(ms).toISOString().slice(0, 10);
}

function startOfUtcDay(ms: number): number {
	return Math.floor(ms / DAY_MS) * DAY_MS;
}

export function formatLocationName(key: string, locale: Locale = 'pt'): string {
	const label = LOCATION_NAMES[key]?.[locale] ?? LOCATION_NAMES[key]?.en;
	if (label) return label;
	const words = String(key).replace(/[_-]+/g, ' ').trim();
	return words ? words.charAt(0).toUpperCase() + words.slice(1) : '—';
}

export interface ConfiguredEntry {
	groupId: string;
	serviceConfig: ServiceConfig;
	serviceId: string;
	monitor: HetrixMonitor;
}

export interface MissingEntry {
	serviceId: string;
	monitor: string;
}

/**
 * Match the services listed in the site config to raw Hetrix monitors by exact
 * ID or name. Only configured services are ever exposed by the public API.
 */
export function selectConfiguredMonitors(
	config: Pick<SiteFileConfig, 'groups'>,
	monitors: HetrixMonitor[]
): { entries: ConfiguredEntry[]; missing: MissingEntry[] } {
	const byId = new Map<string, HetrixMonitor>();
	const byName = new Map<string, HetrixMonitor>();
	for (const monitor of monitors ?? []) {
		if (!monitor || typeof monitor.id !== 'string') continue;
		byId.set(monitor.id, monitor);
		const key = normalizeName(monitor.name);
		if (key && !byName.has(key)) byName.set(key, monitor);
	}

	const entries: ConfiguredEntry[] = [];
	const missing: MissingEntry[] = [];
	for (const group of config.groups ?? []) {
		for (const serviceConfig of group.services ?? []) {
			const needle = String(serviceConfig.monitor ?? '').trim();
			const monitor = byId.get(needle) ?? byName.get(normalizeName(needle));
			const serviceId = serviceConfig.id ?? monitor?.id ?? needle;
			if (!monitor) {
				missing.push({ serviceId, monitor: needle });
				continue;
			}
			entries.push({ groupId: group.id, serviceConfig, serviceId, monitor });
		}
	}
	return { entries, missing };
}

export function mapMonitorStatus(monitor: HetrixMonitor): Status {
	const monitorStatus = String(monitor.monitor_status ?? '').toLowerCase();
	if (monitorStatus === 'paused' || monitorStatus === 'disabled') return 'unknown';
	const uptime = String(monitor.uptime_status ?? '').toLowerCase();
	if (uptime === 'down') return 'outage';
	if (uptime !== 'up') return 'unknown';
	const locations = Object.values(monitor.locations ?? {}).filter((location): location is NonNullable<typeof location> => Boolean(location));
	if (locations.some((location) => String(location.uptime_status ?? '').toLowerCase() === 'down')) {
		return 'degraded';
	}
	return 'operational';
}

export interface HistorySlot {
	index: number;
	start: number;
	end: number;
	visibleStart: number;
	visibleEnd: number;
	covered: number;
	isCurrent: boolean;
	dayKey: string;
}

/** The 3-hour slots shown in each service row, aligned to UTC. */
export function buildWindows(now: number, historyDays: number): HistorySlot[] {
	const windowStart = now - historyDays * DAY_MS;
	// Cover the whole window, including the partial 3-hour slot at each end.
	// Most of the time this is 57 bars; exactly on a 3-hour boundary it is 56.
	const firstStart = Math.floor(windowStart / BUCKET_MS) * BUCKET_MS;
	const lastStart = Math.floor((now - 1) / BUCKET_MS) * BUCKET_MS;
	const count = Math.round((lastStart - firstStart) / BUCKET_MS) + 1;
	const windows: HistorySlot[] = [];
	for (let index = 0; index < count; index += 1) {
		const start = firstStart + index * BUCKET_MS;
		const end = start + BUCKET_MS;
		const visibleStart = Math.max(start, windowStart);
		const visibleEnd = Math.min(end, now);
		windows.push({
			index,
			start,
			end,
			visibleStart,
			visibleEnd,
			covered: Math.max(0, visibleEnd - visibleStart),
			isCurrent: index === count - 1,
			dayKey: utcDayKey(start)
		});
	}
	return windows;
}

interface RawDowntime {
	key: string;
	serviceId: string;
	serviceName: string;
	order: number;
	startedAt: number;
	endedAt: number;
	ongoing: boolean;
	maintenance: boolean;
}

interface IncidentGroup {
	startedAt: number;
	maintenance: boolean;
	items: RawDowntime[];
}

function downtimeKey(monitorId: string, downtime: HetrixDowntime): string {
	return `${monitorId}:${downtime.id ?? downtime.start ?? 'unknown'}`;
}

/**
 * Group downtimes that begin at roughly the same time into one incident. A
 * power cut that takes down five services is one event, even when the services
 * come back at different times; each affected service keeps its own duration.
 */
export function buildIncidents(
	entries: ConfiguredEntry[],
	downtimes: Map<string, HetrixDowntime[] | null> | Record<string, HetrixDowntime[] | null>,
	now: number,
	locale: Locale = 'pt'
): { incidents: IncidentView[]; incidentIdByDowntimeKey: Map<string, string> } {
	const downtimeMap = downtimes instanceof Map ? downtimes : new Map(Object.entries(downtimes));
	const raw: RawDowntime[] = [];

	entries.forEach((entry, order) => {
		const list = downtimeMap.get(entry.monitor.id);
		if (!Array.isArray(list)) return;
		for (const downtime of list) {
			if (!downtime) continue;
			const startedAt = toMs(downtime.start);
			if (startedAt === null) continue;
			const rawEnd = toMs(downtime.end);
			const ongoing = rawEnd === null || rawEnd > now;
			const endedAt = ongoing ? now : Math.max(startedAt, rawEnd);
			raw.push({
				key: downtimeKey(entry.monitor.id, downtime),
				serviceId: entry.serviceId,
				serviceName: localize(entry.serviceConfig.name ?? entry.monitor.name, locale),
				order,
				startedAt,
				endedAt,
				ongoing,
				maintenance: Boolean(downtime.maintenance)
			});
		}
	});
	raw.sort((left, right) => left.startedAt - right.startedAt || left.order - right.order);

	const groups: IncidentGroup[] = [];
	for (const item of raw) {
		let group: IncidentGroup | null = null;
		for (let index = groups.length - 1; index >= 0; index -= 1) {
			const candidate = groups[index];
			if (item.startedAt - candidate.startedAt > GROUP_WINDOW_MS) break;
			if (candidate.maintenance === item.maintenance) {
				group = candidate;
				break;
			}
		}
		if (!group) {
			group = { startedAt: item.startedAt, maintenance: item.maintenance, items: [] };
			groups.push(group);
		}
		group.items.push(item);
	}

	interface AffectedAccumulator {
		id: string;
		name: string;
		order: number;
		startedAt: number;
		endedAt: number;
		ongoing: boolean;
	}

	const incidentIdByDowntimeKey = new Map<string, string>();
	const incidents: IncidentView[] = groups.map((group) => {
		const kind: IncidentKind = group.maintenance ? 'maintenance' : 'outage';
		const id = `${group.maintenance ? 'mnt' : 'inc'}-${Math.floor(group.startedAt / 1000)}`;
		const affectedByService = new Map<string, AffectedAccumulator>();
		for (const item of group.items) {
			incidentIdByDowntimeKey.set(item.key, id);
			const current = affectedByService.get(item.serviceId);
			if (!current) {
				affectedByService.set(item.serviceId, {
					id: item.serviceId,
					name: item.serviceName,
					order: item.order,
					startedAt: item.startedAt,
					endedAt: item.endedAt,
					ongoing: item.ongoing
				});
			} else {
				current.startedAt = Math.min(current.startedAt, item.startedAt);
				current.endedAt = Math.max(current.endedAt, item.endedAt);
				current.ongoing = current.ongoing || item.ongoing;
			}
		}
		const affected: IncidentAffected[] = [...affectedByService.values()]
			.sort((left, right) => left.order - right.order)
			.map((item) => ({
				id: item.id,
				name: item.name,
				startedAt: item.startedAt,
				resolvedAt: item.ongoing ? null : item.endedAt,
				durationMs: Math.max(0, item.endedAt - item.startedAt),
				ongoing: item.ongoing
			}));
		const ongoing = affected.some((item) => item.ongoing);
		const startedAt = Math.min(...group.items.map((item) => item.startedAt));
		const endedAt = Math.max(...group.items.map((item) => item.endedAt));
		return {
			id,
			kind,
			startedAt,
			resolvedAt: ongoing ? null : endedAt,
			durationMs: Math.max(0, endedAt - startedAt),
			ongoing,
			affected
		};
	});

	incidents.sort((left, right) => right.startedAt - left.startedAt);
	return { incidents, incidentIdByDowntimeKey };
}

function buildHistory(
	entry: ConfiguredEntry,
	report: HetrixReport | null,
	downtimes: HetrixDowntime[] | null,
	incidentIdByDowntimeKey: Map<string, string>,
	windows: HistorySlot[],
	now: number,
	serviceStatus: Status
): { bars: BarView[]; uptime: number | null } {
	const monitor = entry.monitor;
	const reportData = report?.data && typeof report.data === 'object' ? report.data : {};
	const daily = (dayKey: string): number | null => {
		const percentage = finiteNumber(reportData[dayKey]?.uptime?.percentage);
		return percentage === null ? null : Math.max(0, Math.min(100, percentage));
	};

	const downtimeList = Array.isArray(downtimes) ? downtimes : null;
	const intervals: Array<{ startedAt: number; endedAt: number; incidentId: string | null }> = [];
	if (downtimeList) {
		for (const downtime of downtimeList) {
			if (!downtime || downtime.maintenance) continue;
			const startedAt = toMs(downtime.start);
			if (startedAt === null) continue;
			let endedAt = toMs(downtime.end);
			if (endedAt === null || endedAt > now) endedAt = now;
			if (endedAt <= startedAt) continue;
			intervals.push({
				startedAt,
				endedAt,
				incidentId: incidentIdByDowntimeKey.get(downtimeKey(monitor.id, downtime)) ?? null
			});
		}
	}

	const bars: BarView[] = windows.map((slot) => {
		const percentage = daily(slot.dayKey);
		const baseStatus: Status = percentage === null ? 'unknown' : percentage >= 99.9999 ? 'operational' : 'degraded';

		if (!downtimeList) {
			// The downtimes call was unavailable; daily uptime still lets us paint the day.
			return {
				start: slot.start,
				end: slot.end,
				status: baseStatus,
				uptime: percentage === null ? null : round(percentage, 4),
				incidentId: null
			};
		}

		let overlap = 0;
		let bestOverlap = 0;
		let incidentId: string | null = null;
		for (const interval of intervals) {
			const from = Math.max(interval.startedAt, slot.visibleStart);
			const to = Math.min(interval.endedAt, slot.visibleEnd);
			if (to <= from) continue;
			const amount = to - from;
			overlap += amount;
			if (amount > bestOverlap) {
				bestOverlap = amount;
				incidentId = interval.incidentId;
			}
		}
		overlap = slot.covered > 0 ? Math.min(overlap, slot.covered) : 0;

		if (overlap > 0 && slot.covered > 0) {
			const ratio = overlap / slot.covered;
			const status: Status = ratio >= 0.5 || (slot.isCurrent && serviceStatus === 'outage') ? 'outage' : 'degraded';
			return {
				start: slot.start,
				end: slot.end,
				status,
				uptime: round(Math.max(0, Math.min(100, 100 - ratio * 100)), 4),
				incidentId
			};
		}

		// No downtime overlapped this bucket. With the downtime list available, a
		// daily uptime below 100% only tells us that something happened elsewhere
		// on that day, so the bucket itself was operational (the first bucket is
		// the exception: its day can include downtime from before the window).
		if (percentage === null) {
			return { start: slot.start, end: slot.end, status: 'unknown', uptime: null, incidentId: null };
		}
		if (slot.index === 0 && baseStatus === 'degraded') {
			return { start: slot.start, end: slot.end, status: 'degraded', uptime: round(percentage, 4), incidentId: null };
		}
		return { start: slot.start, end: slot.end, status: 'operational', uptime: 100, incidentId: null };
	});

	// Weighted uptime over the exact history window, clipping the first and last day.
	const windowStart = windows[0]?.visibleStart ?? now;
	let weighted = 0;
	let weight = 0;
	for (let dayStart = startOfUtcDay(windowStart); dayStart <= now; dayStart += DAY_MS) {
		const covered = Math.min(now, dayStart + DAY_MS) - Math.max(windowStart, dayStart);
		const percentage = daily(utcDayKey(dayStart));
		if (covered > 0 && percentage !== null) {
			weighted += percentage * covered;
			weight += covered;
		}
	}
	const uptime = weight > 0 ? weighted / weight : finiteNumber(report?.summary?.uptime?.percentage);
	return { bars, uptime: uptime === null ? null : round(uptime, 4) };
}

function buildLocations(monitor: HetrixMonitor, locale: Locale): LocationView[] {
	return Object.entries(monitor.locations ?? {})
		.filter((entry): entry is [string, NonNullable<typeof entry[1]>] => Boolean(entry[1]) && typeof entry[1] === 'object')
		.map(([key, location]) => {
			const raw = String(location.uptime_status ?? '').toLowerCase();
			const status: LocationView['status'] = raw === 'up' ? 'operational' : raw === 'down' ? 'outage' : 'unknown';
			return {
				id: key,
				label: formatLocationName(key, locale),
				status,
				responseMs: round(finiteNumber(location.response_time) ?? Number.NaN, 0)
			};
		})
		.sort((left, right) => left.label.localeCompare(right.label, locale === 'pt' ? 'pt-PT' : 'en'));
}

function averageResponse(report: HetrixReport | null, locations: LocationView[]): number | null {
	const fromLocations = locations
		.map((location) => location.responseMs)
		.filter((value): value is number => value !== null && Number.isFinite(value) && value >= 0);
	if (fromLocations.length > 0) {
		return Math.round(fromLocations.reduce((sum, value) => sum + value, 0) / fromLocations.length);
	}
	const summary = report?.summary?.response_time;
	if (summary && typeof summary === 'object') {
		const values = Object.values(summary)
			.map((value) => finiteNumber(value))
			.filter((value): value is number => value !== null && value >= 0);
		if (values.length > 0) return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
	}
	return null;
}

export function buildAnnouncement(statusPage: HetrixStatusPage | null | undefined, entries: ConfiguredEntry[]): AnnouncementView | null {
	if (!statusPage) return null;
	const rawType = String(statusPage.announcement_type ?? 'none').toLowerCase();
	const title = String(statusPage.announcement_title ?? '').trim();
	const body = String(statusPage.announcement_body ?? '').trim();
	if (rawType === 'none' || (!title && !body)) return null;
	const allowed: AnnouncementType[] = ['positive', 'info', 'warning', 'critical'];
	const type: AnnouncementType = allowed.includes(rawType as AnnouncementType) ? (rawType as AnnouncementType) : 'info';
	const affectedIds = new Set(Array.isArray(statusPage.announcement_affected) ? statusPage.announcement_affected : []);
	return {
		type,
		title,
		body,
		affected: entries.filter((entry) => affectedIds.has(entry.monitor.id)).map((entry) => entry.serviceId)
	};
}

export function summarize(services: Array<Pick<ServiceView, 'status'>>): { status: Status; counts: StatusSummary; total: number } {
	const counts: StatusSummary = { operational: 0, degraded: 0, outage: 0, unknown: 0 };
	for (const service of services) {
		if (Object.hasOwn(counts, service.status)) counts[service.status] += 1;
		else counts.unknown += 1;
	}
	const total = services.length;
	let status: Status;
	if (total === 0) status = 'unknown';
	else if (counts.outage > 0) status = 'outage';
	else if (counts.operational === total) status = 'operational';
	else if (counts.unknown === total) status = 'unknown';
	else status = 'degraded';
	return { status, counts, total };
}

export interface BuildViewInput {
	config: Pick<SiteFileConfig, 'site' | 'groups'> & { historyDays: number };
	locale?: Locale;
	now?: number;
	source?: 'hetrix' | 'demo';
	monitors?: HetrixMonitor[];
	reports?: Map<string, HetrixReport | null> | Record<string, HetrixReport | null>;
	downtimesByMonitor?: Map<string, HetrixDowntime[] | null> | Record<string, HetrixDowntime[] | null>;
	statusPage?: HetrixStatusPage | null;
	refreshSeconds?: number;
	staleAfterMs?: number;
}

export function buildView({
	config,
	locale = 'pt',
	now = Date.now(),
	source = 'hetrix',
	monitors = [],
	reports = new Map(),
	downtimesByMonitor = new Map(),
	statusPage = null,
	refreshSeconds = 60,
	staleAfterMs = 180_000
}: BuildViewInput): StatusResponse {
	const historyDays = config.historyDays ?? 7;
	const windows = buildWindows(now, historyDays);
	const { entries, missing } = selectConfiguredMonitors(config, monitors);
	const reportsMap = reports instanceof Map ? reports : new Map(Object.entries(reports));
	const downtimeMap = downtimesByMonitor instanceof Map ? downtimesByMonitor : new Map(Object.entries(downtimesByMonitor));

	const localizedEntries: ConfiguredEntry[] = entries.map((entry) => ({
		...entry,
		serviceConfig: {
			...entry.serviceConfig,
			name: localize(entry.serviceConfig.name ?? entry.monitor.name, locale)
		}
	}));
	const { incidents, incidentIdByDowntimeKey } = buildIncidents(localizedEntries, downtimeMap, now, locale);

	const servicesByGroup = new Map<string, ServiceView[]>();
	for (const entry of localizedEntries) {
		const monitor = entry.monitor;
		const report = reportsMap.get(monitor.id) ?? null;
		const downtimes = downtimeMap.has(monitor.id) ? downtimeMap.get(monitor.id) ?? null : null;
		const serviceStatus = mapMonitorStatus(monitor);
		const locations = buildLocations(monitor, locale);
		const history = buildHistory(entry, report, downtimes, incidentIdByDowntimeKey, windows, now, serviceStatus);
		const service: ServiceView = {
			id: entry.serviceId,
			name: localize(entry.serviceConfig.name, locale) || monitor.name,
			description: localize(entry.serviceConfig.description, locale),
			url: typeof entry.serviceConfig.url === 'string' && entry.serviceConfig.url.trim() ? entry.serviceConfig.url.trim() : null,
			status: serviceStatus,
			since: toMs(monitor.last_status_change),
			checkFrequencyMinutes: finiteNumber(monitor.check_frequency),
			uptime: history.uptime,
			uptime30d: round(finiteNumber(report?.summary?.uptime?.percentage) ?? Number.NaN, 4),
			responseMs: averageResponse(report, locations),
			locations,
			bars: history.bars
		};
		const list = servicesByGroup.get(entry.groupId) ?? [];
		list.push(service);
		servicesByGroup.set(entry.groupId, list);
	}

	const groups: GroupView[] = (config.groups ?? [])
		.map((group: GroupConfig) => ({
			id: group.id,
			name: localize(group.name, locale),
			services: servicesByGroup.get(group.id) ?? []
		}))
		.filter((group) => group.services.length > 0);

	const services = groups.flatMap((group) => group.services);
	const { status, counts } = summarize(services);

	const windowStart = windows[0]?.visibleStart ?? now - historyDays * DAY_MS;
	const nav = Array.isArray(config.site?.nav)
		? config.site.nav
				.filter((item) => item && typeof item.href === 'string')
				.map((item) => ({ label: localize(item.label, locale), href: item.href }))
		: [];
	const socials: Record<string, string> = {};
	for (const [key, href] of Object.entries(config.site?.socials ?? {})) {
		if (typeof href === 'string' && href.trim()) socials[key] = href.trim();
	}

	return {
		generatedAt: now,
		source,
		stale: false,
		locale,
		site: {
			name: config.site?.name ?? 'NIFEUP',
			locale,
			url: config.site?.url ?? 'https://nifeup.com',
			nav,
			socials
		},
		status,
		summary: counts,
		announcement: buildAnnouncement(statusPage, localizedEntries),
		window: {
			days: historyDays,
			bucketMs: BUCKET_MS,
			from: windowStart,
			to: now,
			currentBucketStart: windows.at(-1)?.start ?? now
		},
		groups,
		incidents,
		meta: {
			provider: source === 'hetrix' ? 'HetrixTools' : 'demo',
			historyDays,
			bucketMs: BUCKET_MS,
			mobileBuckets: Math.min(windows.length, MOBILE_BUCKETS),
			mobileDays: Math.min(MOBILE_DAYS, historyDays),
			refreshSeconds,
			staleAfterMs,
			monitorsMatched: localizedEntries.length,
			monitorsMissing: missing.map((item) => item.monitor)
		}
	};
}

export type { AppConfig } from '#lib/types';
