import { t } from '@/lib/i18n.svelte'
import { isMac } from '@/lib/platform'

export type SettingsPage =
  'security' | 'preferences' | 'theme' | 'text' | 'behavior' | 'import'

export interface SettingsResult {
  page: SettingsPage
  group: string
  title: string
}

interface SettingsIndexGroup {
  page: SettingsPage
  group: string
  settings: { title: string; description?: string }[]
}

// only the open page is mounted, so its rows have to be listed here as well;
// a title must use the same key as the row it leads to
const INDEX: SettingsIndexGroup[] = [
  {
    page: 'security',
    group: 'settings.security.vault',
    settings: [
      {
        title: 'settings.security.lockTitle',
        description: 'settings.security.vaultDescription',
      },
      {
        title: 'settings.security.autoLock',
        description: 'settings.security.autoLockDescription',
      },
      {
        title: 'settings.security.unlockMethod',
        description: 'settings.security.unlockMethodDescription',
      },
    ],
  },
  {
    page: 'preferences',
    group: 'settings.preferences.interface',
    settings: [
      {
        title: 'settings.preferences.language',
        description: 'settings.preferences.languageDescription',
      },
    ],
  },
  {
    page: 'theme',
    group: 'settings.theme.title',
    settings: [{ title: 'settings.terminal.theme' }],
  },
  {
    page: 'theme',
    group: 'settings.terminal.readability',
    settings: [
      {
        title: 'settings.terminal.contrast',
        description: 'settings.terminal.contrastDescription',
      },
    ],
  },
  {
    page: 'text',
    group: 'settings.terminal.font',
    settings: [
      {
        title: 'settings.terminal.fontFamily',
        description: 'settings.terminal.fontDescription',
      },
      { title: 'settings.terminal.fontSize' },
      {
        title: 'settings.terminal.fontWeight',
        description: 'settings.terminal.fontWeightDescription',
      },
      {
        title: 'settings.terminal.fontWeightBold',
        description: 'settings.terminal.fontWeightBoldDescription',
      },
      { title: 'settings.terminal.lineHeight' },
      { title: 'settings.terminal.letterSpacing' },
      {
        title: 'settings.terminal.brightBold',
        description: 'settings.terminal.brightBoldDescription',
      },
    ],
  },
  {
    page: 'text',
    group: 'settings.terminal.cursor',
    settings: [
      { title: 'settings.terminal.cursorStyle' },
      { title: 'settings.terminal.cursorBlink' },
    ],
  },
  {
    page: 'behavior',
    group: 'settings.terminal.history',
    settings: [
      {
        title: 'settings.terminal.scrollback',
        description: 'settings.terminal.scrollbackDescription',
      },
    ],
  },
  {
    page: 'behavior',
    group: 'settings.terminal.clipboard',
    settings: [
      {
        title: 'settings.terminal.confirmMultiPaste',
        description: 'settings.terminal.confirmMultiPasteDescription',
      },
      {
        title: 'settings.terminal.copyOnSelect',
        description: 'settings.terminal.copyOnSelectDescription',
      },
      {
        title: 'settings.terminal.rightClickPaste',
        description: 'settings.terminal.rightClickPasteDescription',
      },
    ],
  },
  ...(isMac
    ? [
        {
          page: 'behavior' as const,
          group: 'settings.terminal.keyboard',
          settings: [
            {
              title: 'settings.terminal.optionAsMeta',
              description: 'settings.terminal.optionAsMetaDescription',
            },
          ],
        },
      ]
    : []),
  {
    page: 'import',
    group: 'settings.terminal.importOther',
    settings: [
      {
        title: 'settings.terminal.importFile',
        description: 'settings.terminal.importFileDescription',
      },
    ],
  },
]

const normalize = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export const searchSettings = (query: string): SettingsResult[] => {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  if (!words.length) return []

  return INDEX.flatMap(({ page, group, settings }) =>
    settings
      .filter(({ title, description }) => {
        const keys = [`settings.${page}.title`, group, title]
        if (description) keys.push(description)
        const text = normalize(keys.map((key) => t(key)).join(' '))
        return words.every((word) => text.includes(word))
      })
      .map(({ title }) => ({ page, group: t(group), title: t(title) })),
  )
}
