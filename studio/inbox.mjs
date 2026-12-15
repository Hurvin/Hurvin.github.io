import { Buffer } from 'node:buffer'
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import {
	chmodSync,
	existsSync,
	mkdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { promisify } from 'node:util'
import { ASK_ORIGIN, inboxRoutes } from '../box/config.mjs'
import { owner, visitor } from '../box/service.mjs'
import { ensure, local } from './library.mjs'
import { connect } from './sqlite.mjs'

const directory = local('.studio/inbox')
mkdirSync(directory, { recursive: true, mode: 0o700 })
const lock = local(`${directory}/lock.json`)
const keyFile = local(`${directory}/data-key`)
const dbFile = local(`${directory}/preview.sqlite`)
const nonce = () => randomBytes(32).toString('hex')
let store
let secret
let session
let expires
let routes = []
let routeUntil = 0
let attempts = 0
let reset = 0
function init() {
	if (store) return
	if (!existsSync(keyFile)) {
		ensure(!existsSync(dbFile), '本机密钥丢失，请先恢复密钥')
		writeFileSync(keyFile, nonce(), { mode: 0o600, flag: 'wx' })
	}
	secret = readFileSync(keyFile, 'utf8').trim()
	const db = new DatabaseSync(dbFile)
	chmodSync(dbFile, 0o600)
	store = connect(db)
}
const media = {
	put(id, bytes) {
		mkdirSync(local(`${directory}/media`), { recursive: true, mode: 0o700 })
		writeFileSync(local(`${directory}/${id}`), bytes, { mode: 0o600 })
	},
	get(id) {
		const path = local(`${directory}/${id}`)
		return existsSync(path) ? new Blob([readFileSync(path)]) : null
	},
	delete(id) {
		rmSync(local(`${directory}/${id}`), { force: true })
	},
}
export async function previewQuestion(op, input, files) {
	init()
	return visitor(store, secret, 'local', op, input, media, files)
}
const derive = promisify(scrypt)
async function unlock({ password, setup }) {
	if (Date.now() > reset) {
		reset = Date.now() + 60000
		attempts = 0
	}
	ensure(++attempts <= 5, '尝试次数过多，请稍后再试')
	ensure(
		typeof password === 'string' &&
			password.trim().length >= 10 &&
			password.length <= 200,
		'请使用 10 到 200 个字符的密码',
	)
	const options = { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 }
	if (!existsSync(lock)) {
		ensure(setup, '请先设置收件箱密码')
		const salt = nonce()
		const digest = (await derive(password, salt, 64, options)).toString('hex')
		writeFileSync(lock, JSON.stringify({ salt, digest }), {
			flag: 'wx',
			mode: 0o600,
		})
	} else {
		const { salt, digest } = JSON.parse(readFileSync(lock, 'utf8'))
		ensure(
			timingSafeEqual(
				Buffer.from(digest, 'hex'),
				await derive(password, salt, 64, options),
			),
			'密码不正确',
		)
	}
	attempts = 0
	session = nonce()
	expires = Date.now() + 15 * 60000
	return { session, online: !!ASK_ORIGIN }
}
export async function inbox(input) {
	if (input.action === 'state')
		return { setup: !existsSync(lock), online: !!ASK_ORIGIN }
	if (input.action === 'unlock') return unlock(input)
	ensure(
		session && session === input.session && Date.now() < expires,
		'收件箱已锁定，请重新解锁',
	)
	if (input.action === 'lock') {
		session = null
		return {}
	}
	const { action, before, id, reply, answered } = input
	const params = { action, before, id, reply, answered, index: input.index }
	if (input.online) {
		if (!routes.length || Date.now() > routeUntil) {
			routes = await inboxRoutes()
			routeUntil = Date.now() + 60000
		}
		ensure(
			routes.length &&
				routes.every(url => /^https:\/\/[a-z0-9.-]+$/i.test(url)),
			'请先配置线上提问箱',
		)
		const token = readFileSync(
			local(`${directory}/remote-token`),
			'utf8',
		).trim()
		ensure(/^[a-f0-9]{64}$/.test(token), '请检查线上管理令牌')
		const send = () =>
			fetch(`${routes[0]}/owner`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					Authorization: `Bearer ${token}`,
				},
				redirect: 'error',
				body: JSON.stringify(params),
				signal: AbortSignal.timeout(action === 'media' ? 35000 : 10000),
			})
		let res = await send().catch(() => null)
		// A reply or deletion might have succeeded even if its response was lost.
		if ((!res || res.status >= 500) && routes.length > 1) {
			routes.reverse()
			if (action === 'list' || action === 'media')
				res = await send().catch(() => null)
		}
		ensure(res, '连接中断，请刷新收件箱确认最新状态。')

		if (action === 'media' && res.ok) return res.blob()
		const data = await res.json()
		ensure(res.ok, data.error || '无法连接线上提问箱')
		return data
	}
	init()
	const result = await owner(store, secret, params, media)
	ensure(result.status === 200, result.body.error)
	return result.body
}
