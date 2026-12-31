<script lang="ts">
  import type { Attachment } from 'svelte/attachments'
  import { Search, X } from '@lucide/svelte'
  import type { TooltipPlacement } from './tooltip'
  import FloatingDropdown from './FloatingDropdown.svelte'
  import IconButton from './IconButton.svelte'
  import Input, { type InputSize } from './Input.svelte'
  import { t } from '@/lib/i18n.svelte'

  interface Props {
    value?: string
    placeholder?: string
    label?: string
    size?: InputSize
    collapseBelow?: number
    dropdownWidth?: string
    tooltipPlacement?: TooltipPlacement
    class?: string
    onkeydown?: (event: KeyboardEvent) => void
  }

  let {
    value = $bindable(''),
    placeholder = '',
    label = placeholder,
    size = 'sm',
    collapseBelow = 160,
    dropdownWidth = '18rem',
    tooltipPlacement = 'bottom',
    class: className = '',
    onkeydown,
  }: Props = $props()

  let collapsed = $state(false)
  let open = $state(false)
  let button = $state<HTMLButtonElement | null>(null)
  let panel: HTMLElement | null = null

  let active = $derived(value.trim().length > 0)

  const measure: Attachment<HTMLElement> = (node) => {
    const observer = new ResizeObserver(([entry]) => {
      collapsed = entry.contentRect.width < collapseBelow
    })
    observer.observe(node)
    return () => observer.disconnect()
  }

  $effect(() => {
    if (!collapsed) open = false
  })

  const focusField: Attachment<HTMLElement> = (node) => {
    panel = node
    const input = node.querySelector('input')
    input?.focus()
    input?.select()
    return () => {
      panel = null
    }
  }

  const closeDropdown = () => {
    const hadFocus = panel?.contains(document.activeElement) ?? false
    open = false
    if (hadFocus) button?.focus()
  }

  const onInlineKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && value) {
      event.preventDefault()
      event.stopPropagation()
      value = ''
      return
    }
    onkeydown?.(event)
  }

  const onDropdownKeydown = (event: KeyboardEvent) => {
    onkeydown?.(event)
    if (event.key === 'Enter') {
      event.preventDefault()
      closeDropdown()
    }
  }
</script>

{#snippet field(onkeydown: (event: KeyboardEvent) => void)}
  <Input
    {size}
    bind:value
    type="text"
    enterkeyhint="search"
    aria-label={label}
    {placeholder}
    spellcheck="false"
    autocomplete="off"
    {onkeydown}
  >
    {#snippet leading()}
      <Search class="h-3.5 w-3.5" />
    {/snippet}
    {#snippet trailing()}
      {#if active}
        <IconButton
          icon={X}
          size="xs"
          label={t('common.clear', 'Clear')}
          tooltip={false}
          tabindex={-1}
          onclick={() => (value = '')}
        />
      {/if}
    {/snippet}
  </Input>
{/snippet}

<div
  {@attach measure}
  class={['flex min-w-0 items-center', collapsed && 'justify-end', className]}
>
  {#if collapsed}
    <span class="relative inline-flex">
      <IconButton
        bind:ref={button}
        icon={Search}
        size="sm"
        {label}
        {tooltipPlacement}
        pressed={open || active}
        aria-haspopup="dialog"
        aria-expanded={open}
        onclick={() => (open ? closeDropdown() : (open = true))}
      />
      {#if active && !open}
        <span
          class="pointer-events-none absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-primary ring-2 ring-surface-base"
          aria-hidden="true"
        ></span>
      {/if}
    </span>
  {:else}
    {@render field(onInlineKeydown)}
  {/if}
</div>

<FloatingDropdown
  {open}
  anchorElement={button}
  placement="bottom-end"
  offset={6}
  group="search-field"
  panelClass="rounded-lg border border-border bg-popover p-1.5 shadow-xl shadow-black/40"
  onClose={closeDropdown}
>
  <div {@attach focusField} style:width={dropdownWidth} class="max-w-full">
    {@render field(onDropdownKeydown)}
  </div>
</FloatingDropdown>
