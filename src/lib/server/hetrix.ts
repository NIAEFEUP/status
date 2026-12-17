/** Tiny HetrixTools v3 API client (bearer auth, timeouts, one retry on 429/5xx). */
import type {
	HetrixDowntime,
	HetrixDowntimesResponse,
	HetrixMonitor,
	HetrixMonitorsResponse,
	HetrixReport,
	HetrixStatusPage,
	HetrixStatusPagesResponse
} from './hetrix-types';

export class HetrixError extends Error {
	status: number;
	code: string;

	constructor(message: string, { status = 0, code = '', cause }: { status?: number; code?: string; cause?: unknown } = {}) {
		super(message, cause !== undefined ? { cause } : undefined);
		this.name = 'HetrixError';
		this.status = status;
		this.code = code;
	}
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type FetchLike = typeof fetch;

export interface HetrixClientOptions {
	apiKey: string;
	baseUrl?: string;
	fetchImpl?: FetchLike;
	timeoutMs?: number;
	retries?: number;
}

export class HetrixClient {
	private apiKey: string;
	private baseUrl: string;
	private fetchImpl: FetchLike;
	private timeoutMs: number;
	private retries: number;

	constructor({
		apiKey,
		baseUrl = 'https://api.hetrixtools.com/v3/',
		fetchImpl = globalThis.fetch,
		timeoutMs = 15_000,
		retries = 1
	}: HetrixClientOptions) {
		this.apiKey = String(apiKey ?? '')
			.replace(/^Bearer\s+/i, '')
			.trim();
		this.baseUrl = String(baseUrl).endsWith('/') ? String(baseUrl) : `${baseUrl}/`;
		this.fetchImpl = fetchImpl;
		this.timeoutMs = timeoutMs;
		this.retries = retries;
	}

	private async request<T>(pathname: string, query: Record<string, string | number | undefined | null> = {}): Promise<T> {
		const url = new URL(String(pathname).replace(/^\/+/, ''), this.baseUrl);
		for (const [key, value] of Object.entries(query)) {
			if (value === undefined || value === null || value === '') continue;
			url.searchParams.set(key, String(value));
		}

		let lastError: HetrixError | undefined;
		for (let attempt = 0; attempt <= this.retries; attempt += 1) {
			let response: Response;
			try {
				response = await this.fetchImpl(url, {
					headers: {
						Authorization: `Bearer ${this.apiKey}`,
						Accept: 'application/json',
						'User-Agent': 'nifeup-status/0.1'
					},
					signal: AbortSignal.timeout(this.timeoutMs)
				});
			} catch (error) {
				lastError = new HetrixError(`Could not reach HetrixTools: ${error instanceof Error ? error.message : String(error)}`, {
					cause: error
				});
				if (attempt < this.retries) {
					await sleep(400);
					continue;
				}
				throw lastError;
			}

			let payload: unknown = null;
			const text = await response.text().catch(() => '');
			if (text) {
				try {
					payload = JSON.parse(text);
				} catch {
					payload = null;
				}
			}

			if (response.ok) {
				if (payload === null) {
					throw new HetrixError('HetrixTools returned an empty or invalid JSON response.', { status: response.status });
				}
				return payload as T;
			}

			const errorBody = payload && typeof payload === 'object' ? (payload as { message?: unknown; status?: unknown }) : {};
			const message =
				typeof errorBody.message === 'string' && errorBody.message
					? errorBody.message
					: `HetrixTools request failed with HTTP ${response.status}.`;
			lastError = new HetrixError(message, {
				status: response.status,
				code: typeof errorBody.status === 'string' ? errorBody.status : ''
			});

			const retryable = response.status === 429 || response.status >= 500;
			if (retryable && attempt < this.retries) {
				const retryAfter = Number.parseFloat(response.headers.get('retry-after') ?? '');
				const wait = Number.isFinite(retryAfter) ? Math.min(5_000, Math.max(200, retryAfter * 1000)) : 500 * (attempt + 1);
				await sleep(wait);
				continue;
			}
			throw lastError;
		}
		throw lastError ?? new HetrixError('HetrixTools request failed.');
	}

	async ping(): Promise<{ status: string; message: string }> {
		return this.request<{ status: string; message: string }>('ping');
	}

	async listStatusPages(): Promise<HetrixStatusPage[]> {
		const pages: HetrixStatusPage[] = [];
		const perPage = 100;
		for (let page = 1; page <= 20; page += 1) {
			const data = await this.request<HetrixStatusPagesResponse>('status-pages', { per_page: perPage, page });
			pages.push(...(Array.isArray(data.status_pages) ? data.status_pages : []));
			const next = data.meta?.pagination?.next;
			if (next == null || next <= page) break;
		}
		return pages;
	}

	/** Find one status page by ID or exact name (case-insensitive). Returns null when absent. */
	async findStatusPage({ id = '', name = '' }: { id?: string; name?: string } = {}): Promise<HetrixStatusPage | null> {
		if (!id && !name) return null;
		const pages = await this.listStatusPages();
		if (id) return pages.find((page) => page.id === id) ?? null;
		const wanted = name.trim().toLowerCase();
		return pages.find((page) => String(page.name ?? '').trim().toLowerCase() === wanted) ?? null;
	}

	async listMonitors(): Promise<HetrixMonitor[]> {
		const perPage = 200;
		const monitors: HetrixMonitor[] = [];
		for (let page = 1; page <= 20; page += 1) {
			const data = await this.request<HetrixMonitorsResponse>('uptime-monitors', { per_page: perPage, page });
			monitors.push(...(Array.isArray(data.monitors) ? data.monitors : []));
			const next = data.meta?.pagination?.next;
			if (next == null || next <= page) break;
		}
		return monitors;
	}

	async getReport(monitorId: string, { days = 7 }: { days?: number } = {}): Promise<HetrixReport> {
		return this.request<HetrixReport>(`uptime-monitors/${encodeURIComponent(monitorId)}/report`, {
			days: Math.min(30, Math.max(1, Number(days) || 7)),
			timezone: '+00:00'
		});
	}

	async getDowntimes(monitorId: string, { startAfter, perPage = 200 }: { startAfter?: number; perPage?: number } = {}): Promise<HetrixDowntime[]> {
		const downtimes: HetrixDowntime[] = [];
		const startAfterSeconds = Number.isFinite(startAfter) ? Math.floor((startAfter as number) / 1000) : undefined;
		for (let page = 1; page <= 5; page += 1) {
			const data = await this.request<HetrixDowntimesResponse>(`uptime-monitors/${encodeURIComponent(monitorId)}/downtimes`, {
				per_page: perPage,
				page,
				start_after: startAfterSeconds
			});
			const rows = Array.isArray(data.downtimes) ? data.downtimes : [];
			downtimes.push(...rows);
			const next = data.meta?.pagination?.next;
			if (next == null || next <= page || rows.length === 0) break;
		}
		return downtimes;
	}
}
