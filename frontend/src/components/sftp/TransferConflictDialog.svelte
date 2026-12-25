<script lang="ts">
  import { tick } from 'svelte'
  import Button from '@/components/ui/Button.svelte'
  import Modal from '@/components/ui/Modal.svelte'
  import { t } from '@/lib/i18n.svelte'
  import {
    transferConflicts,
    type ConflictChoice,
  } from '@/lib/transferConflicts.svelte'
  import { Conflict } from '@bindings/sshconn'

  let conflict = $derived(transferConflicts.current)
  let applyToAll = $state(false)
  let keepBothButton = $state<HTMLButtonElement | null>(null)

  const focusKeepBoth = async () => {
    await tick()
    keepBothButton?.focus()
  }

  $effect(() => {
    if (!conflict) return
    applyToAll = false
    void focusKeepBoth()
  })

  const choose = (choice: ConflictChoice) =>
    transferConflicts.answer({ choice, applyToAll })

  const dismiss = () =>
    transferConflicts.answer({ choice: 'skip', applyToAll: false })
</script>

<Modal
  open={Boolean(conflict)}
  title={t('sftp.conflictTitle')}
  size="sm"
  alert
  onClose={dismiss}
>
  {#if conflict}
    <p class="text-sm leading-relaxed text-muted-foreground">
      {conflict.direction === 'upload'
        ? t('sftp.conflictMessage')
        : t('sftp.conflictLocalMessage')}
    </p>
    <div
      class="mt-3 rounded-lg border border-line-subtle bg-fill px-3 py-2.5 font-mono text-[11px] leading-relaxed break-all select-text"
    >
      <span class="block text-fg-subtle">{conflict.location}</span>
      <span class="block text-fg-muted">{conflict.path}</span>
    </div>

    {#if conflict.remaining > 0}
      <label
        class="mt-4 flex w-fit cursor-pointer items-center gap-2 text-sm text-fg-muted"
      >
        <input
          type="checkbox"
          class="h-4 w-4 cursor-pointer rounded accent-primary outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          bind:checked={applyToAll}
        />
        {t('sftp.conflictApplyToAll')}
      </label>
    {/if}
  {/if}

  {#snippet footer()}
    <Button variant="ghost" size="sm" onclick={() => choose('skip')}>
      {t('sftp.conflictSkip')}
    </Button>
    <Button
      variant="secondary"
      size="sm"
      onclick={() => choose(Conflict.ConflictReplace)}
    >
      {t('sftp.conflictReplace')}
    </Button>
    <Button
      size="sm"
      bind:ref={keepBothButton}
      onclick={() => choose(Conflict.ConflictKeepBoth)}
    >
      {applyToAll ? t('sftp.conflictKeepAll') : t('sftp.conflictKeepBoth')}
    </Button>
  {/snippet}
</Modal>
