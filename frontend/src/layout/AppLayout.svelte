<script lang="ts">
  import type { Snippet } from 'svelte'
  import TopBar from './TopBar.svelte'
  import Sidebar from './Sidebar.svelte'
  import { sidebarLayout } from './sidebar/sidebarLayout.svelte'
  interface Props {
    children?: Snippet
  }

  let { children }: Props = $props()

  const toggleSidebar = () => sidebarLayout.toggle()
</script>

<div class="flex flex-col h-screen bg-background overflow-clip">
  <TopBar onToggle={toggleSidebar} />

  <div class="flex min-h-0 flex-1 overflow-clip">
    <Sidebar collapsed={sidebarLayout.collapsed} />

    <main
      class="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-clip bg-surface-canvas"
    >
      {@render children?.()}
    </main>
  </div>
</div>
