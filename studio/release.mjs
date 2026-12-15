import { execFile } from 'node:child_process'
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	renameSync,
	rmSync,
	statSync,
	writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'
import {
	encode,
	ensure,
	hash,
	library,
	local,
	pathOf,
	picture,
	pictures,
	projectSettings,
} from './library.mjs'

const exec = promisify(execFile)
const env = {
	...process.env,
	GIT_TERMINAL_PROMPT: '0',
	GIT_LITERAL_PATHSPECS: '1',
}
const indexEnv = { ...env, GIT_INDEX_FILE: resolve('.studio/release-index') }
const git = async (args, vars = env) =>
	(
		await exec('git', args, { env: vars, maxBuffer: 8388608, timeout: 60000 })
	).stdout.trimEnd()
const indexed = (...args) => git(args, indexEnv)
const split = output => output.split('\0').filter(Boolean)
const repository = 'Hurvin/Hurvin.github.io'
const branch = 'refs/heads/main'
const pending = '.studio/pending'
const baseFiles = new Set([
	projectSettings,
	'studio/Hurvin Studio.command',
	'src/pages/ask.astro',
	'box/config.mjs',
	'box/media.mjs',
	'box/worker.mjs',
	'box/service.mjs',
	'box/verify.mjs',
	'box/schema.sql',
	'box/wrangler.example.jsonc',
	'box/README.md',
	'.gitignore',
	'.prettierignore',
	'README.md',
	'THIRD_PARTY_NOTICES.md',
	'blog.config.ts',
	'eslint.config.mjs',
	'tsconfig.json',
	'package.json',
	'pnpm-lock.yaml',
	'src/components/Header.astro',
	'src/components/HomeArticles.astro',
	'src/components/EventList.astro',
	'src/content.config.ts',
	'src/layouts/PageLayout.astro',
	'src/consts.ts',
	'src/pages/works.astro',
	'src/utils/folders.ts',
	'src/assets/hurvin-avatar.jpg',
	'content/music.md',
	'content/photography.md',
	'content/events.md',
	...[
		'Card',
		'Folder',
		'FolderGallery',
		'MediaFolders',
		'Slide',
		'WorkFolders',
	].map(name => `src/components/works/${name}.astro`),
])
const managed = /^content\/(?:albums|playlists|events|works)\//
const studioCode = /^studio\/(?:[\w-]+\.mjs|ui\/[\w-]+\.(?:jsx|html|css|js))$/
export async function snapshot() {
	const head = await git(['rev-parse', 'HEAD'])
	const docs = library().filter(item => !item.demo)
	const included = new Set()
	let drafts = 0
	for (const item of docs) {
		if (item.data.draft) {
			drafts++
			continue
		}
		included.add(pathOf(item.type, item.id))
		for (const src of pictures(item.data)) {
			const img = picture(item.type, item.id, src)
			if (img?.startsWith('content/') && !img.includes('/demo/'))
				included.add(img)
		}
	}
	const changes = split(
		await git(['diff', '--name-only', '--no-renames', '-z', 'HEAD', '--']),
	)
	changes.push(
		...split(await git(['ls-files', '-z', '--others', '--exclude-standard'])),
	)
	const tracked = split(await git(['ls-tree', '-rz', '--name-only', head]))
	const removals = tracked.filter(
		file =>
			managed.test(file) &&
			!included.has(file) &&
			(/\.(?:md|yaml)$/.test(file) ||
				/\/media\/[a-f0-9]{32}\.webp$/.test(file)),
	)
	const files = changes.filter(
		file =>
			included.has(file) ||
			baseFiles.has(file) ||
			studioCode.test(file) ||
			/^content\/(?:events|playlists|albums)\/\.gitkeep$/.test(file),
	)
	const ignored = changes.filter(
		f => !files.includes(f) && !removals.includes(f) && !managed.test(f),
	)
	for (const path of files) {
		local(path)
		if (!existsSync(path)) continue
		const stat = statSync(path)
		ensure(
			stat.isFile() && stat.size < 25000000,
			`请检查文件类型或大小 ${path}`,
		)
		if (!/\.(?:png|webp|avif|jpe?g|gif)$/i.test(path)) {
			const source = readFileSync(path, 'utf8')
			ensure(
				!/-----BEGIN [A-Z ]*PRIVATE KEY-----|gh[pousr]_[a-z\d]{30,}|github_pat_\w{30,}|sk-[\w-]{30,}|AKIA[0-9A-Z]{16}|(?:token|password|api_key)\s*[:=]\s*['"][^'"\s]{10,}['"]/i.test(
					source,
				),
				`检测到可能的密钥，请检查 ${path}`,
			)
		}
	}
	await indexed('read-tree', head)
	if (files.length) await indexed('add', '--all', '--', ...files)
	if (removals.length)
		await indexed('update-index', '--force-remove', '--', ...removals)
	const tree = await indexed('write-tree')
	const diff = split(
		await indexed(
			'diff',
			'--cached',
			'--name-status',
			'--no-renames',
			'-z',
			head,
			'--',
		),
	)
	const items = []
	for (let i = 0; i < diff.length; i += 2)
		items.push({ status: diff[i], file: diff[i + 1] })
	const retry = existsSync(pending) && readFileSync(pending, 'utf8') === head
	return { head, tree, token: hash(head + tree), items, drafts, ignored, retry }
}
function copyDraft(entry, site) {
	const file = join(site, pathOf(entry.type, entry.id))
	mkdirSync(dirname(file), { recursive: true })
	writeFileSync(
		file,
		encode({ ...entry, data: { ...entry.data, draft: false } }),
	)
	for (const src of pictures(entry.data)) {
		const img = picture(entry.type, entry.id, src)
		if (!img) continue
		mkdirSync(dirname(join(site, img)), { recursive: true })
		copyFileSync(img, join(site, img))
	}
}
export async function buildSite(previewTarget, release = false) {
	const root = mkdtempSync(resolve('.studio/build-'))
	try {
		await indexed('checkout-index', '--all', `--prefix=${root}/`)
		if (!release) {
			const docs = library()
			const item = docs.find(
				d => d.type === previewTarget.type && d.id === previewTarget.id,
			)
			if (item?.data.draft) copyDraft(item, root)
			if (item?.demo)
				for (const demo of docs.filter(d => d.type === item.type && d.demo))
					copyDraft(demo, root)
		}
		const run = async args => {
			try {
				await exec(process.execPath, args, {
					cwd: root,
					env: {
						...process.env,
						CI: release ? 'true' : '',
						BLOG_SITE_URL: release
							? 'https://hurvin.me'
							: 'http://127.0.0.1:4323',
					},
					timeout: 180000,
					maxBuffer: 8388608,
				})
			} catch (err) {
				throw new Error(
					`构建失败，未发布。\n${`${err.stderr}\n${err.stdout}`.slice(-1600)}`,
				)
			}
		}
		const astro = resolve('node_modules/astro/bin/astro.mjs')
		await run(['scripts/generate-site-assets.mjs'])
		if (release) await run([astro, 'check'])
		await run([astro, 'build'])
		if (!release) {
			const dest = local('.studio/preview')
			rmSync(dest, { recursive: true, force: true })
			renameSync(join(root, 'dist'), dest)
		}
	} finally {
		rmSync(root, { recursive: true, force: true })
	}
}
async function verify() {
	ensure(
		(await git(['symbolic-ref', 'HEAD'])) === branch,
		'请先切换到 main 分支',
	)
	for (const options of [[], ['--push']]) {
		const url = await git(['remote', 'get-url', ...options, '--all', 'origin'])
		ensure(
			/^(?:https:\/\/github\.com\/|git@github\.com:)Hurvin\/Hurvin\.github\.io(?:\.git)?$/.test(
				url,
			),
			'仅允许发布到 Hurvin/Hurvin.github.io',
		)
	}
	ensure(
		!(await git(['diff', '--cached', '--name-only'])),
		'暂存区已有其他改动，请先处理',
	)
	for (const marker of [
		'MERGE_HEAD',
		'CHERRY_PICK_HEAD',
		'rebase-merge',
		'rebase-apply',
	]) {
		ensure(
			!existsSync(await git(['rev-parse', '--git-path', marker])),
			'请先完成 Git 合并或变基',
		)
	}
}
export async function publish(token) {
	await verify()
	const plan = await snapshot()
	ensure(token === plan.token, '文件已更新，请重新核对发布列表')
	ensure(plan.items.length || plan.retry, '没有待发布的内容')
	await git(['fetch', '--no-tags', 'origin', branch])
	const upstream = await git(['rev-parse', 'FETCH_HEAD'])
	ensure(
		upstream === plan.head ||
			(plan.retry && upstream === (await git(['rev-parse', 'HEAD^']))),
		'远程 main 与本地不一致，已停止。请同步并解决冲突后重试。',
	)
	ensure(
		!plan.retry || !plan.items.length || upstream === plan.head,
		'上次推送未完成，请先同步本地提交',
	)
	await buildSite(null, true)
	await verify()
	ensure((await snapshot()).token === token, '构建过程中有文件更新，请重新预览')
	let sha = plan.head
	if (plan.items.length) {
		await indexed('commit', '-m', 'Update Hurvin site from Studio')
		sha = await git(['rev-parse', 'HEAD'])
		writeFileSync(pending, sha)
		await git([
			'reset',
			'--quiet',
			'HEAD',
			'--',
			...plan.items.map(i => i.file),
		])
	}
	try {
		await git(['push', 'origin', `${sha}:${branch}`])
	} catch {
		throw new Error(
			'已生成本地提交，推送失败。请检查 GitHub 登录和远程 main，之后可重试发布。',
		)
	}
	rmSync(pending, { force: true })
	return { sha }
}
export async function deployment(sha) {
	ensure(/^[a-f0-9]{40}$/.test(sha), '提交号不正确')
	const response = await fetch(
		`https://api.github.com/repos/${
			repository
		}/actions/workflows/pages.yml/runs?head_sha=${sha}`,
		{ signal: AbortSignal.timeout(8000) },
	)
	if (!response.ok) return { status: 'unknown' }
	const run = (await response.json()).workflow_runs?.find(
		r => r.head_sha === sha,
	)
	return { status: run?.conclusion || run?.status || 'queued' }
}
