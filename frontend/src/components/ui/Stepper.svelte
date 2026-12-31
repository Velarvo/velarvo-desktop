<script lang="ts">
  import { Minus, Plus } from '@lucide/svelte'
  import IconButton from '@/components/ui/IconButton.svelte'
  import { t } from '@/lib/i18n.svelte'

  interface Props {
    value: number
    min: number
    max: number
    step?: number
    label: string
    unit?: string
    onChange: (value: number) => void
  }

  let {
    value,
    min,
    max,
    step = 1,
    label,
    unit = '',
    onChange,
  }: Props = $props()

  const change = (direction: 1 | -1) => {
    // tenths add up to values like 1.2000000000000002
    const next = Math.round((value + direction * step) * 100) / 100
    onChange(Math.min(max, Math.max(min, next)))
  }
</script>

<div
  role="group"
  aria-label={label}
  class="inline-flex h-9 items-center rounded-md border border-border bg-fill px-1"
>
  <IconButton
    icon={Minus}
    size="sm"
    label={`${label}: ${t('common.decrease')}`}
    tooltip={false}
    disabled={value <= min}
    onclick={() => change(-1)}
  />
  <output class="w-14 text-center text-sm text-white tabular-nums">
    {value}{unit && ` ${unit}`}
  </output>
  <IconButton
    icon={Plus}
    size="sm"
    label={`${label}: ${t('common.increase')}`}
    tooltip={false}
    disabled={value >= max}
    onclick={() => change(1)}
  />
</div>
