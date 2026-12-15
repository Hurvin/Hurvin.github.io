import { LockKeyhole, Mail, RotateCw, Send, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'

const date = value =>
	new Date(value).toLocaleString('zh-CN', {
		dateStyle: 'medium',
		timeStyle: 'short',
	})
function Attachment({ file, index, load }) {
	const [url, setUrl] = useState('')
	const [loading, setLoading] = useState(false)
	const [failure, setFailure] = useState(false)
	const video = file.type.startsWith('video/')
	useEffect(
		() => () => {
			if (url) URL.revokeObjectURL(url)
		},
		[url],
	)
	async function show() {
		setLoading(true)
		try {
			const blob = await load()
			setUrl(URL.createObjectURL(blob))
		} catch {
			setFailure(true)
		} finally {
			setLoading(false)
		}
	}
	if (url)
		return video ? (
			<video controls playsInline src={url} />
		) : (
			<img src={url} alt={`附件 ${index + 1}`} />
		)
	return (
		<button type="button" className="sub" disabled={loading} onClick={show}>
			{loading
				? '加载中…'
				: failure
					? '重新加载'
					: video
						? '查看视频'
						: '查看图片'}{' '}
			· {(file.size / 1024 / 1024).toFixed(2)} MB
		</button>
	)
}
function Letter({ row, change, load }) {
	const [reply, setReply] = useState(row.reply || '')
	const [confirm, setConfirm] = useState(false)
	return (
		<article className="letter">
			<div className="section">
				<b>{row.name || '匿名'}</b>
				<small>{date(row.created)}</small>
			</div>
			<p>{row.message}</p>
			{row.media?.length > 0 && (
				<div className="letter-media">
					{row.media.map((file, i) => (
						<Attachment
							key={i}
							file={file}
							index={i}
							load={() => load(row.id, i)}
						/>
					))}
				</div>
			)}
			<label className="field">
				<span>
					{row.reply ? '已回复' : '待回复'}
					{row.answered && <small>{date(row.answered)}</small>}
				</span>
				<textarea
					value={reply}
					maxLength={4000}
					rows={3}
					autoComplete="off"
					placeholder="只有持有这条留言查询码的人能查看回复。"
					onChange={e => setReply(e.target.value)}
				/>
			</label>
			<div className="section">
				{confirm ? (
					<div className="actions">
						<button className="danger" onClick={() => change('delete', row)}>
							确认永久删除
						</button>
						<button onClick={() => setConfirm(false)}>取消</button>
					</div>
				) : (
					<button className="danger" onClick={() => setConfirm(true)}>
						<Trash2 />
						删除
					</button>
				)}
				<button
					className="primary"
					disabled={!reply.trim() || reply.trim() === row.reply}
					onClick={() => change('reply', row, reply.trim())}
				>
					<Send />
					{row.reply ? '更新回复' : '发送回复'}
				</button>
			</div>
		</article>
	)
}
export default function Inbox({ api, run, notify }) {
	const [state, setState] = useState()
	const [session, setSession] = useState('')
	const [online, setOnline] = useState(false)
	const [rows, setRows] = useState([])
	const [more, setMore] = useState(false)
	const [error, setError] = useState('')
	const [pending, setPending] = useState(false)
	const [password, setPassword] = useState('')
	const [repeat, setRepeat] = useState('')
	const request = data => api('inbox', data)
	function lock() {
		setRows([])
		setSession('')
		setPassword('')
		setRepeat('')
		setError('')
		setMore(false)
	}
	useEffect(() => {
		request({ action: 'state' })
			.then(setState)
			.catch(e => setError(e.message))
	}, [])
	useEffect(() => {
		if (!session) return
		const timeout = setTimeout(lock, 15 * 60000)
		window.addEventListener('pagehide', lock)
		return () => {
			clearTimeout(timeout)
			window.removeEventListener('pagehide', lock)
			request({ session, action: 'lock' }).catch(() => {})
		}
	}, [session])
	async function load(token, remote, before) {
		const data = await request({
			action: 'list',
			online: remote,
			before,
			session: token,
		})
		setRows(old => (before ? [...old, ...data.rows] : data.rows))
		setMore(data.more)
	}
	const select = remote =>
		run('正在读取留言', async () => {
			setError('')
			setRows([])
			setMore(false)
			setOnline(remote)
			try {
				await load(session, remote)
			} catch (e) {
				setError(e.message)
			}
		})
	function unlock(e) {
		e.preventDefault()
		if (state.setup && password !== repeat) {
			setError('两次输入的密码不一致')
			return
		}
		run('正在解锁', async () => {
			setError('')
			try {
				const auth = await request({
					action: 'unlock',
					password,
					setup: state.setup,
				})
				setPassword('')
				setRepeat('')
				setSession(auth.session)
				setState({ ...state, setup: false })
				setOnline(auth.online)
				await load(auth.session, auth.online)
			} catch (err) {
				setError(err.message)
			}
		})
	}
	function change(action, row, reply) {
		run(action === 'delete' ? '正在删除' : '正在保存回复', async () => {
			const result = await request({
				session,
				online,
				action,
				reply,
				id: row.id,
				answered: row.answered,
			})
			setRows(list =>
				action === 'delete'
					? list.filter(x => x.id !== row.id)
					: list.map(x =>
							x.id === row.id ? { ...x, reply, answered: result.answered } : x,
						),
			)
			notify(
				action === 'delete'
					? '已删除，查询码已失效'
					: '已回复，提问者可凭查询码查看',
			)
		})
	}
	const subset = rows.filter(row => !pending || !row.reply)
	if (!session)
		return (
			<main className="mailbox">
				<form className="panel unlock" onSubmit={unlock} method="post">
					<LockKeyhole size={32} />
					<h1>私密收件箱</h1>
					{state && (
						<>
							<p>
								{state.setup
									? '首次使用，请为收件箱设置独立密码。'
									: '输入收件箱密码查看和回复留言。'}
							</p>
							<input
								required
								type="password"
								aria-label="收件箱密码"
								minLength={10}
								maxLength={200}
								placeholder={
									state.setup ? '设置密码，至少 10 位' : '收件箱密码'
								}
								autoComplete={state.setup ? 'new-password' : 'current-password'}
								value={password}
								onChange={e => setPassword(e.target.value)}
							/>
							{state.setup && (
								<input
									required
									type="password"
									aria-label="再次输入密码"
									autoComplete="new-password"
									placeholder="再次输入密码"
									value={repeat}
									onChange={e => setRepeat(e.target.value)}
								/>
							)}
							<button className="primary" type="submit">
								{state.setup ? '设置密码并进入' : '解锁'}
							</button>
							<small>15 分钟后自动锁定，退出提问箱时立即锁定。</small>
						</>
					)}
					{error && (
						<p role="alert" className="danger">
							{error}
						</p>
					)}
				</form>
			</main>
		)
	return (
		<main className="mailbox">
			<div className="mailbar">
				<div className="section">
					<h1>提问箱</h1>
					<div className="actions">
						<button className="sub" onClick={() => select(online)}>
							<RotateCw />
							刷新
						</button>
						<button className="sub" onClick={lock}>
							<LockKeyhole />
							锁定
						</button>
					</div>
				</div>
				<div className="section">
					<div className="actions">
						{state.online && (
							<button
								className={online ? 'primary' : 'sub'}
								onClick={() => select(true)}
							>
								线上
							</button>
						)}
						<button
							className={online ? 'sub' : 'primary'}
							onClick={() => select(false)}
						>
							本地预览
						</button>
					</div>
					<label className="switch">
						<input
							type="checkbox"
							checked={pending}
							onChange={e => setPending(e.target.checked)}
						/>
						仅待回复
					</label>
				</div>
				<small>
					{online
						? '回复直接送达线上提问箱，无需发布网站。'
						: '这里仅显示本机测试留言，不会随网站发布。'}
				</small>
			</div>
			{error ? (
				<p className="danger" role="alert">
					{error}
				</p>
			) : (
				!subset.length && (
					<div className="empty panel">
						<Mail />
						<h2>{pending ? '暂无待回复留言' : '还没有留言'}</h2>
					</div>
				)
			)}
			{subset.map(row => (
				<Letter
					key={`${row.id}-${row.answered}`}
					row={row}
					change={change}
					load={(id, index) =>
						request({ session, online, id, index, action: 'media' })
					}
				/>
			))}
			{more && (
				<button
					className="sub"
					onClick={() =>
						run('正在读取', () => load(session, online, rows.at(-1).id))
					}
				>
					加载更早的留言
				</button>
			)}
		</main>
	)
}
