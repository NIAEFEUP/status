<script lang="ts">
	import type { Strings } from '#lib/i18n';
	import type { Status } from '#lib/types';

	interface Props {
		tone: Status;
		phase: 'loading' | 'ready';
		headline: string;
		summary: string;
		metaText: string;
		source: 'hetrix' | 'demo' | null;
		t: Strings;
	}

	let { tone, phase, headline, summary, metaText, source, t }: Props = $props();
</script>

<section class="flex flex-col items-start gap-0.5 pt-36 pb-[72px] max-[640px]:pt-32 max-[640px]:pb-16" aria-labelledby="headline">
	<p
		class="hero-meta relative flex min-h-5 items-center gap-2 pl-[var(--inset)] font-mono text-[13px] leading-5 font-normal tracking-[0.04em] text-faint uppercase tabular-nums"
		data-status={tone}
	>
		<span class="lamp" aria-hidden="true"><i></i><i></i><i></i></span>
		<span id="updated">{metaText}</span>
		{#if phase === 'ready' && source === 'demo'}
			<span
				class="inline-flex h-5 items-center rounded-sm border border-[#7a2a31] bg-[#521015]/50 px-1.5 font-mono text-[10px] leading-none tracking-[0.08em] text-[#f3c7c7]"
				title={t.demoTitle}>{t.demoChip}</span
			>
		{/if}
	</p>

	<div class="ml-[var(--inset)] flex flex-col gap-2.5" aria-live="polite" aria-busy={phase === 'loading'}>
		<h1
			id="headline"
			class="font-mono text-[32px] leading-10 font-normal text-text text-balance max-[640px]:text-[26px] max-[640px]:leading-8"
		>
			{headline}
		</h1>
		<p id="summary" class="max-w-[600px] text-pretty">{summary}</p>
	</div>
</section>
