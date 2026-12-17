import type { CurrentStatus } from '#lib/types';

/** Colour plus a shape, so status never rests on colour alone. */
export const statusToneClass: Record<CurrentStatus, string> = {
	operational:
		'[--tone:var(--color-operational)] [--shape:circle(50%)] forced-colors:forced-color-adjust-none',
	degraded:
		'[--tone:color-mix(in_srgb,var(--color-operational)_58%,var(--color-bg))] [--shape:polygon(50%_0,100%_100%,0_100%)] forced-colors:forced-color-adjust-none',
	outage:
		'[--tone:var(--color-outage)] [--shape:polygon(18%_0,50%_32%,82%_0,100%_18%,68%_50%,100%_82%,82%_100%,50%_68%,18%_100%,0_82%,32%_50%,0_18%)] forced-colors:forced-color-adjust-none',
	unknown:
		'[--tone:var(--color-unknown)] [--shape:inset(36%_0_round_1px)] forced-colors:forced-color-adjust-none',
	maintenance:
		'[--tone:var(--color-maintenance)] [--shape:polygon(50%_0,100%_50%,50%_100%,0_50%)] forced-colors:forced-color-adjust-none'
};
