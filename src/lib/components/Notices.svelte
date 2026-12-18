<script lang="ts">
	import { hhmm, listFormat } from '#lib/format';
	import { incidentTitleKey, type Strings } from '#lib/i18n';
	import type { AnnouncementType, AnnouncementView, IncidentView } from '#lib/types';
	import StatusDot from './StatusDot.svelte';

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
		info: 'text-[#8c1d26]',
		warning: 'text-maintenance',
		critical: 'text-outage'
	};

	const noticeBg =
		'bg-layer bg-[image:linear-gradient(90deg,rgb(140_29_38_/_0.08),transparent_64%)]';
</script>

{#if announcement || ongoing.length > 0}
	<section
		class="-mx-[22px] -mt-10 mb-[72px] flex flex-col gap-3 max-[640px]:mx-0 max-[640px]:-mt-6 max-[640px]:mb-14"
		aria-label={t.noticesAria}
	>
		{#if announcement}
			<article
				class="relative isolate flex flex-col gap-1 overflow-hidden rounded-md px-[22px] py-4 {noticeBg} data-[type=warning]:bg-[image:linear-gradient(90deg,rgb(148_106_18_/_0.1),transparent_64%)] data-[type=critical]:bg-[image:linear-gradient(90deg,rgb(148_106_18_/_0.1),transparent_64%)]"
				data-type={announcement.type}
			>
				<p
					class="font-mono text-[13px] leading-5 font-normal tracking-[0.04em] uppercase {kickerTone[
						announcement.type
					]}"
				>
					{t.noticeKicker[announcement.type]}
				</p>
				{#if announcement.title}
					<h2 class="text-[20px] leading-7 font-[560] tracking-[-0.012em] text-text text-balance">
						{announcement.title}
					</h2>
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
			<article
				class="flex flex-col gap-1 rounded-md px-[22px] py-4 {noticeBg} data-[status=outage]:bg-[image:linear-gradient(90deg,rgb(179_48_46_/_0.08),transparent_64%)] data-[status=maintenance]:bg-[image:linear-gradient(90deg,rgb(148_106_18_/_0.08),transparent_64%)]"
				data-status={tone}
			>
				<div
					class="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[13px] leading-5 font-normal tracking-[0.04em] text-faint uppercase"
				>
					<StatusDot status={tone} />
					<span class="text-text">{t.ongoingKicker}</span>
					<time datetime={new Date(incident.startedAt).toISOString()}
						>{t.ongoingSince(hhmm(incident.startedAt))}</time
					>
				</div>
				<h2 class="text-[20px] leading-7 font-[560] tracking-[-0.012em] text-text text-balance">
					{t.incidentTitle[titleKey]}
				</h2>
				<p class="max-w-[680px] text-pretty">
					{t.incidentDescription(incident.kind, incident.affected.length)}
				</p>
				<div class="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2">
					<button
						type="button"
						class="rounded-sm text-[13px] leading-5 font-medium text-muted underline decoration-line-strong underline-offset-[3px] transition-colors hover:text-text focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus motion-reduce:transition-none"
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
