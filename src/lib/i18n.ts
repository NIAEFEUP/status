import type {
	AnnouncementType,
	CurrentStatus,
	IncidentKind,
	IncidentView,
	Locale,
	StatusSummary
} from '#lib/types';

export type IncidentTitleKey = 'outage' | 'multi' | 'maintenance';

export interface Strings {
	localeTag: string;
	htmlLang: string;
	metaDescription: string;
	skip: string;
	statusWord: string;
	navAria: string;
	githubAria: string;
	opensInNewTab: string;

	loadingHeadline: string;
	loadingSummary: string;
	loadingUpdated: string;
	errorHeadline: string;
	errorSummary: string;
	offline: string;
	ongoingMeta: string;
	updatedNow: string;
	updatedMinutesAgo: (n: number) => string;
	updatedHoursAgo: (n: number) => string;
	updatedDaysAgo: (n: number) => string;
	staleChip: string;
	staleMeta: (relative: string) => string;
	staleSummary: string;
	demoChip: string;
	demoTitle: string;
	footerDemoNote: string;

	status: Record<CurrentStatus, string>;
	headline: {
		operational: string;
		degraded: string;
		outage: string;
		partial: string;
		unknown: string;
	};
	summary: {
		operational: string;
		outage: (c: StatusSummary) => string;
		degraded: (c: StatusSummary) => string;
		partial: (c: StatusSummary) => string;
		unknown: string;
	};

	noticesAria: string;
	noticeKicker: Record<AnnouncementType, string>;
	ongoingKicker: string;
	ongoingSince: (time: string) => string;
	viewDetails: string;

	servicesAria: string;
	legendAria: string;
	legend: Record<'unknown' | 'outage' | 'degraded' | 'operational', string>;
	axisFrom: (days: number) => string;
	axisNow: string;
	rangeLong: (days: number) => string;
	rangeShort: (days: number) => string;
	stripAria: (name: string, days: number) => string;
	expandAria: (name: string, expanded: boolean) => string;
	openService: (name: string) => string;
	barAria: (period: string, status: string, uptime: string) => string;
	tooltipOngoing: string;
	tooltipUptime: string;
	tooltipOpenIncident: string;
	tooltipNoIncident: string;
	locationsOf: (name: string) => string;

	incidentsTitle: string;
	incidentsWindow: (days: number) => string;
	incidentsEmpty: (days: number) => string;
	showMore: string;
	showLess: string;
	incidentTitle: Record<IncidentTitleKey, string>;
	incidentKicker: Record<IncidentKind, string>;
	incidentDescription: (kind: IncidentKind, count: number) => string;
	affectedServices: string;
	timeline: string;
	detected: string;
	resolved: string;
	startBody: (kind: IncidentKind, count: number) => string;
	endBody: (kind: IncidentKind, names: string[]) => string;
	autoNote: string;
	closePanel: string;

	aboutEyebrow: string;
	aboutTitle: string;
	faq: Array<{ q: string; a: string }>;

	footerTagline: string;
	footerProduct: string;
	footerConnect: string;
	footerStatus: string;
	apiLink: string;
	providerLink: string;
	timezoneNote: string;
	copyright: string;
	noscript: string;
	noscriptLink: string;
}

const pt: Strings = {
	localeTag: 'pt-PT',
	htmlLang: 'pt',
	metaDescription: 'Estado em direto dos serviços da NIFEUP e histórico de incidentes.',
	skip: 'Saltar para o conteúdo',
	statusWord: 'Status',
	navAria: 'NIFEUP',
	githubAria: 'NIFEUP no GitHub',
	opensInNewTab: 'abre num novo separador',

	loadingHeadline: 'A carregar o estado…',
	loadingSummary: 'A obter os dados mais recentes da monitorização.',
	loadingUpdated: 'A carregar…',
	errorHeadline: 'Não foi possível carregar o estado',
	errorSummary: 'Não foi possível contactar o servidor. Vamos tentar novamente dentro de momentos.',
	offline: 'Sem ligação',
	ongoingMeta: 'Incidente em curso',
	updatedNow: 'Atualizado agora',
	updatedMinutesAgo: (n) => `Atualizado há ${n} min`,
	updatedHoursAgo: (n) => `Atualizado há ${n} h`,
	updatedDaysAgo: (n) => `Atualizado há ${n} ${n === 1 ? 'dia' : 'dias'}`,
	staleChip: 'Dados desatualizados',
	staleMeta: (relative) => `Dados desatualizados · ${relative}`,
	staleSummary: 'A última atualização já tem alguns minutos. Os estados atuais podem não estar corretos.',
	demoChip: 'Dados demo',
	demoTitle: 'A mostrar dados de exemplo. Liga a API da HetrixTools para ver o estado real.',
	footerDemoNote: 'Estás a ver dados de demonstração.',

	status: {
		operational: 'Operacional',
		degraded: 'Degradado',
		outage: 'Interrupção',
		unknown: 'Sem dados',
		maintenance: 'Manutenção'
	},
	headline: {
		operational: 'Todos os sistemas operacionais',
		degraded: 'Alguns serviços com perturbações',
		outage: 'Interrupção em curso',
		partial: 'Estado parcialmente disponível',
		unknown: 'Estado indisponível'
	},
	summary: {
		operational: 'Os serviços da NIFEUP estão a funcionar normalmente.',
		outage: (c) => {
			const down = `${c.outage} ${c.outage === 1 ? 'serviço' : 'serviços'} em baixo`;
			const degraded =
				c.degraded > 0 ? ` e ${c.degraded} ${c.degraded === 1 ? 'serviço degradado' : 'serviços degradados'}` : '';
			return `Temos ${down}${degraded}. Estamos a acompanhar a situação.`;
		},
		degraded: (c) => {
			const parts: string[] = [];
			if (c.degraded > 0) parts.push(`${c.degraded} ${c.degraded === 1 ? 'serviço' : 'serviços'} com perturbações`);
			if (c.unknown > 0) parts.push(`${c.unknown} sem dados`);
			return `Temos ${parts.join(' e ')}. Estamos a acompanhar a situação.`;
		},
		partial: (c) =>
			c.degraded > 0
				? `Temos ${c.degraded} ${c.degraded === 1 ? 'serviço' : 'serviços'} com perturbações e ${c.unknown} sem dados.`
				: `Não há dados para ${c.unknown} ${c.unknown === 1 ? 'serviço' : 'serviços'} neste momento.`,
		unknown: 'Ainda não há dados suficientes para determinar o estado dos serviços.'
	},

	noticesAria: 'Avisos e incidentes em curso',
	noticeKicker: {
		positive: 'Novidade',
		info: 'Aviso',
		warning: 'Atenção',
		critical: 'Crítico'
	},
	ongoingKicker: 'Em curso',
	ongoingSince: (time) => `desde ${time} UTC`,
	viewDetails: 'Ver detalhes',

	servicesAria: 'Serviços',
	legendAria: 'Legenda',
	legend: {
		unknown: 'Sem dados',
		outage: 'Interrupção',
		degraded: 'Degradado',
		operational: 'Operacional'
	},
	axisFrom: (days) => `Há ${days} dias`,
	axisNow: 'Agora',
	rangeLong: (days) => `Últimos ${days} dias`,
	rangeShort: (days) => `Últimos ${days} dias`,
	stripAria: (name, days) => `${name}, estado nos últimos ${days} dias`,
	expandAria: (name, expanded) => `${expanded ? 'Esconder' : 'Mostrar'} localizações de ${name}`,
	openService: (name) => `Abrir ${name} num novo separador`,
	barAria: (period, status, uptime) => `${period}: ${status}${uptime ? `, ${uptime} de uptime` : ''}`,
	tooltipOngoing: 'em curso',
	tooltipUptime: 'Uptime no período',
	tooltipOpenIncident: 'Clica para ver o incidente',
	tooltipNoIncident: 'Sem incidentes neste período',
	locationsOf: (name) => `Localizações que monitorizam ${name}`,

	incidentsTitle: 'Incidentes passados',
	incidentsWindow: (days) => `Últimos ${days} dias`,
	incidentsEmpty: (days) => `Sem incidentes nos últimos ${days} dias.`,
	showMore: 'Mostrar mais',
	showLess: 'Mostrar menos',
	incidentTitle: {
		outage: 'Interrupção do serviço',
		multi: 'Interrupção de vários serviços',
		maintenance: 'Manutenção programada'
	},
	incidentKicker: {
		outage: 'Interrupção',
		maintenance: 'Manutenção'
	},
	incidentDescription: (kind, count) => {
		if (kind === 'maintenance') {
			return count === 1
				? 'Estava prevista uma janela de manutenção para este serviço.'
				: `Estava prevista uma janela de manutenção para ${count} serviços.`;
		}
		return count === 1
			? 'A HetrixTools registou uma interrupção neste serviço.'
			: `A HetrixTools registou interrupções em ${count} serviços que começaram no mesmo momento.`;
	},
	affectedServices: 'Serviços afetados',
	timeline: 'Cronologia',
	detected: 'Deteção',
	resolved: 'Resolvido',
	startBody: (kind, count) => {
		if (kind === 'maintenance') {
			return count === 1 ? 'Começou a janela de manutenção.' : `Começou a janela de manutenção para ${count} serviços.`;
		}
		return count === 1 ? 'Foi detetada uma interrupção.' : `Foram detetadas interrupções em ${count} serviços.`;
	},
	endBody: (kind, names) => {
		const list = names.join(', ');
		if (kind === 'maintenance') {
			return names.length === 1
				? `Janela de manutenção concluída: ${list}.`
				: `Janela de manutenção concluída para ${list}.`;
		}
		return names.length === 1
			? `Serviço novamente operacional: ${list}.`
			: `Serviços novamente operacionais: ${list}.`;
	},
	autoNote: 'Estes dados são registados automaticamente pela HetrixTools e não incluem notas da equipa.',
	closePanel: 'Fechar painel',

	aboutEyebrow: 'Sobre esta página',
	aboutTitle: 'Como medimos',
	faq: [
		{
			q: 'O que é monitorizado?',
			a: 'Os websites e serviços listados nesta página, a partir de várias localizações geográficas. A frequência de verificação é definida por serviço na HetrixTools.'
		},
		{
			q: 'O que significam as cores?',
			a: 'Operacional (círculo verde) significa que o serviço está disponível em todas as localizações. Degradado (triângulo verde-claro) indica uma perturbação parcial no período. Interrupção (X vermelho) indica que o serviço esteve em baixo. Sem dados (traço cinzento) significa que ainda não há registos para o período.'
		},
		{
			q: 'Como são calculados os tempos de resposta?',
			a: 'Cada valor é a média dos tempos de resposta das localizações que monitorizam o serviço. Serviços do tipo heartbeat não têm tempo de resposta.'
		},
		{
			q: 'O que conta como incidente?',
			a: 'Cada período de indisponibilidade registado pela HetrixTools aparece em «Incidentes passados». Interrupções que começam no mesmo momento em vários serviços são agrupadas num único incidente, com a duração própria de cada serviço. Janelas de manutenção são identificadas à parte e não contam para a uptime.'
		},
		{
			q: 'Posso consultar o estado programaticamente?',
			a: 'Sim. O estado atual e o histórico recente estão disponíveis em <a href="/api/status">/api/status</a>, em JSON, e a saúde do servidor em <a href="/api/health">/api/health</a>.'
		},
		{
			q: 'Quem faz esta página?',
			a: 'Esta página é desenvolvida pela NIFEUP. A monitorização e o histórico são fornecidos pela HetrixTools através da API v3.'
		}
	],

	footerTagline: 'Estado dos serviços da NIFEUP, atualizado automaticamente.',
	footerProduct: 'NIFEUP',
	footerConnect: 'Conectar',
	footerStatus: 'Estado',
	apiLink: 'API de estado',
	providerLink: 'HetrixTools',
	timezoneNote: 'Horas em UTC',
	copyright: 'Núcleo de Estudantes de Engenharia Informática da FEUP',
	noscript: 'O estado em direto precisa de JavaScript. Consulta a API de estado.',
	noscriptLink: 'API de estado'
};

const en: Strings = {
	localeTag: 'en-US',
	htmlLang: 'en',
	metaDescription: 'Live status and incident history for NIFEUP services.',
	skip: 'Skip to content',
	statusWord: 'Status',
	navAria: 'NIFEUP',
	githubAria: 'NIFEUP on GitHub',
	opensInNewTab: 'opens in a new tab',

	loadingHeadline: 'Loading status…',
	loadingSummary: 'Fetching the latest monitoring data.',
	loadingUpdated: 'Loading…',
	errorHeadline: 'Could not load status',
	errorSummary: 'We could not reach the server. We will try again shortly.',
	offline: 'Offline',
	ongoingMeta: 'Ongoing incident',
	updatedNow: 'Updated just now',
	updatedMinutesAgo: (n) => `Updated ${n} min ago`,
	updatedHoursAgo: (n) => `Updated ${n} hr ago`,
	updatedDaysAgo: (n) => `Updated ${n} ${n === 1 ? 'day' : 'days'} ago`,
	staleChip: 'Stale data',
	staleMeta: (relative) => `Stale data · ${relative}`,
	staleSummary: 'The last update is a few minutes old. Current statuses may be out of date.',
	demoChip: 'Demo data',
	demoTitle: 'Showing sample data. Connect the HetrixTools API to see real status.',
	footerDemoNote: 'You are viewing demo data.',

	status: {
		operational: 'Operational',
		degraded: 'Degraded',
		outage: 'Outage',
		unknown: 'No data',
		maintenance: 'Maintenance'
	},
	headline: {
		operational: 'All systems operational',
		degraded: 'Some services are experiencing issues',
		outage: 'Ongoing outage',
		partial: 'Status partially available',
		unknown: 'Status unavailable'
	},
	summary: {
		operational: 'NIFEUP services are running normally.',
		outage: (c) => {
			const down = c.outage === 1 ? '1 service is down' : `${c.outage} services are down`;
			const degraded =
				c.degraded > 0 ? (c.degraded === 1 ? ' and 1 is degraded' : ` and ${c.degraded} are degraded`) : '';
			return `${down[0].toUpperCase()}${down.slice(1)}${degraded}. We are monitoring the situation.`;
		},
		degraded: (c) => {
			const parts: string[] = [];
			if (c.degraded > 0) {
				parts.push(c.degraded === 1 ? '1 service is experiencing issues' : `${c.degraded} services are experiencing issues`);
			}
			if (c.unknown > 0) parts.push(c.unknown === 1 ? '1 service has no data' : `${c.unknown} services have no data`);
			return `${parts.join(' and ')}. We are monitoring the situation.`.replace(/^./, (letter) => letter.toUpperCase());
		},
		partial: (c) => {
			if (c.degraded > 0) {
				const degraded = c.degraded === 1 ? '1 service is experiencing issues' : `${c.degraded} services are experiencing issues`;
				const unknown = c.unknown === 1 ? '1 has no data' : `${c.unknown} have no data`;
				return `${degraded} and ${unknown}.`.replace(/^./, (letter) => letter.toUpperCase());
			}
			return c.unknown === 1 ? '1 service has no data right now.' : `${c.unknown} services have no data right now.`;
		},
		unknown: 'There is not enough data yet to determine the status of these services.'
	},

	noticesAria: 'Notices and ongoing incidents',
	noticeKicker: {
		positive: 'News',
		info: 'Notice',
		warning: 'Warning',
		critical: 'Critical'
	},
	ongoingKicker: 'Ongoing',
	ongoingSince: (time) => `since ${time} UTC`,
	viewDetails: 'View details',

	servicesAria: 'Services',
	legendAria: 'Legend',
	legend: {
		unknown: 'No data',
		outage: 'Outage',
		degraded: 'Degraded',
		operational: 'Operational'
	},
	axisFrom: (days) => `${days} days ago`,
	axisNow: 'Now',
	rangeLong: (days) => `Last ${days} days`,
	rangeShort: (days) => `Last ${days} days`,
	stripAria: (name, days) => `${name}, status over the last ${days} days`,
	expandAria: (name, expanded) => `${expanded ? 'Hide' : 'Show'} locations for ${name}`,
	openService: (name) => `Open ${name} in a new tab`,
	barAria: (period, status, uptime) => `${period}: ${status}${uptime ? `, ${uptime} uptime` : ''}`,
	tooltipOngoing: 'in progress',
	tooltipUptime: 'Uptime in period',
	tooltipOpenIncident: 'Click to view incident',
	tooltipNoIncident: 'No incidents in this period',
	locationsOf: (name) => `Locations monitoring ${name}`,

	incidentsTitle: 'Past incidents',
	incidentsWindow: (days) => `Last ${days} days`,
	incidentsEmpty: (days) => `No incidents in the last ${days} days.`,
	showMore: 'Show more',
	showLess: 'Show less',
	incidentTitle: {
		outage: 'Service outage',
		multi: 'Multiple services affected',
		maintenance: 'Scheduled maintenance'
	},
	incidentKicker: {
		outage: 'Outage',
		maintenance: 'Maintenance'
	},
	incidentDescription: (kind, count) => {
		if (kind === 'maintenance') {
			return count === 1
				? 'A maintenance window was scheduled for this service.'
				: `A maintenance window was scheduled for ${count} services.`;
		}
		return count === 1
			? 'HetrixTools recorded an outage for this service.'
			: `HetrixTools recorded outages for ${count} services that began at the same time.`;
	},
	affectedServices: 'Affected services',
	timeline: 'Timeline',
	detected: 'Detected',
	resolved: 'Resolved',
	startBody: (kind, count) => {
		if (kind === 'maintenance') {
			return count === 1 ? 'The maintenance window started.' : `The maintenance window started for ${count} services.`;
		}
		return count === 1 ? 'An outage was detected.' : `Outages were detected across ${count} services.`;
	},
	endBody: (kind, names) => {
		const list = names.join(', ');
		if (kind === 'maintenance') return `Maintenance finished: ${list}.`;
		return `Back online: ${list}.`;
	},
	autoNote: 'This history is recorded automatically by HetrixTools and does not include team notes.',
	closePanel: 'Close panel',

	aboutEyebrow: 'About this page',
	aboutTitle: 'How we measure',
	faq: [
		{
			q: 'What is monitored?',
			a: 'The websites and services listed on this page, from several geographic locations. The check frequency is configured per service in HetrixTools.'
		},
		{
			q: 'What do the colours mean?',
			a: 'Operational (green circle) means the service is available from every location. Degraded (light green triangle) marks partial trouble in the period. Outage (red X) means the service was down. No data (grey dash) means there are no records for the period yet.'
		},
		{
			q: 'How are response times calculated?',
			a: 'Each value is the average response time across the locations monitoring the service. Heartbeat monitors have no response time.'
		},
		{
			q: 'What counts as an incident?',
			a: 'Every downtime recorded by HetrixTools appears under “Past incidents”. Outages that begin at the same time across several services are grouped into one incident, keeping each service’s own duration. Maintenance windows are labelled separately and do not count towards uptime.'
		},
		{
			q: 'Can I read the status programmatically?',
			a: 'Yes. The current status and recent history are available at <a href="/api/status">/api/status</a> as JSON, and server health at <a href="/api/health">/api/health</a>.'
		},
		{
			q: 'Who builds this page?',
			a: 'This page is built by NIFEUP. Monitoring and history are provided by HetrixTools through its v3 API.'
		}
	],

	footerTagline: 'Live status for NIFEUP services, updated automatically.',
	footerProduct: 'NIFEUP',
	footerConnect: 'Connect',
	footerStatus: 'Status',
	apiLink: 'Status API',
	providerLink: 'HetrixTools',
	timezoneNote: 'Times are shown in UTC',
	copyright: 'Nucleus of Informatics Engineering Students of FEUP',
	noscript: 'Live updates need JavaScript. Read the status API instead.',
	noscriptLink: 'Status API'
};

export const STRINGS: Record<Locale, Strings> = { pt, en };

export function getStrings(locale: Locale | string | undefined | null): Strings {
	return locale === 'en' ? STRINGS.en : STRINGS.pt;
}

export function incidentTitleKey(incident: Pick<IncidentView, 'kind' | 'affected'>): IncidentTitleKey {
	if (incident.kind === 'maintenance') return 'maintenance';
	return incident.affected.length > 1 ? 'multi' : 'outage';
}
