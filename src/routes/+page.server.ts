import type { StatusResponse } from '#lib/types';
import { getRuntime } from '#lib/server/runtime';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	try {
		const { service } = getRuntime();
		const initialStatus = await service.getStatus();
		return { initialStatus, initialError: false };
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		console.error(`[page] Could not load initial status: ${message}`);
		return { initialStatus: null as StatusResponse | null, initialError: true };
	}
};
