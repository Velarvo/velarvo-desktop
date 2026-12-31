<script lang="ts">
  import { Terminal } from '@xterm/xterm'
  import type { Attachment } from 'svelte/attachments'
  import type { Terminal as TerminalSettings } from '@bindings/settings'
  import { t } from '@/lib/i18n.svelte'
  import { terminalOptions, themeOf } from '@/lib/terminalSettings.svelte'

  interface Props {
    settings: TerminalSettings
  }

  let { settings }: Props = $props()

  const theme = $derived(themeOf(settings))

  const ESC = '\x1b['
  const paint = (code: string, text: string) => `${ESC}${code}m${text}${ESC}0m`
  const prompt = `${paint('1;32', 'deploy@web-01')}:${paint('1;34', '~/app')}$ `
  const swatches = (base: number) =>
    Array.from({ length: 8 }, (_, i) => paint(String(base + i), '███')).join('')

  const SAMPLE = [
    `${prompt}ls`,
    `${paint('1;34', 'config')}  ${paint('1;34', 'logs')}  ${paint('1;32', 'deploy.sh')}  ${paint('1;36', 'current')}  ${paint('1;31', 'backup.tar.gz')}  README.md`,
    `${prompt}tail -n 2 logs/app.log`,
    `${paint('90', '12:04:31')} ${paint('32', 'INFO')}  GET /health ${paint('36', '200')} ${paint('35', '4ms')}`,
    `${paint('90', '12:04:32')} ${paint('33', 'WARN')}  retry ${paint('31', 'timeout')} upstream=api`,
    `${swatches(30)}${swatches(90)}`,
    prompt,
  ].join('\r\n')

  const mountPreview: Attachment<HTMLDivElement> = (node) => {
    const term = new Terminal({
      cols: 120,
      rows: 7,
      disableStdin: true,
    })
    term.open(node)
    // xterm draws no cursor until the terminal has had focus once
    term.textarea?.dispatchEvent(new FocusEvent('focus'))
    term.textarea?.dispatchEvent(new FocusEvent('blur'))
    term.write(SAMPLE)

    $effect(() => {
      Object.assign(term.options, {
        ...terminalOptions(settings),
        scrollback: 0,
        cursorInactiveStyle: settings.cursorStyle,
      })
    })

    return () => term.dispose()
  }
</script>

<figure class="overflow-hidden rounded-lg border border-line">
  <figcaption
    class="flex h-9 items-center justify-between gap-4 border-b border-line-subtle bg-fill px-4 text-xs"
  >
    <span class="font-medium text-fg-muted">
      {t('settings.terminal.preview')}
    </span>
    <span class="min-w-0 truncate text-muted-foreground">
      {theme.name} · {settings.fontFamily} · {settings.fontSize} px
    </span>
  </figcaption>
  <div
    inert
    aria-hidden="true"
    class="h-44 overflow-hidden px-4 py-3"
    style:background-color={theme.background}
  >
    <div {@attach mountPreview}></div>
  </div>
</figure>
