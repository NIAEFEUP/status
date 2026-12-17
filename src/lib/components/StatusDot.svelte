<script lang="ts">
	import { statusToneClass } from '#lib/status-classes';
	import type { CurrentStatus } from '#lib/types';

	interface Props {
		status: CurrentStatus;
		small?: boolean;
		class?: string;
	}

	let { status, small = false, class: className = '' }: Props = $props();
</script>

<span
	class="inline-block flex-none {small ? 'size-2' : 'size-2.5'} bg-[var(--tone)] [clip-path:var(--shape,circle(50%))] {statusToneClass[status]} {className}"
	data-status={status}
	aria-hidden="true"
></span>
