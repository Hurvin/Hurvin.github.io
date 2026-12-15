import { ensure } from './library.mjs'

async function fetchJson(url) {
	const response = await fetch(url, {
		headers: {
			'User-Agent': 'Hurvin-Studio',
			...(url.includes('qq.com/') ? { Referer: 'https://y.qq.com/' } : {}),
		},
		redirect: 'error',
		signal: AbortSignal.timeout(16000),
	})
	ensure(response.ok, '服务暂时不可用，请检查链接或稍后重试')
	return response.json()
}
function song(item) {
	const mid = item.songmid || item.mid
	const album = item.albummid || item.album?.mid
	ensure(
		[album, mid].every(id => /^[a-z0-9]{14}$/i.test(id)),
		'QQ 音乐未提供歌曲或封面编号',
	)
	return {
		title: item.songname || item.title,
		artist: item.singer.map(s => s.name).join(' / '),
		cover: `https://y.gtimg.cn/music/photo_new/T002R500x500M000${album}.jpg`,
		share_url: `https://y.qq.com/n/ryqq_v2/songDetail/${mid}`,
	}
}
export async function lookup(input) {
	const url = new URL(input)
	ensure(['http:', 'https:'].includes(url.protocol), '请输入 HTTPS 链接')
	if (url.hostname === 'github.com') {
		const repo = url.pathname
			.replace(/\.git$/, '')
			.match(/^\/([\w-]+\/[\w.-]+)\/?$/)?.[1]
		ensure(repo, '请输入 GitHub 项目首页地址')
		const info = await fetchJson(`https://api.github.com/repos/${repo}`).catch(
			async () => {
				const html_url = `https://github.com/${repo}`
				const page = await fetch(html_url, {
					redirect: 'error',
					signal: AbortSignal.timeout(12000),
				})
				ensure(page.ok, '无法获取公开仓库，可直接填写项目资料')
				const description =
					(await page.text()).match(
						/<meta property="og:description" content="([^"]*)"/,
					)?.[1] || ''
				return {
					name: repo.split('/')[1],
					html_url,
					description: description.startsWith('Contribute to ')
						? ''
						: description.split(` - ${repo}`)[0].replaceAll('&amp;', '&'),
				}
			},
		)
		return {
			title: info.name,
			description: info.description || '',
			repo_url: info.html_url,
			preview_url: info.homepage || '',
			badge: info.language || '',
		}
	}
	ensure(url.hostname === 'y.qq.com', '请粘贴 y.qq.com 的歌单或单曲页面地址')
	const playlist =
		url.pathname.match(/\/playlist\/(\d+)\/?$/i)?.[1] ||
		url.searchParams.get('disstid')
	if (playlist && /^\d{1,18}$/.test(playlist)) {
		const result = await fetchJson(
			`https://c.y.qq.com/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg?type=1&json=1&utf8=1&onlysong=0&disstid=${
				playlist
			}&format=json&platform=yqq.json`,
		)
		const data = result.cdlist?.[0]
		ensure(
			data?.songlist?.length && String(data.disstid) === playlist,
			'未读到歌曲，请使用公开歌单的完整链接',
		)
		ensure(
			data.songlist.length === Number(data.songnum),
			'QQ 音乐仅返回了部分曲目，请尝试较短的歌单',
		)
		return {
			title: data.dissname,
			share_url: `https://y.qq.com/n/ryqq_v2/playlist/${playlist}`,
			tracks: data.songlist.map(song),
		}
	}
	const mid =
		url.pathname.match(/\/(?:songDetail|song)\/([a-z0-9]{14})\/?$/i)?.[1] ||
		url.searchParams.get('songmid')
	ensure(
		/^[a-z0-9]{14}$/i.test(mid),
		'请在 QQ 音乐网页版复制歌单或单曲的完整地址',
	)
	const query = {
		comm: { ct: 24, cv: 0, format: 'json', platform: 'yqq.json' },
		songs: {
			method: 'get_song_detail',
			module: 'music.pf_song_detail_svr',
			param: { song_mid: mid },
		},
	}
	const result = await fetchJson(
		`https://u.y.qq.com/cgi-bin/musicu.fcg?format=json&data=${encodeURIComponent(
			JSON.stringify(query),
		)}`,
	)
	const track = result.songs?.data?.track_info
	ensure(track?.mid === mid, '找不到这首歌')
	return { tracks: [song(track)] }
}
