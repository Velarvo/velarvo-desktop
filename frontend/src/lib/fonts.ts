export const BUNDLED_MONO_FONT = 'JetBrains Mono'

// main.ts imports a face for each of these
export const MONO_FONT_WEIGHTS = [300, 400, 500, 600, 700, 800]

const KNOWN_MONO_FONTS = [
  BUNDLED_MONO_FONT,
  'JetBrainsMono Nerd Font',
  'Berkeley Mono',
  'CaskaydiaCove Nerd Font',
  'Cascadia Code',
  'Cascadia Mono',
  'Consolas',
  'DejaVu Sans Mono',
  'Fira Code',
  'FiraCode Nerd Font',
  'Geist Mono',
  'Hack',
  'Hack Nerd Font',
  'IBM Plex Mono',
  'Inconsolata',
  'Iosevka',
  'Iosevka Nerd Font',
  'Liberation Mono',
  'Maple Mono',
  'Menlo',
  'MesloLGS NF',
  'Monaco',
  'Monaspace Neon',
  'SF Mono',
  'Source Code Pro',
  'Ubuntu Mono',
]

const SAMPLE = 'mmmiiiWWW@#0'

let context: CanvasRenderingContext2D | null = null

const measure = (family: string): number => {
  context ??= document.createElement('canvas').getContext('2d')
  if (!context) return 0
  context.font = `72px ${family}`
  return context.measureText(SAMPLE).width
}

// a missing font takes the width of its fallback, so two different fallbacks
// tell it apart from an installed one
export const isFontAvailable = (family: string): boolean =>
  family === BUNDLED_MONO_FONT ||
  measure(`"${family}", serif`) === measure(`"${family}", sans-serif`)

export const availableMonoFonts = (): string[] =>
  KNOWN_MONO_FONTS.filter(isFontAvailable)
