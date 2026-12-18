<script lang="ts">
	interface Props {
		phase: 'loading' | 'ready';
		headline: string;
		summary: string;
	}

	let { phase, headline, summary }: Props = $props();

	const skeleton =
		'rounded bg-[image:linear-gradient(100deg,var(--color-layer)_25%,var(--color-bg)_45%,var(--color-layer)_65%)] [background-size:240%_100%] text-transparent animate-shimmer motion-reduce:animate-none';
</script>

<section
	class="flex flex-col items-start gap-0.5 pt-36 pb-[72px] max-[640px]:pt-32 max-[640px]:pb-16"
	aria-labelledby="headline"
>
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
