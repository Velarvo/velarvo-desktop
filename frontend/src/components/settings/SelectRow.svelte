<script lang="ts">
  import Select, { type SelectOption } from '@/components/ui/Select.svelte'
  import SettingsRow from './SettingsRow.svelte'

  interface Props {
    title: string
    description?: string
    value: string
    options: SelectOption[]
    onChange: (value: string) => void
  }

  let { title, description, value, options, onChange }: Props = $props()
</script>

<SettingsRow {title} {description}>
  <div class="w-44">
    <Select label={title} {value} {options} {onChange} />
  </div>
</SettingsRow>
