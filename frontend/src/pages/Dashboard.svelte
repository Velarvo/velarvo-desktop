<script lang="ts">
  import AppLayout from '@/layout/AppLayout.svelte'
  import EditorArea from '@/components/editor/EditorArea.svelte'
  import TransferConflictDialog from '@/components/sftp/TransferConflictDialog.svelte'
  import '@/lib/sshConnections.svelte'
</script>

<AppLayout>
  <EditorArea />
</AppLayout>

<TransferConflictDialog />
