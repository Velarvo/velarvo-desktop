<script lang="ts">
  import EditorPaneNode from './EditorPaneNode.svelte'
  import EditorGroup from './EditorGroup.svelte'
  import {
    editor,
    effectiveGroupMin,
    minNodeSize,
    resizeSplit,
    type LayoutNode,
  } from '@/lib/editorLayout.svelte'

  import { onDestroy } from 'svelte'

  interface Props {
    node: LayoutNode
    canClose?: boolean
  }

  let { node, canClose = true }: Props = $props()

  let containerEl = $state<HTMLDivElement | null>(null)
  let childEls = $state<HTMLDivElement[]>([])

  let groupMin = $derived(
    node.type === 'split'
      ? effectiveGroupMin(
          editor.layout.root,
          node.orientation,
          node.orientation === 'row'
            ? editor.viewport.width
            : editor.viewport.height,
        )
      : 0,
  )

  let childMins = $derived(
    node.type === 'split'
      ? node.children.map((child) =>
          minNodeSize(child, node.orientation, groupMin),
        )
      : [],
  )

  type DragState = {
    index: number
    startPos: number
    extent: number
    startSizes: number[]
    sizes: number[]
  }

  const measure = (el: HTMLElement | undefined) => {
    if (!el || node.type !== 'split') return 0
    const rect = el.getBoundingClientRect()
    return node.orientation === 'row' ? rect.width : rect.height
  }
  let drag: DragState | null = null

  const stopResizing = () => {
    document.body.classList.remove('velarvo-resizing')
    document.body.style.cursor = ''
  }

  const onHandlePointerDown = (event: PointerEvent, index: number) => {
    if (node.type !== 'split' || !containerEl) return
    event.preventDefault()
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)

    // minimum sizes can differ from the stored fractions, so start from
    // what is on screen to keep the drag from jumping
    const pixels = node.children.map((_, i) => measure(childEls[i]))
    const extent = pixels.reduce((sum, value) => sum + value, 0)
    if (extent === 0) return
    const startSizes = pixels.map((value) => value / extent)

    drag = {
      index,
      startPos: node.orientation === 'row' ? event.clientX : event.clientY,
      extent,
      startSizes,
      sizes: [...startSizes],
    }
    startSizes.forEach((size, i) => {
      const el = childEls[i]
      if (el) el.style.flexGrow = String(size)
    })

    document.body.classList.add('velarvo-resizing')
    document.body.style.cursor =
      node.orientation === 'row' ? 'col-resize' : 'row-resize'
  }

  const onHandlePointerMove = (event: PointerEvent) => {
    if (!drag || node.type !== 'split' || drag.extent === 0) return

    const current = node.orientation === 'row' ? event.clientX : event.clientY
    const deltaFraction = (current - drag.startPos) / drag.extent

    const { index, startSizes } = drag
    const pairTotal = startSizes[index] + startSizes[index + 1]

    const minFirst = childMins[index] / drag.extent
    const maxFirst = pairTotal - childMins[index + 1] / drag.extent
    if (minFirst > maxFirst) return

    const first = Math.max(
      minFirst,
      Math.min(startSizes[index] + deltaFraction, maxFirst),
    )
    const second = pairTotal - first

    drag.sizes[index] = first
    drag.sizes[index + 1] = second

    const a = childEls[index]
    const b = childEls[index + 1]
    if (a) a.style.flexGrow = String(first)
    if (b) b.style.flexGrow = String(second)
  }

  const onHandlePointerUp = (event: PointerEvent) => {
    if (!drag) return
    ;(event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId)
    resizeSplit(node.id, drag.sizes)
    drag = null
    stopResizing()
  }

  onDestroy(stopResizing)
</script>

{#if node.type === 'group'}
  <EditorGroup group={node} {canClose} />
{:else}
  <div
    bind:this={containerEl}
    class="flex min-h-0 min-w-0 flex-1 {node.orientation === 'row'
      ? 'flex-row'
      : 'flex-col'}"
  >
    {#each node.children as child, index (child.id)}
      <div
        bind:this={childEls[index]}
        class="flex min-h-0 min-w-0"
        style={`flex: ${node.sizes[index]} 1 0%; ${
          node.orientation === 'row' ? 'min-width' : 'min-height'
        }: ${childMins[index]}px;`}
      >
        <EditorPaneNode node={child} canClose={true} />
      </div>

      {#if index < node.children.length - 1}
        <div
          role="separator"
          aria-orientation={node.orientation === 'row'
            ? 'vertical'
            : 'horizontal'}
          tabindex="-1"
          class="group/handle relative z-10 shrink-0 bg-border transition-colors hover:bg-primary/60 {node.orientation ===
          'row'
            ? 'w-px cursor-col-resize'
            : 'h-px cursor-row-resize'}"
          onpointerdown={(event) => onHandlePointerDown(event, index)}
          onpointermove={onHandlePointerMove}
          onpointerup={onHandlePointerUp}
        >
          <span
            class="absolute {node.orientation === 'row'
              ? '-inset-x-1.5 inset-y-0'
              : '-inset-y-1.5 inset-x-0'}"
          ></span>
        </div>
      {/if}
    {/each}
  </div>
{/if}
