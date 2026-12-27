<script lang="ts">
  import { untrack } from 'svelte'
  import { fade, scale, slide } from 'svelte/transition'
  import { cubicOut } from 'svelte/easing'
  import { prefersReducedMotion } from 'svelte/motion'
  import { Eye, RotateCw, Server } from '@lucide/svelte'
  import Button from '@/components/ui/Button.svelte'
  import OsIcon from '@/components/ui/OsIcon.svelte'
  import { tooltip } from '@/components/ui/tooltip'
  import { t } from '@/lib/i18n.svelte'
  import {
    emptyConnectProgress,
    SSHConnectPhase,
    SSH_CONNECT_PHASES,
    SSHTerminalStatus,
    type SSHConnection,
    type SSHConnectProgress,
  } from '@/types/ssh'

  interface Props {
    status: SSHTerminalStatus
    errorMessage?: string
    connection?: SSHConnection | null
    progress?: SSHConnectProgress
    phaseLabels?: Partial<Record<SSHConnectPhase, [string, string]>>
    dismissible?: boolean
    onReconnect?: () => void
  }

  let {
    status,
    errorMessage = '',
    connection = null,
    progress = emptyConnectProgress(),
    phaseLabels = {},
    dismissible = true,
    onReconnect,
  }: Props = $props()

  // an instant failure would otherwise only flash the connecting state
  const MIN_CONNECTING_MS = 650

  interface Snapshot {
    status: SSHTerminalStatus
    progress: SSHConnectProgress
    errorMessage: string
  }

  const snapshot = (): Snapshot => ({ status, progress, errorMessage })

  let shown = $state<Snapshot>(untrack(snapshot))
  let connectingSince = performance.now()

  const isPending = (value: Snapshot): boolean =>
    value.status === SSHTerminalStatus.Connecting &&
    value.progress.failedAt === null

  $effect.pre(() => {
    const next = snapshot()
    const current = untrack(() => shown)

    if (isPending(next)) {
      if (!isPending(current)) {
        connectingSince = performance.now()
      }
      shown = next
      return
    }

    const wait = MIN_CONNECTING_MS - (performance.now() - connectingSince)
    const holding =
      isPending(current) &&
      next.status !== SSHTerminalStatus.Open &&
      wait > 0 &&
      !prefersReducedMotion.current

    if (!holding) {
      shown = next
      return
    }

    const timer = setTimeout(() => (shown = next), wait)
    return () => clearTimeout(timer)
  })

  let dismissed = $state(false)

  $effect.pre(() => {
    if (shown.status) {
      dismissed = false
    }
  })

  let isConnecting = $derived(shown.status === SSHTerminalStatus.Connecting)
  let isError = $derived(shown.status === SSHTerminalStatus.Error)
  let visible = $derived(
    shown.status !== SSHTerminalStatus.Open && !(dismissible && dismissed),
  )

  let motion = $derived(!prefersReducedMotion.current)

  const DEFAULT_PHASE_LABEL: Record<SSHConnectPhase, [string, string]> = {
    [SSHConnectPhase.Channel]: ['ssh.phaseChannel', 'Secure channel'],
    [SSHConnectPhase.Session]: ['ssh.phaseSession', 'Shell session'],
  }

  type PhaseState = 'done' | 'active' | 'failed' | 'pending'

  const phaseState = (
    phase: SSHConnectPhase,
    value: SSHConnectProgress,
    connecting: boolean,
  ): PhaseState => {
    if (value.failedAt === phase) return 'failed'
    if (value.timings[phase] !== undefined) return 'done'
    if (!connecting) return 'pending'
    if (value.current === phase) return 'active'
    if (value.current === null && phase === SSH_CONNECT_PHASES[0]) {
      return 'active'
    }
    return 'pending'
  }

  const formatMs = (ms: number): string =>
    ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`

  let steps = $derived(
    SSH_CONNECT_PHASES.map((phase) => ({
      phase,
      state: phaseState(phase, shown.progress, isConnecting),
      timing: shown.progress.timings[phase],
      label: phaseLabels[phase] ?? DEFAULT_PHASE_LABEL[phase],
    })),
  )

  let tone = $derived(isError ? 'error' : isConnecting ? 'live' : 'idle')

  let title = $derived(
    connection?.name || connection?.host || t('ssh.terminal', 'Terminal'),
  )

  let target = $derived(
    connection
      ? `${connection.username}@${connection.host}:${connection.port}`
      : '',
  )

  let headline = $derived(
    isError
      ? t('ssh.connectionError', 'Connection error')
      : isConnecting
        ? t('ssh.connecting', 'Connecting…')
        : t('ssh.closed', 'Closed'),
  )

  let hint = $derived(
    !isConnecting && !isError
      ? t(
          'ssh.closedHint',
          'The remote shell ended. Reconnect to start a new session.',
        )
      : '',
  )
</script>

{#if visible}
  <div
    class="overlay absolute inset-0 z-10 flex overflow-hidden p-3 backdrop-blur-[3px] @sm:p-6"
    style="background: color-mix(in srgb, var(--color-surface-canvas) 82%, transparent)"
    role="status"
    aria-live="polite"
    aria-busy={isConnecting}
    transition:fade={{ duration: motion ? 180 : 0 }}
  >
    <div
      class="card tone-{tone} relative m-auto flex max-h-full w-full max-w-[22rem] flex-col overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-2xl shadow-black/50"
      transition:scale={{
        duration: motion ? 220 : 0,
        start: 0.96,
        opacity: 0,
        easing: cubicOut,
      }}
    >
      <span class="glow glow-live" aria-hidden="true"></span>
      <span class="glow glow-error" aria-hidden="true"></span>

      <div
        class="relative min-h-0 overflow-y-auto overscroll-contain px-5 pt-6 pb-5 @sm:px-6 @sm:pt-7"
      >
        <div class="flex flex-col items-center text-center">
          <span class="tile" aria-hidden="true">
            <span class={['tile-ring', isConnecting && motion && 'spinning']}
            ></span>
            <span class="tile-face">
              {#if connection?.os}
                <OsIcon os={connection.os} size={20} />
              {:else}
                <Server size={19} strokeWidth={1.8} />
              {/if}
            </span>
          </span>

          <span
            class="mt-4 block max-w-full truncate text-[15px] font-semibold text-white"
          >
            {title}
          </span>
          {#if target}
            <span
              class="mt-1 block max-w-full truncate font-mono text-[11.5px] text-fg-subtle"
            >
              {target}
            </span>
          {/if}

          <span class="headline mt-5 grid text-[13px] font-medium">
            {#key headline}
              <span
                class="col-start-1 row-start-1 {isError
                  ? 'text-red-300'
                  : isConnecting
                    ? 'text-fg-muted'
                    : 'text-fg-subtle'}"
                in:fade={{ duration: motion ? 220 : 0, delay: motion ? 60 : 0 }}
                out:fade={{ duration: motion ? 120 : 0 }}
              >
                {headline}
              </span>
            {/key}
          </span>
        </div>

        <ol
          class="steps mt-4 grid gap-2"
          style="grid-template-columns: repeat({steps.length}, minmax(0, 1fr))"
        >
          {#each steps as step (step.phase)}
            <li class="step step-{step.state} min-w-0">
              <span class="bar" aria-hidden="true">
                <span class="fill"></span>
                <span class={['sweep', motion && 'running']}></span>
              </span>
              <span
                class="mt-2 flex items-baseline justify-center gap-1.5 text-[11.5px]"
              >
                <span class="label truncate">{t(...step.label)}</span>
                {#if step.timing !== undefined}
                  <span
                    class="shrink-0 font-mono text-[10.5px] tabular-nums text-fg-subtle"
                    in:fade={{ duration: motion ? 200 : 0 }}
                  >
                    {formatMs(step.timing)}
                  </span>
                {/if}
              </span>
            </li>
          {/each}
        </ol>

        {#if !isConnecting}
          <div
            transition:slide={{ duration: motion ? 260 : 0, easing: cubicOut }}
          >
            <div
              class="pt-5"
              in:fade={{ duration: motion ? 220 : 0, delay: motion ? 80 : 0 }}
            >
              {#if isError && shown.errorMessage}
                <p
                  class="line-clamp-3 rounded-lg border border-line-subtle bg-fill px-3 py-2.5 font-mono text-[11px] leading-relaxed break-words select-text text-fg-muted"
                  {@attach tooltip({
                    content: shown.errorMessage,
                    overflowOnly: true,
                  })}
                >
                  {shown.errorMessage}
                </p>
              {:else if hint}
                <p
                  class="text-center text-[12.5px] leading-relaxed text-fg-subtle"
                >
                  {hint}
                </p>
              {/if}

              <div class="mt-4 flex flex-wrap gap-2">
                <Button
                  size="md"
                  class="min-w-0 flex-[1_1_9rem]"
                  onclick={() => onReconnect?.()}
                >
                  <RotateCw size={15} strokeWidth={2.2} />
                  {t('ssh.reconnect', 'Reconnect')}
                </Button>
                {#if dismissible}
                  <Button
                    variant="secondary"
                    size="md"
                    class="min-w-0 flex-[1_1_6rem]"
                    onclick={() => (dismissed = true)}
                  >
                    <Eye size={15} strokeWidth={2} />
                    {t('ssh.viewOutput', 'Output')}
                  </Button>
                {/if}
              </div>
            </div>
          </div>
        {/if}
      </div>
    </div>
  </div>
{:else if dismissible && shown.status !== SSHTerminalStatus.Open}
  <button
    type="button"
    class="absolute right-3 bottom-3 z-10 inline-flex items-center gap-2 rounded-full border border-border bg-surface-raised/95 py-2 pr-4 pl-3.5 text-xs font-medium text-muted-foreground shadow-lg shadow-black/50 backdrop-blur-sm transition hover:border-white/20 hover:text-white"
    transition:fade={{ duration: motion ? 160 : 0 }}
    onclick={() => (dismissed = false)}
  >
    <span
      class="h-1.5 w-1.5 rounded-full {isError
        ? 'bg-red-400'
        : 'bg-muted-foreground'}"
    ></span>
    {headline}
  </button>
{/if}

<style>
  .overlay {
    container-type: size;
  }

  @container (max-height: 20rem) {
    .steps {
      display: none;
    }
  }

  .glow {
    position: absolute;
    top: -7rem;
    left: 50%;
    width: 18rem;
    height: 12rem;
    translate: -50% 0;
    border-radius: 9999px;
    opacity: 0;
    pointer-events: none;
    transition: opacity 450ms ease;
  }

  .glow-live {
    background: radial-gradient(
      closest-side,
      rgb(var(--color-primary-rgb) / 0.14),
      transparent
    );
  }

  .glow-error {
    background: radial-gradient(
      closest-side,
      rgb(248 113 113 / 0.12),
      transparent
    );
  }

  .tone-live .glow-live,
  .tone-error .glow-error {
    opacity: 1;
  }

  .tile {
    position: relative;
    display: block;
    flex: none;
    width: 3.25rem;
    height: 3.25rem;
    overflow: hidden;
    border-radius: 0.95rem;
    background-color: rgb(255 255 255 / 0.1);
    transition: background-color 400ms ease;
  }

  .tone-live .tile {
    background-color: rgb(var(--color-primary-rgb) / 0.18);
  }

  .tone-error .tile {
    background-color: rgb(248 113 113 / 0.35);
  }

  .tile-ring {
    position: absolute;
    inset: -50%;
    background: conic-gradient(
      from 0deg,
      transparent 0deg,
      transparent 200deg,
      rgb(var(--color-primary-rgb) / 0.25) 280deg,
      rgb(var(--color-primary-rgb)) 360deg
    );
    opacity: 0;
    transition: opacity 400ms ease;
  }

  .tile-ring.spinning {
    opacity: 1;
    animation: orbit 1.4s linear infinite;
  }

  .tile-face {
    position: absolute;
    inset: 1px;
    display: grid;
    place-items: center;
    border-radius: calc(0.95rem - 1px);
    background-color: var(--color-surface-raised);
    box-shadow: inset 0 0 0 2rem rgb(255 255 255 / 0.04);
    color: var(--color-fg-muted);
    transition:
      color 400ms ease,
      box-shadow 400ms ease;
  }

  .tone-live .tile-face {
    box-shadow: inset 0 0 0 2rem rgb(var(--color-primary-rgb) / 0.07);
    color: var(--color-primary);
  }

  .tone-error .tile-face {
    box-shadow: inset 0 0 0 2rem rgb(248 113 113 / 0.07);
    color: rgb(252 165 165);
  }

  .bar {
    position: relative;
    display: block;
    height: 3px;
    overflow: hidden;
    border-radius: 9999px;
    background: rgb(255 255 255 / 0.07);
  }

  .fill {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: var(--color-primary);
    transform: scaleX(0);
    transform-origin: left;
    transition:
      transform 450ms cubic-bezier(0.22, 1, 0.36, 1),
      background-color 300ms ease;
  }

  .step-done .fill,
  .step-failed .fill {
    transform: scaleX(1);
  }

  .step-failed .fill {
    background: rgb(248 113 113);
  }

  .sweep {
    position: absolute;
    inset: 0;
    width: 45%;
    border-radius: inherit;
    background: linear-gradient(
      90deg,
      transparent,
      rgb(var(--color-primary-rgb) / 0.95),
      transparent
    );
    opacity: 0;
    translate: -100% 0;
    transition: opacity 250ms ease;
  }

  .step-active .sweep {
    opacity: 1;
  }

  .step-active .sweep.running {
    animation: sweep 1.3s cubic-bezier(0.45, 0, 0.25, 1) infinite;
  }

  .step-active .sweep:not(.running) {
    width: 100%;
    translate: 0 0;
    opacity: 0.5;
  }

  .label {
    color: var(--color-fg-subtle);
    transition: color 300ms ease;
  }

  .step-active .label,
  .step-done .label {
    color: var(--color-fg-muted);
  }

  .step-failed .label {
    color: rgb(252 165 165);
  }

  @keyframes orbit {
    to {
      rotate: 360deg;
    }
  }

  @keyframes sweep {
    from {
      translate: -100% 0;
    }
    to {
      translate: 225% 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .tile-ring,
    .sweep {
      animation: none;
    }
  }
</style>
