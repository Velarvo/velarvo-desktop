import {
  FolderTree,
  KeyRound,
  Plug,
  SquareTerminal,
  Workflow,
} from '@lucide/svelte'
import { EditorTabKind, type EditorTabContent } from '@/lib/editorLayout.svelte'
import { t } from '@/lib/i18n.svelte'
import type { SSHConnection } from '@/types/ssh'

type IconComponent = typeof SquareTerminal

export const TAB_KIND_ICON: Record<EditorTabKind, IconComponent> = {
  [EditorTabKind.Session]: Workflow,
  [EditorTabKind.SSHConnectionForm]: Plug,
  [EditorTabKind.SSHTerminal]: SquareTerminal,
  [EditorTabKind.SFTP]: FolderTree,
  [EditorTabKind.SSHKeys]: KeyRound,
}

export const TAB_KIND_LABEL: Record<EditorTabKind, [string, string]> = {
  [EditorTabKind.Session]: ['editor.kindSession', 'Session'],
  [EditorTabKind.SSHConnectionForm]: ['editor.kindConnection', 'Connection'],
  [EditorTabKind.SSHTerminal]: ['ssh.terminal', 'Terminal'],
  [EditorTabKind.SFTP]: ['sftp.files', 'Files'],
  [EditorTabKind.SSHKeys]: ['keys.title', 'SSH keys'],
}

export const sftpTabTitle = (connection: SSHConnection): string =>
  `${connection.name} · ${t('sftp.files', 'Files')}`

export const sftpTabContent = (
  connection: SSHConnection,
): EditorTabContent => ({
  title: sftpTabTitle(connection),
  kind: EditorTabKind.SFTP,
  data: { connectionId: connection.id },
})
