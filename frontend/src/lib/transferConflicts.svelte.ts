import type { Conflict } from '@bindings/sshconn'
import type { TransferDirection } from '@/lib/sftp.svelte'

export type ConflictChoice =
  'skip' | Conflict.ConflictReplace | Conflict.ConflictKeepBoth

export interface ConflictDecision {
  choice: ConflictChoice
  applyToAll: boolean
}

export interface TransferConflict {
  direction: TransferDirection
  location: string
  path: string
  remaining: number
}

interface PendingConflict extends TransferConflict {
  resolve: (decision: ConflictDecision) => void
}

class TransferConflicts {
  #queue = $state.raw<PendingConflict[]>([])

  current = $derived<TransferConflict | null>(this.#queue[0] ?? null)

  ask = (conflict: TransferConflict): Promise<ConflictDecision> =>
    new Promise((resolve) => {
      this.#queue = [...this.#queue, { ...conflict, resolve }]
    })

  answer = (decision: ConflictDecision) => {
    const [pending, ...rest] = this.#queue
    this.#queue = rest
    pending?.resolve(decision)
  }
}

export const transferConflicts = new TransferConflicts()
