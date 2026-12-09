<script lang="ts">
  import { tooltip } from '@/components/ui/tooltip'
  import ExplorerNameInput from './ExplorerNameInput.svelte'
  import FileIcon from './FileIcon.svelte'
  import { hideBelowClass } from './columns'
  import { hasSelectionModifier } from './selection.svelte'
  import type { ExplorerColumn, ExplorerNode } from './types'

  type RowDragHandler = (event: DragEvent) => void

  interface Props {
    node: ExplorerNode
    columns: ExplorerColumn[]
    isContainer: boolean
    selected: boolean
    dropTarget: boolean
    draggable: boolean
    renaming: boolean
    renameValue: string
    renameLabel: string
    onSelect: (event: MouseEvent) => void
    onActivate: () => void
    onContextMenu: (event: MouseEvent) => void
    onRenameSubmit: () => void
    onRenameCancel: () => void
    onDragStart: RowDragHandler
    onDragEnd: () => void
    onDragOver: RowDragHandler
    onDragLeave: RowDragHandler
    onDrop: RowDragHandler
  }

  let {
    node,
    columns,
    isContainer,
    selected,
    dropTarget,
    draggable,
    renaming,
    renameValue = $bindable(),
    renameLabel,
    onSelect,
    onActivate,
    onContextMenu,
    onRenameSubmit,
    onRenameCancel,
    onDragStart,
    onDragEnd,
    onDragOver,
    onDragLeave,
    onDrop,
  }: Props = $props()

  const nameTooltip = (content: string) =>
    tooltip({ content, placement: 'top-start', overflowOnly: true })
</script>

<tr
  class={[
    'border-b border-border/60 select-none',
    draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-default',
    dropTarget
      ? 'bg-primary/15 outline-2 -outline-offset-2 outline-primary/55'
      : selected
        ? 'bg-primary/10'
        : 'hover:bg-fill-subtle',
  ]}
  aria-selected={selected}
  data-explorer-node={node.path}
  draggable={draggable && !renaming}
  onclick={onSelect}
  ondblclick={onActivate}
  ondragstart={onDragStart}
  ondragend={onDragEnd}
  ondragover={onDragOver}
  ondragleave={onDragLeave}
  ondrop={onDrop}
  oncontextmenu={onContextMenu}
>
  <td class="max-w-0 min-w-0 px-3 py-1.5">
    {#if renaming}
      <div class="flex w-full min-w-0 items-center gap-2">
        <FileIcon name={node.name} {isContainer} />
        <ExplorerNameInput
          bind:value={renameValue}
          data-rename-field
          label={renameLabel}
          onSubmit={onRenameSubmit}
          onCancel={onRenameCancel}
          onBlur={onRenameSubmit}
        />
      </div>
    {:else if isContainer}
      <button
        type="button"
        class="flex w-full min-w-0 cursor-pointer items-center gap-2 text-left text-white hover:text-primary hover:underline"
        onclick={(event) => {
          if (!hasSelectionModifier(event)) onActivate()
        }}
      >
        <FileIcon name={node.name} isContainer />
        <span class="min-w-0 truncate" {@attach nameTooltip(node.name)}>
          {node.name}
        </span>
      </button>
    {:else}
      <div
        class="flex w-full min-w-0 cursor-default items-center gap-2 text-left text-white"
      >
        <FileIcon name={node.name} />
        <span class="min-w-0 truncate" {@attach nameTooltip(node.name)}>
          {node.name}
        </span>
      </div>
    {/if}
  </td>
  {#each columns as column (column.id)}
    <td
      class="truncate px-3 py-1.5 text-xs text-muted-foreground {column.cellClass ??
        ''} {hideBelowClass(column)}"
      {@attach nameTooltip(column.render(node))}
    >
      {column.render(node)}
    </td>
  {/each}
</tr>
