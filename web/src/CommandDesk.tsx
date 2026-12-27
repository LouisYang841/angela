import { useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { deletePrompt, SessionCommand } from './SessionCommand'
import { ChevronRight, ArrowUp, CornerDownLeft, Square } from 'lucide-react'
import { Chat, useChatNavigation } from './Chat'
import { Workspace, usePanelKeys } from './Workspace'
import { acceptedDraft, matchesPicker, panelRows, pickerCommands, pickers, queryFor, type Row } from './commandData'
import './commandDesk.css'

type Props = Parameters<typeof Workspace>[0]
type Choice = { request: string; row: Row; open: boolean }
const local: Row[] = [
  { id: 'local:attach', name: '/attach', detail: 'Attach PNG', index: -1 },
  { id: 'local:theme', name: '/theme', detail: 'Indigo / Neutral', index: -1 },
]
const topCommands = ['switch_session', 'new_session', 'switch_model', 'switch_agent', 'local:attach', 'show_tree_usage']
function priority(row: Row) {
  const i = topCommands.indexOf(row.id)
  return i === -1 ? topCommands.length : i
}
const touchLayout = matchMedia('(pointer: coarse), (max-width: 630px)')
const coarse = () => touchLayout.matches
function subscribeLayout(update: () => void) {
  touchLayout.addEventListener('change', update)
  return () => touchLayout.removeEventListener('change', update)
}

export function CommandDesk(props: Props) {
  return <SessionDesk key={props.view.screen.session_id} {...props} />
}

function SessionDesk(props: Props) {
  const { view, host, send, disconnect, preview } = props
  const { panel, screen, editor } = view
  const inline = useSyncExternalStore(subscribeLayout, coarse)
  const root = useRef<HTMLElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const selectedRow = useRef<HTMLButtonElement>(null)
  const navigation = useChatNavigation(view, send)
  const keys = usePanelKeys(view, navigation.send)
  const [draft, setDraft] = useState('')
  const [command, setCommand] = useState<string | null>(null)
  const [choice, setChoice] = useState<Choice | null>(null)
  const [index, setIndex] = useState(0)
  const [note, setNote] = useState('')
  const [dark, setDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches)
  const [transfer, setTransfer] = useState<{ text: string; attachments: number } | null>(null)
  const sent = useRef(false)
  const prior = useRef(panel.id)
  const opening = useRef('')
  const returning = useRef('')
  const commandPanel = panel.id === 'commands'
  const dataPanel = Object.hasOwn(pickers, panel.id) && (panel.id !== 'session' || panel.title === 'Sessions')
  const deleting = panel.id === 'session' && panel.title === deletePrompt && screen.focus === 'dialog'
  const supported = (commandPanel || dataPanel) && screen.focus === 'dialog' && !panel.input
  const request = panel.request_id ?? ''
  const picked = choice?.request === request && request ? choice : null
  const selected = panel.options?.[panel.selected]
  const matched = !!picked && !keys.pending && selected?.id === picked.row.id && !selected.disabled
  const line = command ?? (dataPanel ? `/${pickers[panel.id]}` : commandPanel ? '/' : '')
  const leaving = supported && dataPanel && !matchesPicker(line, panel.id)
  const { op, query, ops } = queryFor(line, panel)
  const commandRows = panelRows(panel)
  if (commandPanel) {
    commandRows.push(...local.filter(row => row.id !== 'local:attach' || screen.supports_images))
    commandRows.sort((a,b) => priority(a) - priority(b))
  }
  const rows = commandRows.filter(row => !query || `${row.number ?? ''} ${row.name} ${row.detail}`.toLowerCase().includes(query))
  const choosing = supported && !picked && !leaving
  const inCommand = supported || command !== null
  const value = inCommand ? line : draft
  const fallback = (!deleting && !supported && (!!panel.id || screen.focus !== 'editor')) ||
    editor.shell_mode || (!!editor.draft && !transfer)
  const firstMessage = view.history?.tail?.find(item => item.role === 'user')?.text
  const topic = firstMessage?.split('\n', 1)[0]?.slice(0, 64) || 'Sessions'

  function press(key: string, ctrl = false) {
    keys.send({ kind: 'key', payload: { key, ctrl } })
  }
  function clear() {
    returning.current = ''
    setCommand(null)
    setChoice(null)
    setIndex(0)
    setNote('')
  }
  function cancel() {
    if (supported) press('esc')
    clear()
    if (coarse()) field.current?.blur()
  }
  function start(value = '/') {
    if (transfer || panel.id || screen.focus !== 'editor') return
    setNote('')
    setCommand(value)
    setIndex(0)
    press('p', true)
  }
  function pick(row: Row, typedCommand = false) {
    if (row.index < 0) {
      cancel()
      if (row.id === 'local:theme') setDark(old => !old)
      if (row.id === 'local:attach') file.current?.click()
      return
    }
    if (!request || keys.pending || !panel.options?.[row.index] || panel.options[row.index].id !== row.id) return
    const open = commandPanel && pickerCommands.has(row.id)
    setChoice({ request, row, open })
    const typed = open && line.startsWith(row.name + ' ') ? line : row.name
    setCommand(commandPanel ? typed : `/${pickers[panel.id]}${op ? ' ' + op : ''} ${row.name}`)
    if (!typedCommand && inline) field.current?.blur()
    keys.choose(row.index)
  }
  function confirm() {
    if (!picked || !matched || picked.open || sent.current) return
    sent.current = true
    if (dataPanel && (op === 'delete' || op === 'stop')) press('x', true)
    else if (dataPanel && op === 'rename') press('r', true)
    else press('enter')
  }
  useLayoutEffect(() => {
    sent.current = false
    if (prior.current !== panel.id) {
      // Escape closes the host picker. Wait for its acknowledgement before
      // reopening Commands; sending both keys at once races the focus change.
      if (returning.current && !panel.id && screen.focus === 'editor' && command?.startsWith('/')) {
        returning.current = ''
        press('p', true)
      } else if (!panel.id || !supported) clear()
      else if (dataPanel) {
        if (!opening.current && !matchesPicker(line, panel.id)) setCommand('/' + pickers[panel.id])
        setChoice(null)
        setIndex(0)
      } else returning.current = ''
      prior.current = panel.id
    }
    if (!commandPanel) opening.current = ''
  }, [panel.id, request, supported, commandPanel, dataPanel])

  useLayoutEffect(() => {
    if (!leaving || !request || returning.current === request) return
    returning.current = request
    setChoice(null)
    setIndex(0)
    press('esc')
  }, [leaving, request])

  useLayoutEffect(() => {
    if (!supported || !commandPanel || !request || keys.pending || opening.current === request) return
    if (picked) {
      // Only navigate to known pickers automatically, after the echo matches.
      if (picked.open && matched) {
        opening.current = request
        press('enter')
      }
      return
    }
    const word = line.trim().split(/\s+/)[0]
    const exact = commandRows.find(row => pickerCommands.has(row.id) && word === row.name)
    if (exact) pick(exact, true)
  }, [line, panel, keys.pending, picked, matched, supported])

  useLayoutEffect(() => {
    if (!transfer) return
    if (acceptedDraft(view, transfer.text, transfer.attachments)) {
      setDraft('')
      setTransfer(null)
      send({ kind: 'key', payload: { key: 'enter' } })
    } else if (panel.id || screen.focus !== 'editor' || editor.shell_mode || editor.draft ||
        editor.attachment_count !== transfer.attachments) {
      setTransfer(null)
      setNote('Terminal state changed. Review the draft on the host.')
    }
  }, [transfer, editor, panel, screen])
  useLayoutEffect(() => {
    if (!transfer) return
    const timer = setTimeout(() => { setTransfer(null); setNote('No draft acknowledgement. Check the host.') }, 5000)
    return () => clearTimeout(timer)
  }, [transfer])
  useLayoutEffect(() => {
    if (command === null || !!panel.id) return
    const timer = setTimeout(() => { clear(); setNote('Commands unavailable. Try again.') }, 5000)
    return () => clearTimeout(timer)
  }, [command, panel.id])
  useLayoutEffect(() => {
    const el = field.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 110) + 'px'
  }, [value, fallback])
  useLayoutEffect(() => {
    const el = root.current
    const vv = window.visualViewport
    if (!el || !vv || fallback) return
    function resize() {
      if (!el || !vv) return
      el.style.height = vv.scale === 1 ? vv.height + 'px' : ''
      el.style.top = vv.scale === 1 ? vv.offsetTop + 'px' : ''
    }
    resize()
    vv.addEventListener('resize', resize)
    vv.addEventListener('scroll', resize)
    return () => { vv.removeEventListener('resize', resize); vv.removeEventListener('scroll', resize) }
  }, [fallback])
  useLayoutEffect(() => {
    if (!coarse()) selectedRow.current?.scrollIntoView({ block: 'nearest' })
  }, [index, line])

  function submit() {
    if (transfer) return
    if (inCommand) {
      if (picked) confirm()
      else if (choosing && rows[index]) pick(rows[index])
      return
    }
    if (screen.busy) return press('esc')
    if (!draft.trim()) {
      if (editor.attachment_count) press('enter')
      return
    }
    const bytes = new TextEncoder().encode(draft).length
    if (bytes > 60 * 1024 || draft.includes('\0')) return setNote('Use a shorter message (60 KiB max).')
    setNote('')
    setTransfer({text: draft, attachments: editor.attachment_count})
    if (bytes <= 1024 && !/\p{Cc}/u.test(draft)) send({ kind:'key', payload:{ key:'extended', text:draft } })
    else send({ kind:'paste', payload:{ text:draft } })
  }

  if (fallback) return <Workspace {...props} />

  const renderRows = (data: boolean): ReactNode => (
    <div className={data && !inline ? 'objects' : 'suggestions'} data-kind={data ? 'data' : 'command'} key={request + query}>
      {panel.text && <small>{panel.text}</small>}
      {!rows.length && <small>No matches</small>}
      {rows.map((row,i) => (
        <button key={row.id} ref={index === i ? selectedRow : undefined}
          aria-current={index === i && !inline} disabled={keys.pending} onClick={() => pick(row)}>
          {row.number ? (
            <code className="session-name"><span>{row.number}</span>{row.name}</code>
          ) : data && !inline ? <span>{row.name}</span> : <code>{row.name}</code>}
          {row.detail && <small>{row.detail}</small>}
        </button>
      ))}
    </div>
  )
  return (
    <main ref={root} className="workspace desk" data-dark={dark}>
      <header><strong>Angela</strong><span className="machine">{host}</span><span className="spacer" />
        <span role="status">{preview ? '本地预览' : screen.busy ? 'Working' : 'Connected'}</span>{disconnect}
      </header>
      <div className="desk-body">
        {dataPanel && choosing && !inline && <aside>
          <div className="picker-label"><b>/{pickers[panel.id]} {op}</b><small>{rows.length}</small></div>
          {renderRows(true)}
        </aside>}
        <div className="desk-main">
          {!choosing && !deleting && screen.page === 'chat' && <div className="desk-topic">
            <button title="/sessions" onClick={() => start('/sessions')}>{topic}</button>
          </div>}
          <Chat key={screen.history_cursor ?? ''} view={view} navigation={navigation} modal={deleting} />
          {deleting ? <footer>
            <SessionCommand key={`${request}:${selected?.id}`} panel={panel} pending={keys.pending} press={pressKey => press(pressKey)} filter={() => {}} />
          </footer> : <footer>
            {choosing && (commandPanel || inline) && <section className="command-list">
              <small>{panel.title} · {rows.length}</small>{renderRows(dataPanel)}
            </section>}
            {dataPanel && choosing && ops.length > 0 && <div className="operations">
              {ops.map(action => <button key={action} aria-pressed={op === action} onClick={() => {
                setCommand(`/${pickers[panel.id]} ${action} `); setIndex(0)
              }}>{action}</button>)}
            </div>}
            {editor.attachment_count > 0 && <small>{editor.attachment_count} PNG · {editor.attachments?.join(', ')}</small>}
            <div className="prompt-line">
              <button aria-label={inCommand ? 'Cancel' : 'Focus input'} onClick={() => inCommand ? cancel() : field.current?.focus()}><ChevronRight /></button>
              <textarea ref={field} rows={1} aria-label="Message or command" placeholder="给 Angela 发消息，或输入 /"
                autoCapitalize="off" autoComplete="off" autoCorrect="off" spellCheck={false}
                value={value} readOnly={!!transfer}
                onChange={e => {
                  const next = e.target.value
                  if (inCommand) {
                    if (!next.startsWith('/')) return cancel()
                    setChoice(null); setCommand(next); setIndex(0)
                  } else if (next.startsWith('/')) start(next)
                  else { setDraft(next); setNote('') }
                }}
                onKeyDown={e => {
                  if (e.nativeEvent.isComposing || e.keyCode === 229) return
                  if (!inCommand && e.ctrlKey && ['p','l','s'].includes(e.key)) {
                    e.preventDefault()
                    if (!e.repeat) start(e.key === 'p' ? '/' : e.key === 's' ? '/sessions' : '/model')
                    return
                  }
                  if (e.key === 'Escape' && inCommand) { e.preventDefault(); cancel(); return }
                  if (choosing && rows.length && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
                    e.preventDefault(); setIndex(i => (i + rows.length + (e.key === 'ArrowUp' ? -1 : 1)) % rows.length)
                  } else if (choosing && e.key === 'Tab' && rows[index]) {
                    e.preventDefault(); pick(rows[index])
                  } else if (e.key === 'Enter' && !e.shiftKey && (inCommand || !coarse() || e.ctrlKey || e.metaKey)) {
                    e.preventDefault(); if (!e.repeat) submit()
                  }
                }} />
              <button aria-label={inCommand ? 'Confirm' : screen.busy ? 'Stop' : 'Send'} onClick={submit}
                disabled={!!transfer || keys.pending || (inCommand && (picked ? !matched || picked.open : !choosing || !rows[index]))}>
                {inCommand ? <CornerDownLeft /> : screen.busy ? <Square fill="currentColor" /> : <ArrowUp />}
              </button>
            </div>
            {!inCommand && <div className="desk-status">
              <button aria-label="Commands" onClick={() => start()}>/</button>
              <button onClick={() => start('/agent')}>Agent</button>·
              <button onClick={() => start('/model')}>Model</button>
              <span className="spacer" />
              <button title="Permission mode" onClick={() => start('/permissions')}>{screen.sandbox ? 'Sandbox' : screen.permission_mode}</button>
            </div>}
            {picked && !matched && !keys.pending && <small role="alert">Selection changed. Cancel and select again.</small>}
            {note && <small role="status">{note}</small>}
          </footer>}
        </div>
      </div>
      <input hidden type="file" ref={file} accept="image/png" aria-label="Attach PNG" onChange={e => {
        const png = e.target.files?.[0]; e.target.value=''
        if (!png) return
        if (png.type !== 'image/png' || png.size > 5 * 1024 * 1024) return setNote('Choose a PNG up to 5 MiB.')
        const reader = new FileReader()
        reader.onload = () => send({kind:'paste',payload:{png:String(reader.result).split(',')[1]}})
        reader.readAsDataURL(png)
      }} />
    </main>
  )
}
