import { createHash, randomUUID } from 'node:crypto'
import {
	copyFileSync,
	existsSync,
	lstatSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	realpathSync,
	renameSync,
	writeFileSync,
} from 'node:fs'
import {
	basename,
	dirname,
	extname,
	join,
	relative,
	resolve,
	sep,
} from 'node:path'
import sharp from 'sharp'
import { parse, stringify } from 'yaml'
import { z } from 'zod'

export const types = {
	works: '.md',
	albums: '.yaml',
	playlists: '.yaml',
	events: '.md',
}
export function ensure(condition, message) {
	if (!condition) throw new Error(message)
}
export function hash(bytes) {
	return createHash('sha256').update(bytes).digest('hex')
}
export function local(path) {
	const root = realpathSync('.')
	const rel = relative(root, resolve(path))
	ensure(rel && !rel.startsWith('..') && !rel.includes('\0'), '无效的文件路径')
	let current = root
	for (const part of rel.split(sep)) {
		current = join(current, part)
		ensure(
			!lstatSync(current, { throwIfNoEntry: false })?.isSymbolicLink(),
			'不能使用符号链接',
		)
	}
	return rel
}
export const projectSettings = 'content/works/settings.json'
export function projectLock({ locked }) {
	const file = local(projectSettings)
	if (locked === undefined)
		return { locked: JSON.parse(readFileSync(file, 'utf8')).locked !== false }
	ensure(typeof locked === 'boolean', '项目锁定状态无效')
	const tmp = local(`.studio/${randomUUID()}.json`)
	writeFileSync(tmp, `${JSON.stringify({ locked }, null, '\t')}\n`, {
		flag: 'wx',
	})
	renameSync(tmp, file)
	return { locked }
}
export function pathOf(type, id) {
	ensure(
		Object.hasOwn(types, type) &&
			typeof id === 'string' &&
			/^[\p{L}\p{N}_-]+(?:\/[\p{L}\p{N}_-]+)*$/u.test(id),
		'内容编号无效',
	)
	return local(`content/${type}/${id}${types[type]}`)
}
export function readEntry(type, id) {
	const file = pathOf(type, id)
	const raw = readFileSync(file, 'utf8')
	const parts = file.endsWith('.md')
		? raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/)
		: null
	ensure(parts || file.endsWith('.yaml'), `无法读取 ${file} 的开头信息`)
	const data = parse(parts ? parts[1] : raw, { maxAliasCount: 25 })
	return {
		type,
		id,
		version: hash(raw),
		data,
		body: parts?.[2].trim() || '',
		demo: id.startsWith('demo/'),
	}
}
export function library() {
	return Object.keys(types).flatMap(type => {
		const dir = local(`content/${type}`)
		if (!existsSync(dir)) return []
		return readdirSync(dir, { recursive: true })
			.filter(file => file.endsWith(types[type]) && !file.startsWith('.'))
			.sort()
			.map(file => readEntry(type, file.slice(0, -types[type].length)))
	})
}
const label = z.string().trim().min(1).max(500)
const url = z.url({ protocol: /^https?$/ })
const optional = z.string().nullish()
const common = z.object({ title: label, draft: z.boolean().optional() })
const photo = z.object({ src: label, title: optional, alt: label })
const schemas = {
	works: common.extend({
		description: label,
		category: label,
		repo_url: url,
		preview_url: url.optional(),
		badge: z.string().optional(),
		cover: label.optional(),
		captions: z
			.object({ cover: optional, note: optional, repo: optional })
			.optional(),
	}),
	events: common.extend({
		date: z.iso.date(),
		location: z.string().optional(),
		photos: z.array(photo).default([]),
	}),
	albums: common.extend({ photos: z.array(photo).min(1) }),
	playlists: common.extend({
		share_url: url.optional(),
		tracks: z
			.array(
				z.object({
					cover: label,
					artist: label,
					title: optional,
					share_url: url.optional(),
				}),
			)
			.min(1),
	}),
}
const remoteCover =
	/^https:\/\/y\.gtimg\.cn\/music\/photo_new\/T002R500x500M000[a-zA-Z0-9]{14}\.jpg$/
const uploadName = /^\.\/media\/[a-f0-9]{32}\.webp$/
export function pictures(data) {
	return [
		data.cover,
		...(data.photos || []).map(item => item.src),
		...(data.tracks || []).map(item => item.cover),
	].filter(Boolean)
}
export function picture(type, id, src) {
	const file = pathOf(type, id)
	if (type === 'playlists' && remoteCover.test(src)) return null
	const path = src.startsWith('/')
		? local(`public${src}`)
		: local(join(dirname(file), src))
	const allowed =
		path.startsWith(`content/${type}/`) ||
		(type === 'works' && path.startsWith('public/works/'))
	ensure(
		allowed &&
			/\.(?:jpe?g|png|webp|avif|gif|svg)$/i.test(path) &&
			!path.split('/').some(part => part.startsWith('.')),
		'图片地址不受支持',
	)
	if (uploadName.test(src) && !existsSync(path))
		return local(`.studio/uploads/${basename(src)}`)
	ensure(existsSync(path), `找不到图片 ${src}`)
	return path
}
export async function upload(bytes) {
	const img = sharp(bytes, { limitInputPixels: 60000000, failOn: 'error' })
	const meta = await img.metadata()
	ensure(
		['jpeg', 'webp', 'png', 'avif', 'heif'].includes(meta.format),
		'请上传 JPG、PNG、WebP 或 AVIF 图片',
	)
	const result = await img
		.rotate()
		.resize({
			width: 3000,
			height: 3000,
			fit: 'inside',
			withoutEnlargement: true,
		})
		.webp({ quality: 91 })
		.toBuffer()
	const name = `${hash(result).slice(0, 32)}.webp`
	const dir = local('.studio/uploads')
	mkdirSync(dir, { recursive: true })
	writeFileSync(local(join(dir, name)), result)
	return `./media/${name}`
}
export function encode(entry) {
	const yaml = stringify(entry.data, { lineWidth: 0 })
	return types[entry.type] === '.md'
		? `---\n${yaml}---\n\n${entry.body.trim()}\n`
		: yaml
}
export function save(entry, remove = false) {
	const { type, id, version } = entry
	const file = pathOf(type, id)
	ensure(!id.startsWith('demo/'), '示例仅供本地预览')
	const previous = existsSync(file) ? readEntry(type, id) : null
	ensure(
		(previous?.version || '') === (version || ''),
		'文件已在其他窗口更新，请刷新后重新编辑',
	)
	const backup = local(
		`.studio/backups/${Date.now()}-${randomUUID().slice(0, 6)}/${file}`,
	)
	if (remove) {
		ensure(previous, '找不到这条内容')
		mkdirSync(dirname(backup), { recursive: true })
		renameSync(file, backup)
		return
	}
	const checked = schemas[type].safeParse(entry.data)
	if (!checked.success)
		throw new Error(
			`请检查必填内容或链接格式 · ${checked.error.issues
				.map(i => i.path.join('.'))
				.slice(0, 4)
				.join('、')}`,
		)
	const data = checked.data
	const body = z
		.string()
		.max(300000)
		.parse(entry.body || '')
	if (!data.draft) delete data.draft
	for (const src of pictures(data)) {
		const location = picture(type, id, src)
		if (!location) continue
		ensure(!location.includes('/demo/'), '请上传自己的图片')
		if (location.startsWith('.studio/uploads/')) {
			const dest = local(join(dirname(file), src))
			mkdirSync(dirname(dest), { recursive: true })
			copyFileSync(location, dest)
		}
	}
	const encoded = encode({ type, data, body })
	if (previous) {
		mkdirSync(dirname(backup), { recursive: true })
		copyFileSync(file, backup)
	}
	const tmp = local(`.studio/${randomUUID()}${extname(file)}`)
	writeFileSync(tmp, encoded)
	mkdirSync(dirname(file), { recursive: true })
	renameSync(tmp, file)
	return readEntry(type, id)
}
