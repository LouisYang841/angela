import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  Box,
  Check,
  ChevronRight,
  Command,
  Cpu,
  Folder,
  Globe,
  History,
  Plus,
  SquareTerminal,
  Trash2,
  Unplug,
  X,
} from 'lucide-react'
import { Chat, useChatNavigation } from './Chat'
import { Composer } from './Composer'
import { Menu } from './Menu'
import { deletePrompt, SessionCommand } from './SessionCommand'
import type { Input, Panel, Press, Screen, Send, View } from './protocol'

const moveRetryMs = 1000

function usePanelMovement({ panel, screen }: View, send: Send) {
  const { options = [], selected } = panel
  const rows = options.map((option) => option.id || option.label)
  const horizontal = options.length === 2 && options[0].id === 'yes' && options[1].id === 'no'
  const moving = useRef<{ destination: string; latest: string; started: number; from?: string } | null>(null)
  const [pending, setPending] = useState(false)

  function stop() {
    moving.current = null
    setPending(false)
  }

  useLayoutEffect(stop, [screen.session_id, screen.focus, panel.id, panel.request_id])

  // NOTE: A timeout permits a new choice, never an unacknowledged Enter.
  function inFlight() {
    const move = moving.current
    return move && performance.now() - move.started < moveRetryMs && rows.includes(move.destination)
      ? move
      : null
  }

  function choose(index: number, input?: Input) {
    if (!options[selected] || !options[index] || options[index].disabled) return
    const destination = rows[index]
    const move = inFlight()
    if (move) {
      move.latest = destination
      return
    }
    if (index === selected) return stop()
    moving.current = {
      destination,
      latest: destination,
      started: performance.now(),
      from: input && rows[selected],
    }
    setPending(true)
    if (input) return send(input)
    const step = index > selected ? 1 : -1
    const key = horizontal ? (step > 0 ? 'right' : 'left') : step > 0 ? 'down' : 'up'
    for (let i = selected + step; i !== index + step; i += step) {
      if (!options[i].disabled) send({ kind: 'key', payload: { key } })
    }
  }

  function navigate(input: Input, step: number) {
    const move = inFlight()
    const start = move ? rows.indexOf(move.latest) : selected
    if (start < 0 || options.length < 2) return send(input)
    let index = start
    do {
      index = (index + step + options.length) % options.length
      if (index === start) return send(input)
    } while (options[index].disabled)
    choose(index, input)
  }

  useLayoutEffect(() => {
    const move = moving.current
    if (!move) return
    if (panel.id === 'completions' && !rows.includes(move.destination)) return stop()
    // NOTE: One arrow can wrap to a row outside the previous window.
    const wrapped = move.from && rows[selected] !== move.from && !rows.includes(move.destination)
    if (!rows[selected] || (!wrapped && rows[selected] !== move.destination)) return
    if (move.latest === move.destination) return stop()
    const next = rows.indexOf(move.latest)
    if (next < 0 || options[next].disabled) return
    moving.current = null
    choose(next)
  }, [panel])

  return { pending, moving, choose, navigate, horizontal }
}

export function usePanelKeys(view: View, send: Send) {
  const { panel, screen } = view
  const movement = usePanelMovement(view, send)
  const [target, setTarget] = useState<{ request: string; index: number } | null>(null)
  const { selected, options = [] } = panel
  const completing = panel.id === 'completions'
  const option = options[selected]
  const [inserting, setInserting] = useState(false)
  const insertSent = useRef(false)
  const retryQuestionAt = useRef(0)
  useLayoutEffect(() => {
    retryQuestionAt.current = 0
  }, [panel])
  // NOTE: A second key can arrive before React disables the button.
  useLayoutEffect(() => {
    insertSent.current = false
    setInserting(false)
  }, [completing, panel.request_id, option?.id])

  const request = panel.id === 'permissions' ? panel.request_id : undefined
  const pending = !!target && target.request === request && selected >= 0 && target.index !== selected
  useLayoutEffect(() => {
    if (!pending) setTarget(null)
  }, [pending])

  function choose(index: number) {
    if (!request || !options[selected]) return
    setTarget(index === selected ? null : { request, index })
    const step = index > selected ? 1 : -1
    // NOTE: The host may ignore keys while a new permission dialog settles.
    for (let i = selected; i !== index; i += step) {
      send({
        kind: 'key',
        payload: { key: step > 0 ? 'right' : 'left', request_id: request, option_id: options[i].id },
      })
    }
  }

  const sendKey: Send = (input) => {
    if (input.kind !== 'key' && input.kind !== 'key_release') return send(input)
    const { key, ctrl, alt, shift, super: meta } = input.payload
    const enter = key === 'enter' || key === 'kpenter'
    const insert = !alt && !shift && !meta && (ctrl ? key === 'y' : enter || key === 'tab')
    if (completing) {
      if (movement.moving.current && insert) return
      if (input.kind === 'key_release' || !insert) return send(input)
      if (!panel.request_id || !option?.id || option.disabled || insertSent.current || input.payload.repeat)
        return
      insertSent.current = true
      setInserting(true)
      return send({
        kind: 'key',
        payload: { ...input.payload, request_id: panel.request_id, option_id: option.id },
      })
    }
    if (request) {
      if (pending && (enter || (ctrl && key === 'y'))) return
      if (input.kind === 'key_release') return send(input)
      if (option && !ctrl && !alt && !shift && !meta) {
        if (key === 'left' || key === 'h' || key === 'right' || key === 'l' || key === 'tab') {
          const step = key === 'left' || key === 'h' ? -1 : 1
          setTarget({ request, index: (selected + step + options.length) % options.length })
        }
      }
      return send({ kind: 'key', payload: { ...input.payload, request_id: request, option_id: option?.id } })
    }

    const question = panel.id === 'question'
    const session = panel.id === 'session'
    const editing = panel.fields?.some((field) => field.focused)
    const shortcut =
      key === 'extended' || ctrl || alt || meta ? '' : (input.payload.text || key).toLowerCase()
    const arrow = key.replace(/^kp/, '')
    const sideways = arrow === 'left' || arrow === 'right'
    const space = key === 'space' || key === ' '
    const confirm =
      enter ||
      (question && (shortcut === '[' || shortcut === ']' || (ctrl && sideways))) ||
      (ctrl && ['y', 'x', 'r', 'c', 'e'].includes(key)) ||
      (session && key === 'tab') ||
      ((session || panel.id === 'quit' || (question && movement.horizontal && !editing)) &&
        (shortcut === 'y' || shortcut === 'n')) ||
      (question && !editing && /^[1-9]$/.test(shortcut)) ||
      (space && (movement.horizontal || panel.id.endsWith('stack-variants') || (question && !editing)))
    if (movement.moving.current && (confirm || space)) return
    if (input.kind === 'key_release') return send(input)
    if (confirm || (question && key === 'esc')) {
      if (!panel.request_id || option?.disabled || (enter && input.payload.repeat)) return
      if (question && enter && !alt && !shift && !ctrl && !meta) {
        const now = performance.now()
        if (now < retryQuestionAt.current) return
        retryQuestionAt.current = now + moveRetryMs
      }
      return send({
        kind: 'key',
        payload: { ...input.payload, request_id: panel.request_id, option_id: option?.id },
      })
    }
    if (!option || alt || meta) return send(input)
    const plain = !ctrl && !shift
    if (movement.horizontal) {
      const toggle =
        sideways ||
        (key === 'tab' && ['quit', 'undo'].includes(panel.id)) ||
        (question && !panel.fields?.length && (key === 'h' || key === 'l'))
      if (plain && !editing && toggle) return movement.navigate(input, 1)
    } else {
      if (plain && (arrow === 'up' || arrow === 'down'))
        return movement.navigate(input, arrow === 'up' ? -1 : 1)
      if (key === 'tab' && !ctrl && panel.id === 'sandbox') return movement.navigate(input, shift ? -1 : 1)
      if (question && plain && !editing && (key === 'j' || key === 'k'))
        return movement.navigate(input, key === 'j' ? 1 : -1)
      if (ctrl && !shift && !question && panel.id !== 'sandbox') {
        if (key === 'p' || (key === 'n' && panel.id !== 'commands'))
          return movement.navigate(input, key === 'n' ? 1 : -1)
      }
    }
    send(input)
  }
  return {
    pending: movement.pending || (completing ? inserting : pending),
    choose: request ? choose : movement.choose,
    send: panel.id && screen.focus !== 'chat' ? sendKey : send,
  }
}

function TerminalPanel({
  panel,
  press,
  choose,
}: {
  panel: Panel
  press: Press
  choose: (index: number) => void
}) {
  const current = useRef<HTMLButtonElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const scrolling = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const canScrollSelect = panel.id === 'session' && panel.title === 'Sessions'
  useLayoutEffect(() => () => {
    window.clearTimeout(timer.current)
    scrolling.current = false
  }, [panel])
  const { selected, options = [] } = panel
  useLayoutEffect(() => {
    const reveal = () => current.current?.scrollIntoView({ block: 'nearest' })
    reveal()
    const observer = new ResizeObserver(reveal)
    observer.observe(body.current!)
    return () => observer.disconnect()
  }, [panel])

  const form = panel.id === 'sandbox' && options.some((o) => o.control)
  const warning = panel.id === 'permissions' || panel.id === 'undo'
  function row(option: (typeof options)[number], i: number) {
    const { control, label, description, field_index } = option
    const field = field_index === undefined ? undefined : panel.fields?.[field_index]
    return (
      <button
        className="option"
        key={i}
        data-control={control}
        disabled={option.disabled}
        ref={i === selected ? current : null}
        aria-current={i === selected}
        aria-label={control ? label : undefined}
        title={control ? label : undefined}
        onClick={() => choose(i)}
      >
        {control === 'path' && (
          <>
            <Folder />
            <code>{field?.value || label}</code>
          </>
        )}
        {control === 'remove' && <Trash2 />}
        {control === 'access' && (field?.label ?? label)}
        {control === 'add' && <Plus />}
        {control === 'network' && <Globe />}
        {control === 'socket' && <Unplug />}
        {field_index === undefined && (
          <>
            <span className="option-text">
              <span>{label}</span>
              {description && <small>{description}</small>}
            </span>
            {control === 'continue' && <ChevronRight />}
            {!control && option.selected && <Check aria-label="Selected" />}
          </>
        )}
      </button>
    )
  }
  const paths = new Map<number, ReactNode[]>()
  const actions: ReactNode[] = []
  options.forEach((option, i) => {
    const index = option.field_index
    if (!form || index === undefined) actions.push(row(option, i))
    else {
      if (!paths.has(index)) paths.set(index, [])
      paths.get(index)!.push(row(option, i))
    }
  })
  return (
    <>
      <div className="panel-title row">
        <h2>{panel.title}</h2>
        {panel.id === 'commands' && <small>Tab to switch</small>}
        <button aria-label="Close panel" onClick={() => press('esc')}>
          <X />
        </button>
      </div>
      {panel.id === 'sandbox' && panel.text && <p className="warning">{panel.text}</p>}
      <div className="panel-body" data-panel={panel.id} ref={body}
        onWheel={() => { scrolling.current = canScrollSelect }}
        onTouchMove={() => { scrolling.current = canScrollSelect }}
        onScroll={e => {
          if (!scrolling.current || !canScrollSelect) return
          const list = e.currentTarget
          window.clearTimeout(timer.current)
          timer.current = window.setTimeout(() => {
            scrolling.current = false
            const center = list.getBoundingClientRect().top + list.clientHeight / 2
            let distance = Infinity
            let target = -1
            list.querySelectorAll<HTMLButtonElement>('.option').forEach((row, i) => {
              const rect = row.getBoundingClientRect()
              const delta = Math.abs(rect.top + rect.height / 2 - center)
              if (!row.disabled && delta < distance) { distance = delta; target = i }
            })
            if (target >= 0 && target !== selected) choose(target)
          }, 130)
        }}>
        {panel.id !== 'sandbox' && panel.text && (
          <p className={warning ? 'plain warning' : 'plain'}>{panel.text}</p>
        )}
        {form ? (
          <>
            <small>Folder access</small>
            {Array.from(paths, ([index, controls]) => (
              <div key={index} className="path-row" role="group" aria-label={`Path ${index + 1}`}>
                {controls}
              </div>
            ))}
          </>
        ) : (
          panel.fields?.map((field, i) => (
            <div key={i} className="field" aria-current={field.focused}>
              <span>{field.label}</span>
              <strong>{field.value}</strong>
            </div>
          ))
        )}
        {actions}
        {!options.length && !panel.fields?.length && !panel.text && (
          <p className="empty">{panel.title?.endsWith('(loading)') ? 'Loading…' : 'No matches'}</p>
        )}
      </div>
    </>
  )
}

const actions = [
  { label: 'New session', icon: Plus, key: 'n' },
  { label: 'Sessions', icon: History, key: 's' },
  { label: 'Commands', icon: Command, key: 'p' },
  { label: 'Models', icon: Cpu, key: 'l' },
]

function Actions({
  screen,
  host,
  modal,
  press,
}: {
  screen: Screen
  host: string
  modal: boolean
  press: Press
}) {
  return (
    <Menu
      label="Actions"
      disabled={modal}
      trigger={<Command />}
      footer={
        <div className="details">
          <strong>{host}</strong>
          <small>
            {screen.width} × {screen.height} · Focus: {screen.focus} · Sandbox {screen.sandbox ? 'on' : 'off'}
          </small>
        </div>
      }
    >
      {actions.map(({ label, key, icon: Icon }) => (
        <button key={key} onClick={() => press(key, { ctrl: true })}>
          <Icon /> {label} <kbd>Ctrl {key.toUpperCase()}</kbd>
        </button>
      ))}
    </Menu>
  )
}

const dataPanels = new Set(['session', 'sub-sessions', 'models', 'variants', 'stack-variants',
  'agents', 'agent-model-models', 'agent-model-agents', 'agent-model-variants',
  'agent-model-stack-variants', 'completions'])

export function Workspace({
  host,
  view,
  send,
  disconnect,
  preview = false,
}: {
  preview?: boolean
  host: string
  view: View
  send: Send
  disconnect: ReactNode
}) {
  const { screen, panel } = view
  const workspace = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const viewport = window.visualViewport
    const root = workspace.current
    if (!viewport || !root) return
    // Some keyboards resize only the visual viewport. Leave pinch zoom alone.
    const sync = () => {
      if (viewport.scale !== 1 || viewport.height >= window.innerHeight) {
        root.style.removeProperty('height')
        root.style.removeProperty('top')
        return
      }
      root.style.height = `${viewport.height}px`
      root.style.top = `${viewport.offsetTop}px`
    }
    sync()
    viewport.addEventListener('resize', sync)
    viewport.addEventListener('scroll', sync)
    return () => {
      viewport.removeEventListener('resize', sync)
      viewport.removeEventListener('scroll', sync)
    }
  }, [])
  const modal = !!panel.id && screen.focus !== 'chat'
  const [filter, setFilter] = useState(false)
  useLayoutEffect(() => setFilter(false), [panel.id, panel.request_id])
  const confirming = panel.id === 'session' && panel.title === deletePrompt
  const sessionLine = modal && (confirming || (panel.id === 'session' && panel.title === 'Sessions' && !filter && !panel.input))
  const layout = !modal ? 'chat' : panel.id === 'commands' ? 'command' : dataPanels.has(panel.id) ? 'data' : 'dialog'
  const navigation = useChatNavigation(view, send)
  const keys = usePanelKeys(view, navigation.send)
  const press = useCallback<Press>(
    (key, mods) => keys.send({ kind: 'key', payload: { key, ...mods } }),
    [keys.send],
  )
  // Only promote exact picker commands, never arbitrary commands or destructive actions.
  const opened = useRef('')
  useLayoutEffect(() => {
    const option = panel.options?.[panel.selected]
    const query = panel.input?.trim().toLowerCase()
    const picker = query === 'sessions' ? 'switch_session' : query === 'model' ? 'switch_model' : query === 'agent' ? 'switch_agent' : ''
    if (!modal || panel.id !== 'commands' || !picker || option?.id !== picker) {
      opened.current = ''
      return
    }
    if (keys.pending || !panel.request_id || opened.current === panel.request_id) return
    opened.current = panel.request_id
    press('enter')
  }, [modal, panel, keys.pending, press])
  return (
    <main
      ref={workspace}
      className="workspace"
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).closest('button')) e.preventDefault()
      }}
    >
      <header>
        <SquareTerminal className="brand" />
        <strong>Angela</strong>
        <span className="machine" title={host}>
          {host}
        </span>
        <span className="activity" role="status" data-busy={screen.busy}>
          {preview ? 'Preview · Offline' : screen.busy ? 'Working' : 'Connected'}
        </span>
        {screen.sandbox && <Box aria-label="Sandbox active" />}
        <span className="spacer" />
        {disconnect}
      </header>
      <div className="stage" data-layout={layout}>
        <Chat
          key={`${screen.session_id}:${screen.history_cursor ?? ''}`}
          view={view}
          navigation={navigation}
          modal={modal}
        />
        <div className={modal ? 'overlay' : 'dock'}>
          <section
            className={modal ? 'panel' : undefined}
            role={modal ? 'dialog' : undefined}
            aria-label={modal ? panel.title : undefined}
          >
            {modal && (
              <TerminalPanel
                key={`${screen.session_id}:${panel.id}:${panel.request_id ?? ''}`}
                panel={panel}
                press={press}
                choose={keys.choose}
              />
            )}
            {sessionLine ? (
              <SessionCommand
                key={`${panel.request_id}:${confirming ? panel.options?.[panel.selected]?.id : ''}`}
                panel={panel} pending={keys.pending} press={press} filter={() => setFilter(true)}
              />
            ) : (
              <Composer
                view={view}
                send={keys.send}
                press={press}
                selectionPending={keys.pending}
                browseTerminal={() => navigation.wheel('up')}
                actions={<Actions host={host} screen={screen} modal={modal} press={press} />}
              />
            )}
          </section>
        </div>
      </div>
    </main>
  )
}
