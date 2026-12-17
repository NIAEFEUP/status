<script lang="ts">
	import type { Strings } from '#lib/i18n';

	let { t }: { t: Strings } = $props();
</script>

<section
	class="mt-[120px] grid grid-cols-[384px_minmax(0,1fr)] gap-y-4 pt-[104px] pb-[120px] max-[860px]:grid-cols-1 max-[860px]:py-24"
	aria-labelledby="about-title"
>
	<div class="contents">
		<p class="col-start-1 row-start-1 pr-8 text-[13px] leading-5 font-[530] text-faint max-[860px]:px-4">
			{t.aboutEyebrow}
		</p>
		<h2
			id="about-title"
			class="col-start-1 row-start-2 self-baseline pr-8 font-mono text-[32px] leading-10 font-normal text-text text-balance max-[860px]:px-4 max-[640px]:text-[26px] max-[640px]:leading-8"
		>
			{t.aboutTitle}
		</h2>
	</div>

	<div
		class="col-start-2 row-start-2 flex flex-col gap-1 self-baseline max-[860px]:col-start-1 max-[860px]:row-start-3 max-[860px]:mt-4"
	>
		{#each t.faq as item (item.q)}
			<details
				class="rounded-md shadow-[0_0_0_0.5px_transparent] transition-[background-color,box-shadow] duration-[140ms] ease-[ease] open:bg-layer open:bg-[image:linear-gradient(rgb(255_255_255_/_0.65),transparent)] open:shadow-[0_0_0_0.5px_var(--color-line-muted)] motion-reduce:transition-none"
			>
				<summary
					class="flex cursor-pointer list-none items-start gap-4 rounded-md p-4 text-[15px] leading-6 font-[530] text-text hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus [[open]_&]:hover:bg-transparent [&::-webkit-details-marker]:hidden"
				>
					<span class="flex-1">{item.q}</span>
					<svg
						class="mt-1 size-4 shrink-0"
						viewBox="0 0 16 16"
						fill="none"
						stroke="var(--color-emphasis)"
						stroke-width="1.5"
						stroke-linejoin="round"
						aria-hidden="true"
					>
						<path d="M2 8h12" />
						<path
							class="origin-center [transform-box:fill-box] transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] [[open]_&]:scale-y-0 motion-reduce:transition-none"
							d="M8 2v12"
						/>
					</svg>
				</summary>
				<p
					class="-mt-1 px-4 pr-10 pb-4 text-pretty [&_a]:text-text [&_a]:underline [&_a]:decoration-line-strong [&_a]:underline-offset-[3px]"
				>
					{@html item.a}
				</p>
			</details>
		{/each}
	</div>
</section>
