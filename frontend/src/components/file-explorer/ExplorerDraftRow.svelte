<script lang="ts">
  import ExplorerNameInput from './ExplorerNameInput.svelte'
  import FileIcon from './FileIcon.svelte'
  import { hideBelowClass } from './columns'
  import type { ExplorerColumn } from './types'

  interface Props {
    name: string
    isContainer: boolean
    invalid: boolean
    label: string
    columns: ExplorerColumn[]
    field?: HTMLInputElement | null
    onSubmit: () => void
    onCancel: () => void
    onBlur: () => void
  }

  let {
    name = $bindable(),
    isContainer,
    invalid,
    label,
    columns,
    field = $bindable(null),
    onSubmit,
    onCancel,
    onBlur,
  }: Props = $props()
</script>

<tr class="border-b border-border/60 bg-primary/10 select-none">
  <td class="max-w-0 min-w-0 px-3 py-1.5">
    <div class="flex w-full min-w-0 items-center gap-2">
      <FileIcon {name} {isContainer} />
      <ExplorerNameInput
        bind:value={name}
        bind:ref={field}
        {label}
        {invalid}
        {onSubmit}
        {onCancel}
        {onBlur}
      />
    </div>
  </td>
  {#each columns as column (column.id)}
    <td class="px-3 py-1.5 {column.cellClass ?? ''} {hideBelowClass(column)}"
    ></td>
  {/each}
</tr>
