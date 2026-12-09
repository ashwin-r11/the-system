# The System

A private, self-hosted RPG life tracker: your habits become daily quests, and clearing them earns XP, levels, stats
and titles. It runs on your own laptop or PC, and your phones reach it over home Wi-Fi. It never goes on the public
internet. There's no telemetry and no third-party calls at runtime. One install is for one hero.

On the first login, **Ledger the archivist** runs a short retro dialog intro. It asks your name, class, time zone,
sleep and focus targets, which daily quests you want, a main goal and a motto, then opens your Status Window at
Level 0. You can change every answer later (Settings → **Run the intro again**, or edit things one by one).

- Content: [HERO_LORE.md](HERO_LORE.md), a generic starter world (quests, titles, regions, System lines). Rewrite it before the first run if you like.
- Design: [design/STYLE_GUIDE.md](design/STYLE_GUIDE.md).
- Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Phone checks: [docs/DEVICE_CHECKLIST.md](docs/DEVICE_CHECKLIST.md).

## Try it (Windows, macOS or Linux)

You need Python 3.12+ and Node 20+. Every command works the same in PowerShell and in a Linux shell.

```powershell
python tasks.py setup
```
```powershell
python tasks.py set-password
```
```powershell
python tasks.py serve
```

`set-password` asks for the password you'll log in with. `serve` builds the frontend, then runs one process on
port **8420**. Open http://localhost:8420, log in, and the intro starts.

| Command | What it does |
|---|---|
| `python tasks.py dev` | Backend with reload on 8420, plus the Vite dev server on 5173 (open 5173) |
| `python tasks.py test` | pytest and vitest |
| `python tasks.py check` | privacy check, lint (browser compat), build, bundle budget, tests |
| `python tasks.py e2e` | Playwright on iPhone 6s, iPhone 17 and a 2560×1600 laptop at 100/125/150/200% (uses its own temp data) |
| `python tasks.py backup` | SQLite backup now, into `data/backups/` |
| `python tasks.py restore FILE` | Restore a backup (stop the server first) |

The first `e2e` run needs browsers: `npx playwright install chromium webkit` inside `frontend/`.

## Phones on home Wi-Fi

The steps below are for Windows. On macOS or Linux, allow TCP 8420 in your firewall and use the machine's LAN IP.

1. Set your Wi-Fi network to **Private** in Windows (Settings → Network & internet → Wi-Fi → your network).
2. Allow the port once, in an **admin** PowerShell:

   ```powershell
   New-NetFirewallRule -DisplayName "The System (8420)" -Direction Inbound -Protocol TCP -LocalPort 8420 -Action Allow -Profile Private
   ```
3. Find the laptop's LAN address:

   ```powershell
   (Get-NetIPAddress -AddressFamily IPv4 -InterfaceAlias Wi-Fi).IPAddress
   ```
4. On the phone, open `http://<that-address>:8420`, log in, then use Share → **Add to Home Screen**.

The login stays on because anyone else on the Wi-Fi can reach the port. Changing the password logs every device out.
Open `http://<address>:8420/?debug=1` once on each phone to confirm its iOS version, DPR and effects tier.

## Your data

- `data/` holds the database (`system.db`), `backups/` (a nightly backup at 03:00 your time, the last 14 kept), `exports/` and `archive/`.
- `vault/` is your Obsidian vault. The Chronicle writes Day notes to `vault/The System/Days/YYYY/YYYY-MM-DD.md`.
  To read them, open Obsidian → **Open folder as vault** → pick `vault/`. Anything you write under `## My notes` in a Day note is kept when the app updates it.
- **Both folders are git-ignored, and `tasks.py check` fails if either is ever tracked.** Vite and the test runner don't watch them.
- Settings → Data & Vault has JSON export and import (import takes a backup first), Back up now, the vault path, Export all days, a zip download, and **New Game**.
  New Game takes a backup and a full export, then resets the hero to Level 0. Your lore edits stay.

## Configuration (environment variables)

| Variable | Default | Use |
|---|---|---|
| `SYSTEM_DATA_DIR` | `./data` | Database, backups, exports |
| `VAULT_EXPORT_DIR` | `./vault/The System` | Where Day notes go (can also be set in Settings) |
| `SYSTEM_PORT` / `SYSTEM_HOST` | `8420` / `0.0.0.0` | Listen address |
| `SYSTEM_LORE_PATH` | `./HERO_LORE.md` | Lore to seed from |
| `SYSTEM_TZ` | `UTC` | Time zone until the intro sets yours (IANA name, e.g. `Europe/Berlin`) |
| `SYSTEM_DEBUG` | off | Enables `/api/debug/shift` (time travel for testing) |

On Linux later, set the same variables in a systemd unit or a Docker env file. Deploying (Docker or systemd, plus Tailscale) is decided when the time comes.

## Using it

- **Tick a daily** on the Status Window: one tap, with XP feedback straight away. Tap again to undo.
- **Quick log:** the terminal icon in the top bar, or Ctrl+K. Try `sleep 7.5`, `deep 60 thesis`, `study 45`, `meditate 10`, `train pull`, `done rise`, `journal` or `help`.
- Sleep sets HP and deep work sets MP. Quests linked to a log clear themselves.
- Every number, quest, title and placeholder can be edited in **Settings**. Lore TODOs show up there as placeholders you fill in.
