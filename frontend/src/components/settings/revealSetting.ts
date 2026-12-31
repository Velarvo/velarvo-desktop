import { revealInScroller } from '@/lib/scroll'

const HIGHLIGHT_DURATION = 1600

const highlight = (row: HTMLElement): void => {
  const primary = getComputedStyle(row).getPropertyValue('--color-primary')
  row.animate(
    [
      { backgroundColor: `color-mix(in srgb, ${primary} 20%, transparent)` },
      { backgroundColor: 'transparent' },
    ],
    { duration: HIGHLIGHT_DURATION, easing: 'ease-in' },
  )
}

// the terminal preview sticks to the top and hides what scrolls under it
const coveredHeight = (page: HTMLElement): number => {
  const preview = page.querySelector<HTMLElement>('[data-settings-preview]')
  return preview && getComputedStyle(preview).position === 'sticky'
    ? preview.offsetHeight
    : 0
}

export const revealSetting = (page: HTMLElement, title: string): void => {
  const row = [...page.querySelectorAll<HTMLElement>('[data-setting]')].find(
    (element) => element.dataset.setting === title,
  )
  if (!row) {
    page.scrollTop = 0
    return
  }

  row
    .querySelector<HTMLElement>('button:not([tabindex="-1"], :disabled), input')
    ?.focus({ preventScroll: true })
  revealInScroller(row, 'y', {
    container: page,
    startInset: coveredHeight(page),
    center: true,
  })
  highlight(row)
}
