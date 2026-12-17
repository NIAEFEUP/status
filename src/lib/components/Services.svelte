<script lang="ts">
	import { untrack } from 'svelte';
	import { bucketPeriodLabel, formatBarUptime, formatMs } from '#lib/format';
	import type { Strings } from '#lib/i18n';
	import type { BarView, CurrentStatus, GroupView, LocationView, ServiceView, Status } from '#lib/types';
	import { statusToneClass } from '#lib/status-classes';
	import StatusDot from './StatusDot.svelte';

	interface Props {
		groups: GroupView[];
		days: number;
		mobileDays: number;
		mobileBuckets: number;
		stale: boolean;
		localeTag: string;
		t: Strings;
		onopenincident: (incidentId: string) => void;
	}

	let { groups, days, mobileDays, mobileBuckets, stale, localeTag, t, onopenincident }: Props = $props();

	const legendOrder = ['unknown', 'outage', 'degraded', 'operational'] as const;

	let expanded = $state<Record<string, boolean>>({});
	let tooltip = $state<TooltipState | null>(null);
	let pinnedKey = $state<string | null>(null);
	const activeKey = $derived(pinnedKey ?? tooltip?.key ?? null);

	interface TooltipState {
		key: string;
		title: string;
		status: Status;
		uptimeText: string;
		ongoing: boolean;
		incidentId: string | null;
		x: number;
		y: number;
		placement: 'top' | 'bottom';
	}

	// A new payload invalidates any open tooltip; expanded rows are kept.
	$effect(() => {
		void groups;
		untrack(() => {
			tooltip = null;
			pinnedKey = null;
		});
	});

	function effectiveStatus(service: ServiceView): CurrentStatus {
		return stale ? 'unknown' : service.status;
	}

	function effectiveLocationStatus(location: LocationView): CurrentStatus {
		return stale ? 'unknown' : location.status;
	}

	function statusTextClass(status: CurrentStatus): string {
		switch (status) {
			case 'operational':
				return 'text-text';
			case 'degraded':
				return 'text-muted';
			case 'outage':
				return 'text-outage';
			case 'maintenance':
				return 'text-maintenance';
			default:
				return 'text-faint';
		}
	}

	function barAria(service: ServiceView, bar: BarView): string {
		const period = bucketPeriodLabel(bar, localeTag);
		const statusLabel = t.status[bar.status];
		const uptime = formatBarUptime(bar.uptime, localeTag);
		return t.barAria(period, statusLabel, uptime);
	}

	function toggle(serviceId: string): void {
		expanded[serviceId] = !expanded[serviceId];
	}

	function isOpen(serviceId: string): boolean {
		return Boolean(expanded[serviceId]);
	}

	function showTooltip(
		element: HTMLButtonElement,
		key: string,
		service: ServiceView,
		bar: BarView,
		index: number
	): void {
		if (typeof window === 'undefined') return;
		const rect = element.getBoundingClientRect();
		const half = Math.min(130, window.innerWidth / 2 - 8);
		// Document coordinates: the tooltip is absolutely positioned inside the
		// page wrapper, so it stays attached to its bar while the page scrolls.
		const x = Math.min(Math.max(rect.left + rect.width / 2, half + 8), window.innerWidth - half - 8) + window.scrollX;
		const placement: TooltipState['placement'] = rect.top < 130 ? 'bottom' : 'top';
		const y = (placement === 'top' ? rect.top - 10 : rect.bottom + 10) + window.scrollY;
		tooltip = {
			key,
			title: bucketPeriodLabel(bar, localeTag),
			status: bar.status,
			uptimeText: formatBarUptime(bar.uptime, localeTag),
			ongoing: index === service.bars.length - 1,
			incidentId: bar.incidentId,
			x,
			y,
			placement
		};
	}

	function rovingFocus(element: HTMLButtonElement): void {
		const strip = element.parentElement;
		if (!strip) return;
		for (const button of strip.querySelectorAll<HTMLButtonElement>('button.bar')) {
			button.tabIndex = button === element ? 0 : -1;
		}
	}

	function handleBarEnter(
		event: PointerEvent,
		element: HTMLButtonElement,
		service: ServiceView,
		bar: BarView,
		index: number,
		key: string
	): void {
		if (event.pointerType !== 'mouse' || pinnedKey) return;
		showTooltip(element, key, service, bar, index);
	}

	function handleStripLeave(event: PointerEvent): void {
		if (event.pointerType !== 'mouse' || pinnedKey) return;
		tooltip = null;
	}

	function handleFocus(
		element: HTMLButtonElement,
		service: ServiceView,
		bar: BarView,
		index: number,
		key: string
	): void {
		rovingFocus(element);
		if (pinnedKey && pinnedKey !== key) pinnedKey = null;
		showTooltip(element, key, service, bar, index);
	}

	function handleBlur(key: string): void {
		if (pinnedKey === key) return;
		if (tooltip?.key === key) tooltip = null;
	}

	function handleBarClick(
		element: HTMLButtonElement,
		service: ServiceView,
		bar: BarView,
		index: number,
		key: string
	): void {
		if (bar.incidentId) {
			tooltip = null;
			pinnedKey = null;
			onopenincident(bar.incidentId);
			return;
		}
		if (pinnedKey === key) {
			pinnedKey = null;
			tooltip = null;
		} else {
			pinnedKey = key;
			showTooltip(element, key, service, bar, index);
		}
	}

	function handleBarKeydown(event: KeyboardEvent, element: HTMLButtonElement): void {
		if (event.key === 'Escape') {
			pinnedKey = null;
			tooltip = null;
			return;
		}
		if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
		const strip = element.parentElement;
		if (!strip) return;
		const bars = [...strip.querySelectorAll<HTMLButtonElement>('button.bar')].filter(
			(button) => button.getClientRects().length > 0
		);
		const index = bars.indexOf(element);
		const target =
			event.key === 'ArrowLeft'
				? bars[index - 1]
				: event.key === 'ArrowRight'
					? bars[index + 1]
					: event.key === 'Home'
						? bars[0]
						: bars.at(-1);
		if (!target) return;
		event.preventDefault();
		for (const button of bars) button.tabIndex = button === target ? 0 : -1;
		pinnedKey = null;
		target.focus();
	}

	function handleWindowPointerDown(event: PointerEvent): void {
		if (!pinnedKey) return;
		const target = event.target instanceof Element ? event.target : null;
		if (target?.closest('.bar')) return;
		pinnedKey = null;
		tooltip = null;
	}

	function hideTooltip(): void {
		pinnedKey = null;
		tooltip = null;
	}

	function handleWindowKeydown(event: KeyboardEvent): void {
		if (event.key === 'Escape' && (tooltip || pinnedKey)) hideTooltip();
	}
</script>

<svelte:window onpointerdown={handleWindowPointerDown} onkeydown={handleWindowKeydown} onresize={hideTooltip} />

<section class="flex flex-col gap-12" aria-label={t.servicesAria}>
	<div class="-mx-[22px] flex flex-col gap-12 max-[640px]:mx-0">
		{#each groups as group (group.id)}
			<section class="flex flex-col" aria-labelledby={`group-${group.id}`}>
				<div
					class="grid h-8 grid-cols-[minmax(0,232px)_minmax(0,1fr)_128px] items-center gap-x-8 rounded-md bg-[image:linear-gradient(90deg,color-mix(in_srgb,var(--color-wine-soft)_36%,var(--color-layer)),var(--color-bg))] px-[22px] text-[13px] leading-5 font-[530] text-faint max-[860px]:grid-cols-[minmax(0,1fr)_auto] max-[860px]:gap-x-4"
				>
					<h2
						id={`group-${group.id}`}
						class="font-mono text-[13px] leading-5 font-bold tracking-[0.04em] text-text uppercase"
					>
						{group.name}
					</h2>
					<span class="flex justify-between text-[13px] leading-5 font-normal text-faint max-[860px]:hidden" aria-hidden="true">
						<span>{t.axisFrom(days)}</span>
						<span>{t.axisNow}</span>
					</span>
					<span class="hidden text-[13px] leading-5 font-normal text-faint max-[860px]:block" aria-hidden="true">
						{#if days <= mobileDays}
							{t.rangeLong(days)}
						{:else}
							<span class="max-[640px]:hidden">{t.rangeLong(days)}</span>
							<span class="hidden max-[640px]:inline">{t.rangeShort(mobileDays)}</span>
						{/if}
					</span>
				</div>

				<ul class="mt-2 flex flex-col">
					{#each group.services as service (service.id)}
						{@const open = isOpen(service.id)}
						{@const display = effectiveStatus(service)}
						{@const locationsId = `locations-${service.id}`}
						<li
							class="grid min-h-16 grid-cols-[minmax(0,232px)_minmax(0,1fr)_128px] items-center gap-x-8 px-[22px] py-3 [&:not(:first-child)]:shadow-[0_-0.5px_0_var(--color-line-muted)] max-[860px]:grid-cols-[minmax(0,1fr)_auto] max-[860px]:gap-x-4 max-[860px]:gap-y-3 max-[860px]:py-4"
							data-service-row={service.id}
						>
							<div class="flex min-w-0 flex-col text-[13px] leading-5 max-[860px]:col-start-1 max-[860px]:row-start-1">
								<div class="flex min-w-0 items-center gap-1.5">
									{#if service.locations.length > 0}
										<button
											type="button"
											class="inline-flex min-w-0 cursor-pointer items-center gap-1.5 rounded-sm p-0 text-left text-[13px] leading-5 font-[530] text-text transition-colors hover:text-[#8c1d26] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus motion-reduce:transition-none"
											aria-expanded={open}
											aria-controls={locationsId}
											aria-label={t.expandAria(service.name, open)}
											onclick={() => toggle(service.id)}
										>
											<span class="truncate">{service.name}</span>
											<svg
												class={`caret size-3 shrink-0 transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180 stroke-text' : 'stroke-faint'}`}
												viewBox="0 0 12 12"
												fill="none"
												stroke-width="1.5"
												stroke-linecap="round"
												stroke-linejoin="round"
												aria-hidden="true"
											>
												<path d="M2.5 4.5 6 8l3.5-3.5" />
											</svg>
										</button>
									{:else}
										<strong class="truncate font-[530] text-text">{service.name}</strong>
									{/if}

									{#if service.url}
										<a
											class="inline-flex shrink-0 rounded-sm text-faint transition-colors hover:text-text focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus motion-reduce:transition-none"
											href={service.url}
											target="_blank"
											rel="noreferrer"
											aria-label={t.openService(service.name)}
											title={t.openService(service.name)}
										>
											<svg
												class="size-3.5"
												viewBox="0 0 16 16"
												fill="none"
												stroke="currentColor"
												stroke-width="1.4"
												stroke-linecap="round"
												stroke-linejoin="round"
												aria-hidden="true"
											>
												<path d="M5 11 11 5M6 5h5v5" />
											</svg>
										</a>
									{/if}
								</div>
								<span class="truncate text-faint">{service.description}</span>
							</div>

							<div
								class="group/strip flex h-7 gap-0.5 max-[860px]:col-span-2 max-[860px]:col-start-1 max-[860px]:row-start-2"
								role="group"
								aria-label={t.stripAria(service.name, days)}
								onpointerleave={handleStripLeave}
							>
								{#each service.bars as bar, index (bar.start)}
									{@const key = `${service.id}:${bar.start}`}
									<button
										type="button"
										class={`h-full min-w-0 flex-1 basis-0 rounded-none border-0 p-0 [transition:background-color_480ms_ease_calc(var(--index,0)*4ms),opacity_140ms_ease] motion-reduce:transition-none ${bar.status === 'unknown' ? 'bg-[rgb(28_22_22_/_0.14)]' : 'bg-[var(--tone)]'} ${bar.incidentId ? 'cursor-pointer' : 'cursor-default'} ${index < service.bars.length - mobileBuckets ? 'max-[640px]:hidden' : ''} ${statusToneClass[bar.status]} group-hover/strip:opacity-20 hover:opacity-100! data-[active=true]:opacity-100! focus-visible:opacity-100! focus-visible:outline-[1.5px] focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-text`}
										style={`--index:${index}`}
										tabindex={index === service.bars.length - 1 ? 0 : -1}
										data-key={key}
										data-status={bar.status}
										data-event={bar.incidentId ?? undefined}
										data-active={activeKey === key ? 'true' : undefined}
										aria-label={barAria(service, bar)}
										onpointerenter={(event) =>
											handleBarEnter(event, event.currentTarget, service, bar, index, key)}
										onfocus={(event) => handleFocus(event.currentTarget, service, bar, index, key)}
										onblur={() => handleBlur(key)}
										onclick={(event) => handleBarClick(event.currentTarget, service, bar, index, key)}
										onkeydown={(event) => handleBarKeydown(event, event.currentTarget)}
									></button>
								{/each}
							</div>

							<div class="flex min-w-0 flex-col items-start max-[860px]:col-start-2 max-[860px]:row-start-1">
								<span
									class="inline-flex items-center gap-2 text-[13px] leading-5 font-[530] whitespace-nowrap {statusTextClass(display)}"
									data-status={display}
								>
									<StatusDot status={display} />
									<span>{t.status[display]}</span>
								</span>
								{#if !stale && service.responseMs !== null}
									<span class="pl-[18px] text-[13px] leading-5 whitespace-nowrap text-faint tabular-nums">
										{formatMs(service.responseMs, localeTag)}
									</span>
								{/if}
							</div>
						</li>

						{#if service.locations.length > 0}
							<li
								id={locationsId}
								class={`grid overflow-hidden transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
								aria-hidden={!open}
								inert={!open}
							>
								<ul
									class="relative min-h-0 overflow-hidden px-[22px] pr-2 before:absolute before:top-0 before:bottom-3 before:left-0 before:w-px before:bg-line-muted before:content-[''] max-[640px]:pr-2"
									aria-label={t.locationsOf(service.name)}
								>
									{#each service.locations as location (location.id)}
										{@const locStatus = effectiveLocationStatus(location)}
										<li
											class="grid min-h-[46px] grid-cols-[minmax(0,232px)_minmax(0,1fr)_128px] items-center gap-x-8 last:mb-3 max-[860px]:grid-cols-[minmax(0,1fr)_auto] max-[860px]:gap-x-4 max-[860px]:py-1.5"
										>
											<span
												class="truncate pl-4 text-[13px] leading-5 text-muted max-[860px]:col-start-1 max-[860px]:row-start-1"
											>
												{location.label}
											</span>
											<span
												class="h-px bg-[linear-gradient(90deg,var(--color-line-muted),transparent)] max-[860px]:hidden"
												aria-hidden="true"
											></span>
											<span
												class="flex min-w-0 flex-col items-start max-[860px]:col-start-2 max-[860px]:row-start-1"
											>
												<span
													class={`inline-flex items-center gap-2 text-[12px] leading-4 font-[530] whitespace-nowrap ${locStatus === 'outage' ? 'text-outage' : 'text-faint'}`}
													data-status={locStatus}
												>
													<StatusDot status={locStatus} />
													<span>{t.status[locStatus]}</span>
												</span>
												{#if !stale && location.responseMs !== null}
													<span class="pl-[18px] text-[11px] leading-[14px] whitespace-nowrap text-faint tabular-nums">
														{formatMs(location.responseMs, localeTag)}
													</span>
												{/if}
											</span>
										</li>
									{/each}
								</ul>
							</li>
						{/if}
					{/each}
				</ul>
			</section>
		{/each}
	</div>

	<ul
		class="flex justify-start gap-5 px-0 text-[13px] leading-5 text-faint max-[640px]:grid max-[640px]:w-fit max-[640px]:grid-cols-2 max-[640px]:gap-x-8 max-[640px]:gap-y-2 max-[640px]:px-[22px]"
		aria-label={t.legendAria}
	>
		{#each legendOrder as status (status)}
			<li class="flex items-center gap-1.5">
				<StatusDot status={status} />
				<span>{t.legend[status]}</span>
			</li>
		{/each}
	</ul>
</section>

{#if tooltip}
	<div
		class={`pointer-events-none absolute z-30 flex w-max max-w-[260px] -translate-x-1/2 animate-pop flex-col gap-1 rounded-md bg-layer px-2.5 py-2 text-xs leading-4 text-muted shadow-[0_8px_16px_rgb(40_18_18_/_0.12),0_3px_6px_rgb(40_18_18_/_0.08),0_0_0_0.5px_rgb(66_34_34_/_0.14)] select-none motion-reduce:animate-none ${tooltip.placement === 'top' ? 'origin-bottom -translate-y-full' : 'origin-top'}`}
		style={`left:${tooltip.x}px; top:${tooltip.y}px;`}
		role="tooltip"
	>
		<strong class="text-[13px] leading-5 font-[530] text-text">{tooltip.title}</strong>
		<span class="flex items-center gap-1.5 text-muted" data-status={tooltip.status}>
			<StatusDot status={tooltip.status} small />
			<span>{tooltip.ongoing ? `${t.status[tooltip.status]} · ${t.tooltipOngoing}` : t.status[tooltip.status]}</span>
		</span>
		{#if tooltip.uptimeText}
			<span class="text-faint">{t.tooltipUptime}: {tooltip.uptimeText}</span>
		{/if}
		<span class="mt-1 border-t border-line pt-1.5 text-[11px] leading-4 text-faint">
			{tooltip.incidentId ? t.tooltipOpenIncident : t.tooltipNoIncident}
		</span>
	</div>
{/if}
