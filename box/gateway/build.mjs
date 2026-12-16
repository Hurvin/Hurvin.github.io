import {
	copyFileSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from 'node:fs'
import { resolve } from 'node:path'

// Build from the production Astro output. Keep uploads, drafts, and preview
// routes out of the secondary site. Use a fresh directory for each deployment.
export function buildGateway(root) {
	const dir = resolve(root, 'site')
	mkdirSync(`${dir}/_astro`, { recursive: true })
	copyFileSync('box/gateway/site/_worker.js', `${dir}/_worker.js`)
	copyFileSync('box/gateway/wrangler.jsonc', resolve(root, 'wrangler.jsonc'))
	const html = readFileSync('dist/ask/index.html', 'utf8')
		.replace(/<link [^>]*rel="(?:manifest|sitemap)"[^>]*>/g, '')
		.replace(/(<a\b[^>]+?\bhref=")\/(?!\/)/g, '$1https://hurvin.me/')
	writeFileSync(`${dir}/index.html`, html)
	for (const f of ['favicon.svg', 'favicon-32.png', 'apple-touch-icon.png'])
		copyFileSync(`dist/${f}`, `${dir}/${f}`)
	const files = readdirSync('dist/_astro')
	const assets = new Set(files.filter(name => html.includes(`/_astro/${name}`)))
	for (const name of assets) {
		copyFileSync(`dist/_astro/${name}`, `${dir}/_astro/${name}`)
		if (!/\.(?:css|js)$/.test(name)) continue
		const source = readFileSync(`dist/_astro/${name}`, 'utf8')
		for (const file of files)
			if (source.includes(`./${file}`) || source.includes(`/_astro/${file}`))
				assets.add(file)
	}
}
