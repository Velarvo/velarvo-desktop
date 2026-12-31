import { Service as Settings } from '@bindings/settings'
import { applyLanguage } from '@/lib/i18n.svelte'
import { logger } from '@/lib/logger'
import { terminalSettings } from '@/lib/terminalSettings.svelte'

export const bootstrapSettings = async (): Promise<void> => {
  try {
    const { language, terminal } = await Settings.Get()
    terminalSettings.value = terminal
    await applyLanguage(language)
  } catch (error) {
    logger.error('Failed to load settings', error)
  }
}
