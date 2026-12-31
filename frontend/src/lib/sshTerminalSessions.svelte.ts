import { untrack } from 'svelte'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import type { WebglAddon } from '@xterm/addon-webgl'
import '@xterm/xterm/css/xterm.css'
import { Clipboard, Events } from '@wailsio/runtime'
import { Terminal as GoTerminal } from '@bindings/sshconn'
import { SshTerminalData, SshTerminalExit } from '@events'
import { describeError } from '@/lib/errors'
import {
  createPhaseTracker,
  ensureSSHConnected,
} from '@/lib/sshConnectProgress'
import {
  EditorTabKind,
  type LayoutNode,
  editor,
} from '@/lib/editorLayout.svelte'
import { BUNDLED_MONO_FONT, MONO_FONT_WEIGHTS } from '@/lib/fonts'
import { logger } from '@/lib/logger'
import {
  terminalOptions,
  terminalSettings,
} from '@/lib/terminalSettings.svelte'
import {
  emptyConnectProgress,
  SSHConnectPhase,
  SSHTerminalStatus,
  type SSHConnectProgress,
} from '@/types/ssh'

export interface TerminalEntry {
  paneId: string
  connectionId: string
  host: HTMLDivElement
  term: Terminal
  fitAddon: FitAddon
  webgl: WebglAddon | null
  visible: boolean
  sessionId: string | null
  view: TerminalView
  unlistenData: (() => void) | null
  unlistenExit: (() => void) | null
}

export interface TerminalView {
  status: SSHTerminalStatus
  error: string
  progress: SSHConnectProgress
  pendingPaste: string
}

const orphansClosed: Promise<void> = GoTerminal.CloseAll().catch((error) =>
  logger.error('Failed to close orphaned SSH terminals', error),
)

// eslint-disable-next-line svelte/prefer-svelte-reactivity
const registry = new Map<string, TerminalEntry>()

class TerminalsStore {
  statuses = $state.raw<Record<string, SSHTerminalStatus>>({})
}

export const terminals = new TerminalsStore()

const setStatus = (entry: TerminalEntry, status: SSHTerminalStatus) => {
  entry.view.status = status
  terminals.statuses = { ...terminals.statuses, [entry.paneId]: status }
}

// native decoder where the webview has it; older WebKit falls back to atob
const fromBase64 = (
  Uint8Array as unknown as { fromBase64?: (value: string) => Uint8Array }
).fromBase64?.bind(Uint8Array)

const decode = (b64: string): Uint8Array => {
  if (fromBase64) return fromBase64(b64)
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

const needsPasteConfirm = (term: Terminal, text: string): boolean =>
  terminalSettings.value.confirmMultiPaste &&
  // a shell with bracketed paste waits for enter on its own
  !term.modes.bracketedPasteMode &&
  /[\r\n]/.test(text)

const pasteText = (entry: TerminalEntry, text: string): void => {
  if (!text) return
  if (needsPasteConfirm(entry.term, text)) entry.view.pendingPaste = text
  else entry.term.paste(text)
}

export const resolvePendingPaste = (
  paneId: string,
  confirmed: boolean,
): void => {
  const entry = registry.get(paneId)
  if (!entry) return
  const text = entry.view.pendingPaste
  entry.view.pendingPaste = ''
  if (confirmed) entry.term.paste(text)
  entry.term.focus()
}

const attachClipboard = (entry: TerminalEntry): void => {
  const { host, term } = entry

  // capture runs before xterm handles the paste itself
  host.addEventListener(
    'paste',
    (event) => {
      const text = event.clipboardData?.getData('text/plain') ?? ''
      if (!needsPasteConfirm(term, text)) return
      event.preventDefault()
      event.stopPropagation()
      entry.view.pendingPaste = text
    },
    { capture: true },
  )

  host.addEventListener('contextmenu', (event) => {
    if (!terminalSettings.value.rightClickPaste) return
    event.preventDefault()
    Clipboard.Text()
      .then((text) => pasteText(entry, text))
      .catch((error) => logger.error('Failed to read the clipboard', error))
  })

  term.onSelectionChange(() => {
    const text = term.getSelection()
    if (!text || !terminalSettings.value.copyOnSelect) return
    Clipboard.SetText(text).catch((error) =>
      logger.error('Failed to copy the selection', error),
    )
  })
}

const createEntry = (paneId: string, connectionId: string): TerminalEntry => {
  const host = document.createElement('div')
  host.className = 'h-full w-full'

  const term = new Terminal({
    ...terminalOptions(terminalSettings.value),
    allowProposedApi: true,
    overviewRuler: { width: 6 },
  })

  const fitAddon = new FitAddon()
  term.loadAddon(fitAddon)
  term.open(host)

  const view = $state<TerminalView>({
    status: SSHTerminalStatus.Connecting,
    error: '',
    progress: emptyConnectProgress(),
    pendingPaste: '',
  })

  const entry: TerminalEntry = {
    paneId,
    connectionId,
    host,
    term,
    fitAddon,
    webgl: null,
    visible: false,
    sessionId: null,
    view,
    unlistenData: null,
    unlistenExit: null,
  }
  setStatus(entry, SSHTerminalStatus.Connecting)
  attachClipboard(entry)

  term.onData((data) => {
    if (entry.sessionId && entry.view.status === SSHTerminalStatus.Open) {
      void GoTerminal.Write(entry.sessionId, data)
    }
  })

  return entry
}

// browsers cap live WebGL contexts at around 16; hidden terminals give
// theirs up first
const MAX_WEBGL_TERMINALS = 8

// least recently shown first
const webglEntries: TerminalEntry[] = []
let webglModule: Promise<{ WebglAddon: typeof WebglAddon }> | null = null
let webglUnsupported = false

// loaded at startup; xterm measures the font once and WebGL caches its glyphs,
// so neither picks up a late font; the sample covers latin and latin-ext
const terminalFontLoad: Promise<unknown> = Promise.all(
  MONO_FONT_WEIGHTS.map((weight) =>
    document.fonts.load(`${weight} 13px "${BUNDLED_MONO_FONT}"`, 'aě'),
  ),
).catch((error) => logger.warn('Failed to load the terminal font', error))

// disposing the addon puts the terminal back on the DOM renderer
const releaseWebgl = (entry: TerminalEntry): void => {
  const index = webglEntries.indexOf(entry)
  if (index >= 0) webglEntries.splice(index, 1)
  entry.webgl?.dispose()
  entry.webgl = null
}

const evictHiddenWebgl = (): void => {
  while (webglEntries.length > MAX_WEBGL_TERMINALS) {
    const hidden = webglEntries.find((entry) => !entry.visible)
    if (!hidden) return
    releaseWebgl(hidden)
  }
}

const enableWebgl = async (entry: TerminalEntry): Promise<void> => {
  if (webglUnsupported) return
  if (entry.webgl) {
    webglEntries.splice(webglEntries.indexOf(entry), 1)
    webglEntries.push(entry)
    return
  }

  webglModule ??= import('@xterm/addon-webgl')
  let addon: WebglAddon | undefined
  try {
    const [{ WebglAddon }] = await Promise.all([webglModule, terminalFontLoad])
    if (registry.get(entry.paneId) !== entry || !entry.visible || entry.webgl) {
      return
    }
    addon = new WebglAddon()
    entry.term.loadAddon(addon)
  } catch (error) {
    addon?.dispose()
    webglUnsupported = true
    logger.warn('WebGL terminal renderer unavailable, using DOM', error)
    return
  }

  addon.onContextLoss(() => {
    releaseWebgl(entry)
    // DOM cells are wider than WebGL ones, the old column count would overflow
    fitTerminal(entry)
  })
  entry.webgl = addon
  webglEntries.push(entry)
  evictHiddenWebgl()
  fitTerminal(entry)
}

export const setTerminalVisible = (
  entry: TerminalEntry,
  visible: boolean,
): void => {
  entry.visible = visible
  if (visible) void enableWebgl(entry)
  else evictHiddenWebgl()
}

export const acquireTerminal = (
  paneId: string,
  connectionId: string,
): TerminalEntry => {
  const existing = registry.get(paneId)
  if (existing) return existing

  const entry = createEntry(paneId, connectionId)
  registry.set(paneId, entry)
  void startSession(entry)
  return entry
}

const teardownStream = (entry: TerminalEntry): void => {
  entry.unlistenData?.()
  entry.unlistenData = null
  entry.unlistenExit?.()
  entry.unlistenExit = null
  if (entry.sessionId) {
    void GoTerminal.Close(entry.sessionId)
    entry.sessionId = null
  }
}

type StreamEvent =
  | { kind: 'data'; sessionId: string; chunk: string }
  | { kind: 'exit'; sessionId: string }

const listen = (entry: TerminalEntry): ((sessionId: string) => void) => {
  let backlog: StreamEvent[] | null = []

  const deliver = (event: StreamEvent) => {
    if (event.sessionId !== entry.sessionId) return
    if (event.kind === 'data') {
      entry.term.write(decode(event.chunk))
      return
    }
    setStatus(entry, SSHTerminalStatus.Closed)
    entry.term.write('\r\n\x1b[2msession closed\x1b[0m\r\n')
  }

  const handle = (event: StreamEvent) => {
    if (backlog) backlog.push(event)
    else deliver(event)
  }

  entry.unlistenData = Events.On(SshTerminalData, ({ data }) =>
    handle({ kind: 'data', sessionId: data.sessionId, chunk: data.data ?? '' }),
  )
  entry.unlistenExit = Events.On(SshTerminalExit, ({ data }) =>
    handle({ kind: 'exit', sessionId: data.sessionId }),
  )

  return (sessionId) => {
    entry.sessionId = sessionId
    const pending = backlog ?? []
    backlog = null
    pending.forEach(deliver)
  }
}

const REMOTE_RESIZE_DELAY = 120
const remoteResize = new WeakMap<
  TerminalEntry,
  { timer?: ReturnType<typeof setTimeout>; cols: number; rows: number }
>()

const syncOpenedSize = (entry: TerminalEntry, cols: number, rows: number) => {
  clearTimeout(remoteResize.get(entry)?.timer)
  remoteResize.set(entry, { cols, rows })
  scheduleRemoteResize(entry)
}

const scheduleRemoteResize = (entry: TerminalEntry): void => {
  const state = remoteResize.get(entry) ?? { cols: 0, rows: 0 }
  remoteResize.set(entry, state)
  clearTimeout(state.timer)
  state.timer = setTimeout(() => {
    const { cols, rows } = entry.term
    if (!entry.sessionId || (cols === state.cols && rows === state.rows)) {
      return
    }
    state.cols = cols
    state.rows = rows
    void GoTerminal.Resize(entry.sessionId, cols, rows)
  }, REMOTE_RESIZE_DELAY)
}

const startSession = async (entry: TerminalEntry): Promise<void> => {
  setStatus(entry, SSHTerminalStatus.Connecting)
  entry.view.error = ''

  const phases = createPhaseTracker(
    (progress) => (entry.view.progress = progress),
  )
  try {
    phases.begin(SSHConnectPhase.Channel)
    await ensureSSHConnected(entry.connectionId)
    phases.settle()

    phases.begin(SSHConnectPhase.Session)
    const attach = listen(entry)
    const cols = entry.term.cols || 80
    const rows = entry.term.rows || 24
    await orphansClosed
    const sessionId = await GoTerminal.Open(entry.connectionId, cols, rows)

    if (
      registry.get(entry.paneId) !== entry ||
      entry.view.status !== SSHTerminalStatus.Connecting
    ) {
      void GoTerminal.Close(sessionId)
      return
    }
    phases.settle()
    syncOpenedSize(entry, cols, rows)

    setStatus(entry, SSHTerminalStatus.Open)
    attach(sessionId)
  } catch (error) {
    teardownStream(entry)
    phases.fail()
    setStatus(entry, SSHTerminalStatus.Error)
    entry.view.error = describeError(error)
    logger.error('Failed to open SSH terminal', error)
  }
}

export const reconnectTerminal = async (paneId: string): Promise<void> => {
  const entry = registry.get(paneId)
  if (!entry) return
  teardownStream(entry)
  entry.term.clear()
  await startSession(entry)
}

export const fitTerminal = (entry: TerminalEntry): void => {
  if (entry.host.offsetWidth === 0 || entry.host.offsetHeight === 0) return
  try {
    entry.fitAddon.fit()
  } catch {
    return
  }
  scheduleRemoteResize(entry)
}

const disposeTerminal = (paneId: string): void => {
  const entry = registry.get(paneId)
  if (!entry) return
  registry.delete(paneId)
  const { [paneId]: _closed, ...remaining } = terminals.statuses
  terminals.statuses = remaining
  teardownStream(entry)
  releaseWebgl(entry)
  try {
    entry.term.dispose()
  } catch (error) {
    logger.debug('Terminal dispose failed', error)
  }
  entry.host.remove()
}

const collectTerminalPaneIds = (node: LayoutNode, into: Set<string>): void => {
  if (node.type === 'group') {
    for (const tab of node.tabs) {
      if (tab.kind === EditorTabKind.SSHTerminal) into.add(tab.id)
    }
    return
  }
  node.children.forEach((child) => collectTerminalPaneIds(child, into))
}

$effect.root(() => {
  $effect(() => {
    const options = terminalOptions(terminalSettings.value)
    untrack(() => {
      for (const entry of registry.values()) {
        Object.assign(entry.term.options, options)
        fitTerminal(entry)
      }
    })
  })

  $effect(() => {
    const live = new Set<string>()
    collectTerminalPaneIds(editor.layout.root, live)
    untrack(() => {
      for (const paneId of [...registry.keys()]) {
        if (!live.has(paneId)) disposeTerminal(paneId)
      }
    })
  })
})
