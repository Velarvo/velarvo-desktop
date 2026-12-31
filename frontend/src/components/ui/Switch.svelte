<script lang="ts">
  interface Props {
    checked: boolean
    label: string
    disabled?: boolean
    onChange: (checked: boolean) => void
  }

  let { checked, label, disabled = false, onChange }: Props = $props()
</script>

<button
  type="button"
  role="switch"
  aria-checked={checked}
  aria-label={label}
  {disabled}
  class={[
    'inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-45',
    checked ? 'bg-primary' : 'bg-fill-strong',
  ]}
  onclick={() => onChange(!checked)}
>
  <span
    class={[
      'h-4 w-4 rounded-full bg-white transition-transform motion-reduce:transition-none',
      checked && 'translate-x-4',
    ]}
  ></span>
</button>
