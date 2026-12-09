<script lang="ts">
  import { revealInScroller } from '@/lib/scroll'
  import { onMount, tick, type Snippet } from 'svelte'
  import { t } from '@/lib/i18n.svelte'
  import ExplorerBreadcrumbs from './ExplorerBreadcrumbs.svelte'
  import ExplorerDraftRow from './ExplorerDraftRow.svelte'
  import ExplorerRow from './ExplorerRow.svelte'
  import ExplorerTableHeader from './ExplorerTableHeader.svelte'
  import ExplorerToolbar from './ExplorerToolbar.svelte'
  import { hasColumn, sortNodes } from './columns'
  import { setDragImage } from './dragImage'
  import { ExplorerNavigation } from './navigation.svelte'
  import { ExplorerSelection, isMacCtrlClick } from './selection.svelte'
  import type {
    ExplorerBreadcrumb,
    ExplorerColumn,
    ExplorerDataSource,
    ExplorerLabels,
    ExplorerNode,
    SortOrder,
  } from './types'
  import { fileStemLength } from './utils'

  interface Props {
    dataSource: ExplorerDataSource
    columns?: ExplorerColumn[]
    labels?: Partial<ExplorerLabels>
    initialPath?: string
    defaultSortBy?: string
    defaultSortOrder?: SortOrder
    showCopyAction?: boolean
    showHiddenToggle?: boolean
    groupContainersFirst?: boolean
    className?: string
    viewportClassName?: string
    contentClassName?: string
    fillHeight?: boolean
    viewportHeight?: string
    viewportMaxHeight?: string
    draggableNodes?: boolean
    contextMenuNodes?: boolean
    containerDropTargets?: boolean
    dropActive?: boolean
    onActivate?: (detail: { node: ExplorerNode; navigated: boolean }) => void
    onSelect?: (detail: {
      node: ExplorerNode | null
      nodes: ExplorerNode[]
    }) => void
    onNodeDragStart?: (detail: {
      node: ExplorerNode
      nodes: ExplorerNode[]
    }) => void
    onNodeDragEnd?: () => void
    onBackgroundContextMenu?: (detail: {
      path: string
      x: number
      y: number
    }) => void
    onNodeContextMenu?: (detail: {
      node: ExplorerNode
      nodes: ExplorerNode[]
      x: number
      y: number
    }) => void
    onRenameNode?: (detail: { node: ExplorerNode; name: string }) => void
    onCreateFolder?: (detail: { directory: string; name: string }) => void
    onCreateFile?: (detail: { directory: string; name: string }) => void
    onNodeDrop?: (detail: { node: ExplorerNode }) => void
    onNodeDropTarget?: (detail: { node: ExplorerNode | null }) => void
    onDeleteNodes?: (detail: { nodes: ExplorerNode[] }) => void
    onError?: (detail: { path: string; error: Error }) => void
    onLoad?: (detail: { path: string; nodes: ExplorerNode[] }) => void
    onPathChange?: (detail: { path: string }) => void
    toolbarStart?: Snippet
    toolbarEnd?: Snippet
  }

  let {
    dataSource,
    columns = [],
    labels = {},
    initialPath = '',
    defaultSortBy = 'name',
    defaultSortOrder = 'asc',
    showCopyAction = true,
    showHiddenToggle = true,
    groupContainersFirst = true,
    className = '',
    viewportClassName = '',
    contentClassName = '',
    fillHeight = false,
    viewportHeight = '',
    viewportMaxHeight = '32rem',
    draggableNodes = false,
    contextMenuNodes = false,
    containerDropTargets = false,
    dropActive = false,
    onActivate,
    onSelect,
    onNodeDragStart,
    onNodeDragEnd,
    onNodeContextMenu,
    onBackgroundContextMenu,
    onRenameNode,
    onCreateFolder,
    onCreateFile,
    onNodeDrop,
    onNodeDropTarget,
    onDeleteNodes,
    onError,
    onLoad,
    onPathChange,
    toolbarStart,
    toolbarEnd,
  }: Props = $props()

  let mergedLabels: ExplorerLabels = $derived({
    nameColumn: t('explorer.columns.name'),
    searchPlaceholder: t('explorer.searchPlaceholder'),
    back: t('explorer.back'),
    forward: t('explorer.forward'),
    home: t('explorer.home'),
    parent: t('explorer.parent'),
    refresh: t('explorer.refresh'),
    showHidden: t('explorer.showHidden'),
    hideHidden: t('explorer.hideHidden'),
    copy: t('explorer.copy'),
    copied: t('explorer.copied'),
    copyCurrentPath: t('explorer.copyCurrentPath'),
    loading: t('explorer.loading'),
    empty: t('explorer.empty'),
    openContainer: t('explorer.openContainer'),
    rename: t('explorer.rename'),
    newFolder: t('explorer.newFolder'),
    newFolderName: t('explorer.newFolderName'),
    newFile: t('explorer.newFile'),
    newFileName: t('explorer.newFileName'),
    selectedCount: t('explorer.selectedCount'),
    ...labels,
  })

  const navigation = new ExplorerNavigation({
    source: () => dataSource,
    initialPath: () => initialPath,
    onBeforeNavigate: () => {
      cancelRename()
      cancelDraft()
    },
    onLoaded: ({ path, nodes, pathChanged }) => {
      if (pathChanged) onPathChange?.({ path })
      selection.reset()
      onLoad?.({ path, nodes })
    },
    onError: (detail) => onError?.(detail),
  })

  let searchQuery = $state('')
  let showHiddenItems = $state(true)
  let sortBy = $derived(defaultSortBy)
  let sortOrder = $derived<SortOrder>(defaultSortOrder)

  let filtered = $derived.by(() => {
    const query = searchQuery.trim().toLowerCase()
    const hideHidden = showHiddenToggle && !showHiddenItems
    const visible = navigation.nodes.filter(
      (node) =>
        !(hideHidden && navigation.isHidden(node)) &&
        (!query || node.name.toLowerCase().includes(query)),
    )
    return sortNodes(visible, {
      sortBy,
      sortOrder,
      columns,
      groupContainersFirst,
      isContainer: navigation.isContainer,
    })
  })

  const selection = new ExplorerSelection(
    () => filtered,
    (change) => onSelect?.(change),
  )

  let explorerRoot = $state<HTMLDivElement | null>(null)

  const setSort = (column: string) => {
    if (sortBy === column) {
      sortOrder = sortOrder === 'asc' ? 'desc' : 'asc'
      return
    }
    sortBy = column
    sortOrder = 'asc'
  }

  const activateNode = async (node: ExplorerNode) => {
    const navigated = navigation.isContainer(node)
    if (navigated) await navigation.navigate(node.path)
    onActivate?.({ node, navigated })
  }

  export const refresh = () => navigation.refresh()

  export const invalidatePath = (path: string) => navigation.invalidate(path)

  let renamingPath = $state<string | null>(null)
  let renameValue = $state('')

  const visibleRenameField = (): HTMLInputElement | null => {
    const fields = Array.from(
      explorerRoot?.querySelectorAll<HTMLInputElement>('[data-rename-field]') ??
        [],
    )
    return (
      fields.find((field) => field.offsetParent !== null) ?? fields[0] ?? null
    )
  }

  export const startRename = async (node: ExplorerNode) => {
    selection.select(node)
    renamingPath = node.path
    renameValue = node.name
    await tick()

    const field = visibleRenameField()
    field?.focus()
    field?.setSelectionRange(0, fileStemLength(renameValue))
  }

  const cancelRename = () => {
    renamingPath = null
    renameValue = ''
  }

  const submitRename = (node: ExplorerNode) => {
    if (renamingPath !== node.path) return
    const next = renameValue.trim()
    cancelRename()
    if (next && next !== node.name) onRenameNode?.({ node, name: next })
  }

  type DraftKind = 'folder' | 'file'
  type Draft = { kind: DraftKind; directory: string; name: string }

  let draft = $state<Draft | null>(null)
  let draftField = $state<HTMLInputElement | null>(null)

  const nameTaken = (name: string) =>
    navigation.nodes.some(
      (node) => node.name.toLowerCase() === name.toLowerCase(),
    )

  let draftInvalid = $derived(draft ? nameTaken(draft.name.trim()) : false)

  const uniqueName = (base: string) => {
    const stem = fileStemLength(base)
    const head = base.slice(0, stem)
    const extension = base.slice(stem)
    let candidate = base
    for (let counter = 2; nameTaken(candidate); counter += 1) {
      candidate = `${head} ${counter}${extension}`
    }
    return candidate
  }

  const startDraft = async (kind: DraftKind) => {
    if (!navigation.currentPath || navigation.isLoading) return
    cancelRename()
    selection.clear()
    searchQuery = ''
    const name = uniqueName(
      kind === 'folder' ? mergedLabels.newFolder : mergedLabels.newFile,
    )
    draft = { kind, directory: navigation.currentPath, name }
    await tick()

    revealInViewport(draftField)
    draftField?.focus({ preventScroll: true })
    draftField?.setSelectionRange(
      0,
      kind === 'file' ? fileStemLength(name) : name.length,
    )
  }

  export const startCreateFolder = () => startDraft('folder')

  export const startCreateFile = () => startDraft('file')

  const cancelDraft = () => {
    draft = null
  }

  const submitDraft = () => {
    const current = draft
    if (!current) return
    const name = current.name.trim()
    if (name && nameTaken(name)) return
    cancelDraft()
    if (!name || current.directory !== navigation.currentPath) return
    const detail = { directory: current.directory, name }
    if (current.kind === 'folder') onCreateFolder?.(detail)
    else onCreateFile?.(detail)
  }

  const blurDraft = () => {
    if (draftInvalid) cancelDraft()
    else submitDraft()
  }

  let draggedNodes: ExplorerNode[] | null = null
  let dropTargetPath = $state<string | null>(null)

  const startNodeDrag = (event: DragEvent, node: ExplorerNode) => {
    if (!draggableNodes) return
    if (!selection.has(node.path)) selection.select(node)
    const nodes = selection.nodes()
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'copy'
      event.dataTransfer.setData(
        'text/plain',
        nodes.map((item) => item.path).join('\n'),
      )
    }
    setDragImage(
      event,
      nodes.length > 1
        ? mergedLabels.selectedCount.replace('{count}', String(nodes.length))
        : node.name,
    )
    draggedNodes = nodes
    onNodeDragStart?.({ node, nodes })
  }

  const endNodeDrag = () => {
    draggedNodes = null
    onNodeDragEnd?.()
  }

  const isWithin = (folder: string, target: string): boolean => {
    if (target === folder) return true
    const separator = folder.includes('\\') ? '\\' : '/'
    const base = folder.endsWith(separator) ? folder : folder + separator
    return target.startsWith(base)
  }

  const acceptsDropOn = (node: ExplorerNode) => {
    if (!containerDropTargets || !dropActive || !navigation.isContainer(node)) {
      return false
    }
    if (!draggedNodes) return true
    if (draggedNodes.some((item) => isWithin(item.path, node.path))) {
      return false
    }
    return draggedNodes.some(
      (item) => navigation.parentOf(item.path) !== node.path,
    )
  }

  const crumbAsNode = (crumb: ExplorerBreadcrumb): ExplorerNode => ({
    id: crumb.path,
    name: crumb.name,
    path: crumb.path,
    type: 'directory',
    isContainer: true,
  })

  const setDropTarget = (node: ExplorerNode | null) => {
    const next = node?.path ?? null
    if (next === dropTargetPath) return
    dropTargetPath = next
    onNodeDropTarget?.({ node })
  }

  const dragOverNode = (event: DragEvent, node: ExplorerNode) => {
    if (!acceptsDropOn(node)) return
    event.preventDefault()
    event.stopPropagation()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
    setDropTarget(node)
  }

  const dragLeaveNode = (event: DragEvent, node: ExplorerNode) => {
    const next = event.relatedTarget as Node | null
    if (next && (event.currentTarget as HTMLElement).contains(next)) return
    if (dropTargetPath === node.path) setDropTarget(null)
  }

  const dropOnNode = (event: DragEvent, node: ExplorerNode) => {
    if (!acceptsDropOn(node)) return
    event.preventDefault()
    event.stopPropagation()
    setDropTarget(null)
    onNodeDrop?.({ node })
    draggedNodes = null
  }

  const clickNode = (event: MouseEvent, node: ExplorerNode) => {
    if (!isMacCtrlClick(event)) selection.select(node, event)
  }

  const openNodeMenu = (event: MouseEvent, node: ExplorerNode) => {
    if (isMacCtrlClick(event) && event.button === 0) {
      event.preventDefault()
      selection.select(node, event)
      return
    }
    if (!contextMenuNodes) return
    event.preventDefault()
    event.stopPropagation()
    if (!selection.has(node.path)) selection.select(node)
    onNodeContextMenu?.({
      node,
      nodes: selection.nodes(),
      x: event.clientX,
      y: event.clientY,
    })
  }

  const onViewportClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement | null
    if (target?.closest('[data-explorer-node], thead')) return
    if (event.shiftKey || event.metaKey || event.ctrlKey) return
    selection.clear()
  }

  const onViewportContextMenu = (event: MouseEvent) => {
    if (!onBackgroundContextMenu) return
    const target = event.target as HTMLElement | null
    if (target?.closest('[data-explorer-node], thead, input')) return
    event.preventDefault()
    selection.clear()
    onBackgroundContextMenu({
      path: navigation.currentPath,
      x: event.clientX,
      y: event.clientY,
    })
  }

  // keeps a row clear of the sticky table header
  const revealInViewport = (el: Element | null | undefined) =>
    revealInScroller(el, 'y', {
      startInset:
        explorerRoot?.querySelector<HTMLElement>('thead')?.offsetHeight ?? 0,
    })

  const scrollNodeIntoView = async (path: string) => {
    await tick()
    const rows = explorerRoot?.querySelectorAll<HTMLElement>(
      '[data-explorer-node]',
    )
    const row = Array.from(rows ?? []).find(
      (item) =>
        item.dataset.explorerNode === path && item.offsetParent !== null,
    )
    revealInViewport(row)
  }

  const onViewportKeydown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null
    if (event.defaultPrevented || target?.closest('input, textarea, select')) {
      return
    }

    const key = event.key
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      event.preventDefault()
      const node = selection.step(key === 'ArrowDown' ? 1 : -1, event.shiftKey)
      if (node) void scrollNodeIntoView(node.path)
      return
    }
    if (key === 'Escape') {
      if (selection.size === 0) return
      event.preventDefault()
      selection.clear()
      return
    }
    if (key.toLowerCase() === 'a' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      selection.selectAll()
      return
    }
    if (key === 'Enter') {
      const nodes = selection.nodes()
      if (nodes.length !== 1) return
      event.preventDefault()
      void activateNode(nodes[0])
      return
    }
    if (key === 'Delete' || key === 'Backspace') {
      const nodes = selection.nodes()
      if (nodes.length === 0) return
      event.preventDefault()
      onDeleteNodes?.({ nodes })
    }
  }

  let viewportStyles = $derived(
    [
      viewportHeight ? `height: ${viewportHeight}` : '',
      !fillHeight && viewportMaxHeight
        ? `max-height: ${viewportMaxHeight}`
        : '',
    ]
      .filter(Boolean)
      .join('; '),
  )

  $effect.pre(() => {
    if (!hasColumn(columns, sortBy)) sortBy = 'name'
  })

  $effect.pre(() => {
    selection.prune(filtered)
  })

  $effect.pre(() => {
    if (!dropActive) setDropTarget(null)
  })

  let mounted = $state(false)
  let bootedSource: ExplorerDataSource | undefined
  let bootedPath = ''

  $effect.pre(() => {
    if (!mounted) return
    if (dataSource === bootedSource && initialPath === bootedPath) return
    bootedSource = dataSource
    bootedPath = initialPath
    void navigation.bootstrap()
  })

  onMount(() => {
    mounted = true
  })
</script>

<div
  bind:this={explorerRoot}
  class={[
    '@container flex min-h-0 w-full min-w-0 flex-col overflow-clip',
    fillHeight && 'h-full',
    className,
  ]}
  aria-busy={navigation.isLoading || navigation.isRefreshing}
>
  <ExplorerToolbar
    {navigation}
    labels={mergedLabels}
    bind:search={searchQuery}
    bind:showHidden={showHiddenItems}
    {showHiddenToggle}
    start={toolbarStart}
    end={toolbarEnd}
  />

  <ExplorerBreadcrumbs
    crumbs={navigation.breadcrumbs}
    currentPath={navigation.currentPath}
    {dropTargetPath}
    copyValue={navigation.copyValue(navigation.currentPath || '/')}
    {showCopyAction}
    labels={mergedLabels}
    onNavigate={(path) => void navigation.navigate(path)}
    onCrumbDragOver={(event, crumb) => dragOverNode(event, crumbAsNode(crumb))}
    onCrumbDragLeave={(event, crumb) =>
      dragLeaveNode(event, crumbAsNode(crumb))}
    onCrumbDrop={(event, crumb) => dropOnNode(event, crumbAsNode(crumb))}
  />

  {#if navigation.errorMessage}
    <div
      class="m-3 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
    >
      {navigation.errorMessage}
    </div>
  {/if}

  <div
    class={[
      'min-h-0 min-w-0 flex-1 overflow-auto outline-none',
      viewportClassName,
    ]}
    style={viewportStyles}
    role="grid"
    aria-multiselectable="true"
    tabindex="0"
    onclick={onViewportClick}
    oncontextmenu={onViewportContextMenu}
    onkeydown={onViewportKeydown}
  >
    {#if navigation.isLoading}
      <div
        class="flex h-full items-center justify-center text-sm text-muted-foreground"
      >
        {mergedLabels.loading}
      </div>
    {:else if filtered.length === 0 && !draft}
      <div
        class="flex h-full items-center justify-center text-sm text-muted-foreground"
      >
        {mergedLabels.empty}
      </div>
    {:else}
      <div class={['min-w-full', contentClassName]}>
        <table class="w-full table-fixed text-sm">
          <ExplorerTableHeader
            {columns}
            nameLabel={mergedLabels.nameColumn}
            {sortBy}
            {sortOrder}
            onSort={setSort}
          />
          <tbody>
            {#if draft}
              <ExplorerDraftRow
                bind:name={draft.name}
                bind:field={draftField}
                isContainer={draft.kind === 'folder'}
                invalid={draftInvalid}
                label={draft.kind === 'folder'
                  ? mergedLabels.newFolderName
                  : mergedLabels.newFileName}
                {columns}
                onSubmit={submitDraft}
                onCancel={cancelDraft}
                onBlur={blurDraft}
              />
            {/if}
            {#each filtered as node (node.id)}
              <ExplorerRow
                {node}
                {columns}
                isContainer={navigation.isContainer(node)}
                selected={selection.has(node.path)}
                dropTarget={dropTargetPath === node.path}
                draggable={draggableNodes}
                renaming={renamingPath === node.path}
                bind:renameValue
                renameLabel={mergedLabels.rename}
                onSelect={(event) => clickNode(event, node)}
                onActivate={() => void activateNode(node)}
                onContextMenu={(event) => openNodeMenu(event, node)}
                onRenameSubmit={() => submitRename(node)}
                onRenameCancel={cancelRename}
                onDragStart={(event) => startNodeDrag(event, node)}
                onDragEnd={endNodeDrag}
                onDragOver={(event) => dragOverNode(event, node)}
                onDragLeave={(event) => dragLeaveNode(event, node)}
                onDrop={(event) => dropOnNode(event, node)}
              />
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </div>
</div>
