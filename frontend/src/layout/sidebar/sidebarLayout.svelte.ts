const STORAGE_KEY = 'velarvo.sidebar.layout.v1'

export const SIDEBAR_RAIL_WIDTH = 72
export const SIDEBAR_DEFAULT_WIDTH = 368
export const SIDEBAR_MIN_WIDTH = 296
const SIDEBAR_MAX_WIDTH = 640
const MAIN_MIN_WIDTH = 520

export const SIDEBAR_COLLAPSE_AT = (SIDEBAR_RAIL_WIDTH + SIDEBAR_MIN_WIDTH) / 2

export const SIDEBAR_EASE = 'cubic-bezier(0.32, 0.72, 0, 1)'
export const SIDEBAR_DURATION = 280

type Persisted = { width: number; collapsed: boolean }

const load = (): Persisted => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? (JSON.parse(raw) as Partial<Persisted>) : {}
    return {
      width:
        typeof parsed.width === 'number' && Number.isFinite(parsed.width)
          ? parsed.width
          : SIDEBAR_DEFAULT_WIDTH,
      collapsed: parsed.collapsed === true,
    }
  } catch {
    return { width: SIDEBAR_DEFAULT_WIDTH, collapsed: false }
  }
}

class SidebarLayout {
  #initial = load()

  width = $state(this.#initial.width)
  collapsed = $state(this.#initial.collapsed)
  resizing = $state(false)
  snapping = $state(false)

  maxWidth(viewportWidth: number): number {
    return Math.max(
      SIDEBAR_MIN_WIDTH,
      Math.min(SIDEBAR_MAX_WIDTH, viewportWidth - MAIN_MIN_WIDTH),
    )
  }

  clamp(width: number, viewportWidth: number): number {
    return Math.min(
      Math.max(width, SIDEBAR_MIN_WIDTH),
      this.maxWidth(viewportWidth),
    )
  }

  clampedWidth(viewportWidth: number): number {
    return this.clamp(this.width, viewportWidth)
  }

  toggle() {
    this.collapsed = !this.collapsed
    this.save()
  }

  save() {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ width: this.width, collapsed: this.collapsed }),
      )
    } catch {
      // storage can be unavailable; the layout then lasts for the session
    }
  }
}

export const sidebarLayout = new SidebarLayout()
