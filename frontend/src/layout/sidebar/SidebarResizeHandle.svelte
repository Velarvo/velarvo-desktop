<script lang="ts">
  import { t } from '@/lib/i18n.svelte'
  import {
    SIDEBAR_COLLAPSE_AT,
    SIDEBAR_DEFAULT_WIDTH,
    SIDEBAR_DURATION,
    SIDEBAR_MIN_WIDTH,
    sidebarLayout,
  } from './sidebarLayout.svelte'

  interface Props {
    viewportWidth: number
    onresizestart?: () => void
  }

  let { viewportWidth, onresizestart }: Props = $props()

  const KEY_STEP = 16

  let originX = 0
  let frame = 0
  let pendingX = 0
  let snapTimer: ReturnType<typeof setTimeout> | undefined
  let maxWidth = $derived(sidebarLayout.maxWidth(viewportWidth))
  let currentWidth = $derived(
    sidebarLayout.collapsed ? 0 : sidebarLayout.clampedWidth(viewportWidth),
  )

  const setCollapsed = (next: boolean) => {
    if (sidebarLayout.collapsed === next) return
    sidebarLayout.collapsed = next
    sidebarLayout.snapping = true
    clearTimeout(snapTimer)
    snapTimer = setTimeout(() => {
      sidebarLayout.snapping = false
    }, SIDEBAR_DURATION)
  }

  const applyPointer = (x: number) => {
    const raw = x - originX
    if (raw < SIDEBAR_COLLAPSE_AT) {
      setCollapsed(true)
      return
    }
    sidebarLayout.width = sidebarLayout.clamp(raw, viewportWidth)
    setCollapsed(false)
  }

  const flush = () => {
    frame = 0
    applyPointer(pendingX)
  }

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return
    event.preventDefault()
    const handle = event.currentTarget as HTMLElement
    originX = handle.parentElement?.getBoundingClientRect().left ?? 0
    handle.setPointerCapture(event.pointerId)
    sidebarLayout.resizing = true
    document.documentElement.classList.add('is-resizing-x')
    onresizestart?.()
  }

  const onPointerMove = (event: PointerEvent) => {
    if (!sidebarLayout.resizing) return
    pendingX = event.clientX
    if (!frame) frame = requestAnimationFrame(flush)
  }

  const endResize = (event: PointerEvent) => {
    if (!sidebarLayout.resizing) return
    if (frame) {
      cancelAnimationFrame(frame)
      flush()
    }
    const handle = event.currentTarget as HTMLElement
    if (handle.hasPointerCapture(event.pointerId)) {
      handle.releasePointerCapture(event.pointerId)
    }
    sidebarLayout.resizing = false
    document.documentElement.classList.remove('is-resizing-x')
    sidebarLayout.save()
  }

  const resetWidth = () => {
    sidebarLayout.width = SIDEBAR_DEFAULT_WIDTH
    sidebarLayout.collapsed = false
    sidebarLayout.save()
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const base = sidebarLayout.clampedWidth(viewportWidth)
    let next: number
    switch (event.key) {
      case 'ArrowLeft':
        if (sidebarLayout.collapsed) return
        if (base <= SIDEBAR_MIN_WIDTH) {
          sidebarLayout.collapsed = true
          sidebarLayout.save()
          event.preventDefault()
          return
        }
        next = base - KEY_STEP
        break
      case 'ArrowRight':
        next = sidebarLayout.collapsed ? base : base + KEY_STEP
        break
      case 'Home':
        next = SIDEBAR_MIN_WIDTH
        break
      case 'End':
        next = maxWidth
        break
      default:
        return
    }
    event.preventDefault()
    sidebarLayout.collapsed = false
    sidebarLayout.width = sidebarLayout.clamp(next, viewportWidth)
    sidebarLayout.save()
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  role="separator"
  aria-orientation="vertical"
  aria-label={t('sidebar.resize')}
  aria-valuemin={0}
  aria-valuemax={maxWidth}
  aria-valuenow={currentWidth}
  tabindex="0"
  class="group absolute inset-y-0 -right-1 z-10 w-2 cursor-col-resize touch-none outline-none"
  onpointerdown={onPointerDown}
  onpointermove={onPointerMove}
  onpointerup={endResize}
  onpointercancel={endResize}
  onlostpointercapture={endResize}
  ondblclick={resetWidth}
  onkeydown={onKeyDown}
>
  <span
    class={[
      'pointer-events-none absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 rounded-full bg-primary transition-[opacity,box-shadow] duration-150 ease-out',
      sidebarLayout.resizing
        ? 'opacity-100 shadow-[0_0_10px_rgb(var(--color-primary-rgb)/0.45)]'
        : 'opacity-0 group-hover:opacity-70 group-hover:delay-200',
    ]}
  ></span>
</div>
