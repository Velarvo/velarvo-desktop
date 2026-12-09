import type {
  ExplorerColumn,
  ExplorerColumnBreakpoint,
  ExplorerNode,
  SortOrder,
} from './types'

const HIDE_BELOW_CLASS: Record<ExplorerColumnBreakpoint, string> = {
  xs: '@max-xs:hidden',
  sm: '@max-sm:hidden',
  md: '@max-md:hidden',
  lg: '@max-lg:hidden',
  xl: '@max-xl:hidden',
  '2xl': '@max-2xl:hidden',
}

export const hideBelowClass = (column: ExplorerColumn) =>
  column.hideBelow ? HIDE_BELOW_CLASS[column.hideBelow] : ''

export const hasColumn = (columns: ExplorerColumn[], id: string) =>
  id === 'name' || columns.some((column) => column.id === id)

type SortValue = string | number | null | undefined

const sortValue = (
  node: ExplorerNode,
  field: string,
  columns: ExplorerColumn[],
): SortValue => {
  if (field === 'name') return node.name
  const column = columns.find((item) => item.id === field)
  if (!column) return ''
  return column.sortValue?.(node) ?? column.render(node)
}

const compareValues = (left: SortValue, right: SortValue) => {
  if (typeof left === 'number' && typeof right === 'number') {
    return left - right
  }
  return String(left ?? '').localeCompare(String(right ?? ''), undefined, {
    numeric: true,
    sensitivity: 'base',
  })
}

export interface SortOptions {
  sortBy: string
  sortOrder: SortOrder
  columns: ExplorerColumn[]
  groupContainersFirst: boolean
  isContainer: (node: ExplorerNode) => boolean
}

export const sortNodes = (
  nodes: ExplorerNode[],
  {
    sortBy,
    sortOrder,
    columns,
    groupContainersFirst,
    isContainer,
  }: SortOptions,
) =>
  nodes.sort((left, right) => {
    if (groupContainersFirst) {
      const rank = (isContainer(left) ? 0 : 1) - (isContainer(right) ? 0 : 1)
      if (rank !== 0) return rank
    }
    const comparison = compareValues(
      sortValue(left, sortBy, columns),
      sortValue(right, sortBy, columns),
    )
    return sortOrder === 'asc' ? comparison : -comparison
  })
