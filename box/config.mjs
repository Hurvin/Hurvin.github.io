// All visitor routes reach the same Worker. The Studio relay never handles /owner.
export const ASK_ORIGIN = 'https://ask.hurvin.me'
export const ASK_BACKUP = 'https://hurvin-ask.pages.dev'
export const ASK_RELAY = 'https://studio.hurvin.me/relay'
const legacy = 'https://hurvin-inbox.hurvin.workers.dev'
export const visitorRoutes = ASK_ORIGIN
	? [ASK_ORIGIN, ASK_RELAY, ASK_BACKUP, legacy].filter(Boolean)
	: []

// Only for the local Studio's owner API. Never pass an admin token to /relay.
export async function inboxRoutes() {
	if (!ASK_ORIGIN || !ASK_BACKUP)
		return [ASK_ORIGIN, ASK_BACKUP].filter(Boolean)
	const controller = new AbortController()
	const timer = setTimeout(() => controller.abort(), 3000)
	try {
		const response = await fetch(`${ASK_ORIGIN}/ask`, {
			method: 'HEAD',
			headers:
				typeof window === 'undefined' ? { Origin: 'https://hurvin.me' } : {},
			signal: controller.signal,
			credentials: 'omit',
			cache: 'no-store',
			redirect: 'error',
			referrerPolicy: 'no-referrer',
		})
		if (response.status === 204) return [ASK_ORIGIN, ASK_BACKUP]
	} catch {
		// DNS or TLS may be unavailable on this network.
	} finally {
		clearTimeout(timer)
	}
	return [ASK_BACKUP, legacy]
}
