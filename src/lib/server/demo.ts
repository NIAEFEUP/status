import { createHash } from 'node:crypto';
import type { AppConfig, Locale, ServiceConfig, StatusResponse } from '#lib/types';
import type {
	HetrixDowntime,
	HetrixLocation,
	HetrixMonitor,
	HetrixReport,
	HetrixReportDay,
	HetrixStatusPage
} from './hetrix-types';
import { buildView } from './transform';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;

interface DemoLocation {
	id: string;
	offset: number;
	phase: number;
}

const LOCATIONS: DemoLocation[] = [
	{ id: 'frankfurt', offset: -16, phase: 0.0 },
	{ id: 'london', offset: 6, phase: 1.7 },
	{ id: 'new_york', offset: 74, phase: 3.1 }
];

interface DemoProfile {
	base: number;
	phase: number;
	amplitude: number;
}

const PROFILES: Record<string, DemoProfile> = {
	website: { base: 138, phase: 0.4, amplitude: 9 },
	neet: { base: 149, phase: 1.3, amplitude: 13 },
	tts: { base: 163, phase: 2.2, amplitude: 11 },
	recrutamento: { base: 152, phase: 0.9, amplitude: 10 },
	sinf: { base: 207, phase: 2.8, amplitude: 18 },
	aefeup: { base: 157, phase: 1.9, amplitude: 12 },
	teup: { base: 172, phase: 3.6, amplitude: 14 }
};
const DEFAULT_PROFILE: DemoProfile = { base: 160, phase: 0.7, amplitude: 12 };

type Clock = [hour: number, minute: number];

interface Story {
	key: string;
	daysAgo: number;
	start: Clock;
	services?: string[] | null;
	end?: Clock;
	ends?: Record<string, Clock>;
}

type ResolvedStory = Omit<Story, 'services' | 'ends'> & {
	services: string[];
	startedAt: number;
	ends: Map<string, number>;
};

// Downtime stories, relative to UTC midnight so the demo never goes stale.
// The big one is a power cut at FEUP: most services recover in ~11 minutes,
// TEUP takes a few hours. The rest are smaller, separate blips.
const STORIES: Story[] = [
	{
		key: 'power',
		daysAgo: 1,
		start: [9, 12],
		services: null,
		ends: { default: [9, 23], neet: [9, 24], teup: [12, 56] }
	},
	{ key: 'tts', daysAgo: 2, start: [14, 20], end: [14, 43], services: ['tts'] },
	{ key: 'sinf', daysAgo: 3, start: [22, 5], end: [22, 38], services: ['sinf'] },
	{ key: 'website', daysAgo: 4, start: [3, 10], end: [4, 25], services: ['website'] },
	{ key: 'neet', daysAgo: 5, start: [11, 40], end: [12, 10], services: ['neet'] },
	{ key: 'aefeup', daysAgo: 6, start: [16, 0], end: [16, 28], services: ['aefeup'] }
];

const ANNOUNCEMENTS: Record<Locale, { title: string; body: string }> = {
	pt: {
		title: 'Corte Geral de Energia na FEUP',
		body: 'Alguns serviços alojados na FEUP podem sentir perturbações durante o corte. Acompanha aqui o estado de cada um.'
	},
	en: {
		title: 'General power outage at FEUP',
		body: 'Some services hosted at FEUP may be affected during the outage. Follow the status of each one here.'
	}
};

function hash(value: string): string {
	return createHash('md5').update(value).digest('hex');
}

function round(value: number, places = 4): number {
	const factor = 10 ** places;
	return Math.round(value * factor) / factor;
}

function at(dayStart: number, daysAgo: number, [hour, minute]: Clock): number {
	return dayStart - daysAgo * DAY_MS + hour * HOUR_MS + minute * MINUTE_MS;
}

function overlapMs(startA: number, endA: number, startB: number, endB: number): number {
	return Math.max(0, Math.min(endA, endB) - Math.max(startA, startB));
}

function profileFor(service: ServiceConfig): DemoProfile {
	return PROFILES[service.id ?? ''] ?? PROFILES[service.monitor] ?? DEFAULT_PROFILE;
}

function responseTime(profile: DemoProfile, location: DemoLocation, t: number): number {
	const wave = Math.sin(t / (37 * MINUTE_MS) + profile.phase + location.phase) * profile.amplitude;
	return Math.max(18, Math.round(profile.base + location.offset + wave));
}

function monthlyHistory(monthAverage: number, now: number): HetrixReport['history'] {
	const current = new Date(now);
	const offsets: Array<number | null> = [null, 99.98, 99.94, 99.97, 100, 99.92];
	const history: NonNullable<HetrixReport['history']> = {};
	for (let index = 0; index < offsets.length; index += 1) {
		const date = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() - index, 1));
		const key = date.toISOString().slice(0, 7);
		const percentage = offsets[index] === null ? monthAverage : (offsets[index] as number);
		history[key] = { uptime: { percentage, percentage_incl_maint: percentage } };
	}
	return history;
}

export interface DemoViewOptions {
	config: AppConfig;
	locale?: Locale;
	now?: number;
	refreshSeconds?: number;
	staleAfterMs?: number;
}

/**
 * Build a complete, realistic demo view using the same transform as live data.
 * Services, groups and copy still come from status.config.json, so the demo
 * looks right even while the config is being edited.
 */
export function buildDemoView({
	config,
	locale = config.locale,
	now = Date.now(),
	refreshSeconds = config.refreshSeconds,
	staleAfterMs = config.staleAfterMs
}: DemoViewOptions): StatusResponse {
	const dayStart = Math.floor(now / DAY_MS) * DAY_MS;
	const waveTime = Math.floor(now / (5 * MINUTE_MS)) * 5 * MINUTE_MS;
	const configured = config.groups.flatMap((group) => group.services);
	const serviceIds = configured.map((service, index) => service.id ?? service.monitor ?? `service-${index}`);

	// Resolve every story to concrete timestamps first.
	const stories: ResolvedStory[] = STORIES.map((story) => {
		const services = story.services ?? serviceIds;
		const startedAt = at(dayStart, story.daysAgo, story.start);
		const ends = new Map<string, number>();
		for (const serviceId of services) {
			const endClock = story.ends ? (story.ends[serviceId] ?? story.ends.default) : story.end;
			if (!endClock) continue;
			ends.set(serviceId, at(dayStart, story.daysAgo, endClock));
		}
		return { ...story, services, startedAt, ends };
	});

	const downtimesByMonitor = new Map<string, HetrixDowntime[] | null>();
	const reports = new Map<string, HetrixReport | null>();
	const monitors: HetrixMonitor[] = [];

	configured.forEach((service, index) => {
		const serviceId = serviceIds[index];
		const profile = profileFor(service);
		const monitorId = /^[a-zA-Z0-9]{32}$/.test(service.monitor) ? service.monitor : hash(`nifeup-demo-monitor:${serviceId}`);

		const downtimes: HetrixDowntime[] = [];
		for (const story of stories) {
			const endedAt = story.ends.get(serviceId);
			if (endedAt === undefined) continue;
			downtimes.push({
				id: hash(`nifeup-demo-downtime:${story.key}:${serviceId}`),
				start: Math.floor(story.startedAt / 1000),
				end: Math.floor(endedAt / 1000),
				maintenance: false
			});
		}
		downtimes.sort((left, right) => left.start - right.start);
		downtimesByMonitor.set(monitorId, downtimes);

		const data: Record<string, HetrixReportDay> = {};
		let totalUptime = 0;
		let totalDowntimeCount = 0;
		let dayCount = 0;
		const responseTotals: Record<string, number> = Object.fromEntries(LOCATIONS.map((location) => [location.id, 0]));

		for (let daysAgo = 29; daysAgo >= 0; daysAgo -= 1) {
			const dayStartMs = dayStart - daysAgo * DAY_MS;
			const dayEndMs = dayStartMs + DAY_MS;
			let downtimeMs = 0;
			let downtimeCount = 0;
			for (const downtime of downtimes) {
				const startMs = downtime.start * 1000;
				const endMs = (downtime.end ?? downtime.start) * 1000;
				const overlap = overlapMs(startMs, endMs, dayStartMs, dayEndMs);
				if (overlap > 0) {
					downtimeMs += overlap;
					downtimeCount += 1;
				}
			}
			const percentage = round(Math.max(0, 100 - (downtimeMs / DAY_MS) * 100), 4);
			totalUptime += percentage;
			totalDowntimeCount += downtimeCount;
			dayCount += 1;

			const responseByLocation: Record<string, number> = {};
			for (const location of LOCATIONS) {
				const value = responseTime(profile, location, dayStartMs + (index + 1) * 7 * MINUTE_MS);
				responseByLocation[location.id] = value;
				responseTotals[location.id] += value;
			}
			data[new Date(dayStartMs).toISOString().slice(0, 10)] = {
				uptime: {
					percentage,
					percentage_incl_maint: percentage,
					downtimes: downtimeCount,
					downtimes_incl_maint: downtimeCount
				},
				response_time: responseByLocation
			};
		}

		const averageUptime = round(totalUptime / dayCount, 4);
		const averageResponse: Record<string, number> = Object.fromEntries(
			LOCATIONS.map((location) => [location.id, round(responseTotals[location.id] / dayCount, 2)])
		);
		reports.set(monitorId, {
			timezone: 'UTC+00:00',
			data,
			summary: {
				uptime: {
					percentage: averageUptime,
					percentage_incl_maint: averageUptime,
					downtimes: totalDowntimeCount,
					downtimes_incl_maint: totalDowntimeCount
				},
				response_time: averageResponse
			},
			history: monthlyHistory(averageUptime, now)
		});

		const powerStory = stories.find((story) => story.key === 'power');
		const lastChange = powerStory?.ends.get(serviceId) ?? now - 12 * DAY_MS;
		const locations: Record<string, HetrixLocation> = {};
		for (const location of LOCATIONS) {
			locations[location.id] = {
				uptime_status: 'up',
				response_time: responseTime(profile, location, waveTime),
				last_check: Math.floor((now - 20_000) / 1000)
			};
		}

		monitors.push({
			id: monitorId,
			name: service.monitor,
			type: 'website',
			target: `https://${serviceId}.example.invalid`,
			category: 'By NIFEUP',
			check_frequency: 1,
			created_at: Math.floor((dayStart - 240 * DAY_MS) / 1000),
			last_check: Math.floor((now - 20_000) / 1000),
			last_status_change: Math.floor(lastChange / 1000),
			uptime_status: 'up',
			monitor_status: 'active',
			uptime: String(averageUptime),
			uptime_incl_maint: String(averageUptime),
			locations
		});
	});

	const announcement = ANNOUNCEMENTS[locale] ?? ANNOUNCEMENTS.pt;
	const statusPage: HetrixStatusPage = {
		id: 'demo',
		name: 'NIFEUP Uptime (demo)',
		type: 'uptime',
		announcement_type: 'info',
		announcement_title: announcement.title,
		announcement_body: announcement.body,
		announcement_affected: []
	};

	return buildView({
		config,
		locale,
		now,
		source: 'demo',
		monitors,
		reports,
		downtimesByMonitor,
		statusPage,
		refreshSeconds,
		staleAfterMs
	});
}
