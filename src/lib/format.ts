import type { BarView } from '#lib/types';
import type { Strings } from '#lib/i18n';

const numberFormatterCache = new Map<string, Intl.NumberFormat>();

function numberFormatter(localeTag: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
	const key = `${localeTag}:${JSON.stringify(options)}`;
	let formatter = numberFormatterCache.get(key);
	if (!formatter) {
		formatter = new Intl.NumberFormat(localeTag, options);
		numberFormatterCache.set(key, formatter);
	}
	return formatter;
}

export function relativeUpdated(now: number, generatedAt: number, t: Strings): string {
	const age = Math.max(0, now - generatedAt);
	if (age < 45_000) return t.updatedNow;
	const minutes = Math.floor(age / 60_000);
	if (minutes < 60) return t.updatedMinutesAgo(Math.max(1, minutes));
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return t.updatedHoursAgo(hours);
	return t.updatedDaysAgo(Math.floor(hours / 24));
}

export function formatDuration(ms: number): string {
	const safe = Math.max(0, ms);
	if (safe < 60_000) return `${Math.max(1, Math.round(safe / 1000))} s`;
	const totalMinutes = Math.floor(safe / 60_000);
	if (totalMinutes < 60) return `${totalMinutes} min`;
	const totalHours = Math.floor(totalMinutes / 60);
	const minutes = totalMinutes % 60;
	if (totalHours < 24) return minutes > 0 ? `${totalHours} h ${minutes} min` : `${totalHours} h`;
	const days = Math.floor(totalHours / 24);
	const hours = totalHours % 24;
	return hours > 0 ? `${days} d ${hours} h` : `${days} d`;
}

/** HH:MM in UTC, 24-hour clock, independent of locale quirks. */
export function hhmm(timestamp: number): string {
	const date = new Date(timestamp);
	return `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
}

const MONTHS = {
	pt: {
		short: ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'],
		long: [
			'janeiro',
			'fevereiro',
			'março',
			'abril',
			'maio',
			'junho',
			'julho',
			'agosto',
			'setembro',
			'outubro',
			'novembro',
			'dezembro'
		]
	},
	en: {
		short: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
		long: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
	}
};

/** "16 dez." in Portuguese, "Dec 16" in English (UTC). */
export function dayShort(timestamp: number, localeTag: string): string {
	const date = new Date(timestamp);
	const months = localeTag.startsWith('pt') ? MONTHS.pt : MONTHS.en;
	const month = months.short[date.getUTCMonth()];
	return localeTag.startsWith('pt') ? `${date.getUTCDate()} ${month}` : `${month} ${date.getUTCDate()}`;
}

/** "16 de dezembro de 2026" in Portuguese, "Dec 16, 2026" in English (UTC). */
export function dayLong(timestamp: number, localeTag: string): string {
	const date = new Date(timestamp);
	const pt = localeTag.startsWith('pt');
	const months = pt ? MONTHS.pt : MONTHS.en;
	if (pt) return `${date.getUTCDate()} de ${months.long[date.getUTCMonth()]} de ${date.getUTCFullYear()}`;
	return `${months.short[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
}

const WEEKDAYS = {
	pt: ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.'],
	en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
};

export function weekdayShort(timestamp: number, localeTag: string): string {
	const day = new Date(timestamp).getUTCDay();
	return (localeTag.startsWith('pt') ? WEEKDAYS.pt : WEEKDAYS.en)[day];
}

export function bucketPeriodLabel(bar: Pick<BarView, 'start' | 'end'>, localeTag: string): string {
	const weekday = weekdayShort(bar.start, localeTag);
	const comma = localeTag.startsWith('en') ? ',' : '';
	return `${weekday}${comma} ${dayShort(bar.start, localeTag)}, ${hhmm(bar.start)}–${hhmm(bar.end)} UTC`;
}

export function sameUtcDay(left: number, right: number): boolean {
	const a = new Date(left);
	const b = new Date(right);
	return (
		a.getUTCFullYear() === b.getUTCFullYear() &&
		a.getUTCMonth() === b.getUTCMonth() &&
		a.getUTCDate() === b.getUTCDate()
	);
}

export function incidentRangeLabel(startedAt: number, resolvedAt: number | null, localeTag: string, now: number): string {
	if (resolvedAt === null) {
		return sameUtcDay(startedAt, now)
			? `${dayShort(startedAt, localeTag)}, ${hhmm(startedAt)}–${hhmm(now)} UTC`
			: `${dayShort(startedAt, localeTag)} ${hhmm(startedAt)} – ${dayShort(now, localeTag)} ${hhmm(now)} UTC`;
	}
	if (sameUtcDay(startedAt, resolvedAt)) {
		return `${dayShort(startedAt, localeTag)}, ${hhmm(startedAt)}–${hhmm(resolvedAt)} UTC`;
	}
	return `${dayShort(startedAt, localeTag)} ${hhmm(startedAt)} – ${dayShort(resolvedAt, localeTag)} ${hhmm(resolvedAt)} UTC`;
}

export function formatBarUptime(uptime: number | null, localeTag: string): string {
	if (uptime === null || !Number.isFinite(uptime)) return '';
	const formatted = numberFormatter(localeTag, { maximumFractionDigits: 2 }).format(Math.max(0, Math.min(100, uptime)));
	return `${formatted}%`;
}

export function formatMs(value: number, localeTag: string): string {
	return `${numberFormatter(localeTag, { maximumFractionDigits: 0 }).format(value)} ms`;
}

export function listFormat(items: string[], localeTag: string): string {
	if (items.length === 0) return '';
	try {
		return new Intl.ListFormat(localeTag, { style: 'long', type: 'conjunction' }).format(items);
	} catch {
		return items.join(', ');
	}
}
