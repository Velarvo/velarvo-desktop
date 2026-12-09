# AGENTS.md

Instructions for AI coding agents working in this repository. Follow them in
addition to the user's requests; the user's explicit instructions win when they
conflict. Setup is in `README.md`.

## Project

Velarvo Desktop is a local-first developer workspace for SSH, SFTP, databases
and APIs. Go backend on Wails 3, Svelte 5 frontend. Today all user data lives
in an encrypted SQLite vault on the user's machine and the app talks to no
server of its own. Do not add network calls, telemetry or remote storage unless
the task asks for it.

## Commands

Run everything through the Wails task runner from the repo root.

| Command                | Use                                                     |
| ---------------------- | ------------------------------------------------------- |
| `wails3 task install`  | Install root and frontend dependencies from lockfiles   |
| `wails3 dev`           | Run the app with hot reload                             |
| `wails3 task check`    | Everything CI runs: format, lint, types, frontend build |
| `wails3 task fmt`      | Format Go and frontend code                             |
| `wails3 task bindings` | Regenerate `frontend/bindings` after changing a service |
| `wails3 task audit`    | Dependency vulnerability audit                          |

Faster checks inside `frontend/`: `bun run lint`, `bun run typecheck`,
`bun run format:check`, `bun run build`.

Use `bun` only. Never use npm, yarn or pnpm, and never edit `bun.lock` by hand.

## Layout

```
main.go                entry point, service registration
internal/<domain>/     one Go package per domain (vault, sshconn, files, …)
internal/db/migrations goose SQL migrations
frontend/src/
  components/ui/       shared UI primitives
  components/<area>/   feature components
  layout/              app shell: top bar, sidebar
  lib/                 state classes (*.svelte.ts) and helpers
  i18n/locales/        cs.json and en.json
frontend/bindings/     generated from Go, never edit
build/                 platform build assets
```

## How to work

- Read the surrounding code before changing it, and match its patterns, naming
  and file layout. Consistency with the codebase beats personal preference.
- Keep changes scoped to the task. No drive-by refactors, renames or
  reformatting of unrelated code.
- Reuse what exists before adding anything new: check `components/ui`, `lib`
  and the package you are in.
- Do not add dependencies, change tooling, CI or build config without asking.
- Never edit generated files: `frontend/bindings/**`, `frontend/dist/**`.
- Do not leave dead code, commented-out code, debug logging or TODOs.
- When something is ambiguous and the code does not answer it, ask.

## Go backend

- Each domain is a package exposing a `Service`, registered in `main.go`.
  Every exported method on a registered type becomes a frontend API. Keep
  internal helpers unexported or on unregistered types.
- Methods return `(T, error)`. Take `context.Context` first when the work can
  be cancelled or touches the database.
- Methods that read or write user data check `s.vault.Unlocked()` first.
  Records are encrypted with `vault.Seal` and decrypted with `vault.Open`;
  never store user data in plaintext.
- Errors the user can see are `apperr.New("DOMAIN_REASON", "message")`
  package-level variables, with a translation under `errors.<CODE>` in both
  locale files. Wrap other errors with context: `fmt.Errorf("list workspaces:
%w", err)`.
- Schema changes go in a new numbered goose file in `internal/db/migrations`.
  Never edit a migration that has shipped.
- New files are created with `0o600`, new directories with `0o750`.
- After changing a service signature, run `wails3 task bindings` and commit
  the result. CI fails on stale bindings.
- Code must pass `golangci-lint` with `.golangci.yml` and be formatted with
  `gofmt` and `goimports`.

## Frontend

### Svelte 5

- Runes only: `$props`, `$state`, `$derived`, `$effect`. Callback props
  (`onClose`) instead of `createEventDispatcher`, snippets instead of slots,
  `{@attach}` instead of `use:` actions. No `svelte/store`.
- Shared state lives in classes with `$state` fields in
  `src/lib/*.svelte.ts`. Use `$state.raw` for data that is replaced, never
  mutated.
- Imports use the aliases `@/`, `@bindings/` and `@events`.

### UI building blocks

- Use the primitives in `components/ui` instead of raw elements: `Button`,
  `IconButton`, `Input`, `SearchField`, `Select`, `Field`, `Modal`,
  `ConfirmDialog`, `PromptDialog`, `MenuItem`, `FloatingDropdown`, `Alert`.
- Tooltips use the `tooltip` attachment, never the `title` attribute.
- Style with Tailwind and the theme tokens from `src/index.css`
  (`surface-*`, `fill-*`, `line-*`, `fg-*`, `primary`). No hard-coded colours.
  Repeated values belong in a token.
- Size components to their pane with container queries (`@container`,
  `@max-sm:`), not the viewport.
- Scroll elements into view with `revealInScroller` from `@/lib/scroll`, not
  `scrollIntoView`.
- Respect reduced motion: `prefersReducedMotion` from `svelte/motion` and the
  durations in `@/lib/motion`.
- Every interactive element is reachable and usable by keyboard and has an
  accessible name.

### TypeScript

- Arrow functions, `import type` for types, no `any`, no non-null assertions
  (`!`). ESLint enforces these.
- Log through `logger` from `@/lib/logger`, not `console`.
- Show backend errors with `describeError` from `@/lib/errors`.
- Prettier formats everything: single quotes, no semicolons, trailing commas,
  80 columns.

### Text and translations

- Every user-visible string goes through `t()` from `@/lib/i18n.svelte`,
  including `aria-label`, tooltips and placeholders.
- Add every key to both `cs.json` and `en.json` in the same change, in the
  same position.
- Copy is short, plain and specific: say what the thing does. No marketing
  tone, no examples in descriptions, no dashes as sentence connectors.
  Placeholders name the field ("Project name"), never an example value.
- Use the `…` character for ellipses, never `...`.

## Comments

- Comment only the non-obvious why: a constraint, a workaround, a browser
  quirk. Never restate what the code does and never add section labels.
- Start with a lowercase letter and end without a period. Join two clauses
  with a semicolon.
- Keep them to one or two lines.

## Security

The vault (`internal/vault`) and SSH (`internal/sshconn`) are the most
sensitive parts of the app.

- Never log, print or send secrets: passwords, private keys, passphrases, the
  vault key or decrypted records.
- Do not change cryptographic primitives or parameters, key handling, or host
  key verification without an explicit request.
- Keep secrets in `memguard` buffers where the existing code does, and release
  them when done.
- Validate paths and inputs coming from the frontend in Go.

## Before you finish

1. Run `wails3 task check`, or at least lint, typecheck and build for the
   side you changed. Fix every error and warning.
2. If you changed a Go service, regenerate the bindings.
3. There is no automated test suite. For UI changes, say what should be
   checked by hand in the running app; never claim you verified behaviour you
   did not run.
4. Report what you changed and anything you left undone.

## Git

- Work happens on `dev`; releases are cut from `main` by release-please.
- Commit or push only when asked. Never force-push, rewrite history or skip
  hooks (`--no-verify`).
- Commit messages follow Conventional Commits, enforced by commitlint:
  `type(scope): summary`, header at most 100 characters. Types: `feat`, `fix`,
  `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`,
  `revert`. Scopes match the area: `ui`, `sftp`, `ssh`, `files`, `vault`,
  `deps`.
- Keep unrelated changes in separate commits.
