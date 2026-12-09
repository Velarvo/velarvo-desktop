import { SvelteSet } from 'svelte/reactivity'
import type { ExplorerNode } from './types'

const isMac =
  typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform)

export const isToggleClick = (event: MouseEvent) =>
  event.metaKey || event.ctrlKey

export const isMacCtrlClick = (event: MouseEvent) =>
  isMac && event.ctrlKey && !event.metaKey

export const hasSelectionModifier = (event: MouseEvent) =>
  event.shiftKey || isToggleClick(event)

export type SelectionChange = {
  node: ExplorerNode | null
  nodes: ExplorerNode[]
}

export class ExplorerSelection {
  #paths = new SvelteSet<string>()
  #anchor: string | null = null
  #focus: string | null = null
  #visible: () => ExplorerNode[]
  #onChange: (change: SelectionChange) => void

  constructor(
    visible: () => ExplorerNode[],
    onChange: (change: SelectionChange) => void,
  ) {
    this.#visible = visible
    this.#onChange = onChange
  }

  get size() {
    return this.#paths.size
  }

  has = (path: string) => this.#paths.has(path)

  nodes = () => this.#visible().filter((node) => this.#paths.has(node.path))

  set = (paths: Iterable<string>, focus: ExplorerNode | null) => {
    const next = [...paths]
    this.#paths.clear()
    for (const path of next) this.#paths.add(path)
    const nodes = this.nodes()
    const node =
      focus && this.#paths.has(focus.path) ? focus : (nodes.at(-1) ?? null)
    this.#focus = node?.path ?? null
    this.#onChange({ node, nodes })
  }

  clear = () => {
    this.#anchor = null
    if (this.#paths.size > 0) this.set([], null)
  }

  reset = () => {
    this.#paths.clear()
    this.#anchor = null
    this.#onChange({ node: null, nodes: [] })
  }

  select = (node: ExplorerNode, event?: MouseEvent) => {
    const toggle = event ? isToggleClick(event) : false

    if (event?.shiftKey) {
      const range = this.#rangeTo(node)
      if (range) {
        this.set(toggle ? [...this.#paths, ...range] : range, node)
        return
      }
    }

    this.#anchor = node.path
    if (!toggle) {
      this.set([node.path], node)
      return
    }

    this.set(
      this.#paths.has(node.path)
        ? [...this.#paths].filter((path) => path !== node.path)
        : [...this.#paths, node.path],
      node,
    )
  }

  selectAll = () => {
    const visible = this.#visible()
    this.#anchor = visible[0]?.path ?? null
    this.set(
      visible.map((node) => node.path),
      null,
    )
  }

  step = (step: number, extend: boolean): ExplorerNode | null => {
    const visible = this.#visible()
    if (visible.length === 0) return null
    const current = this.#focus
      ? visible.findIndex((node) => node.path === this.#focus)
      : -1
    const index =
      current < 0
        ? step > 0
          ? 0
          : visible.length - 1
        : Math.min(visible.length - 1, Math.max(0, current + step))
    const node = visible[index]

    const range = extend ? this.#rangeTo(node) : null
    if (range) {
      this.set(range, node)
    } else {
      this.#anchor = node.path
      this.set([node.path], node)
    }
    return node
  }

  prune = (visible: ExplorerNode[]) => {
    if (this.#paths.size === 0) return
    const kept = visible.filter((node) => this.#paths.has(node.path))
    if (kept.length !== this.#paths.size) {
      this.set(
        kept.map((node) => node.path),
        null,
      )
    }
  }

  #rangeTo(node: ExplorerNode): string[] | null {
    const paths = this.#visible().map((item) => item.path)
    const from = this.#anchor ? paths.indexOf(this.#anchor) : -1
    const to = paths.indexOf(node.path)
    if (from < 0 || to < 0) return null
    return paths.slice(Math.min(from, to), Math.max(from, to) + 1)
  }
}
