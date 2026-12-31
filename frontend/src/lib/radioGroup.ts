const DIRECTIONS: Record<string, 1 | -1 | undefined> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
}

export const moveRadioSelection = (
  event: KeyboardEvent & { currentTarget: HTMLElement },
): void => {
  const direction = DIRECTIONS[event.key]
  if (!direction) return

  const radios = [
    ...event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]'),
  ]
  // webkit focuses the group instead of a clicked radio
  const index = radios.findIndex((radio) =>
    event.target === event.currentTarget
      ? radio.ariaChecked === 'true'
      : radio === event.target,
  )
  if (index === -1) return

  event.preventDefault()
  const next = radios[(index + direction + radios.length) % radios.length]
  next.focus()
  next.click()
}
