<script lang="ts">
  import { RotateCcw } from '@lucide/svelte'
  import type { TerminalImport } from '@bindings/settings'
  import Alert from '@/components/ui/Alert.svelte'
  import Button from '@/components/ui/Button.svelte'
  import ConfirmDialog from '@/components/ui/ConfirmDialog.svelte'
  import { t } from '@/lib/i18n.svelte'
  import { mergeImport, terminalSettings } from '@/lib/terminalSettings.svelte'
  import BehaviorSettings from './BehaviorSettings.svelte'
  import ImportSettings from './ImportSettings.svelte'
  import TerminalPreview from './TerminalPreview.svelte'
  import TextSettings from './TextSettings.svelte'
  import ThemePicker from './ThemePicker.svelte'

  interface Props {
    page: 'theme' | 'text' | 'behavior' | 'import'
    onImported: () => void
  }

  let { page, onImported }: Props = $props()

  let imported = $state.raw<TerminalImport | null>(null)
  let confirmingReset = $state(false)

  const previewed = $derived(
    imported
      ? mergeImport(terminalSettings.value, imported)
      : terminalSettings.value,
  )
  const showPreview = $derived(
    page === 'theme' || page === 'text' || imported !== null,
  )

  const applyImport = () => {
    terminalSettings.update(previewed)
    onImported()
  }

  const reset = () => {
    terminalSettings.reset()
    confirmingReset = false
  }
</script>

{#if showPreview}
  <div
    data-settings-preview
    class="z-10 -mx-1 -mt-3 bg-surface-raised px-1 pt-3 pb-5 [@media(min-height:46rem)]:sticky [@media(min-height:46rem)]:-top-6"
  >
    <TerminalPreview settings={previewed} />
  </div>
{/if}

{#if terminalSettings.error}
  <div class="mb-5"><Alert message={terminalSettings.error} /></div>
{/if}

{#if page === 'theme'}
  <ThemePicker />
{:else if page === 'text'}
  <TextSettings />
{:else if page === 'behavior'}
  <BehaviorSettings />
{:else}
  <ImportSettings
    {imported}
    onRead={(result) => (imported = result)}
    onApply={applyImport}
  />
{/if}

{#if page !== 'import'}
  <div class="mt-6 flex justify-end">
    <Button variant="ghost" size="sm" onclick={() => (confirmingReset = true)}>
      <RotateCcw class="h-3.5 w-3.5" />
      {t('settings.terminal.reset')}
    </Button>
  </div>
{/if}

<ConfirmDialog
  open={confirmingReset}
  title={t('settings.terminal.resetTitle')}
  message={t('settings.terminal.resetMessage')}
  confirmLabel={t('settings.terminal.reset')}
  onConfirm={reset}
  onClose={() => (confirmingReset = false)}
/>
