<script lang="ts">
  import { t } from '@/lib/i18n.svelte'
  import { revealInScroller } from '@/lib/scroll'
  import type { SettingsResult } from './settingsSearch'

  interface Props {
    results: SettingsResult[]
    activeIndex: number
    disabled: boolean
    onSelect: (result: SettingsResult) => void
  }

  let { results, activeIndex, disabled, onSelect }: Props = $props()
</script>

{#each results as result, index (`${result.page}:${result.title}`)}
  {const active = $derived(index === activeIndex)}
  {#if results[index - 1]?.page !== result.page}
    <p
      class="px-2.5 pt-4 pb-1.5 text-xs font-medium text-muted-foreground first:pt-1"
    >
      {t(`settings.${result.page}.title`)}
    </p>
  {/if}
  <button
    type="button"
    class={[
      'block w-full rounded-md px-2.5 py-1.5 text-left transition outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
      active ? 'bg-primary/10 text-primary' : 'text-white hover:bg-fill',
    ]}
    {disabled}
    onclick={() => onSelect(result)}
    {@attach active && ((node) => revealInScroller(node))}
  >
    <span class="block text-sm break-words">{result.title}</span>
    <span class="block truncate text-xs text-muted-foreground">
      {result.group}
    </span>
  </button>
{:else}
  <p role="status" class="px-2.5 py-1 text-sm text-muted-foreground">
    {t('settings.noMatches')}
  </p>
{/each}
