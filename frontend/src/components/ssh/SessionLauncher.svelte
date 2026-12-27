<script lang="ts">
  import { revealInScroller } from '@/lib/scroll'
  import { tooltip } from '@/components/ui/tooltip'
  import { tick } from 'svelte'
  import {
    CornerDownLeft,
    FolderTree,
    Plus,
    Search,
    Server,
  } from '@lucide/svelte'
  import Button from '@/components/ui/Button.svelte'
  import IconButton from '@/components/ui/IconButton.svelte'
  import Input from '@/components/ui/Input.svelte'
  import OsIcon from '@/components/ui/OsIcon.svelte'
  import { t } from '@/lib/i18n.svelte'
  import {
    EditorTabKind,
    openContentTab,
    replaceTab,
    type EditorTabContent,
  } from '@/lib/editorLayout.svelte'
  import { sftpTabContent } from '@/lib/editorTabPresentation'
  import { modKey } from '@/lib/platform'
  import { selectSSHConnection, sshState } from '@/lib/sshConnections.svelte'
  import { formatRelativeTime, matchesSSHQuery } from '@/lib/sshPresentation'
  import { isSSHConnected, type SSHConnection } from '@/types/ssh'

  interface Props {
    tabId?: string | null
    groupId?: string | null
  }

  let { tabId = null, groupId = null }: Props = $props()

  let query = $state('')
  let activeIndex = $state(0)
  let searchInput = $state<HTMLInputElement | null>(null)
  let listElement = $state<HTMLUListElement | null>(null)

  const byRelevance = (a: SSHConnection, b: SSHConnection): number =>
    Number(isSSHConnected(b)) - Number(isSSHConnected(a)) ||
    (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0) ||
    a.name.localeCompare(b.name)

  let connections = $derived(
    sshState.connections
      .filter((c) => matchesSSHQuery(c, query.trim().toLowerCase()))
      .sort(byRelevance),
  )
  let hasAny = $derived(sshState.connections.length > 0)
  let canCreate = $derived(sshState.workspaceId !== null)

  $effect(() => {
    if (activeIndex >= connections.length) activeIndex = 0
  })

  $effect(() => {
    if (hasAny) void tick().then(() => searchInput?.focus())
  })

  const open = (content: EditorTabContent) => {
    if (tabId) replaceTab(tabId, content)
    else openContentTab(content, { groupId: groupId ?? undefined })
  }

  const launch = (connection: SSHConnection) => {
    selectSSHConnection(connection.id)
    open({
      title: connection.name,
      kind: EditorTabKind.SSHTerminal,
      data: { connectionId: connection.id },
    })
  }

  const openFiles = (connection: SSHConnection) => {
    selectSSHConnection(connection.id)
    open(sftpTabContent(connection))
  }

  const createConnection = () =>
    open({
      title: t('launcher.newConnection'),
      kind: EditorTabKind.SSHConnectionForm,
      data: {},
    })

  const moveActive = (delta: number) => {
    const count = Math.max(connections.length, 1)
    activeIndex = (activeIndex + delta + count) % count
    // the list or the whole launcher scrolls, depending on pane height
    revealInScroller(listElement?.children[activeIndex])
  }

  const onKeydown = (event: KeyboardEvent) => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        moveActive(1)
        break
      case 'ArrowUp':
        event.preventDefault()
        moveActive(-1)
        break
      case 'Enter': {
        const connection = connections[activeIndex]
        if (!connection) break
        if (event.metaKey || event.ctrlKey) {
          event.preventDefault()
          openFiles(connection)
        } else {
          launch(connection)
        }
        break
      }
      case 'Escape':
        query = ''
        break
    }
  }
</script>

<div class="launcher h-full min-h-0 w-full flex-1 bg-surface-canvas">
  <div
    class="launcher-scroller flex h-full flex-col overflow-y-auto overscroll-contain px-4 py-4 @sm:px-6 @sm:py-6"
  >
    <div
      class="launcher-body mx-auto my-auto flex max-h-full min-h-0 w-full max-w-2xl flex-col"
    >
      <header
        class="flex shrink-0 flex-wrap items-end justify-between gap-x-4 gap-y-3"
      >
        <div>
          <h2 class="text-lg font-semibold tracking-tight text-white">
            {t('launcher.title')}
          </h2>
          <p class="mt-1 text-sm text-muted-foreground">
            {t('launcher.subtitle')}
          </p>
        </div>
        {#if hasAny}
          <Button
            variant="secondary"
            size="sm"
            disabled={!canCreate}
            onclick={createConnection}
          >
            <Plus class="h-4 w-4" />
            {t('launcher.newConnection')}
          </Button>
        {/if}
      </header>

      {#if hasAny}
        <Input
          size="lg"
          class="mt-5 shrink-0"
          bind:ref={searchInput}
          bind:value={query}
          onkeydown={onKeydown}
          autocomplete="off"
          spellcheck="false"
          aria-label={t('launcher.searchPlaceholder')}
          placeholder={t('launcher.searchPlaceholder')}
        >
          {#snippet leading()}
            <Search class="h-4 w-4" />
          {/snippet}
        </Input>

        <ul
          bind:this={listElement}
          class="launcher-list mt-3 min-h-0 overflow-y-auto overscroll-contain rounded-md border border-border bg-fill-subtle"
        >
          {#each connections as connection, index (connection.id)}
            {const active = $derived(index === activeIndex)}
            <li
              class="flex items-center border-b border-border pr-2 transition-colors last:border-b-0 {active
                ? 'bg-fill-hover'
                : 'hover:bg-fill'}"
              onmouseenter={() => (activeIndex = index)}
              onfocusin={() => (activeIndex = index)}
            >
              <button
                type="button"
                class="flex min-w-0 flex-1 items-center gap-3 py-2.5 pr-2 pl-3 text-left"
                onclick={() => launch(connection)}
              >
                <span
                  class="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line-subtle bg-fill text-muted-foreground"
                >
                  {#if connection.os}
                    <OsIcon os={connection.os} size={15} />
                  {:else}
                    <Server class="h-4 w-4" />
                  {/if}
                  {#if isSSHConnected(connection)}
                    <span
                      class="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface-canvas bg-primary"
                      {@attach tooltip({ content: t('ssh.connected') })}
                    ></span>
                  {/if}
                </span>

                <span class="min-w-0 flex-1">
                  <span class="block truncate text-sm font-medium text-white">
                    {connection.name}
                  </span>
                  <span class="block truncate text-xs text-muted-foreground">
                    {connection.username}@{connection.host}{connection.port !==
                    22
                      ? `:${connection.port}`
                      : ''}
                  </span>
                </span>

                <span
                  class="hidden shrink-0 text-xs text-muted-foreground tabular-nums @[420px]:inline"
                >
                  {formatRelativeTime(connection.lastUsedAt)}
                </span>
                <CornerDownLeft
                  class="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-opacity {active
                    ? 'opacity-100'
                    : 'opacity-0'}"
                />
              </button>
              <IconButton
                icon={FolderTree}
                label={t('sftp.openFiles')}
                tooltip={false}
                onclick={() => openFiles(connection)}
                {@attach tooltip({
                  content: t('sftp.openFiles'),
                  shortcut: `${modKey}↵`,
                })}
              />
            </li>
          {:else}
            <li class="px-4 py-8 text-center text-sm text-muted-foreground">
              {t('launcher.noMatches')}
            </li>
          {/each}
        </ul>
      {:else}
        <div
          class="launcher-list mt-5 flex min-h-0 flex-col items-center overflow-y-auto rounded-md border border-dashed border-border px-6 py-8 text-center"
        >
          <span
            class="flex h-10 w-10 items-center justify-center rounded-lg border border-line-subtle bg-fill text-muted-foreground"
          >
            <Server class="h-5 w-5" />
          </span>
          <p class="mt-4 text-sm font-medium text-white">
            {t('launcher.empty')}
          </p>
          <p class="mt-1 max-w-xs text-sm text-muted-foreground">
            {t('launcher.emptyHint')}
          </p>
          <Button
            class="mt-5"
            size="sm"
            disabled={!canCreate}
            onclick={createConnection}
          >
            <Plus class="h-4 w-4" />
            {t('launcher.newConnection')}
          </Button>
        </div>
      {/if}
    </div>
  </div>
</div>

<style>
  .launcher {
    container-type: size;
  }

  /* in a low pane the whole launcher scrolls instead of the list */
  @container (max-height: 26rem) {
    .launcher-body {
      max-height: none;
    }

    .launcher-list {
      flex-shrink: 0;
      overflow: visible;
    }
  }
</style>
