const CHIP_STYLE = [
  'position:absolute',
  'top:-1000px',
  'left:0',
  'display:inline-flex',
  'align-items:center',
  'gap:8px',
  'max-width:18rem',
  'padding:6px 10px',
  'border:1px solid var(--color-line)',
  'border-radius:10px',
  'background:var(--color-surface-raised)',
  'color:#fff',
  'font-size:12px',
  'line-height:1.2',
  'white-space:nowrap',
  'box-shadow:0 12px 32px rgb(0 0 0 / 0.5)',
  'pointer-events:none',
].join(';')

export const setDragImage = (event: DragEvent, label: string) => {
  const row = event.currentTarget as HTMLElement | null
  if (!event.dataTransfer?.setDragImage || !row) return

  const chip = document.createElement('div')
  chip.style.cssText = CHIP_STYLE

  const icon = row.querySelector('[data-file-icon]')
  if (icon) chip.appendChild(icon.cloneNode(true))

  const text = document.createElement('span')
  text.textContent = label
  text.style.cssText = 'overflow:hidden;text-overflow:ellipsis'
  chip.appendChild(text)

  document.body.appendChild(chip)
  event.dataTransfer.setDragImage(chip, 14, 14)
  setTimeout(() => chip.remove(), 0)
}
