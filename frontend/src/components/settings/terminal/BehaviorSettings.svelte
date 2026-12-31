<script lang="ts">
  import SelectRow from '@/components/settings/SelectRow.svelte'
  import SettingsGroup from '@/components/settings/SettingsGroup.svelte'
  import ToggleRow from '@/components/settings/ToggleRow.svelte'
  import { getLanguage, t } from '@/lib/i18n.svelte'
  import { isMac } from '@/lib/platform'
  import { terminalSettings, withCurrent } from '@/lib/terminalSettings.svelte'

  const scrollbackOptions = $derived(
    withCurrent(
      [1000, 5000, 10_000, 50_000, 100_000],
      terminalSettings.value.scrollback,
    ).map((lines) => ({
      value: String(lines),
      label: `${lines.toLocaleString(getLanguage())} ${t('settings.terminal.scrollbackLines')}`,
    })),
  )
</script>

<SettingsGroup title={t('settings.terminal.history')}>
  <SelectRow
    title={t('settings.terminal.scrollback')}
    description={t('settings.terminal.scrollbackDescription')}
    value={String(terminalSettings.value.scrollback)}
    options={scrollbackOptions}
    onChange={(value) => terminalSettings.update({ scrollback: Number(value) })}
  />
</SettingsGroup>

<SettingsGroup title={t('settings.terminal.clipboard')}>
  <ToggleRow
    title={t('settings.terminal.confirmMultiPaste')}
    description={t('settings.terminal.confirmMultiPasteDescription')}
    checked={terminalSettings.value.confirmMultiPaste}
    onChange={(confirmMultiPaste) =>
      terminalSettings.update({ confirmMultiPaste })}
  />
  <ToggleRow
    title={t('settings.terminal.copyOnSelect')}
    description={t('settings.terminal.copyOnSelectDescription')}
    checked={terminalSettings.value.copyOnSelect}
    onChange={(copyOnSelect) => terminalSettings.update({ copyOnSelect })}
  />
  <ToggleRow
    title={t('settings.terminal.rightClickPaste')}
    description={t('settings.terminal.rightClickPasteDescription')}
    checked={terminalSettings.value.rightClickPaste}
    onChange={(rightClickPaste) => terminalSettings.update({ rightClickPaste })}
  />
</SettingsGroup>

{#if isMac}
  <SettingsGroup title={t('settings.terminal.keyboard')}>
    <ToggleRow
      title={t('settings.terminal.optionAsMeta')}
      description={t('settings.terminal.optionAsMetaDescription')}
      checked={terminalSettings.value.optionAsMeta}
      onChange={(optionAsMeta) => terminalSettings.update({ optionAsMeta })}
    />
  </SettingsGroup>
{/if}
