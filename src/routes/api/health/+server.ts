import { json } from '@sveltejs/kit';
import { getRuntime } from '#lib/server/runtime';
import type { HealthResponse } from '#lib/types';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = () => {
	try {
		const { service } = getRuntime();
		const health = service.health();
		return json(health, {
			status: health.ok || health.hasSnapshot ? 200 : 503,
			headers: { 'cache-control': 'no-store' }
		});
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		console.error(`[api/health] ${message}`);
		const health: HealthResponse = {
			ok: false,
			source: 'hetrix',
			hasSnapshot: false,
			ageSeconds: null,
			stale: true,
			refreshing: false,
			lastError: 'runtime_unavailable'
		};
		return json(health, { status: 503, headers: { 'cache-control': 'no-store' } });
	}
};
