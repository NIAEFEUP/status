<script lang="ts">
	import type { Strings } from '#lib/i18n';
	import type { SiteInfo } from '#lib/types';
	import BrandMark from './BrandMark.svelte';

	interface Props {
		site: SiteInfo;
		source: 'hetrix' | 'demo' | null;
		t: Strings;
	}

	let { site, source, t }: Props = $props();

	const year = new Date().getFullYear();
	const socialLabels: Record<string, string> = {
		github: 'GitHub',
		instagram: 'Instagram',
		linkedin: 'LinkedIn',
		x: 'X'
	};
	const socials = $derived(
		Object.entries(site.socials).filter(([key, href]) => key in socialLabels && Boolean(href))
	);
</script>

<footer
	class="mx-auto mt-[120px] flex w-[min(960px,calc(100%-48px))] flex-col gap-28 border-t border-line pt-16 pb-8 text-[13px] leading-6 text-faint max-[640px]:mt-20 max-[640px]:w-[calc(100%-32px)] max-[640px]:gap-16 max-[640px]:pt-12"
>
	<div class="flex items-start gap-16 max-[640px]:flex-col max-[640px]:gap-10">
		<div class="flex flex-1 flex-col items-start gap-5">
			<a
				class="flex items-center gap-2 rounded-sm font-mono text-[15px] leading-5 tracking-[0.04em] text-text uppercase focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
				href={site.url}
			>
				<BrandMark class="block h-[26px] w-[25px]" />
				<span>{site.name}</span>
			</a>
			<p class="max-w-[280px]">{t.footerTagline}</p>
			{#if source === 'demo'}
				<p class="text-xs leading-5 text-[#8c1d26]">{t.footerDemoNote}</p>
			{/if}
		</div>

		<div class="flex gap-16 max-[640px]:gap-8">
			<nav
				class="flex min-w-24 flex-col items-start gap-3 whitespace-nowrap"
				aria-labelledby="footer-product"
			>
				<h2 id="footer-product" class="mb-3 text-[13px] leading-6 font-[530] text-text">
					{t.footerProduct}
				</h2>
				{#each site.nav as item (item.href)}
					<a
						class="rounded-sm transition-colors hover:text-text focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus motion-reduce:transition-none"
						href={item.href}>{item.label}</a
					>
				{/each}
			</nav>

			{#if socials.length > 0}
				<nav
					class="flex min-w-24 flex-col items-start gap-3 whitespace-nowrap"
					aria-labelledby="footer-connect"
				>
					<h2 id="footer-connect" class="mb-3 text-[13px] leading-6 font-[530] text-text">
						{t.footerConnect}
					</h2>
					{#each socials as [key, href] (key)}
						<a
							class="rounded-sm transition-colors hover:text-text focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus motion-reduce:transition-none"
							{href}
							target="_blank"
							rel="noreferrer">{socialLabels[key]}</a
						>
					{/each}
				</nav>
			{/if}

			<nav
				class="flex min-w-24 flex-col items-start gap-3 whitespace-nowrap"
				aria-labelledby="footer-status"
			>
				<h2 id="footer-status" class="mb-3 text-[13px] leading-6 font-[530] text-text">
					{t.footerStatus}
				</h2>
				<a
					class="rounded-sm transition-colors hover:text-text focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus motion-reduce:transition-none"
					href="/api/status"
					target="_blank"
					rel="noreferrer">{t.apiLink}</a
				>
				<a
					class="rounded-sm transition-colors hover:text-text focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus motion-reduce:transition-none"
					href="https://hetrixtools.com/"
					target="_blank"
					rel="noreferrer"
				>
					{t.providerLink}
				</a>
			</nav>
		</div>
	</div>

	<div
		class="flex items-center justify-between gap-6 max-[640px]:flex-col max-[640px]:items-start max-[640px]:gap-2"
	>
		<p>© {year} {site.name} · {t.copyright}</p>
		<p>{t.timezoneNote}</p>
	</div>
</footer>
