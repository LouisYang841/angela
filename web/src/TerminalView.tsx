import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Terminal } from '@xterm/xterm'
import { Keyboard, Minus, Plus } from 'lucide-react'
import { Composer } from './Composer'
import type { Press, Send, TerminalFrame, View } from './protocol'
import { paint } from './terminalFrame'
import '@xterm/xterm/css/xterm.css'
import './terminal.css'

const keys = [
  ['Esc', 'esc'], ['Tab', 'tab'], ['↑', 'up'], ['↓', 'down'], ['←', 'left'], ['→', 'right'],
  ['Enter', 'enter'], ['Space', 'space'], ['⌫', 'backspace'], ['PgUp', 'pgup'], ['PgDn', 'pgdown'],
]

export default function TerminalView({ frame, view, host, send, pending, disconnect }: {
  frame: TerminalFrame
  view: View
  host: string
  send: Send
  pending: boolean
  disconnect: ReactNode
}) {
  const { width, height } = view.screen
  const mount = useRef<HTMLDivElement>(null)
  const surface = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLDivElement>(null)
  const write = useRef<(data: string) => void>(() => {})
  const [ctrl, setCtrl] = useState(false)
  const [font, setFont] = useState(0)
  const [typing, setTyping] = useState(false)
  const focus = () => input.current?.querySelector('textarea')?.focus({ preventScroll: true })

  useLayoutEffect(() => {
    const container = mount.current!
    const parent = surface.current!
    const term = new Terminal({
      cols: width, rows: height, scrollback: 0, disableStdin: true,
      fontFamily: 'monospace', fontSize: font || 14, cursorBlink: false,
      theme: { background: '#101013', foreground: '#ededf1', cursor: '#c9c4ff' },
    })
    term.open(container)
    // Do not register onData: the host accepts typed events, not PTY bytes.
    term.textarea?.setAttribute('tabindex', '-1')
    const observer = new ResizeObserver(() => {
      const rect = container.querySelector('.xterm-screen')?.getBoundingClientRect()
      if (!rect?.width || !rect.height || font) return
      const scale = Math.min((parent.clientWidth - 4) / rect.width, (parent.clientHeight - 4) / rect.height)
      const size = Math.max(9, Math.min(22, Math.floor(scale * term.options.fontSize!)))
      if (size !== term.options.fontSize) term.options.fontSize = size
    })
    observer.observe(parent)
    let disposed = false
    let busy = false
    let next = ''
    const drain = () => {
      if (disposed || busy || !next) return
      busy = true
      const data = next
      next = ''
      term.write(data, () => {
        busy = false
        drain()
      })
    }
    write.current = data => { next = data; drain() }
    return () => {
      disposed = true
      observer.disconnect()
      term.dispose()
      container.replaceChildren()
    }
  }, [width, height, font])

  useLayoutEffect(() => { write.current(paint(frame, width)) }, [frame, width, height, font])
  useLayoutEffect(() => { setCtrl(false) }, [view.panel.request_id, view.screen.focus])

  const route: Send = event => {
    if (ctrl && event.kind === 'key' && event.payload.key !== 'extended') {
      setCtrl(false)
      send({ kind: 'key', payload: { ...event.payload, ctrl: true, text: undefined } })
    } else send(event)
  }
  const press: Press = (key, mods) => route({ kind: 'key', payload: { key, ...mods } })
  const wheel = (button: 'up' | 'down') => send({ kind: 'wheel', payload: {
    x: Math.floor(width / 2), y: Math.floor(height / 2), button,
  } })
  return (
    <main className="terminal-view">
      <header>
        <strong>Angela</strong><span title={host}>{host}</span>
        <button title="Fit host grid" onClick={() => setFont(0)}>{width}×{height}</button>
        <button aria-label="Smaller text" onClick={() => setFont(Math.max(8, (font || 14) - 1))}><Minus /></button>
        <button aria-label="Larger text" onClick={() => setFont(Math.min(30, (font || 14) + 1))}><Plus /></button>
        {disconnect}
      </header>
      <div className="terminal-surface" ref={surface} onClick={() => {
        if (!window.getSelection()?.toString()) focus()
      }}>
        <div ref={mount} />
      </div>
      <div className="terminal-input" data-open={typing} ref={input}>
        <Composer view={view} press={press} send={route} selectionPending={pending} browseTerminal={() => wheel('up')} />
      </div>
      <div className="terminal-keys" onMouseDown={e => e.preventDefault()}>
        <button aria-label="Toggle keyboard controls" aria-pressed={typing} onClick={() => {
          setTyping(!typing)
          focus()
        }}><Keyboard /></button>
        <button aria-pressed={ctrl} onClick={() => { setCtrl(!ctrl); focus() }}>Ctrl</button>
        {keys.map(([label, key]) => (
          <button key={key} disabled={pending && key === 'enter'} onClick={() => press(key)}>{label}</button>
        ))}
      </div>
    </main>
  )
}
