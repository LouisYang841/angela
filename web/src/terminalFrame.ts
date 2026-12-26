import type { TerminalFrame } from './protocol'

// Only SGR is allowed from a frame. Positioning and cursor visibility are local.
const controls = /\x1b\[[0-9;:]*m|[\x00-\x1f\x7f-\x9f]/g
export function paint(frame: TerminalFrame, cols: number) {
  let text = '\x1b[?25l\x1b[?7l\x1b[0m\x1b[2J'
  for (let i = 0; i < frame.rows.length; i++) {
    const row = frame.rows[i].replace(controls, match => match.length > 1 ? match : '')
    text += `\x1b[${i + 1};1H${row}\x1b[0m`
  }
  const { x, y } = frame
  if (Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < cols && y >= 0 && y < frame.rows.length)
    text += `\x1b[${y + 1};${x + 1}H\x1b[?25h`
  return text
}
