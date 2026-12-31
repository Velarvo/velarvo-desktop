<script lang="ts" module>
  export type SSHKeyCreateMode = 'generate' | 'import'
</script>

<script lang="ts">
  import Alert from '@/components/ui/Alert.svelte'
  import Button from '@/components/ui/Button.svelte'
  import Field from '@/components/ui/Field.svelte'
  import Input from '@/components/ui/Input.svelte'
  import Modal from '@/components/ui/Modal.svelte'
  import Select from '@/components/ui/Select.svelte'
  import { describeError } from '@/lib/errors'
  import { t } from '@/lib/i18n.svelte'
  import { createSSHKey, importSSHKey } from '@/lib/sshConnections.svelte'
  import { isPrivateKeyText, SSH_KEY_TYPE_OPTIONS } from '@/lib/sshPresentation'
  import { SSHKeyType, type SSHKey } from '@/types/ssh'

  interface Props {
    open: boolean
    mode: SSHKeyCreateMode
    onClose: () => void
    onCreated?: (key: SSHKey) => void
  }

  let { open, mode, onClose, onCreated }: Props = $props()

  let label = $state('')
  let keyType = $state<string>(SSHKeyType.Ed25519)
  let privateKey = $state('')
  let passphrase = $state('')
  let submitting = $state(false)
  let errorMessage = $state('')

  let importing = $derived(mode === 'import')
  let privateKeyInvalid = $derived(
    importing && privateKey.trim() !== '' && !isPrivateKeyText(privateKey),
  )

  $effect.pre(() => {
    if (open) return
    label = ''
    keyType = SSHKeyType.Ed25519
    privateKey = ''
    passphrase = ''
    errorMessage = ''
  })

  const submit = async () => {
    if (submitting) return
    if (importing && !isPrivateKeyText(privateKey)) {
      errorMessage = t('keys.privateKeyRequired')
      return
    }

    submitting = true
    errorMessage = ''
    try {
      const key = importing
        ? await importSSHKey({
            label: label.trim(),
            privateKey: privateKey.trim(),
            passphrase,
          })
        : await createSSHKey({ label: label.trim(), keyType, passphrase })
      onCreated?.(key)
      onClose()
    } catch (error) {
      errorMessage = describeError(error)
    } finally {
      submitting = false
    }
  }
</script>

<Modal
  {open}
  title={importing ? t('keys.importTitle') : t('keys.generateTitle')}
  dismissible={!submitting}
  onsubmit={submit}
  {onClose}
>
  <div class="space-y-5">
    {#if importing}
      <Field
        label={t('keys.privateKey')}
        for="ssh-key-private"
        error={privateKeyInvalid ? t('keys.privateKeyRequired') : ''}
      >
        <textarea
          id="ssh-key-private"
          rows="7"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          disabled={submitting}
          aria-invalid={privateKeyInvalid || undefined}
          placeholder={t('keys.privateKey')}
          bind:value={privateKey}
          class={[
            'block w-full resize-none rounded-md border bg-fill px-3 py-2 font-mono text-xs leading-relaxed text-white outline-none transition placeholder:text-muted-foreground/60 focus:bg-fill-hover disabled:opacity-60',
            privateKeyInvalid
              ? 'border-destructive/60'
              : 'border-border hover:border-line-strong focus:border-primary/50',
          ]}></textarea>
      </Field>
    {/if}

    <Field label={t('keys.name')} for="ssh-key-label" optional>
      <Input
        id="ssh-key-label"
        autocomplete="off"
        placeholder={t('keys.namePlaceholder')}
        disabled={submitting}
        bind:value={label}
      />
    </Field>

    {#if !importing}
      <Field label={t('keys.type')}>
        <div class="max-w-44">
          <Select
            label={t('keys.type')}
            bind:value={keyType}
            options={SSH_KEY_TYPE_OPTIONS}
            disabled={submitting}
          />
        </div>
      </Field>
    {/if}

    <Field
      label={t('keys.passphrase')}
      for="ssh-key-passphrase"
      hint={importing ? t('keys.importPassphraseHint') : ''}
      optional
    >
      <Input
        id="ssh-key-passphrase"
        type="password"
        autocomplete="off"
        disabled={submitting}
        bind:value={passphrase}
      />
    </Field>

    {#if errorMessage}
      <Alert variant="destructive" message={errorMessage} />
    {/if}
  </div>

  {#snippet footer()}
    <Button variant="ghost" size="sm" disabled={submitting} onclick={onClose}>
      {t('common.cancel')}
    </Button>
    <Button type="submit" size="sm" loading={submitting}>
      {importing ? t('keys.import') : t('keys.generate')}
    </Button>
  {/snippet}
</Modal>
