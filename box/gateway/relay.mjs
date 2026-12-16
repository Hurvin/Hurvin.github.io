// Public traffic stays separate from Studio sessions and its authenticated inbox.
// Forward only the two visitor operations, never arbitrary paths or credentials.
export function relay(req, env, url) {
	const deny = (error, status) => Response.json({ error }, { status })
	const origin = req.headers.get('Origin')
	if (
		!['https://hurvin.me', 'https://www.hurvin.me'].includes(origin) ||
		!['/relay/ask', '/relay/lookup'].includes(url.pathname) ||
		url.search ||
		!['HEAD', 'OPTIONS', 'POST'].includes(req.method) ||
		req.headers.has('Authorization') ||
		req.headers.has('Cookie')
	)
		return deny('拒绝访问', 403)
	const headers = new Headers({ Origin: origin })
	for (const name of ['Content-Type', 'CF-Connecting-IP']) {
		const value = req.headers.get(name)
		if (value) headers.set(name, value)
	}
	// Text-only requests avoid multipart encoding and CORS preflight in WebViews.
	if (headers.get('Content-Type')?.split(';')[0] === 'text/plain')
		headers.set('Content-Type', 'application/json')
	const target = url.pathname === '/relay/ask' ? '/ask' : '/lookup'
	return env.INBOX.fetch(`https://inbox${target}`, {
		method: req.method,
		headers,
		body: req.body,
		redirect: 'manual',
	})
}
