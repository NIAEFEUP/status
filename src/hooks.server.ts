import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { getRuntime } from '#lib/server/runtime';

/** Validate config early and warm the HetrixTools cache before the first visitor arrives. */
export const init: ServerInit = async () => {
	const { config, service } = getRuntime();
	if (config.source === 'hetrix') {
		void service.warm();
	}
};

export const handle: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
	return response;
};
