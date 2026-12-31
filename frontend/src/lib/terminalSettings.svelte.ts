import type { ITerminalOptions } from '@xterm/xterm'
import {
  CursorStyle,
  Service as Settings,
  type Terminal as TerminalSettings,
  type TerminalImport,
  type TerminalTheme,
} from '@bindings/settings'
import { describeError } from '@/lib/errors'
import { BUNDLED_MONO_FONT } from '@/lib/fonts'
import { logger } from '@/lib/logger'
import { BUILTIN_THEMES, DEFAULT_THEME_ID } from '@/lib/terminalThemes'

// mirrors defaultTerminal in internal/settings/terminal.go
const DEFAULTS: TerminalSettings = {
  themeId: DEFAULT_THEME_ID,
  customThemes: [],
  fontFamily: BUNDLED_MONO_FONT,
  fontSize: 13,
  fontWeight: 400,
  fontWeightBold: 800,
  lineHeight: 1.2,
  letterSpacing: 1,
  brightBold: true,
  minimumContrast: 1,
  cursorStyle: CursorStyle.CursorBlock,
  cursorBlink: true,
  scrollback: 5000,
  copyOnSelect: false,
  rightClickPaste: false,
  confirmMultiPaste: true,
  optionAsMeta: false,
}

const SAVE_DELAY = 300

class TerminalSettingsStore {
  value = $state.raw<TerminalSettings>(DEFAULTS)
  error = $state('')
  theme = $derived(themeOf(this.value))

  #saveTimer: ReturnType<typeof setTimeout> | undefined

  update = (patch: Partial<TerminalSettings>) => {
    this.value = { ...this.value, ...patch }
    clearTimeout(this.#saveTimer)
    this.#saveTimer = setTimeout(() => void this.#save(), SAVE_DELAY)
  }

  // imported themes survive, they may not exist anywhere else
  reset = () =>
    this.update({ ...DEFAULTS, customThemes: this.value.customThemes })

  removeTheme = (id: string) => {
    const { customThemes, themeId } = this.value
    this.update({
      customThemes: (customThemes ?? []).filter((theme) => theme.id !== id),
      themeId: themeId === id ? DEFAULT_THEME_ID : themeId,
    })
  }

  #save = async () => {
    try {
      await Settings.SetTerminal(this.value)
      this.error = ''
    } catch (error) {
      this.error = describeError(error)
      logger.error('Failed to save terminal settings', error)
    }
  }
}

const allThemes = (settings: TerminalSettings): TerminalTheme[] => [
  ...(settings.customThemes ?? []),
  ...BUILTIN_THEMES,
]

export const themeOf = (settings: TerminalSettings): TerminalTheme =>
  allThemes(settings).find((theme) => theme.id === settings.themeId) ??
  BUILTIN_THEMES[0]

export const terminalSettings = new TerminalSettingsStore()

export const mergeImport = (
  settings: TerminalSettings,
  imported: TerminalImport,
): TerminalSettings => {
  const merged: TerminalSettings = {
    ...settings,
    fontFamily: imported.fontFamily ?? settings.fontFamily,
    fontSize: imported.fontSize ?? settings.fontSize,
    lineHeight: imported.lineHeight ?? settings.lineHeight,
    minimumContrast: imported.minimumContrast ?? settings.minimumContrast,
    cursorStyle: imported.cursorStyle ?? settings.cursorStyle,
    cursorBlink: imported.cursorBlink ?? settings.cursorBlink,
    scrollback: imported.scrollback ?? settings.scrollback,
    copyOnSelect: imported.copyOnSelect ?? settings.copyOnSelect,
    optionAsMeta: imported.optionAsMeta ?? settings.optionAsMeta,
  }
  const { theme } = imported
  if (!theme) return merged

  // importing the same config again replaces its earlier theme
  const id = `custom:${theme.name}`.slice(0, 100)
  merged.themeId = id
  merged.customThemes = [
    ...(settings.customThemes ?? []).filter((item) => item.id !== id),
    { ...theme, id },
  ]
  return merged
}

// an imported value may fall between the offered ones
export const withCurrent = (offered: number[], current: number): number[] =>
  offered.includes(current)
    ? offered
    : [...offered, current].sort((a, b) => a - b)

const xtermTheme = (theme: TerminalTheme): ITerminalOptions['theme'] => {
  const [
    black,
    red,
    green,
    yellow,
    blue,
    magenta,
    cyan,
    white,
    brightBlack,
    brightRed,
    brightGreen,
    brightYellow,
    brightBlue,
    brightMagenta,
    brightCyan,
    brightWhite,
  ] = theme.ansi
  return {
    background: theme.background,
    foreground: theme.foreground,
    cursor: theme.cursor,
    cursorAccent: theme.cursorText,
    selectionBackground: theme.selectionBackground,
    black,
    red,
    green,
    yellow,
    blue,
    magenta,
    cyan,
    white,
    brightBlack,
    brightRed,
    brightGreen,
    brightYellow,
    brightBlue,
    brightMagenta,
    brightCyan,
    brightWhite,
    overviewRulerBorder: 'rgba(0, 0, 0, 0)',
    scrollbarSliderBackground: `${theme.foreground}38`,
    scrollbarSliderHoverBackground: `${theme.foreground}61`,
    scrollbarSliderActiveBackground: `${theme.foreground}61`,
  }
}

export const CURSOR_LABELS: Record<CursorStyle, string> = {
  [CursorStyle.$zero]: '',
  [CursorStyle.CursorBlock]: 'settings.terminal.cursorBlock',
  [CursorStyle.CursorBar]: 'settings.terminal.cursorBar',
  [CursorStyle.CursorUnderline]: 'settings.terminal.cursorUnderline',
}

const XTERM_CURSORS: Record<
  CursorStyle,
  NonNullable<ITerminalOptions['cursorStyle']>
> = {
  [CursorStyle.$zero]: 'block',
  [CursorStyle.CursorBlock]: 'block',
  [CursorStyle.CursorBar]: 'bar',
  [CursorStyle.CursorUnderline]: 'underline',
}

export const terminalOptions = (
  settings: TerminalSettings,
): ITerminalOptions => ({
  // the symbols font draws prompt icons that the chosen font lacks
  fontFamily: `"${settings.fontFamily}", "${BUNDLED_MONO_FONT}", "Symbols Nerd Font Mono", ui-monospace, SFMono-Regular, Menlo, monospace`,
  fontSize: settings.fontSize,
  fontWeight: settings.fontWeight,
  fontWeightBold: settings.fontWeightBold,
  letterSpacing: settings.letterSpacing,
  lineHeight: settings.lineHeight,
  drawBoldTextInBrightColors: settings.brightBold,
  minimumContrastRatio: settings.minimumContrast,
  cursorStyle: XTERM_CURSORS[settings.cursorStyle],
  cursorBlink: settings.cursorBlink,
  scrollback: settings.scrollback,
  macOptionIsMeta: settings.optionAsMeta,
  theme: xtermTheme(themeOf(settings)),
})
