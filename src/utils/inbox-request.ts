import { ASK_ORIGIN, ASK_RELAY, visitorRoutes } from '../../box/config.mjs'

export const local = ['localhost', '127.0.0.1'].includes(location.hostname)
export const direct = location.origin === ASK_ORIGIN
const routes = local ? ['http://127.0.0.1:4323/api'] : visitorRoutes
export const available = routes.length > 0

let preferred = ''
let lastSuccess = 0
let warmup: { time: number; ready: Promise<string> } | undefined

// A blocked or slow HEAD is not evidence that POST will fail. Probe only the
// two custom domains. Never race requests containing a message or receipt.
async function probe(origin: string) {
	const controller = new AbortController()
	const timer = window.setTimeout(() => controller.abort(), 3500)
	try {
		const response = await fetch(`${origin}/ask`, {
			method: 'HEAD',
			signal: controller.signal,
			credentials: 'omit',
			cache: 'no-store',
			redirect: 'error',
			referrerPolicy: 'no-referrer',
		})
		return response.status === 204 ? origin : ''
	} catch {
		return ''
	} finally {
		clearTimeout(timer)
	}
}

export function prepareInbox() {
	if (local || direct || !available) return
	if (warmup && Date.now() - warmup.time < 15000) return
	const targets = routes.slice(0, 2)
	const ready = new Promise<string>(resolve => {
		let remaining = targets.length
		for (const origin of targets)
			void probe(origin).then(result => {
				if (result || --remaining === 0) resolve(result)
			})
	})
	warmup = { time: Date.now(), ready }
}

async function candidates() {
	if (local || direct || !available) return routes
	prepareInbox()
	const first =
		preferred && Date.now() - lastSuccess < 30000
			? preferred
			: await Promise.race([
					warmup!.ready,
					new Promise<string>(resolve => window.setTimeout(resolve, 450, '')),
				])
	return first ? [first, ...routes.filter(url => url !== first)] : routes
}

interface Options {
	signal: AbortSignal
	retry?: () => void
	bytes?: number
}

// Some embedded browsers fail on fetch + multipart even with no files.
// Keep this transport independent and avoid preflighting receipt queries.
function textRequest(
	url: string,
	body: FormData | { code: string },
	signal: AbortSignal,
) {
	const payload =
		body instanceof FormData
			? {
					requestId: body.get('requestId'),
					name: body.get('name'),
					message: body.get('message'),
				}
			: body
	return new Promise<Response>((resolve, reject) => {
		const xhr = new XMLHttpRequest()
		xhr.open('POST', url)
		xhr.setRequestHeader('Content-Type', 'text/plain;charset=UTF-8')
		const abort = () => xhr.abort()
		xhr.onload = () => {
			if (
				xhr.status < 200 ||
				xhr.status === 204 ||
				(xhr.responseURL && xhr.responseURL !== url)
			) {
				reject(new Error('未收到提问箱响应'))
				return
			}
			resolve(new Response(xhr.responseText, { status: xhr.status }))
		}
		xhr.onerror = xhr.onabort = () => reject(new Error('连接已中断'))
		xhr.onloadend = () => signal.removeEventListener('abort', abort)
		signal.addEventListener('abort', abort, { once: true })
		xhr.send(JSON.stringify(payload))
	})
}

export async function inboxRequest(
	body: FormData | { code: string; index?: number },
	{ signal, retry, bytes = 0 }: Options,
) {
	const writing = body instanceof FormData
	const download = !writing && body.index !== undefined
	const origins = await candidates()
	const seconds = download
		? 35
		: bytes
			? Math.min(120, 15 + Math.ceil(bytes / 150000))
			: 8
	let serviceError
	for (const [index, origin] of origins.entries()) {
		if (signal.aborted) throw new Error('请求已停止')
		if (index) retry?.()
		const controller = new AbortController()
		const abort = () => controller.abort()
		const timer = window.setTimeout(abort, seconds * 1000)
		signal.addEventListener('abort', abort, { once: true })
		try {
			const url = origin + (writing ? '/ask' : '/lookup')
			const response =
				origin === ASK_RELAY && !bytes && !download
					? await textRequest(url, body, controller.signal)
					: await fetch(url, {
							method: 'POST',
							headers: writing ? {} : { 'Content-Type': 'application/json' },
							body: writing ? body : JSON.stringify(body),
							signal: controller.signal,
							credentials: 'omit',
							cache: 'no-store',
							redirect: 'error',
							referrerPolicy:
								direct && origin === ASK_ORIGIN ? 'same-origin' : 'no-referrer',
						})
			if (download && response.ok) {
				const blob = await response.blob()
				if (!/^(?:image|video)\//.test(blob.type))
					throw new Error('附件格式无效')
				preferred = origin
				lastSuccess = Date.now()
				return { ok: true, blob }
			}
			const data = await response.json()
			if (response.status >= 500 || response.status === 408) {
				if (typeof data?.error === 'string') serviceError = data
				continue
			}
			if (
				response.ok
					? writing
						? !data?.code
						: typeof data?.message !== 'string'
					: typeof data?.error !== 'string'
			)
				throw new Error('提问箱响应不完整')
			preferred = origin
			lastSuccess = Date.now()
			return { ok: response.ok, data }
		} catch (error) {
			if (signal.aborted) throw error
			// Avoid silently repeating a large upload after a long timeout.
			if (bytes > 1024 * 1024 && controller.signal.aborted) {
				preferred = origins[(index + 1) % origins.length] ?? ''
				lastSuccess = Date.now()
				throw error
			}
		} finally {
			clearTimeout(timer)
			signal.removeEventListener('abort', abort)
		}
	}
	preferred = ''
	warmup = undefined
	if (serviceError) return { ok: false, data: serviceError }
	throw new Error('无法连接提问箱')
}
