import { t } from '@/lib/i18n.svelte'
import { createSmartCache } from './hooks/useSmartCache'
import type { ExplorerDataSource, ExplorerNode } from './types'
import { getBreadcrumbs, getParentPath, normalizePath } from './utils'

type NavigateOptions = {
  preserveHistory?: boolean
  forceRefresh?: boolean
}

export interface NavigationConfig {
  source: () => ExplorerDataSource | undefined
  initialPath: () => string
  onBeforeNavigate: () => void
  onLoaded: (detail: {
    path: string
    nodes: ExplorerNode[]
    pathChanged: boolean
  }) => void
  onError: (detail: { path: string; error: Error }) => void
}

const cloneNodes = (items: ExplorerNode[]) =>
  items.map((item) => ({
    ...item,
    modified: item.modified ? new Date(item.modified) : undefined,
  }))

export class ExplorerNavigation {
  currentPath = $state('')
  homePath = $state('')
  nodes = $state<ExplorerNode[]>([])
  isLoading = $state(true)
  isRefreshing = $state(false)
  errorMessage = $state('')

  #history = $state<string[]>([])
  #historyIndex = $state(-1)

  canGoBack = $derived(this.#historyIndex > 0)
  canGoForward = $derived(
    this.#historyIndex >= 0 && this.#historyIndex < this.#history.length - 1,
  )

  #config: NavigationConfig
  #cache = createSmartCache<ExplorerNode[]>({
    maxSize: 200,
    ttl: 30000,
    staleTtl: 120000,
    clone: cloneNodes,
  })
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  #pendingLoads = new Map<string, Promise<ExplorerNode[]>>()
  #requestId = 0
  #cacheGeneration = 0
  #bootstrapId = 0

  constructor(config: NavigationConfig) {
    this.#config = config
  }

  normalize = (path: string) =>
    this.#config.source()?.normalizePath?.(path) ?? normalizePath(path)

  parentOf = (path: string) =>
    this.#config.source()?.getParentPath?.(path) ?? getParentPath(path)

  breadcrumbsOf = (path: string) =>
    this.#config.source()?.getBreadcrumbs?.(path) ?? getBreadcrumbs(path)

  isContainer = (node: ExplorerNode) =>
    this.#config.source()?.isContainer?.(node) ?? Boolean(node.isContainer)

  isHidden = (node: ExplorerNode) =>
    this.#config.source()?.isHidden?.(node) ?? node.name.startsWith('.')

  copyValue = (path: string) =>
    this.#config.source()?.getCopyValue?.(path) ?? path

  parentPath = $derived(this.currentPath ? this.parentOf(this.currentPath) : '')
  breadcrumbs = $derived(this.breadcrumbsOf(this.currentPath || '/'))

  navigate = async (path: string, options?: NavigateOptions) => {
    this.#config.onBeforeNavigate()
    const normalizedPath = this.normalize(path)
    const generation = this.#cacheGeneration
    const cacheKey = this.#scopedKey(normalizedPath, generation)
    const request = ++this.#requestId
    const forceRefresh = options?.forceRefresh ?? false
    let updateHistory = !options?.preserveHistory
    let hasVisibleData =
      this.currentPath === normalizedPath && this.nodes.length > 0
    this.errorMessage = ''

    if (!forceRefresh) {
      const cached = this.#cache.getEntry(cacheKey, { allowStale: true })
      if (cached) {
        this.#apply(normalizedPath, cached.data, updateHistory)
        updateHistory = false
        hasVisibleData = true

        if (!cached.isStale) {
          this.isLoading = false
          this.isRefreshing = false
          return
        }
      }
    }

    this.isLoading = !hasVisibleData
    this.isRefreshing = hasVisibleData

    const current = () =>
      request === this.#requestId && generation === this.#cacheGeneration

    try {
      const data = await this.#fetch(
        normalizedPath,
        cacheKey,
        generation,
        forceRefresh,
      )
      if (!current()) return
      this.#apply(normalizedPath, data, updateHistory)
    } catch (error) {
      if (!current()) return
      const resolved =
        error instanceof Error ? error : new Error(t('explorer.loadFailed'))
      this.errorMessage = resolved.message
      if (!hasVisibleData) this.nodes = []
      this.#config.onError({ path: normalizedPath, error: resolved })
    } finally {
      if (current()) {
        this.isLoading = false
        this.isRefreshing = false
      }
    }
  }

  bootstrap = async () => {
    const source = this.#config.source()
    if (!source) {
      this.errorMessage = t('explorer.dataSourceMissing')
      this.nodes = []
      this.isLoading = false
      this.isRefreshing = false
      return
    }

    const initialPath = this.#config.initialPath()
    const bootstrap = ++this.#bootstrapId
    this.#resetCacheScope()
    this.isLoading = true
    this.isRefreshing = false
    this.errorMessage = ''

    try {
      const root = this.normalize(
        initialPath || (await source.getInitialPath()),
      )
      if (bootstrap !== this.#bootstrapId) return

      this.homePath = root
      this.#history = [root]
      this.#historyIndex = 0
      await this.navigate(root, { preserveHistory: true })
    } catch (error) {
      if (bootstrap !== this.#bootstrapId) return
      const resolved =
        error instanceof Error ? error : new Error(t('explorer.initFailed'))
      this.errorMessage = resolved.message
      this.nodes = []
      this.#config.onError({ path: initialPath, error: resolved })
    } finally {
      if (bootstrap === this.#bootstrapId) {
        this.isLoading = false
        this.isRefreshing = false
      }
    }
  }

  back = () => {
    if (!this.canGoBack) return
    this.#historyIndex -= 1
    void this.navigate(this.#history[this.#historyIndex], {
      preserveHistory: true,
    })
  }

  forward = () => {
    if (!this.canGoForward) return
    this.#historyIndex += 1
    void this.navigate(this.#history[this.#historyIndex], {
      preserveHistory: true,
    })
  }

  up = () => {
    if (this.parentPath) void this.navigate(this.parentPath)
  }

  home = () => {
    if (this.homePath) void this.navigate(this.homePath)
  }

  refresh = () => {
    if (!this.currentPath) return
    this.#cache.invalidate(this.#scopedKey(this.currentPath))
    void this.navigate(this.currentPath, {
      preserveHistory: true,
      forceRefresh: true,
    })
  }

  invalidate = (path: string) => {
    this.#cache.invalidate(this.#scopedKey(this.normalize(path)))
  }

  #scopedKey(path: string, generation = this.#cacheGeneration) {
    const key = this.#config.source()?.getCacheKey?.(path) ?? path
    return `${generation}:${key}`
  }

  #resetCacheScope() {
    this.#cacheGeneration += 1
    this.#requestId += 1
    this.#pendingLoads.clear()
    this.#cache.clear()
  }

  #fetch(
    path: string,
    cacheKey: string,
    generation: number,
    forceRefresh: boolean,
  ) {
    const source = this.#config.source()
    if (!source) throw new Error(t('explorer.dataSourceMissing'))

    if (!forceRefresh) {
      const pending = this.#pendingLoads.get(cacheKey)
      if (pending) return pending
    }

    const load = source
      .loadNodes(path)
      .then((data) => {
        if (generation === this.#cacheGeneration) {
          this.#cache.set(cacheKey, data)
        }
        return data
      })
      .finally(() => {
        if (this.#pendingLoads.get(cacheKey) === load) {
          this.#pendingLoads.delete(cacheKey)
        }
      })

    this.#pendingLoads.set(cacheKey, load)
    return load
  }

  #apply(path: string, data: ExplorerNode[], updateHistory: boolean) {
    this.nodes = data
    const pathChanged = this.currentPath !== path
    this.currentPath = path
    this.#config.onLoaded({ path, nodes: data, pathChanged })

    if (!updateHistory) return
    const base =
      this.#historyIndex >= 0
        ? this.#history.slice(0, this.#historyIndex + 1)
        : this.#history
    if (base.at(-1) !== path) {
      this.#history = [...base, path]
      this.#historyIndex = this.#history.length - 1
    }
  }
}
