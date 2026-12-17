import * as appEnv from '$app/env/private';
import type { AppConfig } from '#lib/types';
import { loadConfig } from './config';
import { createStatusService, type StatusService } from './service';

interface Runtime {
	fingerprint: string;
	config: AppConfig;
	service: StatusService;
}

const RUNTIME_KEY = Symbol.for('nifeup.status.runtime');

type GlobalWithRuntime = typeof globalThis & {
	[RUNTIME_KEY]?: Runtime;
};

const runtimeGlobal = globalThis as GlobalWithRuntime;

const ENV_KEYS = [
	'HETRIX_API_KEY',
	'HETRIX_API_BASE',
	'HETRIX_STATUS_PAGE_ID',
	'HETRIX_STATUS_PAGE_NAME',
	'HETRIX_MONITOR_IDS',
	'DATA_SOURCE',
	'SITE_LOCALE',
	'REFRESH_SECONDS',
	'HISTORY_TTL_SECONDS',
	'STATUS_CONFIG',
	'SNAPSHOT_PATH'
] as const;

function readEnv(): Record<string, string | undefined> {
	const values: Record<string, string | undefined> = {};
	for (const key of ENV_KEYS) values[key] = appEnv[key];
	return values;
}

function fingerprint(source: Record<string, string | undefined>): string {
	return ENV_KEYS.map((key) => `${key}=${source[key] ?? ''}`).join('\0');
}

/**
 * One config + status service per server process (kept on globalThis so Vite
 * dev HMR and separate route chunks share the cache). In development, editing
 * the relevant env values creates a fresh runtime.
 */
export function getRuntime(): Runtime {
	const env = readEnv();
	const currentFingerprint = fingerprint(env);
	const existing = runtimeGlobal[RUNTIME_KEY];
	if (existing && existing.fingerprint === currentFingerprint) return existing;

	const config = loadConfig({ env, rootDir: process.cwd() });
	const service = createStatusService({ config });
	const runtime: Runtime = { fingerprint: currentFingerprint, config, service };
	runtimeGlobal[RUNTIME_KEY] = runtime;
	return runtime;
}
