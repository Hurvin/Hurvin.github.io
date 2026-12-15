// Runtime-neutral handlers shared by the loopback preview and Cloudflare Worker.
import { readFile, removeFiles, storeFiles, validateFiles } from './media.mjs'
const encoder = new TextEncoder()
const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
function random(n) {
	return crypto.getRandomValues(new Uint8Array(n))
}
function encode(bytes) {
	return btoa(String.fromCharCode(...bytes))
}
async function digest(value) {
	return encode(
		new Uint8Array(
			await crypto.subtle.digest('SHA-256', encoder.encode(value)),
		),
	)
}
// A retry after a lost response must recover the same receipt. The client sends
// a new 256-bit random nonce per draft, never a code chosen by the visitor.
async function receipt(secret, requestId) {
	let bytes
	if (requestId) {
		const key = await crypto.subtle.importKey(
			'raw',
			encoder.encode(secret),
			{ name: 'HMAC', hash: 'SHA-256' },
			false,
			['sign'],
		)
		bytes = new Uint8Array(
			await crypto.subtle.sign(
				'HMAC',
				key,
				encoder.encode(`receipt-v1:${requestId}`),
			),
		)
	} else bytes = random(28)
	return Array.from(bytes.subarray(0, 28), b => alphabet[b & 31]).join('')
}
async function cryptKey(secret) {
	if (!/^[a-f0-9]{64}$/.test(secret)) throw new Error('Missing data key')
	return crypto.subtle.importKey(
		'raw',
		Uint8Array.from(secret.match(/../g), pair => Number.parseInt(pair, 16)),
		'AES-GCM',
		false,
		['encrypt', 'decrypt'],
	)
}
async function seal(key, value, context) {
	const iv = random(12)
	const data = await crypto.subtle.encrypt(
		{ name: 'AES-GCM', iv, additionalData: encoder.encode(context) },
		key,
		encoder.encode(JSON.stringify(value)),
	)
	return encode(new Uint8Array([...iv, ...new Uint8Array(data)]))
}
async function open(key, value, context) {
	const bytes = Uint8Array.from(atob(value), c => c.charCodeAt(0))
	const data = await crypto.subtle.decrypt(
		{
			name: 'AES-GCM',
			iv: bytes.slice(0, 12),
			additionalData: encoder.encode(context),
		},
		key,
		bytes.slice(12),
	)
	return JSON.parse(new TextDecoder().decode(data))
}
const error = (text, status = 400) => ({ status, body: { error: text } })
const ok = body => ({ status: 200, body })
async function view(key, row) {
	const content = await open(key, row.message, `q:${row.digest}`)
	delete content.fileRef
	const reply = row.reply ? await open(key, row.reply, `r:${row.digest}`) : null
	return { ...content, created: row.created, answered: row.answered, reply }
}
async function allowed(db, secret, client, op) {
	const now = Date.now()
	const windowMs = 60000
	const slot = Math.floor(now / windowMs)
	const bucket = await digest([secret, client, slot, op].join('|'))
	await db.prepare('DELETE FROM quotas WHERE expires <= ?').bind(now).run()
	const counter = await db
		.prepare(
			'INSERT INTO quotas(bucket,expires,hits) VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits',
		)
		.bind(bucket, (slot + 1) * windowMs)
		.first()
	return counter.hits <= (op === 'ask' ? 5 : 30)
}
export async function visitor(
	db,
	secret,
	client,
	op,
	input,
	storage,
	files = [],
) {
	if (!['ask', 'lookup'].includes(op)) return error('找不到此操作', 404)
	const key = await cryptKey(secret)
	if (!(await allowed(db, secret, client, op)))
		return error('操作频繁，请稍等一分钟再试。', 429)
	if (op === 'ask') {
		const name = typeof input?.name === 'string' ? input.name.trim() : ''
		const message =
			typeof input?.message === 'string' ? input.message.trim() : ''
		if (
			(!message && !files.length) ||
			message.length > 1500 ||
			name.length > 30 ||
			/[\r\n]/.test(name)
		)
			return error('请检查昵称和留言长度，留言不能为空。')
		const invalid = await validateFiles(files)
		if (invalid) return error(invalid)
		if (files.length && !storage) return error('附件存储尚未配置。', 503)
		const media = files.map(file => ({ type: file.type, size: file.size }))
		const requestId = input?.requestId
		if (
			requestId != null &&
			(typeof requestId !== 'string' || !/^[a-f0-9]{64}$/.test(requestId))
		)
			return error('发送标识无效，请刷新页面。')
		const code = await receipt(secret, requestId)
		const ref = await digest(code)
		const result = ok({ code: code.match(/.{4}/g).join('-') })
		if (
			requestId &&
			(await db
				.prepare('SELECT id FROM questions WHERE digest=?')
				.bind(ref)
				.first())
		)
			return result

		// Concurrent attempts use independent object keys. Only the winning insert
		// owns its files, so cleaning up a duplicate never deletes the original.
		const fileRef = files.length ? encode(random(24)) : undefined
		const ciphertext = await seal(
			key,
			{ name, message, media, fileRef },
			`q:${ref}`,
		)
		let inserted
		try {
			await storeFiles(storage, key, fileRef, files)
			inserted = await db
				.prepare(
					'INSERT INTO questions(digest,message,created) VALUES (?,?,?) ON CONFLICT(digest) DO NOTHING',
				)
				.bind(ref, ciphertext, Date.now())
				.run()
		} catch {
			// A lost DB acknowledgment can follow a successful commit.
			const saved = await db
				.prepare('SELECT message FROM questions WHERE digest=?')
				.bind(ref)
				.first()
			if (saved?.message !== ciphertext)
				await removeFiles(storage, fileRef, files)
			return saved ? result : error('附件或留言未能保存，请重试。', 503)
		}
		if (!inserted.meta.changes) await removeFiles(storage, fileRef, files)
		return result
	}
	const code =
		typeof input?.code === 'string'
			? input.code
					.toUpperCase()
					.replace(/[\s-]/g, '')
					.replaceAll('O', '0')
					.replace(/[IL]/g, '1')
			: ''
	const missing = error('没有找到这条留言，请检查查询码。', 404)
	if (!/^[0-9A-HJKMNP-TV-Z]{28}$/.test(code)) return missing
	const row = await db
		.prepare(
			'SELECT digest,message,created,answered,reply FROM questions WHERE digest=?',
		)
		.bind(await digest(code))
		.first()
	if (!row) return missing
	if (input.index === undefined) return ok(await view(key, row))
	return attachment(storage, key, row, input.index)
}
async function attachment(storage, key, row, index) {
	const content = await open(key, row.message, `q:${row.digest}`)
	return readFile(
		storage,
		key,
		content.fileRef || row.digest,
		content.media,
		index,
	)
}
export async function owner(db, secret, input, storage) {
	const key = await cryptKey(secret)
	if (input?.action === 'list') {
		const before = Number.isSafeInteger(input.before)
			? input.before
			: Number.MAX_SAFE_INTEGER
		const { results } = await db
			.prepare('SELECT * FROM questions WHERE id < ? ORDER BY id DESC LIMIT 31')
			.bind(before)
			.all()
		const rows = await Promise.all(
			results
				.slice(0, 30)
				.map(async row => ({ id: row.id, ...(await view(key, row)) })),
		)
		return ok({ rows, more: results.length > 30 })
	}
	if (!Number.isSafeInteger(input?.id)) return error('请选择留言')
	const row = await db
		.prepare('SELECT digest,answered,message FROM questions WHERE id=?')
		.bind(input.id)
		.first()
	if (!row) return error('留言已删除，请刷新。', 404)
	if (input.action === 'media')
		return attachment(storage, key, row, input.index)
	if (input.answered !== row.answered)
		return error('回复已变动，请刷新后再试。', 409)
	let result
	const answered = Date.now()
	if (input.action === 'reply') {
		const reply = typeof input.reply === 'string' ? input.reply.trim() : ''
		if (!reply || reply.length > 4000)
			return error('请输入 1 至 4000 字的回复。')
		result = await db
			.prepare(
				'UPDATE questions SET reply=?, answered=? WHERE id=? AND answered IS ?',
			)
			.bind(
				await seal(key, reply, `r:${row.digest}`),
				answered,
				input.id,
				row.answered,
			)
			.run()
	} else if (input.action === 'delete') {
		result = await db
			.prepare('DELETE FROM questions WHERE id=? AND answered IS ?')
			.bind(input.id, row.answered)
			.run()
		if (result.meta.changes) {
			const content = await open(key, row.message, `q:${row.digest}`)
			await removeFiles(
				storage,
				content.fileRef || row.digest,
				content.media || [],
			)
		}
	} else return error('无效操作')
	return result.meta.changes
		? ok({ success: true, answered })
		: error('留言已变动，请刷新。', 409)
}
