import type { FooterNav } from './types/footer'
import type { NavEntry } from './types/nav'

export const FOLDER_PREVIEW_COUNT = 5
export const HOME_PAGE_SIZE = 8
export const ARCHIVE_PAGE_SIZE = 10
export const SEARCH_PAGE_SIZE = 30

const projects = { text: '项目', url: '/works/' }
const photography = { text: '摄影', url: '/photography/' }
const music = { text: '音乐', url: '/music/' }
const events = { text: '活动', url: '/events/' }
const inbox = { text: '提问箱', url: '/ask/' }
const more = {
	title: '更多',
	items: [
		{ text: '关于', url: '/about/' },
		{ text: 'GitHub', url: 'https://github.com/Hurvin', external: true },
	],
}

export const nav: NavEntry[] = [
	projects,
	photography,
	music,
	events,
	inbox,
	more,
]

export const footerNav = [
	{ title: '探索', items: [projects, photography, music] },
	{ title: '互动', items: [events, inbox] },
	more,
] satisfies FooterNav
