import { maxBody, parseBody } from './media.mjs'
import { owner, visitor } from './service.mjs'
const allowed = new Set(['https://hurvin.me', 'https://www.hurvin.me'])
function authorized(request, env) {
	const expected = env.ADMIN_TOKEN
	if (!/^[a-f0-9]{64}$/.test(expected) || expected === env.DATA_KEY)
		return false
	const value = request.headers.get('Authorization') || ''
	if (!/^Bearer [a-f0-9]{64}$/.test(value)) return false
	let mismatch = 0
	for (let i = 0; i < 64; i++)
		mismatch |= expected.charCodeAt(i) ^ value.charCodeAt(i + 7)
	return mismatch === 0
}
// KV returns text by default. Read ciphertext as bytes, as with the local store.
function mediaStore(env) {
	const kv = env.MEDIA_KV
	if (!kv) return env.MEDIA
	return {
		put: (id, bytes) => kv.put(id, bytes.buffer),
		delete: id => kv.delete(id),
		async get(id) {
			const bytes = await kv.get(id, 'arrayBuffer')
			return bytes ? { arrayBuffer: () => bytes } : null
		},
	}
}
export default {
	async fetch(request, env) {
		const origin = request.headers.get('Origin')
		const op = new URL(request.url).pathname.slice(1)
		const headers = {
			'Cache-Control': 'no-store',
			Vary: 'Origin',
			'X-Content-Type-Options': 'nosniff',
		}
		const fail = (status, error) =>
			Response.json({ error }, { status, headers })
		try {
			if (op === 'owner') {
				if (origin || !authorized(request, env))
					return fail(403, '没有访问权限')
			} else {
				if (!allowed.has(origin) || !['ask', 'lookup'].includes(op))
					return fail(403, '拒绝访问')
				headers['Access-Control-Allow-Origin'] = origin
				headers['Access-Control-Allow-Methods'] = 'POST'
				headers['Access-Control-Allow-Headers'] = 'Content-Type'
				headers['Access-Control-Max-Age'] = '600'
				if (
					request.method === 'OPTIONS' ||
					(op === 'ask' && request.method === 'HEAD')
				)
					return new Response(null, { status: 204, headers })
			}
			if (request.method !== 'POST') return fail(400, '请求无效')
			const type = request.headers.get('content-type')
			const limit =
				op === 'ask' && type?.startsWith('multipart/form-data;')
					? maxBody
					: 24576
			if (Number(request.headers.get('content-length')) > limit)
				return fail(413, '内容过长')
			const reader = request.body?.getReader()
			if (!reader) return fail(400, '请求为空')
			const chunks = []
			let size = 0
			while (true) {
				const { done, value } = await reader.read()
				if (done) break
				size += value.length
				if (size > limit) {
					await reader.cancel()
					return fail(413, '内容过长')
				}
				chunks.push(value)
			}
			const { input, files } = await parseBody(op, type, new Blob(chunks))
			const media = mediaStore(env)
			const result =
				op === 'owner'
					? await owner(env.DB, env.DATA_KEY, input, media)
					: await visitor(
							env.DB,
							env.DATA_KEY,
							request.headers.get('CF-Connecting-IP') || 'unknown',
							op,
							input,
							media,
							files,
						)
			if (result.body instanceof Blob)
				return new Response(result.body, { status: result.status, headers })
			return Response.json(result.body, { status: result.status, headers })
		} catch {
			return fail(503, '提问箱暂时无法使用，请稍后重试。')
		}
	},
}
