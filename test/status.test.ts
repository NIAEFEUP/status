import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppConfig, SiteFileConfig } from '../src/lib/types';
import { loadConfig } from '../src/lib/server/config';
import { buildDemoView } from '../src/lib/server/demo';
import { HetrixClient } from '../src/lib/server/hetrix';
import type { HetrixDowntime, HetrixMonitor, HetrixReport, HetrixStatusPage } from '../src/lib/server/hetrix-types';
import { createStatusService } from '../src/lib/server/service';
import { BUCKET_MS, DAY_MS, buildView, selectConfiguredMonitors, utcDayKey } from '../src/lib/server/transform';

const ROOT = path.resolve(import.meta.dirname, '..');
const NOW = Date.UTC(2026, 11, 17, 15, 47, 0); // Thu 17 Dec 2026, 15:47 UTC
const quietLogger = { warn: () => {}, error: () => {} };

const tempDirs: string[] = [];
afterEach(async () => {
	await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

async function tempDir(): Promise<string> {
	const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nifeup-status-test-'));
	tempDirs.push(dir);
	return dir;
}

function tinyConfig(groups = ['Alpha']): Pick<SiteFileConfig, 'site' | 'groups'> & { historyDays: number } {
	return {
		historyDays: 7,
		site: { name: 'NIFEUP' },
		groups: [
			{
				id: 'main',
				name: { pt: 'Principal', en: 'Main' },
				services: groups.map((name, index) => ({
					id: `svc-${index + 1}`,
					monitor: name,
					name: { pt: name, en: name },
					description: { pt: 'Descrição', en: 'Description' },
					url: index === 0 ? 'https://example.test/' : ''
				}))
			}
		]
	};
}

function monitor(id: string, name: string, overrides: Partial<HetrixMonitor> = {}): HetrixMonitor {
	return {
		id,
		name,
		type: 'website',
		check_frequency: 1,
		last_status_change: Math.floor((NOW - DAY_MS) / 1000),
		uptime_status: 'up',
		monitor_status: 'active',
		locations: {
			frankfurt: { uptime_status: 'up', response_time: 120, last_check: Math.floor(NOW / 1000) },
			london: { uptime_status: 'up', response_time: 150, last_check: Math.floor(NOW / 1000) }
		},
		...overrides
	};
}

function fullDayReport(overrides: Record<string, number> = {}): HetrixReport {
	const data: NonNullable<HetrixReport['data']> = {};
	const startOfToday = Math.floor(NOW / DAY_MS) * DAY_MS;
	for (let i = 0; i < 9; i += 1) {
		const dayKey = utcDayKey(startOfToday - i * DAY_MS);
		const percentage = overrides[dayKey] ?? 100;
		data[dayKey] = {
			uptime: { percentage, percentage_incl_maint: percentage, downtimes: percentage === 100 ? 0 : 1 },
			response_time: { frankfurt: 120, london: 150 }
		};
	}
	return {
		timezone: 'UTC+00:00',
		data,
		summary: { uptime: { percentage: 100, downtimes: 0 }, response_time: { frankfurt: 120, london: 150 } }
	};
}

describe('config', () => {
	it('defaults to demo mode and Portuguese without an API key', () => {
		const config = loadConfig({ env: {}, rootDir: ROOT });
		expect(config.source).toBe('demo');
		expect(config.locale).toBe('pt');
		expect(config.historyDays).toBe(7);
		expect(config.refreshSeconds).toBe(60);
		expect(config.historyTtlSeconds).toBe(300);
		expect(config.staleAfterMs).toBe(180_000);
		expect(config.groups).toHaveLength(2);
	});

	it('switches to live mode when a key is present and honours overrides', () => {
		const config = loadConfig({
			env: { HETRIX_API_KEY: 'secret', SITE_LOCALE: 'en', REFRESH_SECONDS: '30', HETRIX_STATUS_PAGE_NAME: 'NIFEUP Uptime' },
			rootDir: ROOT
		});
		expect(config.source).toBe('hetrix');
		expect(config.locale).toBe('en');
		expect(config.refreshSeconds).toBe(30);
		expect(config.staleAfterMs).toBe(180_000);
		expect(config.hetrix.statusPageName).toBe('NIFEUP Uptime');
	});

	it('rejects invalid data sources and missing keys', () => {
		expect(() => loadConfig({ env: { DATA_SOURCE: 'nope' }, rootDir: ROOT })).toThrow(/DATA_SOURCE/);
		expect(() => loadConfig({ env: { DATA_SOURCE: 'hetrix' }, rootDir: ROOT })).toThrow(/HETRIX_API_KEY/);
	});
});

describe('demo view', () => {
	it('builds a realistic operational page with the configured services', () => {
		const config = loadConfig({ env: {}, rootDir: ROOT });
		const view = buildDemoView({ config, now: NOW });
		const services = view.groups.flatMap((group) => group.services);

		expect(view.source).toBe('demo');
		expect(view.status).toBe('operational');
		expect(view.groups.map((group) => group.services.length)).toEqual([4, 3]);
		expect(services).toHaveLength(7);
		expect(services.every((service) => service.status === 'operational')).toBe(true);
		expect(services.every((service) => service.locations.length === 3)).toBe(true);
		expect(services.every((service) => (service.responseMs ?? 0) > 0)).toBe(true);
		// 15:47 UTC falls mid-bucket, so 57 aligned bars cover the full 7-day window.
		expect(services.every((service) => service.bars.length === 57)).toBe(true);
		expect(services.every((service) => utcDayKey(service.bars[0].start) <= utcDayKey(NOW - 7 * DAY_MS))).toBe(true);
		expect(view.announcement?.title).toBe('Corte Geral de Energia na FEUP');
		expect(view.meta.mobileBuckets).toBe(24);
	});

	it('places downtime in the right 3-hour buckets and groups the power cut', () => {
		const config = loadConfig({ env: {}, rootDir: ROOT });
		const view = buildDemoView({ config, now: NOW });
		const services = new Map(view.groups.flatMap((group) => group.services).map((service) => [service.id, service]));

		// The power cut is yesterday 09:12 UTC: every service has a degraded 09:00–12:00
		// bucket, while TEUP (down until 12:56) has an outage bucket and a degraded one.
		for (const service of services.values()) {
			const powerBucket = service.bars.find(
				(bar) => utcDayKey(bar.start) === utcDayKey(NOW - DAY_MS) && new Date(bar.start).getUTCHours() === 9
			);
			expect(powerBucket?.incidentId).toBeTruthy();
			if (service.id === 'teup') expect(powerBucket?.status).toBe('outage');
			else expect(powerBucket?.status).toBe('degraded');
		}
		const teup = services.get('teup')!;
		const teupPowerDay = teup.bars.filter((bar) => utcDayKey(bar.start) === utcDayKey(NOW - DAY_MS));
		expect(teupPowerDay.filter((bar) => bar.status === 'outage')).toHaveLength(1);
		expect(teupPowerDay.filter((bar) => bar.status === 'degraded')).toHaveLength(1);

		// Healthy buckets stay green, not amber for the whole day: the website has
		// exactly the power-cut bucket and its own 03:10–04:25 outage bucket.
		const website = services.get('website')!;
		expect(website.bars.filter((bar) => bar.status === 'degraded')).toHaveLength(2);
		expect(website.bars.filter((bar) => bar.status === 'operational')).toHaveLength(55);

		expect(view.incidents).toHaveLength(6);
		const first = view.incidents[0];
		expect(first.affected).toHaveLength(7);
		expect(first.durationMs).toBe((3 * 60 + 44) * 60_000);
		expect(first.affected.find((item) => item.id === 'teup')?.durationMs).toBe(224 * 60_000);
		expect(first.affected.find((item) => item.id === 'neet')?.durationMs).toBe(12 * 60_000);
	});

	it('aligns bars to 3-hour UTC boundaries and ends with the current bucket', () => {
		const config = loadConfig({ env: {}, rootDir: ROOT });
		const view = buildDemoView({ config, now: NOW });
		const bars = view.groups[0].services[0].bars;
		expect(bars.every((bar) => bar.start % BUCKET_MS === 0)).toBe(true);
		expect(bars.every((bar) => bar.end - bar.start === BUCKET_MS)).toBe(true);
		expect(bars[0].start).toBeLessThanOrEqual(NOW - 7 * DAY_MS);
		expect(bars.at(-1)!.start).toBeLessThanOrEqual(NOW);
		expect(bars.at(-1)!.end).toBeGreaterThan(NOW);
	});

	it('switches demo copy and service names to English when asked', () => {
		const config = loadConfig({ env: { SITE_LOCALE: 'en' }, rootDir: ROOT });
		const view = buildDemoView({ config, now: NOW, locale: 'en' });
		expect(view.locale).toBe('en');
		expect(view.groups[0].name).toBe('Projects');
		expect(view.groups[0].services[0].name).toBe('NIFEUP Website');
		expect(view.announcement?.title).toBe('General power outage at FEUP');
	});
});

describe('buildView', () => {
	it('maps monitor, location and maintenance states to page statuses', () => {
		const config = tinyConfig(['Up', 'Degraded', 'Down', 'Paused', 'Maint']);
		const monitors = [
			monitor('m1', 'Up'),
			monitor('m2', 'Degraded', {
				locations: {
					frankfurt: { uptime_status: 'up', response_time: 100 },
					london: { uptime_status: 'down', response_time: 0 }
				}
			}),
			monitor('m3', 'Down', { uptime_status: 'down' }),
			monitor('m4', 'Paused', { monitor_status: 'paused' }),
			monitor('m5', 'Maint', { monitor_status: 'maint' })
		];
		const view = buildView({ config, monitors, now: NOW, locale: 'en' });
		const services = view.groups[0].services;

		expect(view.locale).toBe('en');
		expect(services.map((service) => service.status)).toEqual(['operational', 'degraded', 'outage', 'unknown', 'operational']);
		expect(view.status).toBe('outage');
		expect(view.summary).toEqual({ operational: 2, degraded: 1, outage: 1, unknown: 1 });
		expect(services[0].url).toBe('https://example.test/');
		expect(services[1].url).toBeNull();
		expect(services[0].responseMs).toBe(135);
		expect(services[0].locations.map((location) => location.label)).toEqual(['Frankfurt', 'London']);
		expect(services.every((service) => service.bars.every((bar) => bar.status === 'unknown'))).toBe(true);
	});

	it('handles all-operational and all-unknown summaries', () => {
		const config = tinyConfig(['Alpha', 'Beta']);
		expect(buildView({ config, monitors: [monitor('a', 'Alpha'), monitor('b', 'Beta')], now: NOW }).status).toBe('operational');
		expect(buildView({ config, monitors: [], now: NOW }).status).toBe('unknown');
	});

	it('overlays downtimes, marks partial buckets degraded and full ones as outage', () => {
		const config = tinyConfig(['Alpha', 'Beta']);
		const currentStart = Math.floor(NOW / BUCKET_MS) * BUCKET_MS;
		const nowInBucket = currentStart + 30 * 60_000; // 30 minutes into the current bucket
		const downStart = nowInBucket - 20 * 60_000; // 20 of 30 minutes down (66%) -> outage
		const partialStart = nowInBucket - 5 * 60_000; // 5 of 30 minutes down (17%) -> degraded
		const downtimes = new Map<string, HetrixDowntime[]>([
			['a', [{ id: 'd1', start: Math.floor(downStart / 1000), end: Math.floor(nowInBucket / 1000), maintenance: false }]],
			['b', [{ id: 'd2', start: Math.floor(partialStart / 1000), end: Math.floor(nowInBucket / 1000), maintenance: false }]]
		]);
		const reports = new Map<string, HetrixReport>([
			['a', fullDayReport()],
			['b', fullDayReport()]
		]);
		const view = buildView({ config, monitors: [monitor('a', 'Alpha'), monitor('b', 'Beta')], reports, downtimesByMonitor: downtimes, now: nowInBucket, locale: 'en' });
		const [alpha, beta] = view.groups[0].services;
		const alphaNow = alpha.bars.at(-1)!;
		const betaNow = beta.bars.at(-1)!;

		expect(alphaNow.status).toBe('outage');
		expect(alphaNow.incidentId).toBeTruthy();
		expect(alphaNow.uptime).toBeCloseTo(33.3333, 3);
		expect(betaNow.status).toBe('degraded');
		expect(betaNow.incidentId).toBeTruthy();
		expect(betaNow.incidentId).not.toBe(alphaNow.incidentId);
		expect(betaNow.uptime).toBeCloseTo(83.3333, 3);
		expect(alpha.bars.filter((bar) => bar.status === 'operational')).toHaveLength(56);

		// Incidents are listed newest first: beta's recent blip before alpha's.
		expect(view.incidents).toHaveLength(2);
		expect(view.incidents.map((incident) => incident.id)).toEqual([betaNow.incidentId, alphaNow.incidentId]);
		expect(view.incidents.every((incident) => incident.kind === 'outage' && !incident.ongoing)).toBe(true);
	});

	it('groups simultaneous downtimes into one incident with per-service durations', () => {
		const config = tinyConfig(['Alpha', 'Beta']);
		const currentStart = Math.floor(NOW / BUCKET_MS) * BUCKET_MS;
		const nowInBucket = currentStart + 30 * 60_000;
		const start = nowInBucket - 20 * 60_000;
		const downtimes = new Map<string, HetrixDowntime[]>([
			['a', [{ id: 'd1', start: Math.floor(start / 1000), end: Math.floor((start + 10 * 60_000) / 1000), maintenance: false }]],
			['b', [{ id: 'd2', start: Math.floor((start + 30_000) / 1000), end: Math.floor((start + 20 * 60_000) / 1000), maintenance: false }]]
		]);
		const reports = new Map<string, HetrixReport>([
			['a', fullDayReport()],
			['b', fullDayReport()]
		]);
		const view = buildView({ config, monitors: [monitor('a', 'Alpha'), monitor('b', 'Beta')], reports, downtimesByMonitor: downtimes, now: nowInBucket });
		expect(view.incidents).toHaveLength(1);
		const incident = view.incidents[0];
		expect(incident.affected.map((item) => item.id)).toEqual(['svc-1', 'svc-2']);
		// Beta starts 30 s later but ends at the same wall-clock time, so its own duration is 19.5 min.
		expect(incident.affected.map((item) => item.durationMs)).toEqual([10 * 60_000, 19.5 * 60_000]);
		expect(incident.durationMs).toBe(20 * 60_000);
		const bars = view.groups[0].services.flatMap((service) => service.bars.filter((bar) => bar.incidentId));
		expect(bars.length).toBeGreaterThanOrEqual(2);
		expect(bars.every((bar) => bar.incidentId === incident.id)).toBe(true);
	});

	it('keeps ongoing downtimes open', () => {
		const config = tinyConfig(['Alpha']);
		const currentStart = Math.floor(NOW / BUCKET_MS) * BUCKET_MS;
		const nowInBucket = currentStart + 45 * 60_000;
		const downtimes = new Map<string, HetrixDowntime[]>([
			['a', [{ id: 'ongoing', start: Math.floor((nowInBucket - 30 * 60_000) / 1000), end: null, maintenance: false }]]
		]);
		const reports = new Map<string, HetrixReport>([['a', fullDayReport()]]);
		const view = buildView({ config, monitors: [monitor('a', 'Alpha', { uptime_status: 'down' })], reports, downtimesByMonitor: downtimes, now: nowInBucket });
		const incident = view.incidents[0];
		expect(view.status).toBe('outage');
		expect(incident.ongoing).toBe(true);
		expect(incident.resolvedAt).toBeNull();
		expect(incident.durationMs).toBe(30 * 60_000);
		expect(view.groups[0].services[0].bars.at(-1)?.status).toBe('outage');
	});

	it('falls back to daily uptime when downtimes are unavailable and ignores maintenance for bars', () => {
		const config = tinyConfig(['Alpha']);
		const startOfToday = Math.floor(NOW / DAY_MS) * DAY_MS;
		const today = utcDayKey(startOfToday);
		const yesterday = utcDayKey(startOfToday - DAY_MS);
		const reports = new Map<string, HetrixReport>([['a', fullDayReport({ [today]: 99.5, [yesterday]: 100 })]]);
		const fallback = buildView({ config, monitors: [monitor('a', 'Alpha')], reports, downtimesByMonitor: new Map([['a', null]]), now: NOW });
		const bars = fallback.groups[0].services[0].bars;
		const todayBars = bars.filter((bar) => utcDayKey(bar.start) === today);
		expect(todayBars.every((bar) => bar.status === 'degraded')).toBe(true);
		expect(todayBars.at(-1)?.incidentId).toBeNull();
		expect(fallback.incidents).toHaveLength(0);

		const maintenance = new Map<string, HetrixDowntime[]>([
			['a', [{ id: 'm1', start: Math.floor((startOfToday - 60 * 60_000) / 1000), end: Math.floor((startOfToday - 10 * 60_000) / 1000), maintenance: true }]]
		]);
		const withMaintenance = buildView({ config, monitors: [monitor('a', 'Alpha')], reports, downtimesByMonitor: maintenance, now: NOW });
		expect(withMaintenance.incidents[0].kind).toBe('maintenance');
		expect(withMaintenance.groups[0].services[0].bars.every((bar) => bar.incidentId === null)).toBe(true);
		expect(withMaintenance.groups[0].services[0].bars.filter((bar) => utcDayKey(bar.start) === yesterday).every((bar) => bar.status === 'operational')).toBe(true);
	});

	it('exposes announcements from the status page with affected service ids', () => {
		const config = tinyConfig(['Alpha', 'Beta']);
		const statusPage: HetrixStatusPage = {
			id: 'page',
			name: 'NIFEUP Uptime',
			type: 'uptime',
			announcement_type: 'warning',
			announcement_title: 'Power cut',
			announcement_body: 'Some services may be affected.',
			announcement_affected: ['b']
		};
		const view = buildView({ config, monitors: [monitor('a', 'Alpha'), monitor('b', 'Beta')], statusPage, now: NOW, locale: 'en' });
		expect(view.announcement).toEqual({
			type: 'warning',
			title: 'Power cut',
			body: 'Some services may be affected.',
			affected: ['svc-2']
		});
	});

	it('matches config entries by monitor id or exact name and reports missing ones', () => {
		const config = tinyConfig(['Alpha', 'Missing']);
		const { entries, missing } = selectConfiguredMonitors(config, [monitor('0123456789abcdef0123456789abcdef', 'Alpha')]);
		expect(entries).toHaveLength(1);
		expect(missing).toEqual([{ serviceId: 'svc-2', monitor: 'Missing' }]);
	});
});

describe('Hetrix client', () => {
	it('sends the bearer token and retries a rate-limited request', async () => {
		const calls: Array<{ url: string; auth: string | null }> = [];
		const fetchImpl = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
			const url = String(input);
			calls.push({ url, auth: new Headers(init?.headers).get('authorization') });
			if (calls.length === 1) {
				return new Response(JSON.stringify({ status: 'too_many_requests', message: 'slow down' }), {
					status: 429,
					headers: { 'retry-after': '0.01' }
				});
			}
			return new Response(JSON.stringify({ status: 'ok', message: 'pong' }), {
				status: 200,
				headers: { 'content-type': 'application/json' }
			});
		});
		const client = new HetrixClient({ apiKey: 'Bearer test-token', baseUrl: 'https://api.example.test/v3/', fetchImpl: fetchImpl as unknown as typeof fetch });
		await expect(client.ping()).resolves.toEqual({ status: 'ok', message: 'pong' });
		expect(calls).toHaveLength(2);
		expect(calls[0].url).toBe('https://api.example.test/v3/ping');
		expect(calls[0].auth).toBe('Bearer test-token');
	});

	it('does not retry a 401 and surfaces the API message', async () => {
		const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ status: 'unauthorized', message: 'invalid api key' }), { status: 401 }));
		const client = new HetrixClient({ apiKey: 'bad', baseUrl: 'https://api.example.test/v3/', fetchImpl: fetchImpl as unknown as typeof fetch });
		await expect(client.ping()).rejects.toMatchObject({ status: 401, message: 'invalid api key' });
		expect(fetchImpl).toHaveBeenCalledTimes(1);
	});
});

describe('live status service', () => {
	it('caches upstream calls, persists a snapshot and refreshes history less often than monitors', async () => {
		const dir = await tempDir();
		const snapshotPath = path.join(dir, 'snapshot.json');
		const configFile = path.join(dir, 'site.json');
		const fileConfig: SiteFileConfig = {
			site: { name: 'NIFEUP', locale: 'en' },
			groups: [
				{
					id: 'main',
					name: { pt: 'Principal', en: 'Main' },
					services: [
						{ id: 'alpha', monitor: 'Alpha', name: { pt: 'Alpha', en: 'Alpha' }, description: { pt: 'A', en: 'A' } },
						{ id: 'beta', monitor: 'Beta', name: { pt: 'Beta', en: 'Beta' }, description: { pt: 'B', en: 'B' } }
					]
				}
			]
		};
		await fs.writeFile(configFile, JSON.stringify(fileConfig));
		const config: AppConfig = loadConfig({
			env: { HETRIX_API_KEY: 'test-key', STATUS_CONFIG: configFile, SNAPSHOT_PATH: snapshotPath, REFRESH_SECONDS: '60' },
			rootDir: dir
		});
		expect(config.source).toBe('hetrix');

		const makeClient = () => ({
			listMonitors: vi.fn(async () => [monitor('a', 'Alpha'), monitor('b', 'Beta')]),
			findStatusPage: vi.fn(async () => null),
			getReport: vi.fn(async (_id: string) => fullDayReport()),
			getDowntimes: vi.fn(async (_id: string, _opts?: { startAfter?: number }) => [] as HetrixDowntime[])
		});

		let clock = NOW;
		const client1 = makeClient();
		const service1 = createStatusService({ config, logger: quietLogger, now: () => clock, client: client1 as unknown as HetrixClient });
		const first = await service1.getStatus();
		expect(first.source).toBe('hetrix');
		expect(first.groups[0].services.map((service) => service.name)).toEqual(['Alpha', 'Beta']);
		expect(first.status).toBe('operational');
		expect(first.cached).toBe(true);
		expect(client1.listMonitors).toHaveBeenCalledTimes(1);
		expect(client1.getReport).toHaveBeenCalledTimes(2);
		expect(client1.getDowntimes).toHaveBeenCalledTimes(2);

		// Immediately asking again is served from memory without hitting HetrixTools.
		const second = await service1.getStatus();
		expect(second.generatedAt).toBe(first.generatedAt);
		expect(client1.listMonitors).toHaveBeenCalledTimes(1);

		// A new process can start from the persisted snapshot (5 seconds old, so no upstream call).
		const client2 = makeClient();
		clock += 5_000;
		const service2 = createStatusService({ config, logger: quietLogger, now: () => clock, client: client2 as unknown as HetrixClient });
		await service2.init();
		const restored = await service2.getStatus();
		expect(restored.groups[0].services).toHaveLength(2);
		expect(restored.generatedAt).toBe(first.generatedAt);
		expect(client2.listMonitors).not.toHaveBeenCalled();

		// After refreshSeconds, monitors are refreshed but reports/downtimes stay cached.
		clock = NOW + 61_000;
		const staleWhileRefresh = await service1.getStatus();
		expect(staleWhileRefresh.generatedAt).toBe(first.generatedAt); // stale-while-revalidate
		await service1.refresh();
		expect(client1.listMonitors).toHaveBeenCalledTimes(2);
		expect(client1.getReport).toHaveBeenCalledTimes(2);
		expect(client1.getDowntimes).toHaveBeenCalledTimes(2);

		// After the history TTL, reports and downtimes are fetched again.
		clock = NOW + 301_000;
		await service1.refresh();
		expect(client1.getReport).toHaveBeenCalledTimes(4);
		expect(client1.getDowntimes).toHaveBeenCalledTimes(4);
	});

	it('marks old snapshots stale and keeps serving them when a refresh fails', async () => {
		const dir = await tempDir();
		const config = loadConfig({ env: { HETRIX_API_KEY: 'test-key', SNAPSHOT_PATH: path.join(dir, 'snapshot.json') }, rootDir: ROOT });
		let clock = NOW;
		const client = {
			listMonitors: vi.fn(async () => [monitor('a', 'neet')]),
			findStatusPage: vi.fn(async () => null),
			getReport: vi.fn(async () => fullDayReport()),
			getDowntimes: vi.fn(async () => [] as HetrixDowntime[])
		};
		const service = createStatusService({ config, logger: quietLogger, now: () => clock, client: client as unknown as HetrixClient });
		// The full site config expects seven services; a single matching monitor still produces a valid page.
		const first = await service.getStatus();
		expect(first.groups.flatMap((group) => group.services)).toHaveLength(1);

		client.listMonitors.mockRejectedValue(new Error('upstream down'));
		clock += 181_000;
		const second = await service.getStatus();
		expect(second.generatedAt).toBe(first.generatedAt);
		expect(second.stale).toBe(true);
		await expect(service.refresh()).rejects.toThrow('upstream down');
		expect(service.health()).toMatchObject({ ok: true, hasSnapshot: true, stale: true, lastError: 'upstream_unreachable' });
	});

	it('rejects the initial request when no snapshot exists and upstream fails', async () => {
		const dir = await tempDir();
		const config = loadConfig({ env: { HETRIX_API_KEY: 'test-key', SNAPSHOT_PATH: path.join(dir, 'snapshot.json') }, rootDir: ROOT });
		const client = {
			listMonitors: vi.fn(async () => {
				throw new Error('unreachable');
			}),
			findStatusPage: vi.fn(async () => null),
			getReport: vi.fn(),
			getDowntimes: vi.fn()
		};
		const service = createStatusService({ config, logger: quietLogger, now: () => NOW, client: client as unknown as HetrixClient });
		await expect(service.getStatus()).rejects.toThrow('unreachable');
		expect(service.health()).toMatchObject({ ok: false, hasSnapshot: false, stale: true });
	});
});
