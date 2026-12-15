import { readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'

// Use the homepage avatar as the single source for all site icons.
const avatar = await readFile(
	new URL('../src/assets/hurvin-avatar.jpg', import.meta.url),
)
const icons = [
	['favicon-32.png', 32],
	['apple-touch-icon.png', 180],
	['icon-192.png', 192],
	['icon-512.png', 512],
]
await Promise.all([
	writeFile(
		'public/favicon.svg',
		`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 400 400" width="400" height="400">
  <image width="400" height="400" xlink:href="data:image/jpeg;base64,${avatar.toString('base64')}"/>
</svg>\n`,
	),
	...icons.map(([name, size]) =>
		sharp(avatar).resize(size, size).png().toFile(`public/${name}`),
	),
])
console.log('Generated favicon, touch, and manifest icons')
