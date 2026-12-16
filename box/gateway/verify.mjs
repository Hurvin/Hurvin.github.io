import assert from 'node:assert/strict'
import { it } from 'node:test'
import { relay } from './relay.mjs'
import gateway from './site/_worker.js'

const site = 'https://hurvin.me'
const direct = 'https://ask.hurvin.me'
function request(path, origin = site, headers = {}) {
	return new Request(`https://studio.hurvin.me/relay/${path}`, {
		method: 'POST',
		headers: {
			Origin: origin,
			'Content-Type': 'text/plain;charset=UTF-8',
			...headers,
		},
		body: JSON.stringify({ message: 'sample' }),
	})
}
it('the public text transport decodes only visitor requests and cannot forward sessions', async () => {
	const calls = []
	const env = {
		INBOX: {
			fetch: (url, init) => {
				calls.push(url)
				return new Request(url, { ...init, duplex: 'half' })
			},
		},
	}
	for (const req of [
		request('owner'),
		request('ask', 'https://other.test'),
		request('lookup', site, { Cookie: 'example' }),
		request('ask', site, { Authorization: 'example' }),
		request('ask?token=x'),
	]) {
		assert.equal(relay(req, env, new URL(req.url)).status, 403)
	}
	assert.equal(calls.length, 0)
	for (const path of ['ask', 'lookup']) {
		const req = request(path)
		const forwarded = relay(req, env, new URL(req.url))
		assert.equal(forwarded.headers.get('Origin'), site)
		assert.equal(forwarded.headers.get('Content-Type'), 'application/json')
		assert.deepEqual(await forwarded.json(), { message: 'sample' })
	}
	assert.deepEqual(calls, ['https://inbox/ask', 'https://inbox/lookup'])
})
it('the standalone form preserves the visitor body, strips cookies and has no owner operation', async () => {
	const env = { INBOX: { fetch: req => req } }
	const post = path =>
		gateway.fetch(
			new Request(direct + path, {
				method: 'POST',
				headers: { Origin: direct, Cookie: 'example' },
				body: 'test',
			}),
			env,
		)
	assert.equal(post('/owner').status, 404)
	assert.equal(post('/ask?code=x').status, 404)
	const forwarded = post('/ask')
	assert(!forwarded.headers.has('Cookie'))
	assert.equal(forwarded.headers.get('Origin'), site)
	assert.equal(await forwarded.text(), 'test')
})
