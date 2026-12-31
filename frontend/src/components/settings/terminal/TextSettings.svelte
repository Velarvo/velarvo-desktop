<script lang="ts">
  import { CursorStyle } from '@bindings/settings'
  import SelectRow from '@/components/settings/SelectRow.svelte'
  import SettingsGroup from '@/components/settings/SettingsGroup.svelte'
  import SettingsRow from '@/components/settings/SettingsRow.svelte'
  import ToggleRow from '@/components/settings/ToggleRow.svelte'
  import Alert from '@/components/ui/Alert.svelte'
  import Input from '@/components/ui/Input.svelte'
  import SegmentedControl from '@/components/ui/SegmentedControl.svelte'
  import Select from '@/components/ui/Select.svelte'
  import Stepper from '@/components/ui/Stepper.svelte'
  import {
    availableMonoFonts,
    isFontAvailable,
    MONO_FONT_WEIGHTS,
  } from '@/lib/fonts'
  import { t } from '@/lib/i18n.svelte'
  import {
    CURSOR_LABELS,
    terminalSettings,
  } from '@/lib/terminalSettings.svelte'

  const CUSTOM = 'custom'
  const fonts = availableMonoFonts()

  const settings = $derived(terminalSettings.value)

  let custom = $state(!fonts.includes(terminalSettings.value.fontFamily))
  let customName = $state(terminalSettings.value.fontFamily)

  const fontOptions = $derived([
    ...fonts.map((font) => ({ value: font, label: font })),
    { value: CUSTOM, label: t('settings.terminal.fontCustom') },
  ])

  const weightOptions = $derived(
    MONO_FONT_WEIGHTS.map((weight) => ({
      value: String(weight),
      label: `${t(`settings.terminal.weight${weight}`)} (${weight})`,
    })),
  )

  const cursorOptions = $derived(
    [
      CursorStyle.CursorBlock,
      CursorStyle.CursorBar,
      CursorStyle.CursorUnderline,
    ].map((value) => ({ value, label: t(CURSOR_LABELS[value]) })),
  )

  const chooseFont = (value: string) => {
    custom = value === CUSTOM
    if (custom) customName = settings.fontFamily
    else terminalSettings.update({ fontFamily: value })
  }

  const saveCustomFont = () => {
    // chars the be refuses in a font name
    const fontFamily = customName.replace(/["'\\,;{}]/g, '').trim()
    if (fontFamily) terminalSettings.update({ fontFamily })
  }
</script>

<SettingsGroup title={t('settings.terminal.font')}>
  <SettingsRow
    title={t('settings.terminal.fontFamily')}
    description={t('settings.terminal.fontDescription')}
  >
    <div class="w-60 space-y-2">
      <Select
        label={t('settings.terminal.fontFamily')}
        value={custom ? CUSTOM : settings.fontFamily}
        options={fontOptions}
        onChange={chooseFont}
      />
      {#if custom}
        <Input
          bind:value={customName}
          maxlength={100}
          aria-label={t('settings.terminal.fontName')}
          placeholder={t('settings.terminal.fontName')}
          oninput={saveCustomFont}
        />
      {/if}
    </div>
  </SettingsRow>

  {#if !isFontAvailable(settings.fontFamily)}
    <div class="border-b border-line-subtle p-4">
      <Alert variant="warning" message={t('settings.terminal.fontMissing')} />
    </div>
  {/if}

  <SettingsRow title={t('settings.terminal.fontSize')}>
    <Stepper
      label={t('settings.terminal.fontSize')}
      value={settings.fontSize}
      min={8}
      max={32}
      unit="px"
      onChange={(fontSize) => terminalSettings.update({ fontSize })}
    />
  </SettingsRow>

  <SelectRow
    title={t('settings.terminal.fontWeight')}
    description={t('settings.terminal.fontWeightDescription')}
    value={String(settings.fontWeight)}
    options={weightOptions}
    onChange={(value) => terminalSettings.update({ fontWeight: Number(value) })}
  />

  <SelectRow
    title={t('settings.terminal.fontWeightBold')}
    description={t('settings.terminal.fontWeightBoldDescription')}
    value={String(settings.fontWeightBold)}
    options={weightOptions}
    onChange={(value) =>
      terminalSettings.update({ fontWeightBold: Number(value) })}
  />

  <SettingsRow title={t('settings.terminal.lineHeight')}>
    <Stepper
      label={t('settings.terminal.lineHeight')}
      value={settings.lineHeight}
      min={1}
      max={2}
      step={0.1}
      onChange={(lineHeight) => terminalSettings.update({ lineHeight })}
    />
  </SettingsRow>

  <SettingsRow title={t('settings.terminal.letterSpacing')}>
    <Stepper
      label={t('settings.terminal.letterSpacing')}
      value={settings.letterSpacing}
      min={0}
      max={5}
      unit="px"
      onChange={(letterSpacing) => terminalSettings.update({ letterSpacing })}
    />
  </SettingsRow>

  <ToggleRow
    title={t('settings.terminal.brightBold')}
    description={t('settings.terminal.brightBoldDescription')}
    checked={settings.brightBold}
    onChange={(brightBold) => terminalSettings.update({ brightBold })}
  />
</SettingsGroup>

<SettingsGroup title={t('settings.terminal.cursor')}>
  <SettingsRow title={t('settings.terminal.cursorStyle')}>
    <SegmentedControl
      label={t('settings.terminal.cursorStyle')}
      value={settings.cursorStyle}
      options={cursorOptions}
      onChange={(cursorStyle) => terminalSettings.update({ cursorStyle })}
    />
  </SettingsRow>

  <ToggleRow
    title={t('settings.terminal.cursorBlink')}
    checked={settings.cursorBlink}
    onChange={(cursorBlink) => terminalSettings.update({ cursorBlink })}
  />
</SettingsGroup>
