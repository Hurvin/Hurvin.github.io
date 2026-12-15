import { ASK_ORIGIN, inboxRoutes } from '../../box/config.mjs'

export const local = ['localhost', '127.0.0.1'].includes(location.hostname)
export const available = local || !!ASK_ORIGIN
let preferred = 0
let ready: Promise<string[]> | undefined

// Start the TLS handshake while the visitor is typing.
export function prepareInbox() {
	ready ??= local
		? Promise.resolve(['http://127.0.0.1:4323/api'])
		: inboxRoutes()
	return ready
}

interface Options {
	signal: AbortSignal
	retry?: () => void
	bytes?: number
}

// Keep the deadline active through response decoding. A broken connection can
// stall after receiving the headers, including during a media download.
export async function inboxRequest(
	body: FormData | { code: string; index?: number },
	{ signal, retry, bytes = 0 }: Options,
) {
	const writing = body instanceof FormData
	const download = !writing && body.index !== undefined
	const origins = await prepareInbox()
	const first = preferred
	const seconds = download
		? 35
		: bytes
			? Math.min(120, 15 + Math.ceil(bytes / 150000))
			: 8
	for (let i = 0; i < origins.length; i++) {
		const index = (first + i) % origins.length
		if (signal.aborted) throw new Error('请求已停止')
		if (i) retry?.()
		const controller = new AbortController()
		const abort = () => controller.abort()
		let timer = window.setTimeout(abort, 6000)
		let started = false
		signal.addEventListener('abort', abort, { once: true })
		try {
			// Check the route before sending a large file so a stalled TLS
			// connection cannot consume the entire upload deadline.
			if (!local && bytes > 0) {
				const probe = await fetch(`${origins[index]}/ask`, {
					method: 'HEAD',
					signal: controller.signal,
					credentials: 'omit',
					cache: 'no-store',
					redirect: 'error',
					referrerPolicy: 'no-referrer',
				})
				if (probe.status !== 204) throw new Error('提问箱连接失败')
			}
			clearTimeout(timer)
			timer = window.setTimeout(abort, seconds * 1000)
			started = true
			const response = await fetch(
				origins[index] + (writing ? '/ask' : '/lookup'),
				{
					method: 'POST',
					headers: writing ? {} : { 'Content-Type': 'application/json' },
					body: writing ? body : JSON.stringify(body),
					signal: controller.signal,
					credentials: 'omit',
					cache: 'no-store',
					redirect: 'error',
					referrerPolicy: 'no-referrer',
				},
			)
			if (response.status >= 500 && i + 1 < origins.length) continue
			if (download && response.ok) {
				const blob = await response.blob()
				if (!/^(?:image|video)\//.test(blob.type))
					throw new Error('附件格式无效')
				preferred = index
				return { ok: true, blob }
			}
			const data = await response.json()
			if (
				response.ok &&
				(writing ? !data.code : typeof data.message !== 'string')
			)
				throw new Error('提问箱响应不完整')
			preferred = index
			return { ok: response.ok, data }
		} catch (error) {
			if (signal.aborted || i + 1 >= origins.length) throw error
			// Large uploads can be costly. Do not silently re-upload after a long wait.
			if (started && bytes > 1024 * 1024 && controller.signal.aborted) {
				preferred = (index + 1) % origins.length
				throw error
			}
		} finally {
			clearTimeout(timer)
			signal.removeEventListener('abort', abort)
		}
	}
	throw new Error('提问箱暂未开放')
}
