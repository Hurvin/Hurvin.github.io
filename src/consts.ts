import type { FooterNav } from './types/footer'
import type { NavEntry } from './types/nav'

export const FOLDER_PREVIEW_COUNT = 5
export const HOME_PAGE_SIZE = 8
export const ARCHIVE_PAGE_SIZE = 10
export const SEARCH_PAGE_SIZE = 30

export const nav: NavEntry[] = [
	{ text: '项目', url: '/works/' },
	{ text: '摄影', url: '/photography/' },
	{ text: '音乐', url: '/music/' },
	{ text: '活动', url: '/events/' },
	{ text: '提问箱', url: '/ask/' },
	{
		title: '更多',
		items: [
			{ text: '关于', url: '/about/' },
			{ text: '文章', url: '/archives/' },
			{ text: '分类', url: '/categories/' },
			{ text: '友链', url: '/friends/' },
			{ text: '订阅', url: '/subscribe/' },
			{ text: 'GitHub', url: 'https://github.com/Hurvin', external: true },
		],
	},
]

export const footerNav = [
	{
		title: '探索',
		items: [
			{ text: 'Atom 订阅', url: '/atom.xml' },
			{ text: 'RSS 订阅', url: '/rss.xml' },
		],
	},
	{
		title: '站点',
		items: [
			{ text: '文章', url: '/archives/' },
			{ text: '分类', url: '/categories/' },
			{ text: '标签', url: '/tags/' },
			{ text: '搜索', url: '/search/' },
			{ text: '友链', url: '/friends/' },
			{ text: '关于', url: '/about/' },
		],
	},
	{
		title: '更多',
		items: [
			{ text: '项目', url: '/works/' },
			{ text: '提问箱', url: '/ask/' },
			{ text: '订阅', url: '/subscribe/' },
		],
	},
] satisfies FooterNav
