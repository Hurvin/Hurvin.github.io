import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { it } from 'node:test'
import { connect } from '../studio/sqlite.mjs'
import worker from './worker.mjs'

function fixture() {
	const db = new DatabaseSync(':memory:')
	const objects = new Map()
	const env = {
		MEDIA_KV: {
			put: (id, data) => {
				assert(data instanceof ArrayBuffer)
				objects.set(id, new Blob([data]))
			},
			get: (id, type) => {
				assert.equal(type, 'arrayBuffer')
				return objects.get(id)?.arrayBuffer()
			},
			delete: id => objects.delete(id),
		},
		DB: connect(db),
		DATA_KEY: randomBytes(32).toString('hex'),
		ADMIN_TOKEN: randomBytes(32).toString('hex'),
	}
	async function request(
		path,
		input,
		headers = { Origin: 'https://hurvin.me' },
	) {
		const response = await worker.fetch(
			new Request(`https://example.test/${path}`, {
				method: 'POST',
				headers:
					input instanceof FormData
						? headers
						: { ...headers, 'Content-Type': 'application/json' },
				body: input instanceof FormData ? input : JSON.stringify(input),
			}),
			env,
		)
		assert.equal(response.headers.get('cache-control'), 'no-store')
		if (response.headers.get('content-type')?.startsWith('image/'))
			return {
				status: response.status,
				bytes: new Uint8Array(await response.arrayBuffer()),
			}
		return { status: response.status, ...(await response.json()) }
	}
	const admin = body =>
		request('owner', body, { Authorization: `Bearer ${env.ADMIN_TOKEN}` })
	return { request, admin, db, objects }
}
it('visitors see one question only with its receipt. Admin reply, edit and deletion stay private.', async () => {
	const { request, admin, db } = fixture()
	const first = await request('ask', { name: '', message: 'private alpha' })
	const second = await request('ask', {
		name: 'named visitor',
		message: 'private beta',
	})
	assert.equal(first.status, 200)
	assert.equal(second.status, 200)
	assert.notEqual(first.code, second.code)
	assert.equal((await request('owner', { action: 'list' })).status, 403)
	assert.equal((await request('owner', { action: 'list' }, {})).status, 403)
	assert.equal(
		(
			await request(
				'owner',
				{ action: 'list' },
				{ Authorization: `Bearer ${second.code}` },
			)
		).status,
		403,
	)
	const list = await admin({ action: 'list' })
	assert.equal(list.rows.length, 2)
	const row = list.rows[0]
	assert.equal(row.message, 'private beta')
	assert.equal(row.name, 'named visitor')
	assert(!JSON.stringify(list).includes(second.code))
	const bad = await request('lookup', { code: '0'.repeat(28) })
	assert.equal(bad.status, 404)
	const ref = {
		id: row.id,
		answered: null,
		action: 'reply',
		reply: 'private response',
	}
	const sent = await admin(ref)
	assert.equal(sent.status, 200)
	assert.equal((await admin(ref)).status, 409)
	const current = await request('lookup', {
		code: second.code.toLowerCase().replaceAll('-', ''),
	})
	assert.equal(current.reply, 'private response')
	assert.equal(current.id, undefined)
	assert.equal(current.digest, undefined)
	const a = await request('lookup', { code: first.code })
	assert.equal(a.name, '')
	assert.equal(a.reply, null)
	assert.equal(a.message, 'private alpha')
	const raw = JSON.stringify(db.prepare('SELECT * FROM questions').all())
	for (const secret of [
		first.code,
		second.code,
		'private alpha',
		'private beta',
		'named visitor',
		'private response',
	])
		assert(!raw.includes(secret))
	const changed = await admin({
		...ref,
		answered: sent.answered,
		reply: 'updated',
	})
	assert.equal(changed.status, 200)
	assert.equal(
		(await admin({ action: 'delete', id: row.id, answered: changed.answered }))
			.status,
		200,
	)
	assert.equal((await request('lookup', { code: second.code })).status, 404)
	assert.equal((await request('lookup', { code: first.code })).status, 200)
	db.close()
})
it('checks origin and size, bounds the submit rate, and separates lookup attempts', async () => {
	const { request, db } = fixture()
	assert.equal(
		(
			await request(
				'ask',
				{ message: 'bad' },
				{ Origin: 'https://example.org' },
			)
		).status,
		403,
	)
	assert.equal(
		(await request('ask', { message: ' '.repeat(25000) })).status,
		413,
	)
	assert.equal((await request('ask', { message: '   ' })).status, 400)
	assert.equal(
		(await request('ask', { message: 'x'.repeat(1501) })).status,
		400,
	)
	let code
	for (let i = 0; i < 3; i++)
		code = (await request('ask', { message: 'hello' })).code
	assert.equal((await request('ask', { message: 'again' })).status, 429)
	assert.equal((await request('lookup', { code })).status, 200)
	db.close()
})

it('binds encrypted files to a receipt and removes them on deletion', async () => {
	const { request, admin, db, objects } = fixture()
	const form = new FormData()
	const bytes = new Uint8Array([
		137,
		80,
		78,
		71,
		13,
		10,
		26,
		10,
		...randomBytes(200),
	])
	form.append('media', new Blob([bytes], { type: 'image/png' }), 'secret.png')
	const first = await request('ask', form)
	assert.equal(first.status, 200)
	const second = await request('ask', { message: 'another' })
	assert.equal(objects.size, 1)
	const packed = [...objects.values()][0]
	assert.notDeepEqual(
		new Uint8Array(await packed.arrayBuffer()).slice(0, bytes.length),
		bytes,
	)
	assert.equal(
		(await request('lookup', { code: second.code, index: 0 })).status,
		404,
	)
	const found = await request('lookup', { code: first.code, index: 0 })
	assert.deepEqual(found.bytes, bytes)
	const list = await admin({ action: 'list' })
	const row = list.rows[1]
	assert(!JSON.stringify(row).includes('secret.png'))
	assert.deepEqual(
		(await admin({ action: 'media', id: row.id, index: 0 })).bytes,
		bytes,
	)
	assert.equal(
		(await admin({ action: 'delete', id: row.id, answered: null })).status,
		200,
	)
	assert.equal(objects.size, 0)
	assert.equal(
		(await request('lookup', { code: first.code, index: 0 })).status,
		404,
	)
	const bad = new FormData()
	bad.append(
		'media',
		new Blob(['not an actual picture'], { type: 'image/jpeg' }),
		'invalid.jpg',
	)
	assert.equal((await request('ask', bad)).status, 400)
	assert.equal(objects.size, 0)
	db.close()
})

it('recovers one receipt after a lost response, including racing media uploads', async () => {
	const { request, admin, db, objects } = fixture()
	const requestId = randomBytes(32).toString('hex')
	const file = new Blob(
		[new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 1, 2, 3])],
		{ type: 'image/png' },
	)
	const send = () => {
		const form = new FormData()
		form.set('requestId', requestId)
		form.set('message', 'hello')
		form.set('media', file, 'upload.png')
		return request('ask', form)
	}
	const [a, b] = await Promise.all([send(), send()])
	assert.equal(a.status, 200)
	assert.equal(b.code, a.code)
	assert.equal((await send()).code, a.code)
	assert.equal(objects.size, 1)
	const list = await admin({ action: 'list' })
	assert.equal(list.rows.length, 1)
	assert.equal(list.rows[0].fileRef, undefined)
	assert.equal(
		(await request('lookup', { code: a.code, index: 0 })).status,
		200,
	)
	assert.equal(
		(await request('ask', { requestId: 'invalid', message: 'test' })).status,
		400,
	)
	assert.notEqual(
		(
			await request('ask', {
				requestId: randomBytes(32).toString('hex'),
				message: 'hello',
			})
		).code,
		a.code,
	)
	await admin({ action: 'delete', id: list.rows[0].id, answered: null })
	assert.equal(objects.size, 0)
	db.close()
})
