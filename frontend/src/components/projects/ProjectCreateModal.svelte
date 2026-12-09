<script lang="ts">
  import { ImagePlus, LoaderCircle, Trash2 } from '@lucide/svelte'
  import Alert from '@/components/ui/Alert.svelte'
  import Button from '@/components/ui/Button.svelte'
  import Field from '@/components/ui/Field.svelte'
  import Input from '@/components/ui/Input.svelte'
  import Modal from '@/components/ui/Modal.svelte'
  import { describeError } from '@/lib/errors'
  import { t } from '@/lib/i18n.svelte'
  import {
    ICON_ACCEPT,
    prepareProjectIcon,
    type PreparedIcon,
  } from '@/lib/projectIcon'
  import { createProject, type Project } from '@/lib/projects.svelte'

  interface Props {
    open: boolean
    onClose: () => void
    onCreated?: (detail: { project: Project }) => void
  }

  let { open, onClose, onCreated }: Props = $props()

  let name = $state('')
  let icon = $state<PreparedIcon | null>(null)
  let preparingIcon = $state(false)
  let submitting = $state(false)
  let errorMessage = $state('')
  let fileInput = $state<HTMLInputElement>()

  let busy = $derived(submitting || preparingIcon)
  let initial = $derived((name.trim()[0] ?? 'P').toUpperCase())

  const setIcon = (next: PreparedIcon | null) => {
    if (icon) URL.revokeObjectURL(icon.previewUrl)
    icon = next
  }

  $effect.pre(() => {
    if (open) return
    name = ''
    errorMessage = ''
    setIcon(null)
  })

  const iconErrors: Record<string, string> = {
    unsupported: 'projects.create.iconUnsupported',
    tooLarge: 'projects.create.iconTooLarge',
    canvas: 'projects.create.iconCanvasError',
  }

  let dragging = $state(false)

  const loadIcon = async (file: File) => {
    preparingIcon = true
    errorMessage = ''
    try {
      setIcon(await prepareProjectIcon(file))
    } catch (error) {
      const reason = error instanceof Error ? error.message : ''
      errorMessage = t(iconErrors[reason] ?? 'projects.create.iconFailed')
    } finally {
      preparingIcon = false
    }
  }

  const chooseIcon = (event: Event) => {
    const input = event.currentTarget as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (file) void loadIcon(file)
  }

  const hasFiles = (event: DragEvent) =>
    Boolean(event.dataTransfer?.types.includes('Files'))

  const onDragOver = (event: DragEvent) => {
    if (busy || !hasFiles(event)) return
    event.preventDefault()
    dragging = true
  }

  const onDragLeave = (event: DragEvent) => {
    const zone = event.currentTarget as HTMLElement
    if (!zone.contains(event.relatedTarget as Node | null)) dragging = false
  }

  const onDrop = (event: DragEvent) => {
    if (!hasFiles(event)) return
    event.preventDefault()
    dragging = false
    const file = event.dataTransfer?.files[0]
    if (file && !busy) void loadIcon(file)
  }

  const submit = async () => {
    if (busy) return
    if (!name.trim()) {
      errorMessage = t('projects.create.validation.nameRequired')
      return
    }

    submitting = true
    errorMessage = ''
    try {
      const project = await createProject({
        name: name.trim(),
        icon: icon ? { mime: icon.mime, data: icon.data } : undefined,
      })
      onCreated?.({ project })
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
  title={t('projects.create.title')}
  description={t('projects.create.subtitle')}
  dismissible={!busy}
  onsubmit={submit}
  {onClose}
>
  <div class="space-y-5">
    <div
      role="group"
      aria-label={t('projects.create.icon')}
      class={[
        'flex items-center gap-4 rounded-lg border p-3 transition-colors',
        dragging
          ? 'border-primary/60 bg-primary/[0.06]'
          : 'border-line-subtle bg-fill-subtle',
      ]}
      ondragover={onDragOver}
      ondragleave={onDragLeave}
      ondrop={onDrop}
    >
      <button
        type="button"
        class={[
          'group relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl transition outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed',
          icon
            ? 'ring-1 ring-line'
            : name.trim()
              ? 'bg-primary text-2xl font-black text-swatch-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]'
              : 'border border-dashed border-line-strong text-fg-subtle hover:border-primary/60 hover:text-primary',
        ]}
        aria-label={icon
          ? t('projects.create.changeIcon')
          : t('projects.create.chooseIcon')}
        disabled={busy}
        onclick={() => fileInput?.click()}
      >
        {#if icon}
          <img
            class="h-full w-full object-cover"
            src={icon.previewUrl}
            alt=""
          />
        {:else if name.trim()}
          {initial}
        {:else}
          <ImagePlus class="h-6 w-6" />
        {/if}

        {#if icon || name.trim() || preparingIcon}
          <span
            class={[
              'absolute inset-0 flex items-center justify-center bg-black/55 text-white transition-opacity',
              preparingIcon
                ? 'opacity-100'
                : 'opacity-0 group-hover:opacity-100',
            ]}
          >
            {#if preparingIcon}
              <LoaderCircle class="h-5 w-5 animate-spin" />
            {:else}
              <ImagePlus class="h-5 w-5" />
            {/if}
          </span>
        {/if}
      </button>

      <div class="min-w-0 flex-1">
        <p class="text-sm font-medium text-white">
          {t('projects.create.icon')}
        </p>
        <p class="mt-0.5 text-xs text-muted-foreground">
          {dragging
            ? t('projects.create.iconDrop')
            : preparingIcon
              ? t('projects.create.preparingIcon')
              : t('projects.create.iconHint')}
        </p>
        <div class="mt-2 flex items-center gap-1.5">
          <Button
            variant="secondary"
            size="xs"
            disabled={busy}
            onclick={() => fileInput?.click()}
          >
            {icon
              ? t('projects.create.changeIcon')
              : t('projects.create.chooseIcon')}
          </Button>
          {#if icon}
            <Button
              variant="ghost"
              size="xs"
              disabled={busy}
              onclick={() => setIcon(null)}
            >
              <Trash2 class="h-3 w-3" />
              {t('projects.create.removeIcon')}
            </Button>
          {/if}
        </div>
      </div>
    </div>

    <Field label={t('projects.create.name')} for="project-name">
      <Input
        id="project-name"
        placeholder={t('projects.create.namePlaceholder')}
        autocomplete="off"
        disabled={submitting}
        bind:value={name}
      />
    </Field>

    {#if errorMessage}
      <Alert variant="destructive" message={errorMessage} />
    {/if}
  </div>

  <input
    bind:this={fileInput}
    class="hidden"
    type="file"
    accept={ICON_ACCEPT}
    onchange={chooseIcon}
  />

  {#snippet footer()}
    <Button variant="ghost" size="sm" disabled={busy} onclick={onClose}>
      {t('common.cancel')}
    </Button>
    <Button
      type="submit"
      size="sm"
      loading={submitting}
      disabled={preparingIcon}
    >
      {submitting ? t('projects.create.creating') : t('projects.create.create')}
    </Button>
  {/snippet}
</Modal>
