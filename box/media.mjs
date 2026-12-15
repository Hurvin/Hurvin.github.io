export const maxBytes = 16 * 1024 * 1024
export const maxFiles = 4
export const maxBody = maxBytes + 65536
const allowed = [
	'image/jpeg',
	'image/png',
	'image/webp',
	'image/gif',
	'video/mp4',
	'video/webm',
	'video/quicktime',
]
export function parseBody(op, type, body) {
	if (op === 'ask' && type?.startsWith('multipart/form-data;')) {
		if (body.size > maxBody) throw new Error('too large')
		return new Response(body, { headers: { 'Content-Type': type } })
			.formData()
			.then(form => ({
				input: {
					name: form.get('name'),
					message: form.get('message'),
					requestId: form.get('requestId'),
				},
				files: form.getAll('media'),
			}))
	}
	if (!type?.startsWith('application/json') || body.size > 24576)
		throw new Error('bad request')
	return body.text().then(text => ({ input: JSON.parse(text), files: [] }))
}
function validHeader(type, bytes) {
	const matches = (...prefix) => prefix.every((n, i) => n === bytes[i])
	const tag = (start, count = 4) =>
		String.fromCharCode(...bytes.slice(start, start + count))
	if (type === 'image/jpeg') return matches(255, 216, 255)
	if (type === 'image/png') return matches(137, 80, 78, 71, 13, 10, 26, 10)
	if (type === 'image/webp') return tag(0) === 'RIFF' && tag(8) === 'WEBP'
	if (type === 'image/gif') return ['GIF87a', 'GIF89a'].includes(tag(0, 6))
	if (type === 'video/webm')
		return (
			matches(26, 69, 223, 163) &&
			new TextDecoder().decode(bytes).includes('webm')
		)
	return tag(4) === 'ftyp' && !['avif', 'heic', 'heix', 'mif1'].includes(tag(8))
}
export async function validateFiles(files) {
	let size = 0
	if (files.length > maxFiles) return '最多添加 4 个附件。'
	for (const file of files) {
		if (
			!(file instanceof Blob) ||
			file.size < 12 ||
			!allowed.includes(file.type) ||
			!validHeader(
				file.type,
				new Uint8Array(await file.slice(0, 128).arrayBuffer()),
			)
		)
			return '请选择 JPG、PNG、WebP、GIF 图片或 MP4、WebM、MOV 视频。'
		size += file.size
	}
	return size > maxBytes ? '附件合计不能超过 16 MB。' : null
}
function path(ref, index) {
	return `media/${ref.replaceAll('/', '_').replaceAll('+', '-')}-${index}`
}
function options(iv, id) {
	return { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(id) }
}
export async function storeFiles(storage, key, ref, files) {
	for (const [index, file] of files.entries()) {
		const id = path(ref, index)
		const iv = crypto.getRandomValues(new Uint8Array(12))
		const encrypted = await crypto.subtle.encrypt(
			options(iv, id),
			key,
			await file.arrayBuffer(),
		)
		const packed = new Uint8Array(12 + encrypted.byteLength)
		packed.set(iv)
		packed.set(new Uint8Array(encrypted), 12)
		await storage.put(id, packed)
	}
}
export async function removeFiles(storage, ref, files) {
	for (let index = 0; index < files.length; index++)
		await storage.delete(path(ref, index))
}
export async function readFile(storage, key, ref, media, index) {
	if (
		!Number.isInteger(index) ||
		index < 0 ||
		!media?.[index] ||
		!allowed.includes(media[index].type)
	)
		return { status: 404, body: { error: '附件不存在。' } }
	const id = path(ref, index)
	const item = await storage.get(id)
	if (!item) return { status: 404, body: { error: '附件已移除。' } }
	const data = new Uint8Array(await item.arrayBuffer())
	const bytes = await crypto.subtle.decrypt(
		options(data.subarray(0, 12), id),
		key,
		data.subarray(12),
	)
	return { status: 200, body: new Blob([bytes], { type: media[index].type }) }
}
