// No redirects and no storage on Pages. The Worker enforces origin, auth,
// upload limits and rate limits for every request, including the Studio API.
export default {
	fetch(request, env) {
		const url = new URL(request.url)
		if (
			url.protocol !== 'https:' ||
			url.search ||
			!['/ask', '/lookup', '/owner'].includes(url.pathname)
		)
			return new Response(null, { status: 404 })
		return env.INBOX.fetch(request)
	},
}
