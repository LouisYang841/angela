import type { Input, Item, Panel, View } from './protocol'

// This fixture never receives a connection, a pairing link or a real host view.
type Session = { id: string; label: string; draft: string; items: Item[] }
type Preview = { sessions: Session[]; current: string; panel: Panel; model: string; next: number; mode: string }
const closed: Panel = { id: '', selected: -1, cursor: 0 }
const commands = [
  { id: 'switch_session', label: 'Sessions', description: '/sessions' },
  { id: 'new_session', label: 'New session', description: '/new' },
  { id: 'switch_model', label: 'Switch model', description: '/model' },
]
const models = ['Astra', 'Sol', 'Luna'].map(label => ({ id: label, label }))

export function initialPreview(): Preview {
  const sessions = ['远程界面与移动输入', '键盘与视口适配', '工具调用时间线', '整理开发文档'].map((label, i): Session => ({
    id: String(i), label, draft: '', items: i ? [{ id: '0', role: 'assistant', text: `**${label}** · 本地预览会话` }] : [
      { id: '0', role: 'user', text: '检查一下手机端的命令菜单。' },
      { id: '1', role: 'assistant', text: '我先查看输入框和工作区的实现。' },
      { id: '2', role: 'tool', tool: 'Read', target: 'web/src/Composer.tsx', status: 'success' },
      { id: '3', role: 'tool', tool: 'Read', target: 'web/src/Workspace.tsx', status: 'success' },
      { id: '4', role: 'assistant', text: '输入 `/` 试试命令菜单，或用 `/sessions` 切换会话。\n\n这是**本地预览**。消息不会发给模型，退出后清空。' },
    ],
  }))
  return { sessions, current: '0', panel: closed, model: 'Astra', next: sessions.length, mode: 'manual' }
}

export function previewView(state: Preview): View {
  const { panel, current, sessions, mode } = state
  const { draft, items } = sessions.find(s => s.id === current)!
  const lines = draft.split('\n')
  return {
    screen: { page: items.length ? 'chat' : 'landing', width: 80, height: 24, focus: panel.id ? 'dialog' : 'editor',
      session_id: current, permission_mode: mode, sandbox: false, busy: false, supports_images: false },
    editor: { draft, line: lines.length - 1, column: [...lines.at(-1)!].length, shell_mode: false, attachment_count: 0 },
    viewport: { follow: true, selected: '', offset: 0, items },
    history: { pages: [], tail: items, status: 'ready' }, panel, activity: '',
  }
}

export function previewInput(state: Preview, event: Input): Preview {
  if (event.kind !== 'key' && event.kind !== 'paste') return state
  const { sessions, current, panel } = state
  const { key, ctrl, shift, text } = event.kind === 'key' ? event.payload :
    { key: 'paste', ctrl: false, shift: false, text: 'text' in event.payload ? event.payload.text : '' }
  const session = sessions.find(s => s.id === current)!
  const option = panel.options?.[panel.selected]
  const edit = (value: string) => key === 'backspace' ? [...value].slice(0, -1).join('') :
    value + (ctrl ? '' : text ?? (key === 'space' ? ' ' : ''))
  const update = (s: Session) => ({ ...state, sessions: sessions.map(old => old.id === s.id ? s : old) })
  function open(id: string, input = ''): Preview {
    if (id === 'new_session') {
      const s = { id: String(state.next), label: `New session ${state.next}`, draft: '', items: [] }
      return { ...state, sessions: [s, ...sessions], current: s.id, panel: closed, next: state.next + 1 }
    }
    const [kind, title, choices] = id === 'switch_session' ? ['session', 'Sessions', sessions] as const :
      id === 'switch_model' ? ['models', 'Switch model', models] as const : ['commands', 'Commands', commands] as const
    const options = choices.filter(o => `${o.label} ${'description' in o ? o.description : ''}`.toLowerCase().includes(input.toLowerCase()))
      .map(o => ({ id: o.id, label: o.label, description: 'description' in o && typeof o.description === 'string' ? o.description : undefined,
        selected: kind === 'models' && o.id === state.model }))
    return { ...state, panel: { id: kind, title, options, input, cursor: [...input].length,
      request_id: `preview:${kind}`, selected: options.length ? 0 : -1 } }
  }
  if (key === 'esc') return { ...state, panel: closed }
  if (panel.id) {
    if (panel.title === 'Delete selected session? (y/n)') {
      if (key !== 'y' || !option) return state
      const remaining = sessions.filter(s => s.id !== option.id)
      if (!remaining.length) return initialPreview()
      return { ...state, sessions: remaining, current: current === option.id ? remaining[0].id : current, panel: closed }
    }
    if (panel.title === 'Rename session') {
      if (key === 'enter' && option) return { ...state, panel: closed, sessions: sessions.map(s =>
        s.id === option.id ? { ...s, label: panel.input?.trim() || s.label } : s) }
      const input = edit(panel.input ?? '')
      return { ...state, panel: { ...panel, input, cursor: [...input].length } }
    }
    if (panel.id === 'session' && option && ctrl && (key === 'x' || key === 'r')) {
      const title = key === 'x' ? 'Delete selected session? (y/n)' : 'Rename session'
      return { ...state, panel: { ...panel, title, input: '', cursor: 0, request_id: `preview:${key}:${option.id}` } }
    }
    const count = panel.options?.length ?? 0
    if (count && (key === 'down' || key === 'up')) return { ...state, panel: { ...panel,
      selected: (panel.selected + count + (key === 'down' ? 1 : -1)) % count } }
    if (key === 'enter' && option?.id) {
      if (panel.id === 'commands') return open(option.id)
      if (panel.id === 'session') return { ...state, current: option.id, panel: closed }
      return { ...state, model: option.id, panel: closed }
    }
    const input = edit(panel.input ?? '')
    return open(panel.id === 'models' ? 'switch_model' : panel.id === 'session' ? 'switch_session' : 'commands', input)
  }
  if (ctrl && key === 's') return open('switch_session')
  if (ctrl && key === 'n') return open('new_session')
  if (ctrl && key === 'l') return open('switch_model')
  if ((ctrl && key === 'p') || (!session.draft && text === '/')) return open('commands')
  if (key === 'tab' && shift) return { ...state, mode: state.mode === 'manual' ? 'auto-edit' : 'manual' }
  if (key !== 'enter') return update({ ...session, draft: edit(session.draft) })
  if (shift) return update({ ...session, draft: session.draft + '\n' })
  if (!session.draft.trim()) return state
  return update({ ...session, draft: '', items: [...session.items,
    { id: String(session.items.length), role: 'user', text: session.draft },
    { id: String(session.items.length + 1), role: 'assistant', text: '已在本地预览中添加这条消息。连接 Angela 后可获得真实回复。' },
  ] })
}
