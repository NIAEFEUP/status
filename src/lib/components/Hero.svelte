<script lang="ts">
	import type { Strings } from '#lib/i18n';
	import { statusToneClass } from '#lib/status-classes';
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

	const skeleton =
		'rounded bg-[image:linear-gradient(100deg,var(--color-layer)_25%,var(--color-bg)_45%,var(--color-layer)_65%)] [background-size:240%_100%] text-transparent animate-shimmer motion-reduce:animate-none';
</script>

<section
	class="flex flex-col items-start gap-0.5 pt-36 pb-[72px] max-[640px]:pt-32 max-[640px]:pb-16"
	aria-labelledby="headline"
>
	<p
		class="relative flex min-h-5 items-center gap-2 pl-0 font-mono text-[13px] leading-5 font-normal tracking-[0.04em] text-faint uppercase tabular-nums max-[640px]:pl-[22px] {statusToneClass[tone]}"
		data-status={tone}
	>
		<span
			class="absolute top-1/2 left-[-21px] inline-grid size-4 flex-none -translate-y-1/2 place-items-center max-[640px]:left-[1px] after:relative after:size-2.5 after:bg-[var(--tone)] after:transition-colors after:duration-600 after:content-[''] after:[clip-path:var(--shape,circle(50%))] {phase ===
			'loading'
				? 'after:animate-breathe after:[animation-duration:1.4s]'
				: ''}"
			aria-hidden="true"
		>
			<i
				class="absolute top-1/2 left-1/2 size-[8.4853px] -translate-x-1/2 -translate-y-1/2 -rotate-45 border border-[var(--tone)] blur-[14px] transition-[background-color,border-color] duration-600 ease-[ease] motion-reduce:transition-none"
			></i>
			<i
				class="absolute top-1/2 left-1/2 size-[8.4853px] -translate-x-1/2 -translate-y-1/2 -rotate-45 bg-[color-mix(in_srgb,var(--tone)_26%,var(--color-bg))] blur-[8px] transition-[background-color,border-color] duration-600 ease-[ease] motion-reduce:transition-none"
			></i>
			<i
				class="absolute top-1/2 left-1/2 size-[4.2426px] -translate-x-1/2 -translate-y-1/2 -rotate-45 animate-breathe bg-[var(--tone)] blur-[4px] transition-[background-color,border-color] duration-600 ease-[ease] motion-reduce:animate-none motion-reduce:transition-none"
			></i>
		</span>
		<span id="updated" class={phase === 'loading' ? `max-w-[130px] ${skeleton}` : ''}>{metaText}</span>
		{#if phase === 'ready' && source === 'demo'}
			<span
				class="inline-flex h-5 items-center rounded-sm border border-[#dcb9bd] bg-[#f5e3e4] px-1.5 font-mono text-[10px] leading-none tracking-[0.08em] text-[#7d1c25]"
				title={t.demoTitle}>{t.demoChip}</span
			>
		{/if}
	</p>

	<div
		class="ml-0 flex flex-col gap-2.5 max-[640px]:ml-[22px]"
		aria-live="polite"
		aria-busy={phase === 'loading'}
	>
		<h1
			id="headline"
			class="text-[32px] leading-10 font-[560] tracking-[-0.02em] text-text text-balance max-[640px]:text-[26px] max-[640px]:leading-8 {phase ===
			'loading'
				? `max-w-[520px] ${skeleton}`
				: ''}"
		>
			{headline}
		</h1>
		<p
			id="summary"
			class="text-pretty {phase === 'loading' ? `max-w-[460px] ${skeleton}` : 'max-w-[600px]'}"
		>
			{summary}
		</p>
	</div>
</section>
