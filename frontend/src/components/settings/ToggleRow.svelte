<script lang="ts">
  import Switch from '@/components/ui/Switch.svelte'
  import SettingsRow from './SettingsRow.svelte'

  interface Props {
    title: string
    description?: string
    checked: boolean
    onChange: (checked: boolean) => void
  }

  let { title, description, checked, onChange }: Props = $props()
</script>

<SettingsRow {title} {description}>
  <Switch label={title} {checked} {onChange} />
</SettingsRow>
