import {
	ArrowDown,
	ArrowLeft,
	ArrowUp,
	ArrowUpRight,
	CalendarDays,
	Camera,
	Check,
	ChevronRight,
	CircleAlert,
	CloudUpload,
	Ellipsis,
	ExternalLink,
	Eye,
	FolderOpen,
	GitBranch,
	GripVertical,
	ImagePlus,
	Images,
	Link2,
	LoaderCircle,
	LockKeyhole,
	LockKeyholeOpen,
	Mail,
	Music2,
	Plus,
	Search,
	Trash2,
	X,
} from 'lucide-react'
import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import Inbox from './Inbox'
import './studio.css'

const sections = {
	works: ['项目', '项目', FolderOpen, 'works', 'work'],
	albums: ['摄影', '相册', Camera, 'photography', 'album'],
	playlists: ['音乐', '歌单', Music2, 'music', 'playlist'],
	events: ['活动', '活动', CalendarDays, 'events', ''],
	inbox: ['提问箱', '留言', Mail, 'ask', ''],
}
const key = document.querySelector('meta[name="studio-key"]').content
const home = 'https://hurvin.me'
const runs =
	'https://github.com/Hurvin/Hurvin.github.io/actions/workflows/pages.yml'
async function api(action, data = {}) {
	const res = await fetch(`/api/${action}`, {
		method: 'POST',
		headers: {
			'X-Studio-Key': key,
			'Content-Type':
				action === 'upload' ? 'application/octet-stream' : 'application/json',
		},
		body: action === 'upload' ? data : JSON.stringify(data),
	})
	if (action === 'inbox' && data.action === 'media' && res.ok) return res.blob()
	const result = await res.json()
	if (!res.ok) throw new Error(result.error)
	return result
}
function picture(entry, src) {
	if (!src) return undefined
	if (src.startsWith('https://y.gtimg.cn/')) return src
	return `/picture?${new URLSearchParams({
		type: entry.type,
		id: entry.id,
		src,
		key: key.slice(0, 12),
	})}`
}
function thumbnail(entry) {
	const d = entry.data
	return picture(entry, d.cover || d.photos?.[0]?.src || d.tracks?.[0]?.cover)
}
function detail({ data: d, version }) {
	if (!version) return '编辑中'
	return (
		d.category ||
		d.date ||
		(d.photos ? `${d.photos.length} 张照片` : `${d.tracks.length} 首歌`)
	)
}
function fresh(type) {
	const now = new Date()
	const start = {
		works: { category: '', repo_url: '', description: '' },
		albums: { photos: [] },
		playlists: { tracks: [] },
		events: {
			date: new Date(now.getTime() - now.getTimezoneOffset() * 60000)
				.toISOString()
				.slice(0, 10),
			photos: [],
		},
	}
	return {
		id: `${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
		type,
		data: { title: '', ...start[type] },
		body: '',
	}
}
function normalize(entry) {
	const data = structuredClone(entry.data)
	for (const field of [
		'preview_url',
		'share_url',
		'badge',
		'location',
		'cover',
	])
		if (!data[field]?.trim()) delete data[field]
	for (const track of data.tracks || [])
		if (!track.share_url?.trim()) delete track.share_url
	return { ...entry, data }
}
function validate(entry) {
	const d = entry.data
	if (!d.title.trim()) throw new Error('请填写名称')
	if (
		entry.type === 'works' &&
		(!d.repo_url.trim() || !d.category.trim() || !d.description.trim())
	)
		throw new Error('请填写项目分类、简介和仓库地址')
	if (entry.type === 'events' && !d.date) throw new Error('请选择活动日期')
	if (entry.type === 'albums' && !d.photos.length)
		throw new Error('请至少添加一张照片')
	if (d.photos?.some(p => !p.alt.trim()))
		throw new Error('请为每一张照片填写图片说明')
	if (
		d.tracks &&
		(!d.tracks.length || d.tracks.some(t => !t.artist.trim() || !t.cover))
	)
		throw new Error('请至少添加一首歌曲，并补充歌手和封面')
}
function Field({ label, value, onChange, area = false, note, ...props }) {
	const Tag = area ? 'textarea' : 'input'
	return (
		<label className="field">
			<span>
				{label} {note && <small>{note}</small>}
			</span>
			<Tag
				{...props}
				value={value ?? ''}
				onChange={e => onChange(e.target.value)}
			/>
		</label>
	)
}
function Picker({ multiple = false, onFiles, children, styleName = '' }) {
	const file = useRef()
	return (
		<>
			<input
				type="file"
				hidden
				multiple={multiple}
				accept="image/png,image/jpeg,image/webp,image/avif"
				ref={file}
				onChange={e => {
					onFiles([...e.target.files])
					e.target.value = ''
				}}
			/>
			<button
				type="button"
				className={styleName}
				onClick={() => file.current.click()}
			>
				{children}
			</button>
		</>
	)
}
function SortRow({ index, move, remove, count, children }) {
	return (
		<div
			className="sortRow"
			onDragOver={e => e.preventDefault()}
			onDrop={e => {
				const from = e.dataTransfer.getData('application/x-studio')
				if (from) {
					e.preventDefault()
					move(Number(from), index)
				}
			}}
		>
			<span
				className="grip"
				title="拖动排序"
				draggable
				onDragStart={e => {
					e.dataTransfer.setData('application/x-studio', String(index))
					e.dataTransfer.effectAllowed = 'move'
				}}
			>
				<GripVertical size={16} />
			</span>
			{children}
			<div className="rowButtons">
				<button
					aria-label="上移"
					title="上移"
					disabled={!index}
					onClick={() => move(index, index - 1)}
				>
					<ArrowUp />
				</button>
				<button
					aria-label="下移"
					title="下移"
					disabled={index === count - 1}
					onClick={() => move(index, index + 1)}
				>
					<ArrowDown />
				</button>
				<button
					className="danger"
					title="移除"
					aria-label="移除"
					onClick={() => remove(index)}
				>
					<X />
				</button>
			</div>
		</div>
	)
}
function Editor({ entry, setEntry, run, notify }) {
	const { data: d, type } = entry
	const set = patch => setEntry({ ...entry, data: { ...d, ...patch } })
	const [url, setUrl] = useState('')
	const [filter, setFilter] = useState('')
	const [drop, setDrop] = useState(false)
	const [expanded, setExpanded] = useState(null)
	const items = d.photos || d.tracks
	const update = list => set(d.tracks ? { tracks: list } : { photos: list })
	const edit = (index, patch) =>
		update(items.map((row, i) => (index === i ? { ...row, ...patch } : row)))
	function move(from, to) {
		if (from === to || !items[from] || !items[to]) return
		const list = items.slice()
		list.splice(to, 0, ...list.splice(from, 1))
		update(list)
		setExpanded(null)
	}
	function remove(i) {
		update(items.filter((_, j) => j !== i))
		setExpanded(null)
	}
	const field = (name, label, props = {}) => (
		<Field
			label={label}
			value={d[name]}
			onChange={v => set({ [name]: v })}
			{...props}
		/>
	)
	const upload = (files, track) =>
		files.length &&
		run('正在处理图片', async () => {
			if (type === 'works' || track !== undefined) {
				const { src } = await api('upload', files[0])
				if (track !== undefined) edit(track, { cover: src })
				else set({ cover: src })
			} else {
				const photos = [...d.photos]
				for (const file of files) {
					const { src } = await api('upload', file)
					photos.push({
						src,
						alt: `${d.title || '照片'} · ${photos.length + 1}`,
						title: '',
					})
				}
				set({ photos })
			}
		})
	function onDrop(e) {
		e.preventDefault()
		setDrop(false)
		const files = [...e.dataTransfer.files]
		if (files.length) upload(files)
	}
	const github = () =>
		run('正在读取仓库', async () => {
			const result = await api('import', { url: d.repo_url })
			if (!result.repo_url) throw new Error('请输入 GitHub 项目地址')
			set(
				Object.fromEntries(
					Object.entries(result).filter(([k, v]) => v && !d[k]),
				),
			)
			notify('已补充公开仓库资料，请检查项目名称和简介')
		})
	const importMusic = () =>
		run('正在读取 QQ 音乐', async () => {
			const result = await api('import', { url })
			if (!result.tracks) throw new Error('请输入 QQ 音乐链接')
			const exists = new Set(d.tracks.map(t => t.share_url))
			const added = result.tracks.filter(t => !exists.has(t.share_url))
			const tracks = [...d.tracks, ...added]
			set({
				title: d.title || result.title || '',
				share_url: d.share_url || result.share_url,
				tracks,
			})
			setUrl('')
			setFilter('')
			notify(
				added.length ? `已添加 ${added.length} 首歌曲` : '歌单中已有这些歌曲',
			)
		})
	const body = (
		<Field
			label={type === 'works' ? '项目介绍' : '活动记录'}
			note="Markdown"
			area
			rows={9}
			placeholder="写下更多细节…"
			value={entry.body}
			onChange={body => setEntry({ ...entry, body })}
		/>
	)
	const dropProps = {
		onDragOver: e => {
			e.preventDefault()
			setDrop(true)
		},
		onDragLeave: () => setDrop(false),
		onDrop,
	}
	if (type === 'works')
		return (
			<>
				<div className={`hero ${drop ? 'drag' : ''}`} {...dropProps}>
					{d.cover ? (
						<img alt={d.title} src={thumbnail(entry)} />
					) : (
						<ImagePlus size={38} />
					)}
					<div>
						<Picker onFiles={upload}>
							<ImagePlus />
							{d.cover ? '更换封面' : '上传封面'}
						</Picker>
						{d.cover && (
							<button
								aria-label="移除封面"
								onClick={() => set({ cover: undefined })}
							>
								<X />
							</button>
						)}
					</div>
				</div>
				<div className="pair">
					{field('title', '项目名称', { placeholder: '输入项目名称' })}
					{field('category', '分类', { placeholder: '例如，开发工具' })}
				</div>
				{field('description', '项目简介', {
					area: true,
					rows: 2,
					placeholder: '用一句话介绍这个项目',
				})}
				<div className="inline">
					{field('repo_url', 'GitHub 仓库', {
						placeholder: 'https://github.com/…',
						type: 'url',
					})}
					<button className="sub" disabled={!d.repo_url} onClick={github}>
						<GitBranch />
						读取资料
					</button>
				</div>
				<div className="pair">
					{field('preview_url', '演示链接', {
						note: '选填',
						placeholder: 'https://…',
					})}
					{field('badge', '标签', { note: '选填', placeholder: '技术或平台' })}
				</div>
				{body}
				<details>
					<summary>文件夹底部标题</summary>
					<div className="fields">
						{[
							['cover', '封面'],
							['note', '介绍'],
							['repo', '仓库'],
						].map(([k, text]) => (
							<Field
								key={k}
								value={d.captions?.[k]}
								label={text}
								placeholder={
									k === 'cover' && d.captions?.cover === undefined
										? '默认显示项目名'
										: '不显示'
								}
								onChange={v => set({ captions: { ...d.captions, [k]: v } })}
							/>
						))}
						<button
							className="link"
							onClick={() => set({ captions: undefined })}
						>
							恢复默认
						</button>
					</div>
				</details>
			</>
		)
	if (type === 'playlists')
		return (
			<>
				<div className="inline">
					{
						<Field
							label="从 QQ 音乐导入"
							value={url}
							onChange={setUrl}
							placeholder="粘贴 y.qq.com 歌单或单曲链接"
							onKeyDown={e => {
								if (e.key === 'Enter' && url) importMusic()
							}}
						/>
					}
					<button className="sub" disabled={!url} onClick={importMusic}>
						<Link2 />
						导入
					</button>
				</div>
				{field('title', '歌单名称', { placeholder: '为歌单取个名字' })}
				{field('share_url', '整张歌单链接', {
					note: '选填',
					placeholder: 'https://y.qq.com/…',
				})}
				<div className="section">
					<h3>
						歌曲 <small>{items.length}</small>
					</h3>
					<button
						className="link"
						onClick={() => {
							setFilter('')
							update([{ title: '', artist: '', cover: '' }, ...items])
							setExpanded(0)
						}}
					>
						<Plus />
						手动添加
					</button>
				</div>
				{items.length > 6 && (
					<SearchBox
						value={filter}
						onChange={setFilter}
						placeholder="搜索歌曲或歌手"
					/>
				)}
				<div className="rows">
					{items.map(
						(track, i) =>
							[track.title, track.artist]
								.join(' ')
								.toLowerCase()
								.includes(filter.trim().toLowerCase()) && (
								<React.Fragment key={i}>
									<SortRow {...{ index: i, move, remove, count: items.length }}>
										<button
											className="song"
											onClick={() => setExpanded(expanded === i ? null : i)}
										>
											{track.cover ? (
												<img
													loading="lazy"
													alt=""
													src={picture(entry, track.cover)}
												/>
											) : (
												<Music2 />
											)}
											<span>
												<b>{track.title || '未命名歌曲'}</b>
												<small>{track.artist || '填写歌手'}</small>
											</span>
											<ChevronRight className={expanded === i ? 'open' : ''} />
										</button>
									</SortRow>
									{expanded === i && (
										<div className="fields inner">
											<div className="pair">
												<Field
													label="歌名"
													value={track.title}
													onChange={title => edit(i, { title })}
												/>
												<Field
													label="歌手"
													value={track.artist}
													onChange={artist => edit(i, { artist })}
												/>
											</div>
											<Field
												label="单曲链接"
												value={track.share_url}
												placeholder="https://y.qq.com/…"
												onChange={share_url => edit(i, { share_url })}
											/>
											<div className="row">
												<Picker
													styleName="sub"
													onFiles={files => upload(files, i)}
												>
													<ImagePlus />
													{track.cover ? '更换封面' : '上传封面'}
												</Picker>
												{track.share_url?.startsWith('https://') && (
													<a
														className="link"
														href={track.share_url}
														target="_blank"
														rel="noreferrer"
													>
														打开单曲
														<ArrowUpRight />
													</a>
												)}
											</div>
										</div>
									)}
								</React.Fragment>
							),
					)}
				</div>
			</>
		)
	return (
		<>
			{field('title', type === 'albums' ? '相册名称' : '活动名称', {
				placeholder: type === 'albums' ? '为相册取个名字' : '输入活动名称',
			})}
			{type === 'events' && (
				<>
					<div className="pair">
						{field('date', '日期', { type: 'date' })}
						{field('location', '地点', {
							note: '选填',
							placeholder: '城市或场地',
						})}
					</div>
					{body}
				</>
			)}
			<div className="section">
				<h3>
					照片 <small>{items.length}</small>
				</h3>
				<small>拖动排序 · 首张作为封面</small>
			</div>
			<div className={`drop ${drop ? 'drag' : ''}`} {...dropProps}>
				<Picker styleName="link" multiple onFiles={upload}>
					<Images size={26} />
					选择照片或拖到这里
				</Picker>
				<small>JPG、PNG、WebP、AVIF · 每张最多 25 MB</small>
			</div>
			<div className="rows">
				{items.map((photo, i) => (
					<SortRow key={i} {...{ index: i, move, remove, count: items.length }}>
						<img
							loading="lazy"
							className="photo"
							src={picture(entry, photo.src)}
							alt={photo.alt}
						/>
						<div className="photoFields">
							<input
								aria-label="照片标题"
								placeholder="照片标题（选填）"
								value={photo.title || ''}
								onChange={e => edit(i, { title: e.target.value })}
							/>
							<input
								aria-label="图片说明"
								placeholder="图片说明，供屏幕阅读器使用"
								value={photo.alt}
								onChange={e => edit(i, { alt: e.target.value })}
							/>
						</div>
					</SortRow>
				))}
			</div>
		</>
	)
}
function SearchBox({ value, onChange, placeholder }) {
	return (
		<div className="search">
			<Search size={16} />
			<input
				type="search"
				aria-label={placeholder}
				placeholder={placeholder}
				value={value}
				onChange={e => onChange(e.target.value)}
			/>
		</div>
	)
}
function Sheet({ close, children }) {
	const ref = useRef()
	useEffect(() => {
		ref.current.showModal()
	}, [])
	return (
		<dialog
			ref={ref}
			onCancel={e => {
				e.preventDefault()
				close()
			}}
		>
			<button className="dismiss" aria-label="关闭" onClick={close}>
				<X />
			</button>
			{children}
		</dialog>
	)
}
function Status({ sha }) {
	const [status, setStatus] = useState('queued')
	useEffect(() => {
		let stopped = false
		let timer
		async function poll() {
			const result = await api('status', { sha }).catch(() => ({
				status: 'unknown',
			}))
			if (stopped) return
			setStatus(result.status)
			if (
				['queued', 'requested', 'in_progress', 'waiting', 'pending'].includes(
					result.status,
				)
			)
				timer = setTimeout(poll, 12000)
		}
		timer = setTimeout(poll, 3500)
		return () => {
			stopped = true
			clearTimeout(timer)
		}
	}, [sha])
	return (
		<>
			<h2>{status === 'success' ? '已部署到 hurvin.me' : '已推送至 main'}</h2>
			<p>
				{status === 'success'
					? 'GitHub Pages 部署完成。'
					: status === 'unknown'
						? '暂时无法获取部署状态，请在 Actions 查看。'
						: ['failure', 'cancelled', 'timed_out'].includes(status)
							? '部署没有完成，请查看 Actions 日志。'
							: '正在等待 GitHub Pages 部署，完成后会更新状态。'}
			</p>
			<div className="row">
				<a className="link" href={runs} target="_blank" rel="noreferrer">
					查看 Actions <ExternalLink />
				</a>
				<a className="primary" href={home} target="_blank" rel="noreferrer">
					打开网站 <ArrowUpRight />
				</a>
			</div>
		</>
	)
}
function App() {
	const [docs, setDocs] = useState([])
	const [locked, setLocked] = useState(true)
	const changeLock = value =>
		run('正在保存设置', async () => {
			const result = await api('project-lock', { locked: value })
			setLocked(result.locked)
			notify(
				result.locked
					? '已锁定全部项目，发布后生效'
					: '已解锁全部项目，发布后生效',
			)
		})
	const [type, setType] = useState('works')
	const [entry, setEntry] = useState(null)
	const [query, setQuery] = useState('')
	const [busy, setBusy] = useState('')
	const [message, setMessage] = useState(null)
	const [modal, setModal] = useState(null)
	const [mobile, setMobile] = useState(false)
	const timer = useRef()
	const editor = useRef()
	const rows = (list, kind) => {
		const all = list.filter(d => d.type === kind)
		return all.some(d => !d.demo) ? all.filter(d => !d.demo) : all
	}
	const list = rows(docs, type)
	const visible = entry && !entry.version ? [entry, ...list] : list
	const filtered = visible.filter(item =>
		`${item.data.title} ${detail(item)}`
			.toLowerCase()
			.includes(query.trim().toLowerCase()),
	)
	const [label, noun, Icon, path, prefix] = sections[type]
	const original = entry && docs.find(d => d.type === type && d.id === entry.id)
	const dirty =
		entry && !entry.demo && JSON.stringify(original) !== JSON.stringify(entry)
	function notify(text, error = false) {
		clearTimeout(timer.current)
		setMessage({ text, error })
		timer.current = setTimeout(setMessage, error ? 12000 : 3000, null)
	}
	async function run(text, fn) {
		if (busy) return
		setBusy(text)
		setMessage(null)
		try {
			await fn()
		} catch (e) {
			setModal(null)
			notify(e.message, true)
		} finally {
			setBusy('')
		}
	}
	async function refresh() {
		const data = await api('library')
		setDocs(data)
		return data
	}
	useEffect(() => {
		run('正在读取内容', async () => {
			setLocked((await api('project-lock')).locked)
			setEntry(rows(await refresh(), 'works')[0] || null)
		})
	}, [])
	useEffect(() => {
		const warn = e => {
			if (dirty || busy) {
				e.preventDefault()
				e.returnValue = true
			}
		}
		const keydown = e => {
			if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
				e.preventDefault()
				if (dirty && !modal) run('正在保存', save)
			}
		}
		window.addEventListener('beforeunload', warn)
		window.addEventListener('keydown', keydown)
		return () => {
			window.removeEventListener('beforeunload', warn)
			window.removeEventListener('keydown', keydown)
		}
	})
	const clear = () =>
		// eslint-disable-next-line no-alert -- Also works when leaving a form with the keyboard.
		!dirty || window.confirm('当前更改还没有保存，放弃这些更改吗？')
	const select = (item, open = true) => {
		if (!clear()) return
		setEntry(item)
		setMobile(open)
		setMessage(null)
		if (editor.current) editor.current.scrollTop = 0
		window.scrollTo(0, 0)
	}
	const switchTo = kind => {
		if (!clear()) return
		setType(kind)
		setQuery('')
		setEntry(rows(docs, kind)[0] || null)
		setMobile(false)
		setMessage(null)
		if (editor.current) editor.current.scrollTop = 0
	}
	async function save() {
		if (!dirty) return entry
		validate(entry)
		const result = await api('save', normalize(entry))
		setEntry(result)
		setQuery('')
		await refresh()
		notify('已保存到本地')
		return result
	}
	const preview = () =>
		run('正在构建预览', async () => {
			const item = await save()
			await api('preview', { type, id: item?.id })
			const fragment =
				item && !(type === 'works' && locked)
					? `#${prefix ? `${prefix}=` : ''}${encodeURIComponent(item.id)}`
					: ''
			const url = `http://127.0.0.1:4323/${path}/${fragment}`
			setModal({ preview: url, draft: item?.data.draft, demo: item?.demo })
		})
	const release = () =>
		run('正在核对改动', async () => {
			if (dirty) throw new Error('请先保存或放弃编辑中的更改')
			setModal({ plan: await api('plan') })
		})
	const plan = modal?.plan
	const create = () => {
		setQuery('')
		select(fresh(type))
	}
	const cancel = () => {
		if (!busy) setModal(null)
	}
	return (
		<>
			<div inert={!!busy || !!modal}>
				<header className="top">
					<div className="bar">
						<div className="brand">
							<img src="/avatar.jpg" alt="" />
							Hurvin Studio
						</div>
						<nav>
							{Object.entries(sections).map(([name, [text, , SymbolIcon]]) => (
								<button
									key={name}
									aria-current={name === type ? 'page' : undefined}
									onClick={() => switchTo(name)}
								>
									<SymbolIcon />
									{text}
								</button>
							))}
						</nav>
						<div className="actions">
							<button
								className="sub"
								onClick={preview}
								title={dirty ? '保存并预览当前内容' : '预览当前栏目'}
							>
								<Eye />
								{dirty ? '保存并预览' : '预览'}
							</button>
							<button className="primary" onClick={release}>
								<CloudUpload />
								发布
							</button>
						</div>
					</div>
				</header>
				{type === 'inbox' ? (
					<Inbox api={api} run={run} notify={notify} />
				) : (
					<main className={mobile ? 'editing' : ''}>
						<aside>
							<div className="section">
								<h1>
									{label}
									<small>{list.length}</small>
								</h1>
								<button className="link" onClick={create}>
									<Plus />
									新建{noun}
								</button>
							</div>
							{type === 'works' && (
								<label className="switch project-lock">
									{locked ? <LockKeyhole /> : <LockKeyholeOpen />}
									<span>
										锁定项目文件夹
										<small>
											{locked ? '点击时提示建设中' : '访客可打开项目详情'}
										</small>
									</span>
									<input
										type="checkbox"
										role="switch"
										aria-label="锁定项目文件夹"
										checked={locked}
										onChange={event => changeLock(event.target.checked)}
									/>
								</label>
							)}
							<SearchBox
								placeholder={`搜索${noun}`}
								value={query}
								onChange={setQuery}
							/>
							<div className="list">
								{filtered.map(doc => (
									<button
										key={doc.id}
										aria-current={entry?.id === doc.id ? 'true' : undefined}
										className="listItem"
										onClick={() => {
											if (entry?.id === doc.id) setMobile(true)
											else select(doc)
										}}
									>
										{thumbnail(doc) ? (
											<img alt="" src={thumbnail(doc)} />
										) : (
											<span className="missing">
												<Icon />
											</span>
										)}
										<span className="info">
											<b>{doc.data.title || `新建${noun}`}</b>
											<small>
												{detail(doc)}
												{doc.demo
													? ' · 本地示例'
													: doc.data.draft
														? ' · 草稿'
														: ''}
											</small>
										</span>
										{dirty && entry?.id === doc.id ? <i /> : <ChevronRight />}
									</button>
								))}
								{!filtered.length && (
									<p className="none">
										{list.length ? '没有匹配的结果' : `还没有${noun}`}
									</p>
								)}
							</div>
							<div className="local">
								<i />
								仅本机
								<a href={home} target="_blank" rel="noreferrer">
									hurvin.me <ArrowUpRight />
								</a>
							</div>
						</aside>
						<section className="panel" ref={editor}>
							{entry ? (
								<>
									<div className="toolbar">
										<button
											className="back"
											aria-label="返回列表"
											onClick={() => setMobile(false)}
										>
											<ArrowLeft />
										</button>
										<div className="editorTitle">
											<h2>
												{entry.demo ? '示例' : entry.version ? '编辑' : '新建'}
												{noun}
											</h2>
											{!entry.demo && (
												<small>
													{dirty ? (
														'未保存'
													) : (
														<>
															<Check />
															已保存
														</>
													)}
												</small>
											)}
										</div>
										{!entry.demo && (
											<div className="actions">
												<label
													className="switch"
													title="草稿仅供本地预览，不会发布"
												>
													<input
														type="checkbox"
														role="switch"
														checked={!!entry.data.draft}
														onChange={e =>
															setEntry({
																...entry,
																data: {
																	...entry.data,
																	draft: e.target.checked,
																},
															})
														}
													/>
													草稿
												</label>
												<button
													className="primary"
													disabled={!dirty}
													onClick={() => run('正在保存', save)}
												>
													保存
												</button>
												<button
													className="more"
													title="更多操作"
													aria-label="更多操作"
													onClick={() => setModal({ options: true })}
												>
													<Ellipsis />
												</button>
											</div>
										)}
									</div>
									<div key={entry.id} className="fields editor">
										{entry.demo ? (
											<>
												<div className="sample">
													<img src={thumbnail(entry)} alt={entry.data.title} />
													<h2>{entry.data.title}</h2>
													<p>
														这是本地示例，不会发布到网站。新建自己的{noun}
														后，示例会自动隐藏。
													</p>
													<button className="primary" onClick={create}>
														<Plus />
														新建{noun}
													</button>
												</div>
											</>
										) : (
											<Editor {...{ entry, setEntry, run, notify }} />
										)}
									</div>
								</>
							) : (
								<div className="empty">
									<Icon />
									<h2>
										添加第一{type === 'events' ? '条' : '个'}
										{noun}
									</h2>
									<p>
										{type === 'events'
											? '记录时间、地点、现场照片和见闻。'
											: '创建后即可预览和发布。'}
									</p>
									<button className="primary" onClick={create}>
										<Plus />
										新建{noun}
									</button>
								</div>
							)}
						</section>
					</main>
				)}
			</div>
			{modal && (
				<Sheet close={cancel}>
					{modal.options && (
						<>
							<h2>{entry.data.title || `未命名${noun}`}</h2>
							<p>
								放弃修改会恢复到上次保存的版本。删除后的文件保存在本地备份中，下次发布才会从网站移除。
							</p>
							<div className="row">
								{entry.version && (
									<button
										className="danger sub"
										onClick={() => setModal({ confirmDelete: true })}
									>
										<Trash2 />
										删除{noun}
									</button>
								)}
								<button
									className="sub"
									disabled={!dirty}
									onClick={() => {
										setEntry(original || list[0] || null)
										if (!original) setMobile(false)
										cancel()
									}}
								>
									放弃修改
								</button>
							</div>
						</>
					)}
					{modal.confirmDelete && (
						<>
							<h2>删除「{entry.data.title}」？</h2>
							<p>这会同时放弃未保存的更改。</p>
							<div className="row">
								<button className="sub" onClick={cancel}>
									取消
								</button>
								<button
									className="remove"
									onClick={() =>
										run('正在移到备份', async () => {
											await api('delete', entry)
											setEntry(rows(await refresh(), type)[0] || null)
											setQuery('')
											setMobile(false)
											setModal(null)
											notify('已删除，原文件已备份')
										})
									}
								>
									确认删除
								</button>
							</div>
						</>
					)}
					{modal.preview && (
						<>
							<h2>预览已就绪</h2>
							<p>
								{modal.draft
									? '当前预览包含所选草稿，发布时会跳过草稿。'
									: modal.demo
										? '本地示例仅用于预览。'
										: '预览使用本地保存的内容，线上网站未改变。'}
							</p>
							<div className="row">
								<a
									href="http://127.0.0.1:4323/"
									className="sub"
									target="_blank"
									rel="noreferrer"
								>
									查看首页
									<ArrowUpRight />
								</a>
								<a
									href={modal.preview}
									className="primary"
									target="_blank"
									rel="noreferrer"
								>
									预览{label}
									<ArrowUpRight />
								</a>
							</div>
						</>
					)}
					{plan && (
						<>
							<h2>发布到 hurvin.me</h2>
							<p>
								将检查并构建以下改动，提交到 Hurvin/Hurvin.github.io 的 main
								分支，由 GitHub Pages 部署。
							</p>
							<div className="section">
								<b>{plan.items.length} 个文件</b>
								<small>排除 {plan.drafts} 条草稿与本地示例</small>
							</div>
							{plan.items.length > 0 ? (
								<div className="changes">
									{plan.items.map(({ status, file }) => (
										<div key={file}>
											<b className={`status${status}`}>
												{{ M: '修改', A: '新增', D: '移除' }[status] || status}
											</b>
											{file}
										</div>
									))}
								</div>
							) : (
								<p>
									{plan.retry ? '上次提交尚未推送。' : '目前没有待发布的更改。'}
								</p>
							)}
							{plan.drafts > 0 && (
								<p>
									已发布的内容改为草稿后，线上对应文件会被移除，原稿保留在本机。
								</p>
							)}
							{!!plan.ignored.length && (
								<details>
									<summary>
										另有 {plan.ignored.length} 个无关改动，未纳入发布
									</summary>
									{plan.ignored.join('、')}
								</details>
							)}
							<div className="row end">
								<button className="sub" onClick={cancel}>
									取消
								</button>
								<button
									className="primary"
									disabled={!plan.items.length && !plan.retry}
									onClick={() => {
										setModal(null)
										run('正在检查、构建并推送', async () =>
											setModal(await api('publish', { token: plan.token })),
										)
									}}
								>
									<CloudUpload />
									{plan.retry ? '重试发布' : '确认发布'}
								</button>
							</div>
						</>
					)}
					{modal.sha && <Status sha={modal.sha} />}
				</Sheet>
			)}
			{busy && (
				<div className="shade">
					<span role="status">
						<LoaderCircle />
						{busy}…
					</span>
				</div>
			)}
			{message && (
				<button
					className={`toast ${message.error ? 'error' : ''}`}
					role="status"
					onClick={() => setMessage(null)}
				>
					{message.error ? <CircleAlert /> : <Check />}
					{message.text}
					<X />
				</button>
			)}
		</>
	)
}
createRoot(document.getElementById('root')).render(<App />)
