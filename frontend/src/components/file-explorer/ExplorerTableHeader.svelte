<script lang="ts">
  import { ArrowDown, ArrowUp } from '@lucide/svelte'
  import { hideBelowClass } from './columns'
  import type { ExplorerColumn, SortOrder } from './types'

  interface Props {
    columns: ExplorerColumn[]
    nameLabel: string
    sortBy: string
    sortOrder: SortOrder
    onSort: (column: string) => void
  }

  let { columns, nameLabel, sortBy, sortOrder, onSort }: Props = $props()
</script>

{#snippet sortButton(id: string, label: string)}
  <button
    type="button"
    class={[
      'inline-flex h-7 w-full items-center gap-1.5 rounded px-1 text-left text-xs transition-colors',
      sortBy === id ? 'text-white' : 'text-muted-foreground hover:text-white',
    ]}
    onclick={() => onSort(id)}
  >
    <span class="truncate">{label}</span>
    {#if sortBy === id}
      {#if sortOrder === 'asc'}
        <ArrowUp class="h-3 w-3 shrink-0 text-primary" />
      {:else}
        <ArrowDown class="h-3 w-3 shrink-0 text-primary" />
      {/if}
    {/if}
  </button>
{/snippet}

<thead class="sticky top-0 border-b border-border bg-surface-table-header">
  <tr class="text-left text-muted-foreground">
    <th class="px-3 py-0 font-medium">
      {@render sortButton('name', nameLabel)}
    </th>
    {#each columns as column (column.id)}
      <th
        class="px-3 py-0 font-medium {column.widthClass ?? ''} {hideBelowClass(
          column,
        )}"
      >
        {#if column.sortable === false}
          <span
            class="inline-flex h-7 w-full items-center rounded px-1 text-left text-xs"
          >
            {column.label}
          </span>
        {:else}
          {@render sortButton(column.id, column.label)}
        {/if}
      </th>
    {/each}
  </tr>
</thead>
