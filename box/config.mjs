// Public HTTPS origins only. All three reach the same Worker and mailbox.
export const ASK_ORIGIN = 'https://ask.hurvin.me'
export const ASK_BACKUP = 'https://hurvin-ask.pages.dev'
const legacy = 'https://hurvin-inbox.hurvin.workers.dev'

// No message, receipt, cookie, or admin token is sent to probe connectivity.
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
