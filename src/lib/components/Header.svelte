<script lang="ts">
	import type { Strings } from '#lib/i18n';
	import type { SiteInfo } from '#lib/types';
	import BrandMark from './BrandMark.svelte';

	let { site, t }: { site: SiteInfo; t: Strings } = $props();
</script>

<header class="nav">
	<div class="grid h-full grid-cols-[1fr_auto_1fr] items-center px-5 min-[961px]:px-8">
		<div class="flex items-center gap-3 justify-self-start">
			<a href={site.url} aria-label={site.name} class="inline-flex">
				<BrandMark class="block h-[26px] w-[25px] text-text transition-colors hover:text-[#f3c7c7]" />
			</a>
			<a href="/" class="flex items-center gap-2 hover:[&_span:last-child]:text-text">
				<span class="text-text">{site.name}</span>
				<span class="text-faint/50" aria-hidden="true">/</span>
				<span class="text-faint transition-colors">{t.statusWord}</span>
			</a>
		</div>

		<nav class="col-start-2 hidden items-center gap-1 md:flex" aria-label={t.navAria}>
			{#each site.nav as item (item.href)}
				<a class="flex h-8 items-center px-2.5 transition-colors hover:text-text" href={item.href}>{item.label}</a>
			{/each}
		</nav>

		{#if site.socials.github}
			<a
				class="col-start-3 row-start-1 grid size-10 place-items-center justify-self-end rounded-full text-text transition-colors hover:bg-white/[0.06]"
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
