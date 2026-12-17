import { json } from '@sveltejs/kit';
import { getRuntime } from '#lib/server/runtime';
import type { RequestHandler } from './$types';

export const prerender = false;

/** Public, presentation-ready snapshot. Browsers never call HetrixTools directly. */
export const GET: RequestHandler = async () => {
	try {
		const { service } = getRuntime();
		const data = await service.getStatus();
		return json(data, {
			headers: {
				'cache-control': 'no-store',
				'access-control-allow-origin': '*'
			}
		});
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		console.error(`[api/status] ${message}`);
		return json(
			{ error: 'status_unavailable', message: 'Live status is temporarily unavailable. Please try again shortly.' },
			{
				status: 503,
				headers: {
					'cache-control': 'no-store',
					'retry-after': '30',
					'access-control-allow-origin': '*'
				}
			}
		);
	}
};
