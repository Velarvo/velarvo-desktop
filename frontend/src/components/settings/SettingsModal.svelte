<script lang="ts">
  import { tick, type Component } from 'svelte'
  import {
    Import,
    LockKeyhole,
    Palette,
    SlidersHorizontal,
    SquareTerminal,
    Type,
  } from '@lucide/svelte'
  import Modal from '@/components/ui/Modal.svelte'
  import SearchField from '@/components/ui/SearchField.svelte'
  import { t } from '@/lib/i18n.svelte'
  import PreferencesSection from './PreferencesSection.svelte'
  import { revealSetting } from './revealSetting'
  import SecuritySection from './SecuritySection.svelte'
  import {
    searchSettings,
    type SettingsPage,
    type SettingsResult,
  } from './settingsSearch'
  import SettingsSearchResults from './SettingsSearchResults.svelte'
  import TerminalSection from './terminal/TerminalSection.svelte'

  interface Props {
    open: boolean
    onClose: () => void
  }

  let { open, onClose }: Props = $props()

  const groups: {
    id: string
    pages: { id: SettingsPage; icon: Component }[]
  }[] = [
    {
      id: 'general',
      pages: [
        { id: 'security', icon: LockKeyhole },
        { id: 'preferences', icon: SlidersHorizontal },
      ],
    },
    {
      id: 'terminal',
      pages: [
        { id: 'theme', icon: Palette },
        { id: 'text', icon: Type },
        { id: 'behavior', icon: SquareTerminal },
        { id: 'import', icon: Import },
      ],
    },
  ]

  let active = $state<SettingsPage>('security')
  let busy = $state(false)
  let query = $state('')
  let activeResult = $state(0)
  let content = $state<HTMLElement>()

  const results = $derived(searchSettings(query))

  $effect.pre(() => {
    if (open) return
    active = 'security'
    query = ''
  })

  const search = (value: string) => {
    query = value
    activeResult = 0
  }

  const openSetting = async ({ page, title }: SettingsResult) => {
    if (busy) return
    active = page
    await tick()
    if (content) revealSetting(content, title)
  }

  const onSearchKeydown = (event: KeyboardEvent) => {
    if (event.isComposing || !results.length) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      activeResult = (activeResult + step + results.length) % results.length
    } else if (event.key === 'Enter') {
      event.preventDefault()
      void openSetting(results[activeResult])
    }
  }
</script>

<Modal
  {open}
  title={t('settings.title')}
  size="2xl"
  dismissible={!busy}
  flush
  {onClose}
>
  <div
    class="grid h-[min(52rem,calc(100vh-7rem))] grid-cols-[14rem_minmax(0,1fr)]"
  >
    <div
      class="flex min-h-0 flex-col border-r border-line-subtle bg-fill-subtle"
    >
      <SearchField
        bind:value={() => query, search}
        class="shrink-0 p-3"
        placeholder={t('settings.search')}
        onkeydown={onSearchKeydown}
      />
      <nav
        aria-label={t('settings.title')}
        class="min-h-0 flex-1 overflow-y-auto px-3 pb-3"
      >
        {#if query.trim()}
          <SettingsSearchResults
            {results}
            activeIndex={activeResult}
            disabled={busy}
            onSelect={openSetting}
          />
        {:else}
          <div class="space-y-5">
            {#each groups as group (group.id)}
              <div role="group" aria-labelledby="settings-nav-{group.id}">
                <p
                  id="settings-nav-{group.id}"
                  class="px-2.5 pt-1 pb-1.5 text-xs font-medium text-muted-foreground"
                >
                  {t(`settings.groups.${group.id}`)}
                </p>
                <div class="space-y-0.5">
                  {#each group.pages as page (page.id)}
                    <button
                      type="button"
                      class="flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm transition outline-none focus-visible:ring-2 focus-visible:ring-primary/40 {active ===
                      page.id
                        ? 'bg-primary/10 text-primary'
                        : 'text-fg-muted hover:bg-fill hover:text-white'}"
                      aria-current={active === page.id ? 'page' : undefined}
                      disabled={busy}
                      onclick={() => (active = page.id)}
                    >
                      <page.icon class="h-4 w-4 shrink-0" />
                      <span class="truncate">
                        {t(`settings.${page.id}.title`)}
                      </span>
                    </button>
                  {/each}
                </div>
              </div>
            {/each}
          </div>
        {/if}
      </nav>
    </div>

    {#key active}
      <section
        bind:this={content}
        class="@container overflow-y-auto scroll-smooth motion-reduce:scroll-auto px-8 py-6 [scrollbar-gutter:stable]"
      >
        <h3 class="text-lg font-semibold text-white">
          {t(`settings.${active}.title`)}
        </h3>
        <p class="mt-0.5 mb-5 text-sm text-muted-foreground">
          {t(`settings.${active}.subtitle`)}
        </p>

        {#if active === 'security'}
          <SecuritySection onBusy={(value) => (busy = value)} {onClose} />
        {:else if active === 'preferences'}
          <PreferencesSection />
        {:else}
          <TerminalSection
            page={active}
            onImported={() => (active = 'theme')}
          />
        {/if}
      </section>
    {/key}
  </div>
</Modal>
