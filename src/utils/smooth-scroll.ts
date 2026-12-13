import type Lenis from 'lenis'

let smoothScroll: Lenis | undefined
let paused = false

/** Stop residual wheel inertia while a modal owns the viewport. */
export function pauseSmoothScroll(value: boolean) {
	paused = value
	if (paused) smoothScroll?.stop()
	else smoothScroll?.start()
}

export async function initializeSmoothScroll(enabled: boolean) {
	const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
	if (!enabled || reducedMotion) {
		smoothScroll?.destroy()
		smoothScroll = undefined
		return
	}

	if (smoothScroll) return
	const { default: Lenis } = await import('lenis')
	smoothScroll = new Lenis({ autoRaf: true })
	if (paused) smoothScroll.stop()
}
