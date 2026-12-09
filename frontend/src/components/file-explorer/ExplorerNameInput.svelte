<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements'

  interface Props extends Omit<
    HTMLInputAttributes,
    'value' | 'class' | 'onblur' | 'onkeydown'
  > {
    value: string
    label: string
    invalid?: boolean
    ref?: HTMLInputElement | null
    onSubmit: () => void
    onCancel: () => void
    onBlur: () => void
  }

  let {
    value = $bindable(),
    label,
    invalid = false,
    ref = $bindable(null),
    onSubmit,
    onCancel,
    onBlur,
    ...rest
  }: Props = $props()

  const onKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      onSubmit()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      onCancel()
    }
  }
</script>

<input
  bind:this={ref}
  bind:value
  type="text"
  autocomplete="off"
  autocapitalize="off"
  autocorrect="off"
  spellcheck="false"
  aria-label={label}
  aria-invalid={invalid || undefined}
  class={[
    'h-6 min-w-0 flex-1 rounded border bg-fill-hover px-1.5 text-sm leading-none text-white outline-none',
    invalid ? 'border-destructive/70' : 'border-primary/50',
  ]}
  onclick={(event) => event.stopPropagation()}
  ondblclick={(event) => event.stopPropagation()}
  onkeydown={onKeydown}
  onblur={onBlur}
  {...rest}
/>
