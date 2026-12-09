<script lang="ts">
  import type { Snippet } from 'svelte'
  import {
    ChevronLeft,
    ChevronRight,
    Eye,
    EyeOff,
    FolderUp,
    Home,
    RefreshCw,
  } from '@lucide/svelte'
  import IconButton from '@/components/ui/IconButton.svelte'
  import SearchField from '@/components/ui/SearchField.svelte'
  import type { IconComponent } from '@/types/icon'
  import type { ExplorerNavigation } from './navigation.svelte'
  import type { ExplorerLabels } from './types'

  interface Props {
    navigation: ExplorerNavigation
    labels: ExplorerLabels
    search: string
    showHidden: boolean
    showHiddenToggle: boolean
    start?: Snippet
    end?: Snippet
  }

  let {
    navigation,
    labels,
    search = $bindable(),
    showHidden = $bindable(),
    showHiddenToggle,
    start,
    end,
  }: Props = $props()
</script>

{#snippet toolButton(
  icon: IconComponent,
  label: string,
  onclick: () => void,
  disabled: boolean,
  extraClass = '',
)}
  <IconButton
    {icon}
    {label}
    size="sm"
    tooltipPlacement="bottom"
    class={extraClass}
    {disabled}
    {onclick}
  />
{/snippet}

{#snippet divider()}
  <span class="mx-1.5 h-4 w-px shrink-0 bg-border" aria-hidden="true"></span>
{/snippet}

<div
  class="flex h-11 shrink-0 items-center gap-0.5 border-b border-border bg-surface-base px-2"
  role="toolbar"
>
  {#if start}
    {@render start()}
    {@render divider()}
  {/if}

  {@render toolButton(
    ChevronLeft,
    labels.back,
    navigation.back,
    !navigation.canGoBack,
  )}
  {@render toolButton(
    ChevronRight,
    labels.forward,
    navigation.forward,
    !navigation.canGoForward,
    '@max-sm:hidden',
  )}
  {@render toolButton(
    FolderUp,
    labels.parent,
    navigation.up,
    !navigation.parentPath,
  )}
  {@render toolButton(
    Home,
    labels.home,
    navigation.home,
    !navigation.homePath,
    '@max-xs:hidden',
  )}
  <IconButton
    icon={RefreshCw}
    size="sm"
    tooltipPlacement="bottom"
    label={labels.refresh}
    iconClass={navigation.isRefreshing ? 'animate-spin' : ''}
    onclick={navigation.refresh}
  />

  <SearchField
    class="ml-1 flex-1"
    bind:value={search}
    placeholder={labels.searchPlaceholder}
    tooltipPlacement="bottom-end"
  />

  {#if showHiddenToggle}
    <IconButton
      icon={showHidden ? Eye : EyeOff}
      size="sm"
      tooltipPlacement="bottom-end"
      class="ml-0.5"
      pressed={showHidden}
      label={showHidden ? labels.hideHidden : labels.showHidden}
      onclick={() => (showHidden = !showHidden)}
    />
  {/if}

  {#if end}
    {@render divider()}
    {@render end()}
  {/if}
</div>
