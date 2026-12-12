<script lang="ts">
  import { Check, ChevronRight, Copy } from '@lucide/svelte'
  import IconButton from '@/components/ui/IconButton.svelte'
  import { copyText } from '@/lib/clipboard'
  import type { ExplorerBreadcrumb, ExplorerLabels } from './types'

  type CrumbDragHandler = (event: DragEvent, crumb: ExplorerBreadcrumb) => void

  interface Props {
    crumbs: ExplorerBreadcrumb[]
    currentPath: string
    dropTargetPath: string | null
    copyValue: string
    showCopyAction: boolean
    labels: ExplorerLabels
    onNavigate: (path: string) => void
    onCrumbDragOver: CrumbDragHandler
    onCrumbDragLeave: CrumbDragHandler
    onCrumbDrop: CrumbDragHandler
  }

  let {
    crumbs,
    currentPath,
    dropTargetPath,
    copyValue,
    showCopyAction,
    labels,
    onNavigate,
    onCrumbDragOver,
    onCrumbDragLeave,
    onCrumbDrop,
  }: Props = $props()

  const COPIED_FOR = 1400

  let copied = $state(false)
  let copiedTimer: ReturnType<typeof setTimeout> | undefined

  const copyPath = async () => {
    clearTimeout(copiedTimer)
    try {
      copied = await copyText(copyValue)
    } catch {
      copied = false
    }
    if (copied) copiedTimer = setTimeout(() => (copied = false), COPIED_FOR)
  }

  $effect(() => () => clearTimeout(copiedTimer))
</script>

<div
  class="relative z-10 flex shrink-0 items-center gap-1 border-b border-border px-2 py-1 text-xs text-muted-foreground"
>
  <div class="min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]">
    <div class="flex items-center gap-0.5 whitespace-nowrap">
      {#each crumbs as crumb, index (crumb.path)}
        {#if index > 0}
          <ChevronRight class="h-3 w-3 shrink-0 text-muted-foreground/60" />
        {/if}
        <button
          type="button"
          class={[
            'inline-flex h-6 shrink-0 items-center rounded px-1.5 transition-colors',
            dropTargetPath === crumb.path
              ? 'bg-primary/15 text-white outline-2 -outline-offset-2 outline-primary/55'
              : 'hover:bg-fill-hover hover:text-white',
            crumb.path === currentPath ? 'text-white' : 'text-muted-foreground',
          ]}
          onclick={() => onNavigate(crumb.path)}
          ondragover={(event) => onCrumbDragOver(event, crumb)}
          ondragleave={(event) => onCrumbDragLeave(event, crumb)}
          ondrop={(event) => onCrumbDrop(event, crumb)}
        >
          {crumb.name}
        </button>
      {/each}
    </div>
  </div>

  {#if showCopyAction}
    <IconButton
      icon={copied ? Check : Copy}
      size="xs"
      tooltipPlacement="bottom-end"
      label={copied ? labels.copied : labels.copyCurrentPath}
      iconClass={copied ? 'text-primary' : ''}
      onclick={copyPath}
    />
  {/if}
</div>
