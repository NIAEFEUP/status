<script lang="ts">
	import { hhmm, listFormat } from '#lib/format';
	import { incidentTitleKey, type Strings } from '#lib/i18n';
	import type { AnnouncementType, AnnouncementView, IncidentView } from '#lib/types';

	interface Props {
		announcement: AnnouncementView | null;
		ongoing: IncidentView[];
		localeTag: string;
		t: Strings;
		onopen: (incidentId: string) => void;
	}

	let { announcement, ongoing, localeTag, t, onopen }: Props = $props();

	const kickerTone: Record<AnnouncementType, string> = {
		positive: 'text-operational',
		info: 'text-[#e7b4b4]',
		warning: 'text-maintenance',
		critical: 'text-outage'
	};
</script>

{#if announcement || ongoing.length > 0}
	<section
		class="-mx-[var(--bleed)] -mt-10 mb-[72px] flex flex-col gap-3 max-[640px]:-mt-6 max-[640px]:mb-14"
		aria-label={t.noticesAria}
	>
		{#if announcement}
			<article class="notice-card relative isolate flex flex-col gap-1 overflow-hidden rounded-md px-[var(--text-column)] py-4" data-type={announcement.type}>
				<p class="font-mono text-[13px] leading-5 font-normal tracking-[0.04em] uppercase {kickerTone[announcement.type]}">
					{t.noticeKicker[announcement.type]}
				</p>
				{#if announcement.title}
					<h2 class="font-mono text-[20px] leading-7 font-normal text-text text-balance">{announcement.title}</h2>
				{/if}
				{#if announcement.body}
					<p class="max-w-[680px] whitespace-pre-line text-pretty">{announcement.body}</p>
				{/if}
			</article>
		{/if}

		{#each ongoing as incident (incident.id)}
			{@const titleKey = incidentTitleKey(incident)}
			{@const tone = incident.kind === 'maintenance' ? 'maintenance' : 'outage'}
			{@const names = listFormat(
				incident.affected.map((item) => item.name),
				localeTag
			)}
			<article class="notice-card flex flex-col gap-1 rounded-md px-[var(--text-column)] py-4" data-status={tone}>
				<div class="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[13px] leading-5 font-normal tracking-[0.04em] text-faint uppercase">
					<span class="status-dot" data-status={tone} aria-hidden="true"></span>
					<span class="text-text">{t.ongoingKicker}</span>
					<time datetime={new Date(incident.startedAt).toISOString()}>{t.ongoingSince(hhmm(incident.startedAt))}</time>
				</div>
				<h2 class="font-mono text-[20px] leading-7 font-normal text-text text-balance">{t.incidentTitle[titleKey]}</h2>
				<p class="max-w-[680px] text-pretty">{t.incidentDescription(incident.kind, incident.affected.length)}</p>
				<div class="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2">
					<button
						type="button"
						class="text-[13px] leading-5 font-medium text-muted underline decoration-[var(--line-strong)] underline-offset-[3px] transition-colors hover:text-text"
						onclick={() => onopen(incident.id)}
					>
						{t.viewDetails}
					</button>
					<span class="text-[13px] leading-5 text-faint">{names}</span>
				</div>
			</article>
		{/each}
	</section>
{/if}
