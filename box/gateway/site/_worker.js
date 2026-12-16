// Public fallback for WebViews that block cross-origin requests. Assets contain
// only the built question page and its static dependencies, never Studio files.
const direct = 'https://ask.hurvin.me'
const site = 'https://hurvin.me'
export default {
	fetch(request, env) {
		const url = new URL(request.url)
		const path = url.pathname
		const notFound = () => new Response(null, { status: 404 })
		if (url.protocol !== 'https:') return notFound()
		if (
			url.origin === direct &&
			['GET', 'HEAD'].includes(request.method) &&
			(path === '/' ||
				path.startsWith('/_astro/') ||
				['/favicon.svg', '/apple-touch-icon.png', '/favicon-32.png'].includes(
					path,
				))
		) {
			return env.ASSETS.fetch(request)
		}
		if (url.search || !['/ask', '/lookup', '/owner'].includes(path))
			return notFound()
		if (request.headers.get('Origin') === direct) {
			if (
				url.origin !== direct ||
				path === '/owner' ||
				request.method !== 'POST' ||
				request.headers.has('Authorization')
			)
				return notFound()
			// Both copies of the same public form use the visitor policy. Only
			// normalize the validated origin, preserving the IP and request body.
			const publicRequest = new Request(request)
			publicRequest.headers.delete('Cookie')
			publicRequest.headers.set('Origin', site)
			return env.INBOX.fetch(publicRequest)
		}
		return env.INBOX.fetch(request)
	},
}
