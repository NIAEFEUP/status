<script lang="ts">
	import { dayLong, formatDuration, hhmm, sameUtcDay } from '#lib/format';
	import { incidentTitleKey, type Strings } from '#lib/i18n';
	import { statusToneClass } from '#lib/status-classes';
	import type { IncidentKind, IncidentView } from '#lib/types';
	import StatusDot from './StatusDot.svelte';

	interface Props {
		incident: IncidentView | null;
		now: number;
		localeTag: string;
		t: Strings;
		onclose: () => void;
	}

	let { incident, now, localeTag, t, onclose }: Props = $props();

	interface TimelineEntry {
		kind: 'detected' | 'resolved';
		at: number;
		names: string[];
	}

	let dialogEl: HTMLDialogElement | undefined = $state();

	$effect(() => {
		const current = incident;
		const dialog = dialogEl;
		if (!dialog) return;
		if (current) {
			if (!dialog.open) dialog.showModal();
		} else if (dialog.open) {
			dialog.close();
		}
	});

	$effect(() => {
		document.documentElement.classList.toggle('overflow-hidden', Boolean(incident));
		return () => document.documentElement.classList.remove('overflow-hidden');
	});

	const titleKey = $derived(incident ? incidentTitleKey(incident) : 'outage');
	const tone = $derived<'outage' | 'maintenance'>(
		incident?.kind === 'maintenance' ? 'maintenance' : 'outage'
	);
	const affectedRows = $derived.by(() => {
		if (!incident) return [];
		const longest = Math.max(...incident.affected.map((item) => item.durationMs), 1);
		return [...incident.affected]
			.sort(
				(left, right) =>
					Number(right.ongoing) - Number(left.ongoing) || right.durationMs - left.durationMs
			)
			.map((item) => ({
				...item,
				barWidth: Math.max(2, (item.durationMs / longest) * 100)
			}));
	});
	const showBars = $derived(affectedRows.length > 1);
	const timeLabel = $derived.by(() => {
		if (!incident) return '';
		const end = incident.resolvedAt ?? now;
		const duration = formatDuration(incident.durationMs);
		if (sameUtcDay(incident.startedAt, end)) {
			return `${dayLong(incident.startedAt, localeTag)} · ${hhmm(incident.startedAt)}–${hhmm(end)} UTC · ${duration}`;
		}
		return `${dayLong(incident.startedAt, localeTag)} ${hhmm(incident.startedAt)} – ${dayLong(end, localeTag)} ${hhmm(end)} UTC · ${duration}`;
	});

	const timeline = $derived.by<TimelineEntry[]>(() => {
		const current = incident;
		if (!current) return [];
		const resolvedBySecond = new Map<number, string[]>();
		for (const item of current.affected) {
			if (item.resolvedAt === null) continue;
			const bucket = Math.floor(item.resolvedAt / 1000) * 1000;
			const names = resolvedBySecond.get(bucket) ?? [];
			names.push(item.name);
			resolvedBySecond.set(bucket, names);
		}
		const entries: TimelineEntry[] = [
			{ kind: 'detected', at: current.startedAt, names: current.affected.map((item) => item.name) }
		];
		for (const [bucket, names] of [...resolvedBySecond.entries()].sort((left, right) => left[0] - right[0])) {
			entries.push({ kind: 'resolved', at: bucket, names });
		}
		return entries;
	});

	function entryBody(entry: TimelineEntry, kind: IncidentKind): string {
		return entry.kind === 'detected' ? t.startBody(kind, entry.names.length) : t.endBody(kind, entry.names);
	}

	function handleClose(): void {
		onclose();
	}

	function handleDialogClick(event: MouseEvent): void {
		if (event.target === dialogEl) dialogEl?.close();
	}
</script>

<dialog
	bind:this={dialogEl}
	class="fixed inset-y-2 right-2 left-auto m-0 h-[calc(100dvh-16px)] max-h-none w-[min(520px,calc(100vw-16px))] max-w-none overflow-y-auto overscroll-contain rounded-md border-0 bg-raised bg-[image:linear-gradient(rgb(255_255_255_/_0.55),transparent_280px)] p-0 text-muted shadow-[0_0_0_0.5px_var(--color-line),0_8px_16px_rgb(40_18_18_/_0.09),0_16px_48px_rgb(40_18_18_/_0.16)] backdrop:bg-[rgb(30_16_16_/_0.32)] [&[open]]:animate-slide [&[open]::backdrop]:animate-fade motion-reduce:[&[open]]:animate-none motion-reduce:[&[open]::backdrop]:animate-none"
	aria-labelledby="panel-title"
	onclose={handleClose}
	onclick={handleDialogClick}
>
	{#if incident}
		<div
			class="flex min-h-full flex-col gap-3.5 px-8 pt-5 pb-14 max-[640px]:px-5 max-[640px]:pt-4 max-[640px]:pb-10"
		>
			<div class="mb-3 flex items-center justify-between gap-4">
				<span
					class="flex items-center gap-2 text-[13px] leading-5 font-[530] data-[status=outage]:text-outage data-[status=maintenance]:text-maintenance"
					data-status={tone}
				>
					<StatusDot status={tone} />
					<span>{t.incidentKicker[incident.kind]}</span>
				</span>
				<button
					type="button"
					class="-mr-2 grid size-8 cursor-pointer place-items-center rounded-md text-muted transition-colors hover:bg-[var(--color-hover)] hover:text-text focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus motion-reduce:transition-none"
					aria-label={t.closePanel}
					onclick={() => dialogEl?.close()}
				>
					<svg
						class="size-3.5"
						viewBox="0 0 14 14"
						fill="none"
						stroke="currentColor"
						stroke-width="1.25"
						stroke-linecap="round"
						aria-hidden="true"
					>
						<path d="M2 2l10 10M12 2 2 12" />
					</svg>
				</button>
			</div>

			<h2
				id="panel-title"
				class="text-[26px] leading-8 font-[560] tracking-[-0.018em] text-text text-balance max-[640px]:text-[23px] max-[640px]:leading-[30px]"
			>
				{t.incidentTitle[titleKey]}
			</h2>
			<p class="text-pretty">{t.incidentDescription(incident.kind, incident.affected.length)}</p>
			<p class="text-[13px] leading-5 text-faint tabular-nums">{timeLabel}</p>

			<div class="mt-[18px] flex items-baseline justify-between gap-4 border-t-[0.5px] border-line pt-[26px]">
				<h3 class="text-[13px] leading-5 font-[530] text-text">{t.affectedServices}</h3>
				<span class="text-[12px] leading-5 text-faint tabular-nums">
					{t.affectedCount(affectedRows.length)}
				</span>
			</div>
			{#if affectedRows.length > 0}
				<ul
					class="mt-2 flex flex-col shadow-[0_0.5px_0_var(--color-line-muted)]"
					style={`--tone:var(--color-${tone})`}
				>
					{#each affectedRows as item (item.id)}
						<li
							class={`grid min-h-8 items-center gap-x-3 py-1.5 shadow-[0_-0.5px_0_var(--color-line-muted)] ${showBars ? 'grid-cols-[minmax(0,1fr)_48px_76px] min-[640px]:grid-cols-[minmax(0,1fr)_88px_76px]' : 'grid-cols-[minmax(0,1fr)_auto]'}`}
						>
							<div class="flex min-w-0 flex-col">
								<span class="truncate text-[13px] leading-5 font-[530] text-text" title={item.name}>
									{item.name}
								</span>
								{#if item.ongoing}
									<span
										class="inline-flex items-center gap-1.5 text-[11px] leading-4 font-[530] text-[var(--tone)]"
									>
										<StatusDot status={tone} small />
										<span>{t.affectedOngoing}</span>
									</span>
								{/if}
							</div>
							{#if showBars}
								<span
									class="block h-1 overflow-hidden rounded-full bg-[var(--color-line-muted)]"
									aria-hidden="true"
								>
									<span
										class="block h-full rounded-full bg-[color-mix(in_srgb,var(--tone)_62%,var(--color-bg))]"
										style={`width:${item.barWidth}%`}
									></span>
								</span>
							{/if}
							<span
								class="text-right font-mono text-xs leading-4 whitespace-nowrap text-faint tabular-nums"
							>
								{formatDuration(item.durationMs)}
							</span>
						</li>
					{/each}
				</ul>
			{/if}

			<p class="mt-[18px] border-t-[0.5px] border-line pt-[26px] text-[13px] leading-5 font-[530] text-text">
				{t.timeline}
			</p>
			<ol class="mt-1.5 flex flex-col">
				{#each timeline as entry (entry.kind + entry.at)}
					<li
						class="relative pb-[26px] pl-[26px] before:absolute before:top-4 before:bottom-[-2px] before:left-[3.5px] before:w-px before:bg-line before:content-[''] after:absolute after:top-1.5 after:left-0 after:size-2 after:rounded-full after:bg-operational after:shadow-[0_0_0_3px_var(--color-raised)] after:content-[''] last:pb-0 last:before:hidden data-[kind=detected]:after:rounded-none data-[kind=detected]:after:bg-[var(--tone)] data-[kind=detected]:after:[clip-path:var(--shape)] {entry.kind ===
						'detected'
							? statusToneClass[tone]
							: ''}"
						data-kind={entry.kind}
						data-status={entry.kind === 'detected' ? tone : undefined}
					>
						<div class="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[13px] leading-5">
							<strong class="font-[530] text-text"
								>{entry.kind === 'detected' ? t.detected : t.resolved}</strong
							>
							<time class="text-faint tabular-nums" datetime={new Date(entry.at).toISOString()}>
								{dayLong(entry.at, localeTag)} · {hhmm(entry.at)} UTC
							</time>
						</div>
						<p class="mt-1 text-[13px] leading-5 text-faint text-pretty">
							{entryBody(entry, incident.kind)}
						</p>
					</li>
				{/each}
			</ol>

			<p class="mt-4 border-t border-line pt-4 text-xs leading-4 text-faint">{t.autoNote}</p>
		</div>
	{/if}
</dialog>
