import type { Panel, View } from './protocol'

// Aliases describe host IDs, never synthetic command strings sent to the model.
const aliases: Record<string, string> = {
  new_session: 'new', switch_session: 'sessions', switch_model: 'model', switch_agent: 'agent',
  switch_agent_model: 'agent-model', sub_sessions: 'subs', select_variant: 'variant',
  manage_mcp: 'mcp', show_todos: 'todos', show_tps: 'tps', show_ttft: 'ttft',
  show_cache: 'cache', show_tree_usage: 'usage', session_details: 'details', summarize: 'compact',
  generate_title: 'title', export_session: 'export', cycle_permission_mode: 'permissions',
  toggle_help: 'help', file_picker: 'files', scroll_to_top: 'top', scroll_to_bottom: 'bottom',
  scroll_to_latest_user: 'latest', go_to_parent: 'parent', open_external_editor: 'editor',
}
export const pickers: Record<string, string> = {
  session: 'sessions', models: 'model', agents: 'agent', variants: 'variant',
  'sub-sessions': 'subs', 'agent-model-agents': 'agent-model', 'agent-model-models': 'agent-model',
  'agent-model-variants': 'agent-model',
}
export const pickerCommands = new Set(['switch_session', 'switch_model', 'switch_agent',
  'switch_agent_model', 'sub_sessions', 'select_variant'])
export const operations: Record<string, string[]> = {
  session: ['open', 'rename', 'delete'], 'sub-sessions': ['open', 'stop'],
}
export type Row = { id: string; name: string; detail: string; index: number; number?: string }

export function panelRows(panel: Panel): Row[] {
  // The host may send only a window of the list. Number before client filtering.
  const first = Number(/^Rows (\d+)[–-]/.exec(panel.text ?? '')?.[1] ?? 1)
  return (panel.options ?? []).flatMap((option, index) => {
    if (!option.id || option.disabled) return []
    const id = option.id
    if (panel.id !== 'commands') {
      const number = panel.id === 'session' ? '#' + String(first + index).padStart(2, '0') : undefined
      return [{ id, name: option.label, detail: option.description ?? '', index, number }]
    }
    const alias = Object.hasOwn(aliases, id) ? aliases[id] : id.startsWith('command:') ? option.label : id.replaceAll('_', '-')
    return [{ id, name: '/' + alias, detail: option.label, index }]
  })
}

// A picker belongs to a whole command token, not a prefix or a search term.
export function matchesPicker(line: string, panelId: string) {
  return Object.hasOwn(pickers, panelId) && line.split(/\s/, 1)[0] === '/' + pickers[panelId]
}

export function queryFor(line: string, panel: Panel) {
  const ops = operations[panel.id] ?? []
  const words = line.trim().split(/\s+/)
  const explicit = ops.includes(words[1])
  const op = explicit ? words[1] : ops[0] ?? ''
  const query = panel.id === 'commands' ? line.replace(/^\//, '') : words.slice(explicit ? 2 : 1).join(' ')
  return { op, query: query.trim().toLowerCase(), ops }
}

// Only submit after the terminal acknowledges the exact literal text. A mode
// change, rewritten paste or unsolicited panel must never receive this Enter.
export function acceptedDraft(view: View, text: string, attachments: number) {
  return !view.panel.id && view.screen.focus === 'editor' && !view.editor.shell_mode &&
    !!text.trim() && view.editor.draft === text && view.editor.attachment_count === attachments
}
