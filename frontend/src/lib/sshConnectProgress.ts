import { connectSSH, sshState } from '@/lib/sshConnections.svelte'
import {
  emptyConnectProgress,
  type SSHConnectPhase,
  type SSHConnectProgress,
} from '@/types/ssh'

export interface PhaseTracker {
  begin(phase: SSHConnectPhase): void
  settle(): void
  fail(): void
}

// a second connect for the same id would close the first ones client
const connecting = new Map<string, Promise<void>>()

export const createPhaseTracker = (
  publishTo: (value: SSHConnectProgress) => void,
): PhaseTracker => {
  let progress: SSHConnectProgress = emptyConnectProgress()
  let mark = performance.now()

  const publish = () => publishTo({ ...progress })
  publish()

  return {
    begin(phase) {
      mark = performance.now()
      progress = { ...progress, current: phase }
      publish()
    },
    settle() {
      const phase = progress.current
      if (!phase) return
      progress = {
        ...progress,
        current: null,
        timings: {
          ...progress.timings,
          [phase]: Math.round(performance.now() - mark),
        },
      }
      publish()
    },
    fail() {
      progress = { ...progress, failedAt: progress.current, current: null }
      publish()
    },
  }
}

export const ensureSSHConnected = (connectionId: string): Promise<void> => {
  const running = connecting.get(connectionId)
  if (running) return running
  if (sshState.connectedIds.has(connectionId)) return Promise.resolve()

  const attempt = connectSSH(connectionId).finally(() =>
    connecting.delete(connectionId),
  )
  connecting.set(connectionId, attempt)
  return attempt
}
