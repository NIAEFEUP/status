export type Locale = 'pt' | 'en';

export type Status = 'operational' | 'degraded' | 'outage' | 'unknown';
export type CurrentStatus = Status | 'maintenance';
export type IncidentKind = 'outage' | 'maintenance';
export type AnnouncementType = 'positive' | 'info' | 'warning' | 'critical';

export interface LocalizedText {
	pt: string;
	en: string;
}

/** Config text may be a plain string or per-locale values. */
export type Localizable = string | Partial<Record<Locale, string>>;

export interface BarView {
	start: number;
	end: number;
	status: Status;
	/** Uptime percentage for this bucket, or null when there is no report entry. */
	uptime: number | null;
	incidentId: string | null;
}

export interface LocationView {
	id: string;
	label: string;
	status: Exclude<Status, 'degraded'>;
	responseMs: number | null;
}

export interface ServiceView {
	id: string;
	name: string;
	description: string;
	url: string | null;
	status: Status;
	since: number | null;
	checkFrequencyMinutes: number | null;
	/** Weighted uptime over the history window. */
	uptime: number | null;
	uptime30d: number | null;
	responseMs: number | null;
	locations: LocationView[];
	bars: BarView[];
}

export interface GroupView {
	id: string;
	name: string;
	services: ServiceView[];
}

export interface IncidentAffected {
	id: string;
	name: string;
	startedAt: number;
	resolvedAt: number | null;
	durationMs: number;
	ongoing: boolean;
}

export interface IncidentView {
	id: string;
	kind: IncidentKind;
	startedAt: number;
	resolvedAt: number | null;
	durationMs: number;
	ongoing: boolean;
	affected: IncidentAffected[];
}

export interface AnnouncementView {
	type: AnnouncementType;
	title: string;
	body: string;
	affected: string[];
}

export interface NavItem {
	label: string;
	href: string;
}

export interface SiteInfo {
	name: string;
	locale: Locale;
	url: string;
	nav: NavItem[];
	socials: Record<string, string>;
}

export interface StatusSummary {
	operational: number;
	degraded: number;
	outage: number;
	unknown: number;
}

export interface StatusMeta {
	provider: string;
	historyDays: number;
	bucketMs: number;
	mobileBuckets: number;
	mobileDays: number;
	refreshSeconds: number;
	staleAfterMs: number;
	monitorsMatched: number;
	monitorsMissing: string[];
}

export interface StatusWindow {
	days: number;
	bucketMs: number;
	from: number;
	to: number;
	currentBucketStart: number;
}

export interface StatusResponse {
	generatedAt: number;
	source: 'hetrix' | 'demo';
	stale: boolean;
	locale: Locale;
	site: SiteInfo;
	status: Status;
	summary: StatusSummary;
	announcement: AnnouncementView | null;
	window: StatusWindow;
	groups: GroupView[];
	incidents: IncidentView[];
	meta: StatusMeta;
	/** Present on live responses; demo responses are always fresh. */
	cached?: boolean;
	ageSeconds?: number;
}

export interface HealthResponse {
	ok: boolean;
	source: 'hetrix' | 'demo';
	hasSnapshot: boolean;
	ageSeconds: number | null;
	stale: boolean;
	refreshing: boolean;
	lastError: string | null;
}

// ---- Site configuration (status.config.json) ----

export interface ServiceConfig {
	id?: string;
	/** Exact HetrixTools monitor ID (32 chars) or exact monitor name. */
	monitor: string;
	name: Localizable;
	description?: Localizable;
	/** Optional public link for the service name. */
	url?: string;
}

export interface GroupConfig {
	id: string;
	name: Localizable;
	services: ServiceConfig[];
}

export interface NavConfig {
	label: Localizable;
	href: string;
}

export interface SiteConfig {
	name: string;
	url?: string;
	locale?: string;
	historyDays?: number;
	refreshSeconds?: number;
	nav?: NavConfig[];
	socials?: Record<string, string>;
}

export interface SiteFileConfig {
	site: SiteConfig;
	hetrix?: {
		statusPageId?: string;
		statusPageName?: string;
		monitorIds?: string[];
	};
	groups: GroupConfig[];
}

export interface AppConfig {
	rootDir: string;
	snapshotPath: string;
	locale: Locale;
	source: 'hetrix' | 'demo';
	refreshSeconds: number;
	historyTtlSeconds: number;
	staleAfterSeconds: number;
	staleAfterMs: number;
	historyDays: number;
	site: SiteConfig;
	groups: GroupConfig[];
	hetrix: {
		apiKey: string;
		baseUrl: string;
		statusPageId: string;
		statusPageName: string;
		monitorIds: string[];
	};
}
