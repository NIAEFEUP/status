<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import About from '#lib/components/About.svelte';
	import Footer from '#lib/components/Footer.svelte';
	import Header from '#lib/components/Header.svelte';
	import Hero from '#lib/components/Hero.svelte';
	import IncidentPanel from '#lib/components/IncidentPanel.svelte';
	import Incidents from '#lib/components/Incidents.svelte';
	import Notices from '#lib/components/Notices.svelte';
	import Services from '#lib/components/Services.svelte';
	import { relativeUpdated } from '#lib/format';
	import { getStrings } from '#lib/i18n';
	import type { SiteInfo, Status, StatusResponse } from '#lib/types';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const POLL_MS = 30_000;
	const CLOCK_MS = 15_000;
	const fallbackSite: SiteInfo = {
		name: 'NIFEUP',
		locale: 'pt',
		url: 'https://nifeup.com',
		nav: [],
		socials: {}
	};

	const initial = untrack(() => ({ status: data.initialStatus, error: data.initialError }));
	let status = $state<StatusResponse | null>(initial.status);
	let offline = $state(initial.error && !initial.status);
	let failures = initial.error && !initial.status ? 1 : 0;
	let busy = false;
	let offset = $state(0);
	let nowTick = $state(Date.now());
	let selectedId = $state<string | null>(null);
	let hashId = $state<string | null>(null);

	const locale = $derived(status?.locale ?? 'pt');
	const t = $derived(getStrings(locale));
	const localeTag = $derived(t.localeTag);
	const now = $derived(nowTick + offset);
	const site = $derived(status?.site ?? fallbackSite);
	const source = $derived(status?.source ?? null);
	const stale = $derived.by(() => {
		if (!status) return false;
		return status.stale || now - status.generatedAt > status.meta.staleAfterMs;
	});
	const phase = $derived<'loading' | 'ready'>(status || offline ? 'ready' : 'loading');
	const effectiveStatus = $derived.by<Status>(() => {
		if (!status || stale) return 'unknown';
		return status.status;
	});

	const copy = $derived.by<{ headline: string; summary: string }>(() => {
		if (!status) {
			return offline
				? { headline: t.errorHeadline, summary: t.errorSummary }
				: { headline: t.loadingHeadline, summary: t.loadingSummary };
		}
		if (stale) return { headline: t.headline.unknown, summary: t.staleSummary };
		const counts = status.summary;
		if (status.status === 'operational') {
			return { headline: t.headline.operational, summary: t.summary.operational };
		}
		if (status.status === 'outage') {
			return { headline: t.headline.outage, summary: t.summary.outage(counts) };
		}
		if (status.status === 'unknown') {
			return { headline: t.headline.unknown, summary: t.summary.unknown };
		}
		if (counts.degraded > 0) {
			return { headline: t.headline.degraded, summary: t.summary.degraded(counts) };
		}
		return { headline: t.headline.partial, summary: t.summary.partial(counts) };
	});

	const updatedText = $derived.by(() => {
		if (!status) return offline ? t.offline : t.loadingUpdated;
		const relative = relativeUpdated(now, status.generatedAt, t);
		if (stale) return t.staleMeta(relative);
		if (offline) return `${t.offline} · ${relative}`;
		if (status.incidents.some((incident) => incident.ongoing)) return t.ongoingMeta;
		return relative;
	});

	const pageTitle = $derived.by(() => {
		const name = site.name || 'NIFEUP';
		if (!status || (status.status === 'operational' && !stale && !offline)) return `${name} Status`;
		return `${copy.headline} · ${name} Status`;
	});

	const ongoing = $derived(status?.incidents.filter((incident) => incident.ongoing) ?? []);
	const past = $derived(status?.incidents.filter((incident) => !incident.ongoing) ?? []);
	const selectedIncident = $derived(status?.incidents.find((incident) => incident.id === selectedId) ?? null);

	$effect(() => {
		document.documentElement.lang = t.htmlLang;
	});

	$effect(() => {
		if (hashId && status?.incidents.some((incident) => incident.id === hashId)) {
			selectedId = hashId;
		}
	});

	$effect(() => {
		if (selectedId && status && !status.incidents.some((incident) => incident.id === selectedId)) {
			selectedId = null;
		}
	});

	function isStatusResponse(value: unknown): value is StatusResponse {
		if (!value || typeof value !== 'object') return false;
		const candidate = value as Partial<StatusResponse>;
		return (
			typeof candidate.generatedAt === 'number' &&
			typeof candidate.locale === 'string' &&
			typeof candidate.status === 'string' &&
			Array.isArray(candidate.groups) &&
			Array.isArray(candidate.incidents) &&
			typeof candidate.meta === 'object' &&
			candidate.meta !== null &&
			typeof candidate.meta.staleAfterMs === 'number' &&
			typeof candidate.site === 'object' &&
			candidate.site !== null
		);
	}

	async function refresh(): Promise<void> {
		if (busy) return;
		busy = true;
		try {
			const response = await fetch('/api/status', {
				cache: 'no-store',
				headers: { accept: 'application/json' },
				signal: AbortSignal.timeout(15_000)
			});
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const payload: unknown = await response.json();
			if (!isStatusResponse(payload)) throw new Error('Invalid status payload');
			status = payload;
			offline = false;
			failures = 0;
			nowTick = Date.now();
			const served = Date.parse(response.headers.get('date') ?? '');
			if (Number.isFinite(served)) offset = served - Date.now();
		} catch {
			failures += 1;
			if (!status || failures >= 2) offline = true;
		} finally {
			busy = false;
		}
	}

	function readHashId(): string | null {
		if (typeof window === 'undefined') return null;
		const match = window.location.hash.match(/^#incident-(.+)$/);
		if (!match) return null;
		try {
			return decodeURIComponent(match[1]);
		} catch {
			return match[1];
		}
	}

	/** Update the URL without a navigation so an incident can be linked directly. */
	function syncUrl(hash: string | null): void {
		const target = hash ?? `${window.location.pathname}${window.location.search}`;
		void goto(target, { replace: true, shallow: true }).catch(() => {});
	}

	function openIncident(incidentId: string): void {
		if (!status?.incidents.some((incident) => incident.id === incidentId)) return;
		selectedId = incidentId;
		hashId = incidentId;
		syncUrl(`#incident-${encodeURIComponent(incidentId)}`);
	}

	function closePanel(): void {
		selectedId = null;
		hashId = null;
		if (window.location.hash.startsWith('#incident-')) syncUrl(null);
	}

	onMount(() => {
		hashId = readHashId();

		const poll = window.setInterval(() => void refresh(), POLL_MS);
		const clock = window.setInterval(() => {
			nowTick = Date.now();
		}, CLOCK_MS);
		const onVisibility = () => {
			if (document.hidden) return;
			nowTick = Date.now();
			void refresh();
		};
		const onOnline = () => void refresh();
		const onHash = () => {
			hashId = readHashId();
			if (hashId) selectedId = hashId;
			else selectedId = null;
		};

		document.addEventListener('visibilitychange', onVisibility);
		window.addEventListener('online', onOnline);
		window.addEventListener('hashchange', onHash);
		void refresh();

		return () => {
			window.clearInterval(poll);
			window.clearInterval(clock);
			document.removeEventListener('visibilitychange', onVisibility);
			window.removeEventListener('online', onOnline);
			window.removeEventListener('hashchange', onHash);
		};
	});
</script>

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={t.metaDescription} />
</svelte:head>

<div class="relative min-h-dvh" data-phase={phase} data-status={effectiveStatus}>
	<a
		class="fixed top-[-80px] left-4 z-40 rounded-md bg-layer px-4 py-2 text-text focus:top-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
		href="#main">{t.skip}</a
	>

	<Header {site} {t} />

	<main
		id="main"
		tabindex="-1"
		class="mx-auto w-[min(960px,calc(100%-48px))] max-[640px]:w-[calc(100%-32px)] focus:outline-none"
	>
		<Hero
			tone={effectiveStatus}
			{phase}
			headline={copy.headline}
			summary={copy.summary}
			metaText={updatedText}
			{source}
			{t}
		/>

		{#if status}
			<Notices announcement={status.announcement} {ongoing} {localeTag} {t} onopen={openIncident} />

			{#if status.groups.length > 0}
				<Services
					groups={status.groups}
					days={status.meta.historyDays}
					mobileDays={status.meta.mobileDays}
					mobileBuckets={status.meta.mobileBuckets}
					{stale}
					{localeTag}
					{t}
					onopenincident={openIncident}
				/>
			{/if}

			<Incidents incidents={past} days={status.window.days} {now} {localeTag} {t} onopen={openIncident} />
		{/if}

		<About {t} />
	</main>

	<Footer {site} {source} {t} />

	<IncidentPanel incident={selectedIncident} {now} {localeTag} {t} onclose={closePanel} />
</div>

<noscript>
	<p
		class="mx-auto mt-8 mb-12 w-[min(960px,calc(100%-48px))] text-[13px] leading-5 text-muted max-[640px]:w-[calc(100%-32px)]"
	>
		{t.noscript}
		<a class="text-text underline underline-offset-[3px]" href="/api/status">{t.noscriptLink}</a>
	</p>
</noscript>
