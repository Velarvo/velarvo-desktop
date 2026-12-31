<script lang="ts">
  import { Check, Trash2 } from '@lucide/svelte'
  import type { TerminalTheme } from '@bindings/settings'
  import IconButton from '@/components/ui/IconButton.svelte'
  import { t } from '@/lib/i18n.svelte'

  interface Props {
    theme: TerminalTheme
    active: boolean
    onSelect: () => void
    onRemove?: () => void
  }

  let { theme, active, onSelect, onRemove }: Props = $props()

  const [red, green, yellow, blue] = $derived(theme.ansi.slice(1, 5))
</script>

<div class="relative">
  <button
    type="button"
    role="radio"
    aria-checked={active}
    tabindex={active ? 0 : -1}
    aria-label={theme.name}
    class={[
      // keeps a focused card clear of the sticky preview
      '[@media(min-height:46rem)]:scroll-mt-64',
      'block w-full overflow-hidden rounded-lg border text-left transition outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
      active ? 'border-primary' : 'border-line-subtle hover:border-line-strong',
    ]}
    onclick={onSelect}
  >
    <span
      class="block px-3 py-2.5 font-mono text-[11px] leading-[1.6]"
      style:background-color={theme.background}
      style:color={theme.foreground}
      aria-hidden="true"
    >
      <span class="block truncate">
        <span style:color={blue}>~/app</span>
        <span style:color={yellow}>main</span>
        git diff
      </span>
      <span class="block truncate" style:color={red}>- port: 80</span>
      <span class="block truncate" style:color={green}>+ port: 443</span>
      <span class="mt-2 flex gap-1">
        {#each theme.ansi.slice(1, 7) as color, index (index)}
          <span class="h-1.5 flex-1 rounded-full" style:background-color={color}
          ></span>
        {/each}
      </span>
    </span>
    <span
      class="flex h-9 items-center gap-2 border-t border-line-subtle bg-fill px-3 text-[13px] {active
        ? 'text-white'
        : 'text-fg-muted'}"
    >
      <span class="min-w-0 flex-1 truncate">{theme.name}</span>
      {#if active}<Check class="h-4 w-4 shrink-0 text-primary" />{/if}
    </span>
  </button>
  {#if onRemove}
    <IconButton
      icon={Trash2}
      size="xs"
      danger
      variant="secondary"
      class="absolute top-2 right-2 bg-surface-raised"
      label={`${t('settings.terminal.removeTheme')}: ${theme.name}`}
      onclick={onRemove}
    />
  {/if}
</div>
