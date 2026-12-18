<script lang="ts">
	import { dayShort, formatDuration, incidentRangeLabel, listFormat } from '#lib/format';
	import { incidentTitleKey, type Strings } from '#lib/i18n';
	import type { IncidentView } from '#lib/types';
	import StatusDot from './StatusDot.svelte';

	interface Props {
		incidents: IncidentView[];
		days: number;
		now: number;
		localeTag: string;
		t: Strings;
		onopen: (incidentId: string) => void;
	}

	let { incidents, days, now, localeTag, t, onopen }: Props = $props();

	const SHOWN = 5;
	let expanded = $state(false);
	const visible = $derived(expanded ? incidents : incidents.slice(0, SHOWN));
</script>

<section class="pt-[136px] max-[640px]:pt-[104px]" aria-labelledby="incidents-title">
	<div class="mb-6 flex items-baseline justify-between gap-4">
		<h2
			id="incidents-title"
			class="text-[32px] leading-10 font-[560] tracking-[-0.02em] text-text text-balance max-[640px]:text-[26px] max-[640px]:leading-8"
		>
			{t.incidentsTitle}
		</h2>
		<p class="shrink-0 text-[13px] leading-5 font-[530] whitespace-nowrap text-faint">
			{t.incidentsWindow(days)}
		</p>
	</div>

	{#if incidents.length === 0}
		<p
			class="flex items-center gap-2.5 py-4 text-[13px] leading-5 text-muted shadow-[0_-0.5px_0_var(--color-line),0_0.5px_0_var(--color-line)]"
		>
			<span class="size-1.5 rounded-full bg-operational" aria-hidden="true"></span>
			{t.incidentsEmpty(days)}
		</p>
	{:else}
		<div class="flex flex-col">
			{#each visible as incident (incident.id)}
				{@const titleKey = incidentTitleKey(incident)}
				{@const tone = incident.kind === 'maintenance' ? 'maintenance' : 'outage'}
				<article
					class="group relative isolate text-[13px] leading-5 tabular-nums shadow-[0_-0.5px_0_var(--color-line)] after:pointer-events-none after:absolute after:inset-y-0 after:-inset-x-3 after:-z-10 after:rounded-lg after:bg-black/[0.04] after:opacity-0 after:transition-opacity after:duration-150 after:content-[''] group-hover:after:opacity-60 last:shadow-[0_-0.5px_0_var(--color-line),0_0.5px_0_var(--color-line)] motion-reduce:after:transition-none"
					data-incident={incident.id}
				>
					<button
						type="button"
						class="grid w-full cursor-pointer grid-cols-[88px_minmax(0,1fr)_auto] items-baseline gap-x-6 py-4 text-left max-[640px]:grid-cols-[minmax(0,1fr)_auto] max-[640px]:gap-y-1"
						onclick={() => onopen(incident.id)}
					>
						<time
							class="text-faint max-[640px]:col-span-2"
							datetime={new Date(incident.startedAt).toISOString()}
						>
							{dayShort(incident.startedAt, localeTag)}
						</time>
						<span class="flex min-w-0 flex-col">
							<span class="flex items-center gap-2 font-[530] text-text">
								<StatusDot status={tone} />
								<span>{t.incidentTitle[titleKey]}</span>
								<svg
									class="ml-0.5 size-3.5 shrink-0 fill-none stroke-faint stroke-2 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:stroke-text motion-reduce:transition-none"
									viewBox="0 0 16 16"
									stroke-linecap="round"
									stroke-linejoin="round"
									aria-hidden="true"
								>
									<path d="M6 3.5 10.5 8 6 12.5" />
								</svg>
							</span>
							<span class="pl-[18px] text-faint">
								{listFormat(
									incident.affected.map((item) => item.name),
									localeTag
								)} · {incidentRangeLabel(incident.startedAt, incident.resolvedAt, localeTag, now)}
							</span>
						</span>
						<span class="whitespace-nowrap text-faint">{formatDuration(incident.durationMs)}</span>
					</button>
				</article>
			{/each}
		</div>

		{#if incidents.length > SHOWN}
			<button
				type="button"
				class="mt-4 inline-flex h-9 cursor-pointer items-center px-4 text-sm leading-5 font-medium text-text transition-[background-color,transform] duration-150 hover:bg-layer-raised focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus active:scale-[0.985] motion-reduce:transition-none motion-reduce:active:scale-100"
				onclick={() => (expanded = !expanded)}
			>
				{expanded ? t.showLess : t.showMore}
			</button>
		{/if}
	{/if}
</section>
