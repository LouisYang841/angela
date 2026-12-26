import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, CornerDownLeft } from 'lucide-react'
import { useTouch } from './Mobile'
import type { Panel, Press } from './protocol'

export const deletePrompt = 'Delete selected session? (y/n)'
const actions = ['open', 'rename', 'delete'] as const
const remove = '/sessions delete'

// Keep the operation local. Only the host can select or confirm an object.
export function SessionCommand({ panel, pending, press, filter }: {
  panel: Panel
  pending: boolean
  press: Press
  filter: () => void
}) {
  const touch = useTouch()
  const confirming = panel.title === deletePrompt
  const selected = panel.options?.[panel.selected]
  const [line, setLine] = useState(confirming ? '' : '/sessions ')
  const field = useRef<HTMLInputElement>(null)
  const submitted = useRef(false)
  const action = line.trim().replace(/^\/sessions(?:\s+|$)/, '') || 'open'
  const valid = /^\/sessions(?:\s+(?:open|delete|rename))?\s*$/.test(line.trim())
  const disabled = pending || !panel.request_id || !selected?.id || selected.disabled ||
    (confirming ? line.trim() !== remove : !valid)
  useLayoutEffect(() => {
    if (!touch) field.current?.focus({ preventScroll: true })
  }, [touch])
  useLayoutEffect(() => { submitted.current = false }, [panel])

  function submit() {
    if (disabled || submitted.current) return
    submitted.current = true
    if (confirming) {
      setLine('')
      press('y')
    } else if (action === 'delete' || action === 'rename') {
      press(action === 'delete' ? 'x' : 'r', { ctrl: true })
    } else press('enter')
  }
  return (
    <div className="composer session-line">
      {confirming ? (
        <p role="alert">Delete “{selected?.label}”? Type <code>{remove}</code> again. Esc cancels.</p>
      ) : (
        <div className="params">
          {actions.map((op) => (
            <button key={op} aria-pressed={action === op} onClick={() => {
              setLine(`/sessions ${op} `)
              if (!touch) field.current?.focus()
            }}>{op}</button>
          ))}
          <button onClick={filter}>Filter</button>
        </div>
      )}
      <div className="capture">
        <div className="draft">
          <input ref={field} aria-label="Session command" autoComplete="off" autoCapitalize="off"
            autoCorrect="off" spellCheck={false} value={line} placeholder={confirming ? remove : '/sessions'}
            style={{ width: `${Math.max(line.length + 1, confirming ? 17 : 10)}ch` }}
            onChange={e => setLine(e.target.value)}
            onKeyDown={e => {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return
              if (e.key === 'Enter') {
                e.preventDefault()
                if (!e.repeat) submit()
              } else if (e.key === 'Escape') press('esc')
              else if (!confirming && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
                e.preventDefault()
                press(e.key === 'ArrowUp' ? 'up' : 'down')
              }
            }} />
          <span className="chosen" aria-live="polite">{pending ? '…' : selected?.label}</span>
        </div>
      </div>
      <div className="actions">
        <button onClick={() => press('esc')}>Esc</button>
        {!confirming && <>
          <button aria-label="Up" onClick={() => press('up')}><ArrowUp /></button>
          <button aria-label="Down" onClick={() => press('down')}><ArrowDown /></button>
          <span className="hint">Type to filter or use the arrow keys</span>
        </>}
        <span className="spacer" />
        <button className="primary" disabled={disabled} onClick={submit}><CornerDownLeft /> {touch ? (confirming ? 'Confirm' : valid ? action : 'Enter') : 'Enter'}</button>
      </div>
    </div>
  )
}
