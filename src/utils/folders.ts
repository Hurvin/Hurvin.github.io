/**
 * Port of the Motion controller in Fayaz Ahmed's Folder.astro (MIT).
 * See THIRD_PARTY_NOTICES.md. Hover, tilt, focus, flap and spring sequencing
 * come from the original. The full-viewport carousel uses the original stage geometry.
 */
import { animate, hover } from 'motion'
import { FOLDER_PREVIEW_COUNT as previewCount } from '../consts'
import { pauseSmoothScroll } from './smooth-scroll'

export function initializeFolders() {
	const dialog = document.querySelector<HTMLDialogElement>(
		'[data-folder-stage]',
	)
	if (!dialog) return
	const overlay = dialog
	const kind = overlay.dataset.folderStage!
	const media = kind !== 'work'
	const notice = media
		? null
		: document.querySelector<HTMLElement>('[data-work-notice]')
	let noticeTimer: number | undefined
	const unitLabel =
		kind === 'album' ? '张照片' : kind === 'playlist' ? '首歌' : '项'
	const playlistLink = overlay.querySelector<HTMLAnchorElement>(
		'[data-playlist-link]',
	)
	const captionBox = overlay.querySelector<HTMLElement>('.stage-caption')!
	const caption = captionBox.querySelector<HTMLAnchorElement>('[data-caption]')!
	const credit = captionBox.querySelector<HTMLElement>('[data-credit]')!
	const previous = overlay.querySelector<HTMLButtonElement>('[data-prev]')!
	const nextButton = overlay.querySelector<HTMLButtonElement>('[data-next]')!
	const title = overlay.querySelector<HTMLElement>('.fstage-title')!
	const meta = overlay.querySelector<HTMLElement>('.fstage-meta')!
	const status = overlay.querySelector<HTMLElement>('[data-stage-status]')!
	const closeButton = overlay.querySelector<HTMLButtonElement>('.fstage-close')!
	const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
	const instant = { duration: 0 } as const
	const spring = <T extends object>(s: T) => (reduced ? instant : s)

	/* Hover springs: showing off on open, out of the way on close, quick when
     singling out one card (that happens too often to bounce like a toy).
     Stage springs: the flight out to centre stage, steps between cards, the
     flight home, and the flap shutting over the landed cards. */
	const openSpring = { type: 'spring', duration: 0.55, bounce: 0.35 } as const
	const closeSpring = { type: 'spring', duration: 0.3, bounce: 0.1 } as const
	const focusSpring = { type: 'spring', duration: 0.3, bounce: 0.18 } as const
	const flingSpring = { type: 'spring', duration: 0.45, bounce: 0.2 } as const
	const stageSpring = { type: 'spring', duration: 0.55, bounce: 0.18 } as const
	const homeSpring = { type: 'spring', duration: 0.5, bounce: 0.12 } as const
	const shutSpring = { type: 'spring', duration: 0.6, bounce: 0.25 } as const

	const PUSH = 4 // how far neighbours yield on hover, in % of the folder's width
	const SIDE = 0.6 // side-card scale on stage
	const GAP = 0.08 // gap between staged cards, in units of card size

	/* Hashed off the index rather than Math.random, so a card is tilted the same
     way every visit - a photo that lands at a different angle each time reads
     as a glitch, not as character. */
	const tilt = (i: number) => {
		const n = Math.sin((i + 1) * 127.1) * 43758.5453
		return (n - Math.floor(n)) * 12 - 6
	}

	interface Controller {
		slug: string
		folder: HTMLElement
		wrap: HTMLElement
		flap: HTMLElement
		items: HTMLElement[]
		offset: (i: number) => number
		spread: number
		deck: HTMLElement
		trigger: HTMLButtonElement
		closedPct: (i: number) => {
			x: string
			y: string
			rotate: number
			scale: number
			opacity: number
		}
		closedRotate: (i: number) => number
		deactivate: () => void
	}

	const controllers = new Map<string, Controller>()

	let wheel:
		| {
				time: number
				distance: number
				axis: 'x' | 'y'
				action: 'pending' | 'reading' | 'stepped'
		  }
		| undefined

	let stage: {
		slug: string
		c: Controller
		slides: HTMLElement[]
		active: number
		base: { x: number; y: number }[]
		closing: boolean
	} | null = null

	/* ------------------------------------------------------------------ */
	/* Folders: hover fan, single-out, press                               */
	/* ------------------------------------------------------------------ */

	document.querySelectorAll<HTMLElement>('[data-folder]').forEach(folder => {
		const slug = folder.dataset.folder ?? ''
		const flap = folder.querySelector<HTMLElement>('[data-folder-flap]')!
		const trigger = folder.querySelector<HTMLButtonElement>(
			'[data-folder-trigger]',
		)!
		const wrap = trigger.parentElement!
		const deck = folder.querySelector<HTMLElement>('[data-folder-deck]')!
		const items = [
			...folder.querySelectorAll<HTMLElement>('[data-folder-item]'),
		]
		if (!items.length) return
		// Fan at most five prints out of the folder. Keep the first photo
		// on top, then alternate left and right in the original list order.
		const count = media ? Math.min(items.length, previewCount) : items.length
		const previews = items.slice(0, count)
		items.slice(count).forEach(item => item.setAttribute('data-stacked', ''))
		const mid = (count - 1) / 2
		const offset = (i: number) => {
			if (!media) return i - mid
			if (i >= count) return 0
			return Math.ceil(i / 2) * (i % 2 ? -1 : 1) + Math.ceil(mid) - mid
		}

		/* Fanned out, the stack should just about span the folder. Cards are mixed
       widths, so the track is budgeted in folder-% off the widest card, then
       converted per card - translate percentages resolve against the element's
       own width, so an identical offset moves a narrow card further. */
		const gaps = Math.max(count - 1, 1)
		const widthOf = (el: HTMLElement) => Number(el.dataset.w) || 36
		const step = (100 - Math.max(...items.slice(0, count).map(widthOf))) / gaps
		const spread = Math.min(14, step * 0.77)
		const toEl = (i: number, folderPct: number) =>
			`${(folderPct / widthOf(items[i]!)) * 100}%`

		let expanded = false
		let focused: number | null = null

		// Centre card sits on top of the stack, the rest tuck behind it.
		const naturalZ = (i: number) =>
			media ? items.length - i : items.length - Math.round(Math.abs(offset(i)))
		const restack = () =>
			previews.forEach((item, i) => {
				item.style.zIndex = String(
					i === focused ? items.length + 1 : naturalZ(i),
				)
			})

		const closedRotate = (i: number) => offset(i) * (6 / gaps)
		const closedPct = (i: number) => ({
			x: toEl(i, offset(i) * spread),
			y: '0%',
			rotate: closedRotate(i),
			scale: 1,
			opacity: i < count ? 1 : 0,
		})

		const positionOf = (i: number) => {
			if (!expanded || i >= count) return closedPct(i)
			/* The singled-out card straightens up and rises, the way you'd pull one
         print out of a fanned stack to look at it; the rest lean away. */
			const isFocus = i === focused
			const yields = focused !== null && !isFocus
			return {
				x: toEl(
					i,
					offset(i) * step +
						(yields ? Math.sign(offset(i) - offset(focused!)) * PUSH : 0),
				),
				y: isFocus ? '-34%' : '-24%',
				rotate: isFocus ? 0 : offset(i) * (11 / gaps),
				scale: isFocus ? 1.05 : 1,
			}
		}

		const apply = (s: object, stagger = 0) =>
			previews.forEach((item, i) =>
				animate(item, positionOf(i), {
					...s,
					delay: reduced ? 0 : Math.abs(offset(i)) * stagger,
				}),
			)

		restack()
		apply(instant)

		const setOpen = (isOpen: boolean) => {
			expanded = isOpen
			if (!isOpen) focused = null
			restack()
			animate(
				flap,
				{ rotateX: isOpen ? -30 : 0 },
				spring(isOpen ? openSpring : closeSpring),
			)
			apply(spring(isOpen ? openSpring : closeSpring), isOpen ? 0.04 : 0.02)
		}

		controllers.set(slug, {
			slug,
			folder,
			wrap,
			flap,
			items,
			offset,
			spread,
			deck,
			trigger,
			closedPct,
			closedRotate,
			deactivate() {
				expanded = false
				focused = null
			},
		})

		/* Every hover handler stands down while the stage owns the cards - the
       cleanup half too, or leaving the folder mid-stage would fold everything
       back into it. */
		hover(folder, () => {
			if (stage) return
			setOpen(true)
			return () => {
				if (stage) return
				setOpen(false)
			}
		})

		/* Whichever card was singled out last keeps the top of the stack until
       another takes it. Dropping it back on pointer-out would flick it behind
       its neighbours halfway through settling. */
		previews.forEach((item, i) =>
			hover(item, () => {
				if (stage) return
				focused = i
				restack()
				apply(spring(focusSpring))
				return () => {
					if (stage) return
					if (focused === i) focused = null
					apply(spring(focusSpring))
				}
			}),
		)

		// Keyboard users can fan the stack before opening it.
		folder.addEventListener('focusin', () => !stage && setOpen(true))
		folder.addEventListener('focusout', () => !stage && setOpen(false))

		folder.addEventListener('click', () => {
			if (!stage) openStage(slug, true)
		})
	})

	// While modal, the existing wrap sits on the native top layer. Its
	// placeholder keeps the grid and the page scroll position unchanged.
	function placeOrigin() {
		if (!stage) return
		const { c, slides } = stage
		const rect = c.folder.getBoundingClientRect()
		Object.assign(c.wrap.style, {
			left: `${rect.left}px`,
			top: `${rect.top}px`,
			width: `${rect.width}px`,
		})
		const origin = c.wrap.getBoundingClientRect()
		stage.base = slides.map(item => ({
			x: origin.left + item.offsetLeft + item.offsetWidth / 2,
			y: origin.top + item.offsetTop + item.offsetHeight / 2,
		}))
	}

	/* Lay the cards out around the active one: centre card full size and
     straight, neighbours at 60% with their tilt back, everything on one
     vertical centreline. All in px - the stage is viewport-space. */
	function render(opts: object, stagger = 0) {
		if (!stage) return
		const { slides, active, base } = stage
		const current = slides[active]!
		const { label, artist, captionTitle } = current.dataset
		const availableHeight = Math.max(
			96,
			innerHeight - (captionTitle ? 164 : 112),
		)
		const unit = Math.min(
			innerWidth * 0.46,
			innerHeight * 0.52,
			availableHeight,
		)
		const position = `${active + 1} / ${slides.length}`
		status.textContent = [position, captionTitle || label, artist]
			.filter(Boolean)
			.join(' · ')
		const link = current.querySelector<HTMLAnchorElement>('.frame > a[href]')
		// Keep arrow keys working when the focused control loses its target.
		if (
			(document.activeElement === previous && active === 0) ||
			(document.activeElement === nextButton && active === slides.length - 1) ||
			(document.activeElement === caption && (!link || !captionTitle))
		)
			closeButton.focus({ preventScroll: true })
		captionBox.hidden = !captionTitle
		if (captionTitle && link) caption.href = link.href
		else caption.removeAttribute('href')
		caption.textContent = captionTitle ?? ''
		caption.title = captionTitle ?? ''
		credit.textContent = captionTitle
			? [artist, position].filter(Boolean).join(' · ')
			: ''
		previous.disabled = active === 0
		nextButton.disabled = active === slides.length - 1

		/* An article at centre gets a bigger budget than a picture - it's being
       read, not looked at. Same card, just allowed more of the screen. */
		const fit = (i: number) => {
			const item = slides[i]!
			if (media && i === active) {
				const photo = kind === 'album'
				const width =
					innerWidth * (innerWidth <= 600 ? 0.76 : photo ? 0.6 : 0.46)
				const height = Math.min(
					innerHeight * (photo ? 0.72 : 0.58),
					availableHeight,
				)
				return Math.min(width / item.offsetWidth, height / item.offsetHeight)
			}
			if (i === active && item.dataset.kind === 'note')
				return Math.min(
					(innerWidth * 0.6) / item.offsetWidth,
					Math.min(innerHeight * 0.82, availableHeight) / item.offsetHeight,
				)
			const s = unit / Math.max(item.offsetWidth, item.offsetHeight)
			return i === active ? s : s * SIDE
		}

		/* Spacing pitches off the centre card's real visual width, so neighbours
       clear it whether it's a photo at unit size or a full-width article. */
		const halfCentre = (fit(active) * slides[active]!.offsetWidth) / 2
		const reach = halfCentre + unit * GAP + (unit * SIDE) / 2

		// A long playlist needs only the neighbours that can reach the viewport.
		const radius = Math.max(
			previewCount - 1,
			Math.ceil(innerWidth / (2 * unit * (SIDE + GAP))) + 1,
		)

		slides.forEach((item, i) => {
			const d = i - active
			const parked = item.hasAttribute('data-stacked')
			if (Math.abs(d) > radius) {
				if (!parked) item.setAttribute('data-stacked', '')
				return
			}
			if (parked) {
				item.removeAttribute('data-stacked')
				const cover = item.querySelector<HTMLImageElement>(
					'img[data-cover-src]',
				)
				if (cover?.dataset.coverSrc) {
					cover.src = cover.dataset.coverSrc
					delete cover.dataset.coverSrc
				}
			}
			if (media && Math.abs(d) <= 1) {
				const img = item.querySelector('img')
				if (img) img.sizes = '(max-width: 600px) 76vw, 60vw'
			}
			item.toggleAttribute('data-active', d === 0)
			item.querySelector<HTMLElement>('.frame')!.inert = d !== 0

			const x =
				d === 0
					? innerWidth / 2
					: innerWidth / 2 +
						Math.sign(d) * (reach + (Math.abs(d) - 1) * unit * (SIDE + GAP))
			item.style.zIndex = String(30 + slides.length - Math.abs(d))
			animate(
				item,
				{
					x: x - base[i]!.x,
					y: innerHeight / 2 - base[i]!.y,
					scale: fit(i),
					rotate: d === 0 ? 0 : tilt(i),
					opacity: Math.max(0.3, 1 - Math.abs(d) * 0.16),
				},
				parked
					? instant
					: {
							...opts,
							delay: reduced ? 0 : Math.min(3, Math.abs(d)) * stagger,
						},
			)
		})
	}

	const urlFor = (slug: string) => `#${kind}=${encodeURIComponent(slug)}`
	const currentSlug = () =>
		[...controllers.keys()].find(slug => location.hash === urlFor(slug))

	function openStage(slug: string, push: boolean) {
		const c = controllers.get(slug)
		if (!c || stage) return
		// Keep the hover fan active, but intercept clicks, keyboard and saved URLs
		// before moving the cards, locking scroll or creating a history entry.
		if (notice) {
			const text = notice.querySelector('span')!
			text.textContent = notice.dataset.workNotice ?? ''
			notice.toggleAttribute('data-visible', true)
			clearTimeout(noticeTimer)
			noticeTimer = window.setTimeout(() => {
				notice.removeAttribute('data-visible')
				text.textContent = ''
			}, 2600)
			return
		}
		// Start at the front cover. The note and source follow it on the rail.
		const cover = Math.max(
			0,
			c.items.findIndex(item => item.hasAttribute('data-start')),
		)
		const slides = [...c.items.slice(cover), ...c.items.slice(0, cover)]
		wheel = undefined
		stage = { slug, c, slides, active: 0, base: [], closing: false }
		if (push) history.pushState({ folder: slug }, '', urlFor(slug))
		title.textContent = c.folder.dataset.title ?? ''
		meta.textContent = `${slides.length} ${unitLabel}`
		if (playlistLink) {
			const url = c.folder.dataset.shareUrl
			playlistLink.hidden = !url
			if (url) playlistLink.href = url
			else playlistLink.removeAttribute('href')
		}

		pauseSmoothScroll(true)
		const gutter = innerWidth - document.documentElement.clientWidth
		document.documentElement.style.paddingRight = gutter ? `${gutter}px` : ''
		document.documentElement.classList.add('folder-open')
		c.trigger.inert = true
		c.wrap.classList.add('is-stage')
		c.deck.classList.add('is-scaled')
		c.deck.removeAttribute('aria-hidden')
		overlay.append(c.wrap)
		overlay.showModal()
		placeOrigin()
		overlay.classList.add('is-open')
		/* Hand each card from the %-based hover system to the px-based stage at
       exactly its current pose: the computed matrix is that pose, whatever
       hover state the click interrupted. Same visual, new units - so the
       springs launch from where the cards actually are. */
		c.items.slice(0, previewCount).forEach(item => {
			const m = new DOMMatrix(getComputedStyle(item).transform)
			animate(
				item,
				{
					x: m.e,
					y: m.f,
					scale: Math.hypot(m.a, m.b),
					rotate: (Math.atan2(m.b, m.a) * 180) / Math.PI,
				},
				instant,
			)
		})

		// The flap flings right out of the way and vanishes; the cards pour out.
		animate(c.flap, { rotateX: -80, opacity: 0 }, spring(flingSpring))
		render(spring(stageSpring), 0.05)
	}

	async function closeStage() {
		if (!stage || stage.closing) return
		stage.closing = true
		const { c } = stage
		closeButton.focus({ preventScroll: true })
		overlay.classList.remove('is-open')
		c.deck.classList.remove('is-scaled')
		for (const item of c.items) {
			item.removeAttribute('data-active')
			item.querySelector<HTMLElement>('.frame')!.inert = true
		}
		/* The reverse flight: cards fan back into the still-open folder first,
       centre card leading, then the flap swings up into view and shuts over
       them. Sequencing rather than overlapping is the point - the shut only
       reads if the cards are already home. */
		const w = c.wrap.offsetWidth
		await Promise.all(
			c.items.map((item, i) => {
				if (item.hasAttribute('data-stacked')) {
					if (i >= previewCount) return undefined
					// Rebuild the preview stack as a distant song flies home.
					item.removeAttribute('data-stacked')
					animate(item, { ...c.closedPct(i), opacity: 0 }, instant)
				}
				return animate(
					item,
					{
						x: ((c.offset(i) * c.spread) / 100) * w,
						y: 0,
						rotate: c.closedRotate(i),
						scale: 1,
						opacity: c.closedPct(i).opacity,
					},
					{
						...spring(homeSpring),
						delay: reduced ? 0 : Math.abs(c.offset(i)) * 0.03,
					},
				).finished
			}),
		)

		await animate(c.flap, { rotateX: 0, opacity: 1 }, spring(shutSpring))
			.finished

		/* Hand the cards back to the hover system in its own units - same pose.
       Deliberately NOT restacking: the card you were just looking at keeps the
       top of the pile, the way a real folder remembers what you last pulled
       out. Reordering here was a visible z-snap the instant they landed. */
		c.deactivate()
		c.items.forEach((item, i) => {
			item.toggleAttribute('data-stacked', i >= previewCount)
			if (i < previewCount) animate(item, c.closedPct(i), instant)
		})

		c.deck.setAttribute('aria-hidden', 'true')
		const note = c.deck.querySelector<HTMLElement>('.note')
		if (note) note.scrollTop = 0
		c.wrap.classList.remove('is-stage')
		c.wrap.removeAttribute('style')
		c.folder.append(c.wrap)
		c.trigger.inert = false
		overlay.close()
		document.documentElement.classList.remove('folder-open')
		document.documentElement.style.paddingRight = ''
		pauseSmoothScroll(false)
		c.trigger.focus({ preventScroll: true })
		stage = null
		// Forward can be pressed while the return spring is still running.
		const slug = currentSlug()
		if (slug) openStage(slug, false)
	}

	function go(next: number) {
		if (!stage || stage.closing) return
		const clamped = Math.max(0, Math.min(stage.slides.length - 1, next))
		if (clamped === stage.active) return
		if (stage.c.deck.contains(document.activeElement))
			closeButton.focus({ preventScroll: true })
		stage.active = clamped
		render(spring(stageSpring))
	}
	const requestClose = () => {
		if (!stage || stage.closing) return
		if (history.state?.folder) history.back()
		else {
			history.replaceState(
				history.state,
				'',
				location.pathname + location.search,
			)
			void closeStage()
		}
	}
	overlay.addEventListener('cancel', event => {
		event.preventDefault()
		requestClose()
	})
	closeButton.addEventListener('click', requestClose)

	let swiped = false
	overlay.addEventListener('click', event => {
		if (swiped && event.detail) {
			event.preventDefault()
			swiped = false
			return
		}
		if (!stage || stage.closing || !(event.target instanceof Element)) return
		const hit = event.target.closest<HTMLElement>('[data-folder-item]')
		if (hit) {
			const i = stage.slides.indexOf(hit)
			if (i !== stage.active) {
				event.preventDefault()
				go(i)
			}
		} else if (event.target.closest('[data-prev]')) go(stage.active - 1)
		else if (event.target.closest('[data-next]')) go(stage.active + 1)
		else if (event.target === overlay) requestClose()
	})
	overlay.addEventListener('keydown', event => {
		if (!stage || stage.closing) return
		if (event.key === 'ArrowRight') go(stage.active + 1)
		else if (event.key === 'ArrowLeft') go(stage.active - 1)
		else return
		event.preventDefault()
	})
	window.addEventListener('resize', () => {
		if (!stage || stage.closing) return
		placeOrigin()
		render(instant)
	})
	// Let vertical scrolling and pinch zoom stay native. A horizontal drag
	// across a linked cover must not also open the song in a new tab.
	let pointer: PointerEvent | undefined
	overlay.addEventListener('pointerdown', e => {
		swiped = false
		pointer =
			e.isPrimary && e.button === 0 && (media || e.pointerType !== 'mouse')
				? e
				: undefined
	})
	overlay.addEventListener('pointercancel', () => {
		pointer = undefined
	})
	overlay.addEventListener('pointerup', e => {
		if (!pointer || e.pointerId !== pointer.pointerId || !stage) return
		const dx = e.clientX - pointer.clientX
		const dy = e.clientY - pointer.clientY
		pointer = undefined
		if (Math.abs(dx) > Math.max(42, Math.abs(dy) * 1.6)) {
			swiped = true
			go(stage.active + (dx > 0 ? -1 : 1))
		}
	})
	// One step per wheel gesture. Keep the momentum of a long scroll inside
	// the note even if it reaches an edge, or off a newly arrived slide.
	overlay.addEventListener(
		'wheel',
		e => {
			if (!stage || stage.closing || e.ctrlKey || e.metaKey) return
			const axis = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? 'x' : 'y'
			const unit =
				e.deltaMode === WheelEvent.DOM_DELTA_LINE
					? 16
					: e.deltaMode === WheelEvent.DOM_DELTA_PAGE
						? innerHeight
						: 1
			const delta = (axis === 'x' ? e.deltaX : e.deltaY) * unit
			if (!delta) return
			const note =
				axis === 'y' && e.target instanceof Element
					? e.target.closest<HTMLElement>('[data-active] .note')
					: null
			if (
				!wheel ||
				e.timeStamp - wheel.time > 140 ||
				(wheel.distance * delta < 0 && wheel.axis === axis)
			) {
				const reading =
					note &&
					(delta < 0
						? note.scrollTop > 1
						: note.scrollTop + note.clientHeight < note.scrollHeight - 1)
				wheel = {
					time: e.timeStamp,
					distance: 0,
					axis,
					action: reading ? 'reading' : 'pending',
				}
			}
			wheel.time = e.timeStamp
			if (wheel.axis === axis) wheel.distance += delta
			if (wheel.action === 'reading' && note) return
			e.preventDefault()
			if (wheel.action === 'pending' && Math.abs(wheel.distance) >= 32) {
				wheel.action = 'stepped'
				go(stage.active + Math.sign(wheel.distance))
			}
		},
		{ passive: false },
	)
	function syncHistory() {
		const slug = currentSlug()
		if (stage && slug !== stage.slug) void closeStage()
		else if (!stage && slug) openStage(slug, false)
	}
	window.addEventListener('popstate', syncHistory)
	syncHistory()
}
