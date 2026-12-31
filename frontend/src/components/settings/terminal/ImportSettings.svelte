<script lang="ts">
  import { onMount } from 'svelte'
  import { FileInput } from '@lucide/svelte'
  import { Dialogs } from '@wailsio/runtime'
  import {
    Service as Settings,
    TerminalApp,
    type TerminalConfigFile,
    type TerminalImport,
  } from '@bindings/settings'
  import SettingsGroup from '@/components/settings/SettingsGroup.svelte'
  import SettingsRow from '@/components/settings/SettingsRow.svelte'
  import Alert from '@/components/ui/Alert.svelte'
  import Button from '@/components/ui/Button.svelte'
  import { describeError } from '@/lib/errors'
  import { isFontAvailable } from '@/lib/fonts'
  import { getLanguage, t } from '@/lib/i18n.svelte'
  import { logger } from '@/lib/logger'
  import { CURSOR_LABELS } from '@/lib/terminalSettings.svelte'

  interface Props {
    imported: TerminalImport | null
    onRead: (imported: TerminalImport | null) => void
    onApply: () => void
  }

  let { imported, onRead, onApply }: Props = $props()

  const APP_NAMES: Record<TerminalApp, string> = {
    [TerminalApp.$zero]: '',
    [TerminalApp.Kitty]: 'kitty',
    [TerminalApp.Ghostty]: 'Ghostty',
  }

  let found = $state.raw<TerminalConfigFile[]>([])
  let searched = $state(false)
  let errorMessage = $state('')

  onMount(async () => {
    try {
      found = (await Settings.FindTerminalConfigs()) ?? []
    } catch (error) {
      logger.error('Failed to look for terminal configs', error)
    } finally {
      searched = true
    }
  })

  const read = async (path: string) => {
    errorMessage = ''
    try {
      onRead(await Settings.ReadTerminalConfig(path))
    } catch (error) {
      errorMessage = describeError(error)
    }
  }

  const chooseFile = async () => {
    errorMessage = ''
    try {
      const path = await Dialogs.OpenFile({
        CanChooseFiles: true,
        ShowHiddenFiles: true,
        AllowsMultipleSelection: false,
        Title: t('settings.terminal.importChoose'),
      })
      if (path) await read(path)
    } catch (error) {
      errorMessage = describeError(error)
    }
  }

  const toggle = (value: boolean | null) =>
    value === null ? null : t(value ? 'settings.terminal.on' : 'common.off')

  const changes = $derived(
    imported
      ? [
          { key: 'theme', value: imported.theme?.name },
          { key: 'font', value: imported.fontFamily },
          {
            key: 'fontSize',
            value: imported.fontSize && `${imported.fontSize} px`,
          },
          { key: 'lineHeight', value: imported.lineHeight },
          {
            key: 'contrast',
            value:
              imported.minimumContrast && `${imported.minimumContrast} : 1`,
          },
          {
            key: 'cursorStyle',
            value:
              imported.cursorStyle && t(CURSOR_LABELS[imported.cursorStyle]),
          },
          { key: 'cursorBlink', value: toggle(imported.cursorBlink) },
          {
            key: 'scrollback',
            value: imported.scrollback?.toLocaleString(getLanguage()),
          },
          { key: 'copyOnSelect', value: toggle(imported.copyOnSelect) },
          { key: 'optionAsMeta', value: toggle(imported.optionAsMeta) },
        ].filter(({ value }) => value !== null && value !== undefined)
      : [],
  )
</script>

{#if imported}
  <SettingsGroup title={t('settings.terminal.importReview')}>
    <dl class="px-4">
      {#each changes as { key, value } (key)}
        <div
          class="flex justify-between gap-4 border-b border-line-subtle py-2.5 text-sm last:border-b-0"
        >
          <dt class="text-muted-foreground">{t(`settings.terminal.${key}`)}</dt>
          <dd class="min-w-0 truncate text-white">{value}</dd>
        </div>
      {/each}
    </dl>
  </SettingsGroup>

  {#if imported.fontFamily && !isFontAvailable(imported.fontFamily)}
    <div class="mt-3">
      <Alert variant="warning" message={t('settings.terminal.fontMissing')} />
    </div>
  {/if}

  {#if imported.skipped?.length}
    <p class="mt-3 text-sm text-muted-foreground">
      {t('settings.terminal.importSkipped')}:
      <span class="font-mono text-xs break-words">
        {imported.skipped.join(', ')}
      </span>
    </p>
  {/if}

  <div class="mt-4 flex justify-end gap-2">
    <Button variant="ghost" size="sm" onclick={() => onRead(null)}>
      {t('common.cancel')}
    </Button>
    <Button size="sm" onclick={onApply}>
      {t('settings.terminal.importApply')}
    </Button>
  </div>
{:else}
  {#if found.length}
    <SettingsGroup title={t('settings.terminal.importFound')}>
      {#each found as file (file.path)}
        <SettingsRow title={APP_NAMES[file.app]} description={file.path}>
          <Button
            variant="secondary"
            size="sm"
            aria-label={`${t('settings.terminal.importRead')}: ${file.path}`}
            onclick={() => read(file.path)}
          >
            {t('settings.terminal.importRead')}
          </Button>
        </SettingsRow>
      {/each}
    </SettingsGroup>
  {/if}

  <SettingsGroup title={t('settings.terminal.importOther')}>
    <SettingsRow
      title={t('settings.terminal.importFile')}
      description={searched && !found.length
        ? t('settings.terminal.importNone')
        : t('settings.terminal.importFileDescription')}
    >
      <Button variant="secondary" size="sm" onclick={chooseFile}>
        <FileInput class="h-3.5 w-3.5" />
        {t('settings.terminal.importChoose')}
      </Button>
    </SettingsRow>
  </SettingsGroup>

  {#if errorMessage}
    <div class="mt-4"><Alert message={errorMessage} /></div>
  {/if}
{/if}
