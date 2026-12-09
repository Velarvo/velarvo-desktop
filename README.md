<div align="center">

<img src="frontend/src/assets/logos/main.png" alt="Velarvo" width="128" height="128">

# Velarvo Desktop

**Everyday developer tools in one desktop app.**

[![CI](https://github.com/Velarvo/velarvo-desktop/actions/workflows/ci.yml/badge.svg?branch=dev)](https://github.com/Velarvo/velarvo-desktop/actions/workflows/ci.yml)
[![Security](https://github.com/Velarvo/velarvo-desktop/actions/workflows/security.yml/badge.svg?branch=dev)](https://github.com/Velarvo/velarvo-desktop/actions/workflows/security.yml)
![Platforms](https://img.shields.io/badge/platforms-macOS%20%7C%20Windows%20%7C%20Linux-0a0f0d)

[Download](https://github.com/Velarvo/velarvo-desktop/releases/latest) ·
[Changelog](CHANGELOG.md)

</div>

---

For now, Velarvo is a set of tools for developers and IT professionals: SSH
terminals, file transfer, and a manager for SSH keys and credentials. Database
and API tools come next. Everything is stored on your computer in a vault
encrypted with your master password. You need no account and the app sends no
telemetry.

## Features

- **SSH terminals.** Open sessions in tabs and arrange them side by side or
  stacked in split panes. Connection progress and errors are shown step by step.
- **File transfer.** Browse your computer and the server in two panes. Drag
  files between them, create, rename and delete files and folders, and preview
  text files and images without downloading them.
- **SSH keys.** Generate new keys or import existing ones and attach them to
  connections.
- **Projects and workspaces.** Group servers and credentials by project and
  split each project into environments.
- **Encrypted vault.** Data is encrypted with AES-256-GCM under a key derived
  from your master password with Argon2id. Lock it at any time; it also locks
  when you quit the app.
- **Cross-platform.** Native builds for macOS, Windows and Linux, in English
  and Czech.

### On the roadmap

- Database connections
- API client

## Installation

Download the latest version from the
[Releases](https://github.com/Velarvo/velarvo-desktop/releases/latest) page.

| Platform | Download                                     |
| -------- | -------------------------------------------- |
| macOS    | Universal `.dmg` (Apple silicon and Intel)   |
| Windows  | `-installer.exe`, or a portable `.zip` (x64) |
| Linux    | AppImage, `.deb` or `.rpm` (x86_64)          |

### Unsigned builds

Releases are not code-signed yet, so your system will warn you the first time
you open the app.

- **macOS:** open the app once, then go to **System Settings → Privacy &
  Security** and choose **Open Anyway**.
- **Windows:** in the SmartScreen dialog, choose **More info → Run anyway**.
- **Linux:** make the AppImage executable with `chmod +x Velarvo-*.AppImage`.

Every release includes a `SHA256SUMS.txt`. To check that a download is intact,
run this in the folder with the downloaded files:

```sh
shasum -a 256 -c SHA256SUMS.txt --ignore-missing   # macOS
sha256sum -c SHA256SUMS.txt --ignore-missing       # Linux
```

Signed and notarized builds are planned.

## Security and privacy

- Your data never leaves your device. The app has no server of its own.
- Projects, connections, passwords and private keys are stored encrypted and
  cannot be read without your master password.
- Unknown SSH hosts are remembered on first connect, and a changed host key is
  rejected.

Found a vulnerability? Please report it privately through
[GitHub security advisories](https://github.com/Velarvo/velarvo-desktop/security/advisories/new)
instead of opening a public issue.

## Local development

### Requirements

| Tool          | Version                                                    |
| ------------- | ---------------------------------------------------------- |
| Go            | 1.27 (toolchain pinned in `go.mod`)                        |
| Bun           | see `.bun-version`                                         |
| Wails CLI     | same version as `github.com/wailsapp/wails/v3` in `go.mod` |
| golangci-lint | v2.15+                                                     |

Install the Wails CLI at the version the app uses:

```sh
go install github.com/wailsapp/wails/v3/cmd/wails3@$(go list -m -f '{{.Version}}' github.com/wailsapp/wails/v3)
wails3 doctor
```

On Linux, also install GTK4 and WebKitGTK 6.0
(`libgtk-4-dev libwebkitgtk-6.0-dev pkg-config build-essential` on
Debian/Ubuntu).

### Getting started

```sh
git clone git@github.com:Velarvo/velarvo-desktop.git
cd velarvo-desktop
wails3 task install   # install dependencies
wails3 dev            # run with hot reload
```

### Common tasks

| Command                | What it does                                        |
| ---------------------- | --------------------------------------------------- |
| `wails3 dev`           | Run the app with hot reload                         |
| `wails3 build`         | Build for your platform into `bin/`                 |
| `wails3 package`       | Build an installable package                        |
| `wails3 task check`    | Run every check CI runs                             |
| `wails3 task fmt`      | Format Go and frontend code                         |
| `wails3 task bindings` | Regenerate frontend bindings after changing Go APIs |

`wails3 task --list` shows all tasks. Git hooks format and lint staged files on
commit and type-check the frontend on push.

## Contributing

1. Branch off `dev` and keep each pull request focused on one change.
2. Run `wails3 task check` before you push.
3. Write commit messages in the
   [Conventional Commits](https://www.conventionalcommits.org) format, such as
   `feat(sftp): resume interrupted uploads`.

Rules for code style, UI text and security are in [AGENTS.md](AGENTS.md). They
apply to people and AI coding agents alike.

## Built with

[Wails 3](https://v3.wails.io) · [Go](https://go.dev) ·
[Svelte 5](https://svelte.dev) · [Tailwind CSS](https://tailwindcss.com) ·
[xterm.js](https://xtermjs.org) · [SQLite](https://sqlite.org)
