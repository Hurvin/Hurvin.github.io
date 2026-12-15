import { Buffer } from 'node:buffer'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, resolve } from 'node:path'
import process from 'node:process'
import { build } from 'vite'
import { maxBody, parseBody } from '../box/media.mjs'
import { lookup } from './import.mjs'
import { inbox, previewQuestion } from './inbox.mjs'
import {
	ensure,
	library,
	local,
	picture,
	projectLock,
	save,
	upload,
} from './library.mjs'
import { buildSite, deployment, publish, snapshot } from './release.mjs'

const host = '127.0.0.1'
const studio = `http://${host}:4322`
const key = randomBytes(32).toString('hex')
mkdirSync(local('.studio'), { recursive: true, mode: 0o700 })
// eslint-disable-next-line antfu/no-top-level-await -- Bind only after the UI is ready.
await build({
	configFile: false,
	root: resolve('studio/ui'),
	publicDir: false,
	logLevel: 'error',
	build: { outDir: resolve('.studio/app'), emptyOutDir: true },
})
const index = readFileSync('.studio/app/index.html', 'utf8').replace(
	'STUDIO_KEY',
	key,
)
let busy = false
const types = {
	'.html': 'text/html; charset=utf-8',
	'.css': 'text/css',
	'.js': 'text/javascript',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.webp': 'image/webp',
	'.avif': 'image/avif',
	'.gif': 'image/gif',
	'.woff2': 'font/woff2',
	'.json': 'application/json',
	'.xml': 'application/xml',
	'.ico': 'image/x-icon',
	'.webmanifest': 'application/manifest+json',
}
function file(res, path) {
	const mime = types[extname(path).toLowerCase()]
	if (!mime || !existsSync(path)) {
		res.writeHead(404)
		res.end('Not found')
		return
	}
	res.setHeader('Content-Type', mime)
	res.end(readFileSync(local(path)))
}
function serve(port, handler) {
	const server = createServer(async (req, res) => {
		res.setHeader('Cache-Control', 'no-store')
		res.setHeader('X-Content-Type-Options', 'nosniff')
		res.setHeader('X-Frame-Options', 'DENY')
		res.setHeader('Referrer-Policy', 'no-referrer')
		try {
			ensure(req.headers.host === `${host}:${port}`, '无效主机')
			const url = new URL(req.url, studio)
			ensure(url.origin === studio, '无效地址')
			await handler(
				req,
				res,
				decodeURIComponent(url.pathname),
				Object.fromEntries(url.searchParams),
			)
		} catch (error) {
			res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' })
			res.end(
				JSON.stringify({
					error: error.message.startsWith('Command failed')
						? 'Git 操作失败，请检查仓库状态、网络和 GitHub 登录。'
						: error.message.slice(0, 1700),
				}),
			)
		}
	})
	server.listen(port, host, () =>
		process.stdout.write(
			`${
				port === 4322
					? `Hurvin Studio  ${studio}`
					: '网站预览  http://127.0.0.1:4323'
			}\n`,
		),
	)
}
async function bytes(req, limit) {
	const chunks = []
	let total = 0
	for await (const chunk of req) {
		total += chunk.length
		ensure(total <= limit, '文件过大，请上传 25 MB 以内的单张图片')
		chunks.push(chunk)
	}
	return Buffer.concat(chunks)
}
async function respond(res, value, status = 200) {
	if (value instanceof Blob) {
		res.writeHead(status, {
			'Content-Type': value.type,
			'Content-Length': value.size,
		})
		res.end(new Uint8Array(await value.arrayBuffer()))
	} else {
		res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
		res.end(JSON.stringify(value))
	}
}
async function action(path, input) {
	switch (path) {
		case '/api/inbox':
			return inbox(input)
		case '/api/project-lock':
			return projectLock(input)
		case '/api/library':
			return library()
		case '/api/save':
			return save(input)
		case '/api/delete':
			save(input, true)
			return {}
		case '/api/import':
			return lookup(input.url)
		case '/api/plan':
			return snapshot()
		case '/api/preview':
			await snapshot()
			await buildSite(input)
			return {}
		case '/api/publish':
			return publish(input.token)
		case '/api/status':
			return deployment(input.sha)
		default:
			throw new Error('未知操作')
	}
}
serve(4322, async (req, res, path, query) => {
	res.setHeader(
		'Content-Security-Policy',
		"default-src 'self'; img-src 'self' https://y.gtimg.cn data: blob:; media-src blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
	)
	if (req.method === 'GET') {
		if (path === '/') {
			res.setHeader('Content-Type', 'text/html; charset=utf-8')
			res.end(index)
			return
		}
		if (/^\/assets\/[\w.-]+$/.test(path)) return file(res, `.studio/app${path}`)
		if (path === '/avatar.jpg') return file(res, 'src/assets/hurvin-avatar.jpg')
		if (path === '/picture') {
			ensure(
				req.headers['sec-fetch-site'] === 'same-origin' &&
					query.key === key.slice(0, 12),
				'仅允许后台加载图片',
			)
			const location = picture(query.type, query.id, query.src)
			ensure(location, '无效图片')
			return file(res, location)
		}
		res.writeHead(404)
		res.end()
		return
	}
	ensure(
		req.method === 'POST' &&
			req.headers.origin === studio &&
			req.headers['x-studio-key'] === key,
		'会话已失效，请刷新页面',
	)
	ensure(!busy, '后台正在处理其他操作，请稍后重试')
	busy = true
	try {
		const value =
			path === '/api/upload'
				? { src: await upload(await bytes(req, 25 * 1024 * 1024)) }
				: await action(
						path,
						JSON.parse((await bytes(req, 2 * 1024 * 1024)).toString()),
					)
		await respond(res, value)
	} finally {
		busy = false
	}
})
serve(4323, async (req, res, path) => {
	if (path === '/api/ask' || path === '/api/lookup') {
		const origin = req.headers.origin
		ensure(
			[
				'http://127.0.0.1:4321',
				'http://127.0.0.1:4323',
				'http://localhost:4321',
			].includes(origin),
			'仅允许本地预览访问',
		)
		res.setHeader('Access-Control-Allow-Origin', origin)
		res.setHeader('Vary', 'Origin')
		if (req.method === 'OPTIONS') {
			res.writeHead(204, {
				'Access-Control-Allow-Methods': 'POST',
				'Access-Control-Allow-Headers': 'Content-Type',
			})
			res.end()
			return
		}
		ensure(req.method === 'POST', '请求无效')
		const op = path.slice(5)
		const type = req.headers['content-type']
		const limit =
			op === 'ask' && type?.startsWith('multipart/form-data;') ? maxBody : 24576
		if (Number(req.headers['content-length']) > limit)
			return respond(res, { error: '附件合计不能超过 16 MB。' }, 413)
		try {
			const { input, files } = await parseBody(
				op,
				type,
				new Blob([await bytes(req, limit)]),
			)
			const result = await previewQuestion(op, input, files)
			await respond(res, result.body, result.status)
		} catch {
			res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' })
			res.end(JSON.stringify({ error: '提问箱暂时无法使用，请稍后重试。' }))
		}
		return
	}
	ensure(req.method === 'GET' || req.method === 'HEAD', '不支持的请求')
	const dest = local(
		join('.studio/preview', path, path.endsWith('/') ? 'index.html' : ''),
	)
	ensure(dest.startsWith('.studio/preview/'), '无效路径')
	file(res, dest)
})
