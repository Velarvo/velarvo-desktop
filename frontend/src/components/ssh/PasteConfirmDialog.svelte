<script lang="ts">
  import Button from '@/components/ui/Button.svelte'
  import Modal from '@/components/ui/Modal.svelte'
  import { t } from '@/lib/i18n.svelte'

  interface Props {
    text: string
    onConfirm: () => void
    onClose: () => void
  }

  let { text, onConfirm, onClose }: Props = $props()
</script>

<Modal
  open={text !== ''}
  title={t('ssh.pasteTitle')}
  description={t('ssh.pasteMessage')}
  alert
  {onClose}
>
  <pre
    class="max-h-60 overflow-auto rounded-md border border-line-subtle bg-fill px-3 py-2.5 font-mono text-xs leading-relaxed text-fg-muted">{text}</pre>

  {#snippet footer()}
    <Button variant="ghost" size="sm" onclick={onClose}>
      {t('common.cancel')}
    </Button>
    <Button size="sm" onclick={onConfirm}>{t('ssh.pasteConfirm')}</Button>
  {/snippet}
</Modal>
