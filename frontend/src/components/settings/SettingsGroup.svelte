<script lang="ts">
  import type { Snippet } from 'svelte'

  interface Props {
    title: string
    plain?: boolean
    children: Snippet
  }

  let { title, plain = false, children }: Props = $props()
</script>

<section class="mb-6 last:mb-0">
  <h4 class="mb-2 text-sm font-medium text-fg-muted">{title}</h4>
  <div
    class={[!plain && 'rounded-lg border border-line-subtle bg-fill-subtle']}
  >
    {@render children()}
  </div>
</section>
