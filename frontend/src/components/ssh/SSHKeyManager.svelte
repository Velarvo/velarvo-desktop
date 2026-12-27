<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte'
  import {
    ArrowLeft,
    Check,
    ChevronRight,
    Copy,
    KeyRound,
    Lock,
    Pencil,
    Plug,
    Plus,
    Search,
    Server,
    Trash2,
    Upload,
  } from '@lucide/svelte'
  import Alert from '@/components/ui/Alert.svelte'
  import Button from '@/components/ui/Button.svelte'
  import ConfirmDialog from '@/components/ui/ConfirmDialog.svelte'
  import IconButton from '@/components/ui/IconButton.svelte'
  import Input from '@/components/ui/Input.svelte'
  import OsIcon from '@/components/ui/OsIcon.svelte'
  import { tooltip } from '@/components/ui/tooltip'
  import SSHKeyCreateModal, {
    type SSHKeyCreateMode,
  } from '@/components/ssh/SSHKeyCreateModal.svelte'
  import { copyText } from '@/lib/clipboard'
  import { EditorTabKind, openContentTab } from '@/lib/editorLayout.svelte'
  import { describeError } from '@/lib/errors'
  import { getLanguage, t } from '@/lib/i18n.svelte'
  import { revealInScroller } from '@/lib/scroll'
  import {
    deleteSSHKey,
    refreshSSHKeys,
    renameSSHKey,
    selectSSHConnection,
    sshState,
  } from '@/lib/sshConnections.svelte'
  import {
    formatRelativeTime,
    groupSSHKeysByScope,
    SSH_KEY_SCOPE_LABEL,
    sshKeyAlgorithmLabel,
  } from '@/lib/sshPresentation'
  import { Transient } from '@/lib/transient.svelte'
  import type { SSHConnection, SSHKey } from '@/types/ssh'

  let query = $state('')
  let selectedId = $state<string | null>(null)
  let createMode = $state<SSHKeyCreateMode>('generate')
  let createOpen = $state(false)
  let renaming = $state(false)
  let renameValue = $state('')
  let renameField = $state<HTMLInputElement | null>(null)
  let renameButton = $state<HTMLButtonElement | null>(null)
  let deleteOpen = $state(false)
  let errorMessage = $state('')
  let listElement = $state<HTMLUListElement | null>(null)
  const copied = new Transient<string | null>(2000, null)

  onMount(() => {
    void refreshSSHKeys()
  })

  onDestroy(() => copied.clear())

  const connectionsUsing = (keyId: string) =>
    sshState.connections.filter((connection) => connection.keyId === keyId)

  let hasWorkspace = $derived(sshState.workspaceId !== null)
  let normalizedQuery = $derived(query.trim().toLowerCase())
  let keyGroups = $derived(
    groupSSHKeysByScope(
      normalizedQuery
        ? sshState.keys.filter((key) =>
            [
              key.label,
              sshKeyAlgorithmLabel(key.keyType),
              key.fingerprintSha256,
            ].some((value) => value.toLowerCase().includes(normalizedQuery)),
          )
        : sshState.keys,
    ),
  )
  // keyboard navigation follows the grouped order shown on screen
  let keys = $derived(keyGroups.flatMap((group) => group.keys))
  let selected = $derived(
    sshState.keys.find((key) => key.id === selectedId) ?? null,
  )
  let selectedUsage = $derived(selected ? connectionsUsing(selected.id) : [])

  const formatDate = (millis: number) =>
    new Intl.DateTimeFormat(getLanguage(), { dateStyle: 'medium' }).format(
      millis,
    )

  const lastUsed = (key: SSHKey) =>
    key.lastUsedAt ? formatRelativeTime(key.lastUsedAt) : t('keys.neverUsed')

  const select = (id: string | null) => {
    selectedId = id
    errorMessage = ''
    renaming = false
  }

  const focusKey = async (id: string) => {
    await tick()
    const row = listElement?.querySelector<HTMLButtonElement>(
      `[data-key-id="${id}"]`,
    )
    revealInScroller(row)
    row?.focus()
  }

  const onListKeydown = (event: KeyboardEvent) => {
    if (keys.length === 0) return
    const index = keys.findIndex((key) => key.id === selectedId)
    let next: number
    switch (event.key) {
      case 'ArrowDown':
        next = index < 0 ? 0 : Math.min(index + 1, keys.length - 1)
        break
      case 'ArrowUp':
        next = index < 0 ? 0 : Math.max(index - 1, 0)
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = keys.length - 1
        break
      default:
        return
    }
    event.preventDefault()
    select(keys[next].id)
    void focusKey(keys[next].id)
  }

  const copy = async (id: string, text: string) => {
    if (await copyText(text)) copied.show(id)
  }

  const openCreate = (mode: SSHKeyCreateMode) => {
    createMode = mode
    createOpen = true
  }

  const onCreated = (key: SSHKey) => {
    query = ''
    select(key.id)
    void focusKey(key.id)
  }

  const startRename = async () => {
    if (!selected) return
    renameValue = selected.label
    renaming = true
    await tick()
    renameField?.select()
  }

  const finishRename = async (save: boolean, refocus: boolean) => {
    if (!renaming || !selected) return
    renaming = false
    const key = selected
    const label = renameValue.trim()
    // blur hands focus to whatever the user clicked; only keys return it
    if (refocus) {
      await tick()
      renameButton?.focus()
    }
    if (!save || label === '' || label === key.label) return
    try {
      await renameSSHKey(key.id, label)
      errorMessage = ''
    } catch (error) {
      errorMessage = describeError(error)
    }
  }

  const onRenameKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      void finishRename(true, true)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      void finishRename(false, true)
    }
  }

  const remove = async () => {
    if (!selected) return
    deleteOpen = false
    try {
      await deleteSSHKey(selected.id)
      select(null)
    } catch (error) {
      errorMessage = describeError(error)
    }
  }

  const openConnection = (connection: SSHConnection) => {
    selectSSHConnection(connection.id)
    openContentTab(
      {
        title: connection.name,
        kind: EditorTabKind.SSHConnectionForm,
        data: { connectionId: connection.id },
      },
      {
        isSame: (tab) =>
          tab.kind === EditorTabKind.SSHConnectionForm &&
          tab.data.connectionId === connection.id,
      },
    )
  }
</script>

<div class="@container flex h-full min-h-0 w-full flex-col bg-surface-canvas">
  <header
    class="flex min-h-page-header shrink-0 flex-wrap items-center gap-x-4 gap-y-3 border-b border-border px-5 py-3 @max-sm:px-3"
  >
    <div class="min-w-0 flex-1 basis-64">
      <h2 class="text-base font-semibold tracking-tight text-white">
        {t('keys.title')}
      </h2>
    </div>
    {#if sshState.keys.length > 0}
      <div class="flex shrink-0 items-center gap-2 @max-sm:w-full">
        <Button
          variant="secondary"
          size="sm"
          class="@max-sm:flex-1"
          disabled={!hasWorkspace}
          onclick={() => openCreate('import')}
        >
          <Upload class="h-4 w-4" />
          {t('keys.import')}
        </Button>
        <Button
          size="sm"
          class="@max-sm:flex-1"
          disabled={!hasWorkspace}
          onclick={() => openCreate('generate')}
        >
          <Plus class="h-4 w-4" />
          {t('keys.generate')}
        </Button>
      </div>
    {/if}
  </header>

  {#if sshState.keys.length === 0}
    <div class="flex min-h-0 flex-1 overflow-y-auto px-4 py-6">
      <div
        class="m-auto flex w-full max-w-md flex-col items-center rounded-md border border-dashed border-border px-6 py-8 text-center"
      >
        <span
          class="flex h-10 w-10 items-center justify-center rounded-lg border border-line-subtle bg-fill text-muted-foreground"
        >
          <KeyRound class="h-5 w-5" />
        </span>
        <p class="mt-4 text-sm font-medium text-white">
          {t('keys.empty')}
        </p>
        <p class="mt-1 max-w-xs text-sm text-muted-foreground">
          {hasWorkspace ? t('keys.emptyHint') : t('errors.SSH_NO_WORKSPACE')}
        </p>
        <div class="mt-5 flex flex-wrap justify-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={!hasWorkspace}
            onclick={() => openCreate('import')}
          >
            <Upload class="h-4 w-4" />
            {t('keys.import')}
          </Button>
          <Button
            size="sm"
            disabled={!hasWorkspace}
            onclick={() => openCreate('generate')}
          >
            <Plus class="h-4 w-4" />
            {t('keys.generate')}
          </Button>
        </div>
      </div>
    </div>
  {:else}
    <div class="flex min-h-0 flex-1">
      <div
        class={[
          'flex min-h-0 min-w-0 flex-1 flex-col @3xl:w-80 @3xl:flex-none @3xl:border-r @3xl:border-border',
          selected && '@max-3xl:hidden',
        ]}
      >
        <div class="shrink-0 px-3 pb-2 pt-3">
          <Input
            size="sm"
            bind:value={query}
            autocomplete="off"
            spellcheck="false"
            aria-label={t('keys.searchPlaceholder')}
            placeholder={t('keys.searchPlaceholder')}
          >
            {#snippet leading()}
              <Search class="h-4 w-4" />
            {/snippet}
          </Input>
        </div>

        <ul
          bind:this={listElement}
          aria-label={t('keys.title')}
          class="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-3"
        >
          {#each keyGroups as group (group.scope)}
            {#if keyGroups.length > 1}
              <li
                class="px-2.5 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground first:pt-1"
              >
                {t(SSH_KEY_SCOPE_LABEL[group.scope])}
              </li>
            {/if}
            {#each group.keys as key (key.id)}
              {const isSelected = $derived(key.id === selectedId)}
              {const count = $derived(connectionsUsing(key.id).length)}
              <li>
                <button
                  type="button"
                  data-key-id={key.id}
                  aria-current={isSelected || undefined}
                  class={[
                    'flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left transition-colors',
                    isSelected ? 'bg-primary/10' : 'hover:bg-fill',
                  ]}
                  onclick={() => select(key.id)}
                  onkeydown={onListKeydown}
                >
                  <span
                    class={[
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border',
                      isSelected
                        ? 'border-primary/25 bg-primary/15 text-primary'
                        : 'border-line-subtle bg-fill text-muted-foreground',
                    ]}
                  >
                    <KeyRound class="h-4 w-4" />
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="flex min-w-0 items-center gap-1.5">
                      <span class="truncate text-sm font-medium text-white">
                        {key.label}
                      </span>
                      {#if key.hasPassphrase}
                        <Lock
                          class="h-3 w-3 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <span class="sr-only">
                          {t('keys.passphraseProtected')}
                        </span>
                      {/if}
                    </span>
                    <span
                      class="mt-0.5 block truncate font-mono text-[11px] text-muted-foreground"
                    >
                      {key.fingerprintSha256}
                    </span>
                  </span>
                  <span class="flex shrink-0 flex-col items-end gap-1">
                    <span
                      class="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground"
                    >
                      {sshKeyAlgorithmLabel(key.keyType)}
                    </span>
                    <span
                      class="flex items-center gap-1 text-[11px] text-muted-foreground tabular-nums"
                      {@attach tooltip({ content: t('keys.usageCount') })}
                    >
                      <Plug class="h-3 w-3" aria-hidden="true" />
                      <span class="sr-only">{t('keys.usageCount')}:</span>
                      {count}
                    </span>
                  </span>
                </button>
              </li>
            {/each}
          {:else}
            <li class="px-3 py-8 text-center text-sm text-muted-foreground">
              {t('keys.noMatches')}
            </li>
          {/each}
        </ul>
      </div>

      <div
        class={[
          'flex min-h-0 min-w-0 flex-1 flex-col',
          !selected && '@max-3xl:hidden',
        ]}
      >
        {#if selected}
          <div class="min-h-0 flex-1 overflow-y-auto">
            <div class="mx-auto w-full max-w-2xl px-5 py-5 @max-sm:px-3">
              <Button
                variant="ghost"
                size="sm"
                class="-ml-2 mb-3 @3xl:hidden"
                onclick={() => select(null)}
              >
                <ArrowLeft class="h-4 w-4" />
                {t('keys.back')}
              </Button>

              <div class="flex items-start gap-3">
                <span
                  class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary"
                >
                  <KeyRound class="h-5 w-5" />
                </span>
                <div class="min-w-0 flex-1">
                  {#if renaming}
                    <input
                      bind:this={renameField}
                      bind:value={renameValue}
                      type="text"
                      autocomplete="off"
                      spellcheck="false"
                      aria-label={t('keys.name')}
                      aria-invalid={renameValue.trim() === '' || undefined}
                      class={[
                        '-mx-1.5 -my-0.5 block h-7 w-[calc(100%+0.75rem)] rounded-md border bg-fill px-1.5 text-base font-semibold text-white outline-none transition',
                        renameValue.trim() === ''
                          ? 'border-destructive/70'
                          : 'border-primary/50',
                      ]}
                      onkeydown={onRenameKeydown}
                      onblur={() => finishRename(true, false)}
                    />
                  {:else}
                    <h3
                      class="truncate text-base font-semibold text-white"
                      {@attach tooltip({
                        content: selected.label,
                        overflowOnly: true,
                      })}
                    >
                      {selected.label}
                    </h3>
                  {/if}
                  <p class="mt-0.5 text-xs text-muted-foreground">
                    <span class="font-mono">
                      {sshKeyAlgorithmLabel(selected.keyType)}
                    </span>
                    · {t('keys.created')}
                    {formatDate(selected.createdAt)}
                  </p>
                </div>
                <div class="flex shrink-0 items-center gap-0.5">
                  <IconButton
                    bind:ref={renameButton}
                    icon={Pencil}
                    label={t('keys.rename')}
                    onclick={startRename}
                  />
                  <IconButton
                    icon={Trash2}
                    danger
                    label={t('keys.delete')}
                    onclick={() => (deleteOpen = true)}
                  />
                </div>
              </div>

              {#if errorMessage}
                <div class="mt-4">
                  <Alert variant="destructive" message={errorMessage} />
                </div>
              {/if}

              <section class="mt-6">
                <div class="flex items-center justify-between gap-3">
                  <h4
                    class="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground"
                  >
                    {t('keys.publicKey')}
                  </h4>
                  <Button
                    variant="secondary"
                    size="xs"
                    onclick={() => copy('public', selected?.publicKey ?? '')}
                  >
                    {#if copied.current === 'public'}
                      <Check class="h-3 w-3 text-primary" />
                      {t('common.copied')}
                    {:else}
                      <Copy class="h-3 w-3" />
                      {t('common.copy')}
                    {/if}
                  </Button>
                </div>
                <p
                  class="mt-2 break-all rounded-md border border-border bg-fill-subtle px-3 py-2.5 font-mono text-xs leading-relaxed text-white/85"
                >
                  {selected.publicKey}
                </p>
              </section>

              <section class="mt-6">
                <h4
                  class="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground"
                >
                  {t('keys.details')}
                </h4>
                <dl
                  class="mt-2 divide-y divide-border overflow-hidden rounded-md border border-border bg-fill-subtle text-xs"
                >
                  <div
                    class="grid grid-cols-[7rem_minmax(0,1fr)_auto] items-center gap-3 px-3 py-1.5"
                  >
                    <dt class="text-muted-foreground">
                      {t('keys.fingerprint')}
                    </dt>
                    <dd
                      class="truncate font-mono text-white/85"
                      {@attach tooltip({
                        content: selected.fingerprintSha256,
                        overflowOnly: true,
                      })}
                    >
                      {selected.fingerprintSha256}
                    </dd>
                    <IconButton
                      size="xs"
                      icon={copied.current === 'fingerprint' ? Check : Copy}
                      iconClass={copied.current === 'fingerprint'
                        ? 'text-primary'
                        : ''}
                      label={t('keys.copyFingerprint')}
                      onclick={() =>
                        copy('fingerprint', selected?.fingerprintSha256 ?? '')}
                    />
                  </div>
                  <div
                    class="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-3 px-3 py-2"
                  >
                    <dt class="text-muted-foreground">{t('keys.type')}</dt>
                    <dd class="font-mono text-white/85">
                      {sshKeyAlgorithmLabel(selected.keyType)}
                    </dd>
                  </div>
                  <div
                    class="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-3 px-3 py-2"
                  >
                    <dt class="text-muted-foreground">
                      {t('keys.passphrase')}
                    </dt>
                    <dd class="flex items-center gap-1.5 text-white/85">
                      {#if selected.hasPassphrase}
                        <Lock class="h-3 w-3 text-primary" />
                        {t('keys.protected')}
                      {:else}
                        {t('keys.unprotected')}
                      {/if}
                    </dd>
                  </div>
                  <div
                    class="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-3 px-3 py-2"
                  >
                    <dt class="text-muted-foreground">{t('keys.created')}</dt>
                    <dd class="text-white/85">
                      {formatDate(selected.createdAt)}
                    </dd>
                  </div>
                  <div
                    class="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-3 px-3 py-2"
                  >
                    <dt class="text-muted-foreground">{t('keys.lastUsed')}</dt>
                    <dd class="text-white/85">{lastUsed(selected)}</dd>
                  </div>
                </dl>
              </section>

              <section class="mt-6">
                <h4
                  class="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground"
                >
                  {t('keys.usedBy')}
                  <span class="font-mono tracking-normal">
                    {selectedUsage.length}
                  </span>
                </h4>
                {#if selectedUsage.length > 0}
                  <ul
                    class="mt-2 divide-y divide-border overflow-hidden rounded-md border border-border bg-fill-subtle"
                  >
                    {#each selectedUsage as connection (connection.id)}
                      <li>
                        <button
                          type="button"
                          class="group flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-fill"
                          onclick={() => openConnection(connection)}
                        >
                          <span
                            class="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-line-subtle bg-fill text-muted-foreground"
                          >
                            {#if connection.os}
                              <OsIcon os={connection.os} size={14} />
                            {:else}
                              <Server class="h-3.5 w-3.5" />
                            {/if}
                          </span>
                          <span class="min-w-0 flex-1">
                            <span
                              class="block truncate text-sm font-medium text-white"
                            >
                              {connection.name}
                            </span>
                            <span
                              class="block truncate font-mono text-[11px] text-muted-foreground"
                            >
                              {connection.username}@{connection.host}
                            </span>
                          </span>
                          <ChevronRight
                            class="h-4 w-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                          />
                        </button>
                      </li>
                    {/each}
                  </ul>
                {:else}
                  <p
                    class="mt-2 rounded-md border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground"
                  >
                    {t('keys.notUsed')}
                  </p>
                {/if}
              </section>
            </div>
          </div>
        {:else}
          <div
            class="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground"
          >
            {t('keys.selectHint')}
          </div>
        {/if}
      </div>
    </div>
  {/if}
</div>

<SSHKeyCreateModal
  open={createOpen}
  mode={createMode}
  onClose={() => (createOpen = false)}
  {onCreated}
/>

<ConfirmDialog
  open={deleteOpen}
  title={t('keys.deleteTitle')}
  message={selectedUsage.length > 0
    ? t('keys.deleteUsedMessage')
    : t('keys.deleteMessage')}
  confirmLabel={t('keys.delete')}
  destructive
  onConfirm={remove}
  onClose={() => (deleteOpen = false)}
/>
