/** The slice of the HetrixTools v3 API that this page consumes. */

export interface HetrixLocation {
	uptime_status?: 'up' | 'down' | string;
	response_time?: number;
	last_check?: number;
}

export interface HetrixMonitor {
	id: string;
	name: string;
	type?: string;
	target?: string | null;
	category?: string;
	check_frequency?: number | null;
	created_at?: number;
	last_check?: number;
	last_status_change?: number;
	uptime_status?: 'up' | 'down' | string;
	monitor_status?: 'active' | 'paused' | 'disabled' | 'maint' | 'maint_dnd' | string;
	uptime?: string | number;
	uptime_incl_maint?: string | number;
	locations?: Record<string, HetrixLocation> | null;
}

export interface HetrixReportDay {
	uptime?: {
		percentage?: number | string;
		percentage_incl_maint?: number | string;
		downtimes?: number;
		downtimes_incl_maint?: number;
	};
	response_time?: Record<string, number>;
	hourly_stats?: Record<string, Record<string, Record<string, number>>>;
}

export interface HetrixReport {
	timezone?: string;
	data?: Record<string, HetrixReportDay>;
	summary?: {
		uptime?: {
			percentage?: number | string;
			percentage_incl_maint?: number | string;
			downtimes?: number;
			downtimes_incl_maint?: number;
		};
		response_time?: Record<string, number>;
	};
	history?: Record<string, { uptime?: { percentage?: number; percentage_incl_maint?: number } }>;
}

export interface HetrixDowntime {
	id?: string;
	start: number;
	end: number | null;
	maintenance?: boolean;
}

export interface HetrixStatusPage {
	id: string;
	name: string;
	type?: 'blacklist' | 'uptime' | string;
	monitors?: string[];
	password_protected?: boolean;
	announcement_type?: 'none' | 'positive' | 'info' | 'warning' | 'critical' | string;
	announcement_title?: string;
	announcement_body?: string;
	announcement_affected?: string[];
}

export interface HetrixPagination {
	current?: number;
	last?: number;
	previous?: number | null;
	next?: number | null;
}

export interface HetrixMeta {
	total?: number;
	total_filtered?: number;
	returned?: number;
	pagination?: HetrixPagination;
}

export interface HetrixMonitorsResponse {
	monitors?: HetrixMonitor[];
	meta?: HetrixMeta;
}

export interface HetrixDowntimesResponse {
	downtimes?: HetrixDowntime[];
	meta?: HetrixMeta;
}

export interface HetrixStatusPagesResponse {
	status_pages?: HetrixStatusPage[];
	meta?: HetrixMeta;
}
