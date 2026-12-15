import avatar from '../assets/hurvin-avatar.jpg'

// Astro fingerprints the avatar, so changing it also refreshes cached icon URLs.
export function siteIcon(path: string) {
	return `${path}?v=${avatar.src.split('/').pop()}`
}
