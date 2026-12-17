import { defineEnvVars } from '@sveltejs/kit/env';

/**
 * Runtime configuration read through `$app/env/private`. Every variable is
 * optional: without HETRIX_API_KEY the app runs in demo mode, and the rest have
 * defaults in `src/lib/server/config.ts`.
 */
export const variables = defineEnvVars({
	HETRIX_API_KEY: {
		schema: (value) => value?.trim() || undefined,
		description: 'HetrixTools v3 API key (bearer token). Unset = demo mode.'
	},
	HETRIX_API_BASE: {
		schema: (value) => value?.trim() || undefined,
		description: 'Override the HetrixTools API base URL (mainly for tests).'
	},
	HETRIX_STATUS_PAGE_ID: {
		schema: (value) => value?.trim() || undefined,
		description: 'Restrict monitors to one HetrixTools status page by ID.'
	},
	HETRIX_STATUS_PAGE_NAME: {
		schema: (value) => value?.trim() || undefined,
		description: 'Restrict monitors to one HetrixTools status page by exact name.'
	},
	HETRIX_MONITOR_IDS: {
		schema: (value) => value?.trim() || undefined,
		description: 'Comma-separated allowlist of HetrixTools monitor IDs.'
	},
	DATA_SOURCE: {
		schema: (value) => value?.trim().toLowerCase() || undefined,
		description: 'Force "hetrix" or "demo". Empty auto-detects from the API key.'
	},
	SITE_LOCALE: {
		schema: (value) => value?.trim().toLowerCase() || undefined,
		description: 'Interface language: "pt" or "en".'
	},
	REFRESH_SECONDS: {
		schema: (value) => value?.trim() || undefined,
		description: 'Seconds between live monitor refreshes (minimum 30).'
	},
	HISTORY_TTL_SECONDS: {
		schema: (value) => value?.trim() || undefined,
		description: 'Seconds to cache reports and downtimes (default 5 minutes).'
	},
	STATUS_CONFIG: {
		schema: (value) => value?.trim() || undefined,
		description: 'Alternative path to status.config.json.'
	},
	SNAPSHOT_PATH: {
		schema: (value) => value?.trim() || undefined,
		description: 'Where to persist the last good snapshot (default .cache/status-snapshot.json).'
	}
});
