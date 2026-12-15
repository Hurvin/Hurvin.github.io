import type { APIRoute } from 'astro'
import blogConfig from '../../blog.config'
import { aiConfig } from '../utils/ai'
import {
	getArticleDescription,
	getArticles,
	getArticleUrl,
} from '../utils/article'
import { absoluteUrl } from '../utils/link'
import { siteOrigin } from '../utils/site'

/** llmstxt.org 站点索引：H1 站点名 + 引用块摘要 + 分节链接清单，供智能体发现站点内容 */
export const GET: APIRoute = async () => {
	if (!aiConfig.llmsTxt) return new Response(null, { status: 404 })

	const articles = await getArticles()
	const { copyright } = blogConfig
	const postLines = articles.map(
		article =>
			`- [${article.data.title}](${absoluteUrl(getArticleUrl(article), siteOrigin)}): ${getArticleDescription(article)} (${article.data.date})`,
	)
	const content = [
		`# ${blogConfig.title}`,
		'',
		`> ${blogConfig.description}`,
		'',
		`- Author: ${blogConfig.author.name}`,
		`- Site: ${siteOrigin}`,
		`- Language: ${blogConfig.language}`,
		...(copyright.license
			? [`- Article license: ${copyright.license} ${copyright.url}`.trim()]
			: []),
		`- Sitemap: ${absoluteUrl('/sitemap-index.xml', siteOrigin)}`,
		`- Full content: ${absoluteUrl('/llms-full.txt', siteOrigin)}`,
		'',
		'## Pages',
		'',
		`- [About](${absoluteUrl('/about/', siteOrigin)}): 关于站点与作者`,
		`- [Works](${absoluteUrl('/works/', siteOrigin)}): 项目作品集`,
		`- [Photography](${absoluteUrl('/photography/', siteOrigin)}): 摄影`,
		`- [Music](${absoluteUrl('/music/', siteOrigin)}): 音乐`,
		`- [Events](${absoluteUrl('/events/', siteOrigin)}): 活动`,
		`- [Ask](${absoluteUrl('/ask/', siteOrigin)}): 提问箱`,
		// 无文章时省略空的 Posts 分节
		...(postLines.length > 0 ? ['', '## Posts', '', ...postLines] : []),
	].join('\n')
	return new Response(content, {
		headers: {
			'Content-Type': 'text/plain; charset=utf-8',
			'Cache-Control': 'public, max-age=3600',
		},
	})
}
