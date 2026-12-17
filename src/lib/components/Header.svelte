<script lang="ts">
	import type { Strings } from '#lib/i18n';
	import type { SiteInfo } from '#lib/types';
	import BrandMark from './BrandMark.svelte';

	let { site, t }: { site: SiteInfo; t: Strings } = $props();
</script>

<header
	class="fixed inset-x-0 top-0 z-20 h-[75px] border-b border-line bg-bg font-mono text-[15px] leading-5 font-normal whitespace-nowrap text-faint uppercase max-[60rem]:h-14 max-[60rem]:border-b-0 max-[60rem]:shadow-[inset_0_-1px_0_var(--color-line)]"
>
	<div class="flex h-full items-center justify-between gap-4 px-5 min-[961px]:px-8">
		<div class="flex items-center gap-3 justify-self-start">
			<a
				href={site.url}
				aria-label={site.name}
				class="inline-flex rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
			>
				<BrandMark
					class="block h-[26px] w-[25px] text-text transition-colors hover:text-[#8c1d26] motion-reduce:transition-none"
				/>
			</a>
			<a
				href="/"
				class="flex items-center gap-2 rounded-sm hover:[&_span:last-child]:text-text focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
			>
				<span class="text-text">{site.name}</span>
				<span class="text-faint/50" aria-hidden="true">/</span>
				<span class="text-faint transition-colors motion-reduce:transition-none">{t.statusWord}</span>
			</a>
		</div>

		{#if site.socials.github}
			<a
				class="grid size-10 place-items-center rounded-full text-text transition-colors hover:bg-[var(--color-hover)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus motion-reduce:transition-none"
				href={site.socials.github}
				target="_blank"
				rel="noreferrer"
				aria-label={t.githubAria}
			>
				<svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
					<path
						d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"
					/>
				</svg>
			</a>
		{/if}
	</div>
</header>
