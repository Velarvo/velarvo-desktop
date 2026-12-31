<script lang="ts">
  import SelectRow from '@/components/settings/SelectRow.svelte'
  import SettingsGroup from '@/components/settings/SettingsGroup.svelte'
  import { t } from '@/lib/i18n.svelte'
  import { moveRadioSelection } from '@/lib/radioGroup'
  import { terminalSettings, withCurrent } from '@/lib/terminalSettings.svelte'
  import { BUILTIN_THEMES, isLightTheme } from '@/lib/terminalThemes'
  import ThemeCard from './ThemeCard.svelte'

  const groups = $derived(
    [
      {
        id: 'themesImported',
        themes: terminalSettings.value.customThemes ?? [],
      },
      {
        id: 'themesDark',
        themes: BUILTIN_THEMES.filter((theme) => !isLightTheme(theme)),
      },
      { id: 'themesLight', themes: BUILTIN_THEMES.filter(isLightTheme) },
    ].filter((group) => group.themes.length > 0),
  )

  const CONTRAST_LABELS: Record<number, string> = {
    1: 'settings.terminal.contrastOff',
    3: 'settings.terminal.contrastLow',
    4.5: 'settings.terminal.contrastMedium',
    7: 'settings.terminal.contrastHigh',
  }

  const contrastOptions = $derived(
    withCurrent([1, 3, 4.5, 7], terminalSettings.value.minimumContrast).map(
      (value) => ({
        value: String(value),
        label: CONTRAST_LABELS[value]
          ? t(CONTRAST_LABELS[value])
          : `${value} : 1`,
      }),
    ),
  )
</script>

<div
  role="radiogroup"
  aria-label={t('settings.terminal.theme')}
  tabindex="-1"
  class="mb-6 outline-none"
  onkeydown={moveRadioSelection}
>
  {#each groups as group (group.id)}
    <SettingsGroup title={t(`settings.terminal.${group.id}`)} plain>
      <div class="grid grid-cols-2 gap-3 @xl:grid-cols-3 @3xl:grid-cols-4">
        {#each group.themes as theme (theme.id)}
          <ThemeCard
            {theme}
            active={terminalSettings.theme.id === theme.id}
            onSelect={() => terminalSettings.update({ themeId: theme.id })}
            onRemove={group.id === 'themesImported'
              ? () => terminalSettings.removeTheme(theme.id)
              : undefined}
          />
        {/each}
      </div>
    </SettingsGroup>
  {/each}
</div>

<SettingsGroup title={t('settings.terminal.readability')}>
  <SelectRow
    title={t('settings.terminal.contrast')}
    description={t('settings.terminal.contrastDescription')}
    value={String(terminalSettings.value.minimumContrast)}
    options={contrastOptions}
    onChange={(value) =>
      terminalSettings.update({ minimumContrast: Number(value) })}
  />
</SettingsGroup>
