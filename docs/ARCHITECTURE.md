# The System — Architecture

Content: `HERO_LORE.md` (a generic starter world). Each player's own details come from the in-app intro.

---

## 1. Shape of the system

```
 phone / laptop browser
        │  http://<laptop-LAN-IP>:8420   (later: https://<server>.ts.net via Tailscale)
        ▼
 ┌──────────────────────── one process: uvicorn (1 worker) ───────────────────────┐
 │ FastAPI                                                                         │
 │  /api/*   → routers → services (load facts from DB) → game/ (pure functions)    │
 │                                    └→ write ledger events + snapshot            │
 │  /*       → built frontend (frontend/dist), SPA fallback to index.html          │
 │  background: lazy daily generation, nightly backup, journal export to vault/   │
 └──────────────┬───────────────────────────────────────┬─────────────────────────┘
                ▼                                       ▼
        data/system.db (SQLite, WAL)            vault/The System/Days/YYYY/…md
        data/backups/  data/exports/            (Obsidian vault: open vault/ in Obsidian)
```

**Now:** it runs on the Windows laptop. The phones reach it over home Wi-Fi.
**Later:** the same code runs on the Linux server. The paths come from environment variables, and nothing is
Windows-specific. Docker vs systemd, and Tailscale, are decided at deploy time.

---

## 2. Stack

| Layer | Choice | Version (checked 2026-12-09) | Notes |
|---|---|---|---|
| Runtime | Python | 3.12 (laptop has 3.12.10) | venv at `.venv/` |
| API | FastAPI + uvicorn | latest | one worker |
| ORM / DB | SQLModel (SQLAlchemy 2) + SQLite WAL | latest | `PRAGMA journal_mode=WAL; foreign_keys=ON; busy_timeout=5000` |
| Migrations | Alembic | latest | every schema change; applied migrations are never edited |
| Seed parsing | PyYAML (`safe_load`) | latest | from `HERO_LORE.md` fenced blocks |
| Auth | argon2-cffi | latest | single password hash |
| Tests (py) | pytest + freezegun (or an injected clock) | latest | game math, seeding, API contract |
| Node | Node 24 (laptop has 24.18) | — | Vite 8 needs ≥ 20.19 |
| UI | React 19 + TypeScript (strict) | react 19.3.x | no stated browser floor that excludes Safari 15.4; the compat lint checks our code |
| Router | React Router **7** (declarative mode) | 7.18.x | v8 is new and ESM/data-router focused; 7 is enough for 12 lazy routes |
| Build | Vite 8 + `@vitejs/plugin-react` | vite 8.4.x | **default target is Safari 16.4**, so we override it (see §6) |
| CSS | Tailwind CSS **3.4.19** (pinned `~3.4.19`) + PostCSS + autoprefixer | — | **not v4** (v4 needs Safari 16.4) |
| Icons | `pixelarticons` (React components), `@hugeicons/react` + `@hugeicons/core-free-icons` for gaps | 2.4.x / 1.1.x / 4.4.x | MIT, tree-shaken |
| Fonts | `@fontsource/departure-mono`, `@fontsource/jetbrains-mono`, `@fontsource/ibm-plex-sans` | 5.x | OFL, woff2, only the weights we use |
| Animation | **CSS keyframes + a small `MomentQueue` sequencer (our code). No Motion/Framer Motion** | — | see the decision below |
| Sound | Web Audio API, synthesised (our code). **No Howler** | — | zero audio files |
| Lint | ESLint 9 + `eslint-plugin-compat` 7; stylelint + `stylelint-no-unsupported-browser-features` 8 | — | fail the build on unsupported APIs or CSS |
| Tests (web) | Vitest (parser, tier detection, sequencer) + Playwright (device projects) | latest | |

### Proposed changes from the spec's recommended stack (please confirm)

1. **No Framer Motion / Motion.** The current `motion` (v15) doesn't publish a minimum Safari version, and its docs
   say it builds on the Web Animations API and ScrollTimeline. I can't verify it on Safari 15.4 without the
   phone. Every moment in the style guide uses `transform` and `opacity` with `steps()`, which CSS does natively
   and the pixel look actually wants. A ~150-line sequencer that adds and removes classes and waits for
   `animationend` covers the orchestration (queueing, tap-to-skip, tiers). It also saves about 35 KB gzipped from the
   250 KB budget. If a later moment really needs springs, we revisit it then.
2. **No Howler.** Sounds are synthesised chiptune via plain Web Audio (Safari 15 supports it unprefixed).
3. **React Router 7 instead of the newest 8.** It's mature and simpler, and either would work.
4. **A Python task runner instead of shell scripts** (§8), so the same commands work in PowerShell and on Linux.

---

## 3. Folder layout

```
status_window/
├─ HERO_LORE.md · README.md · CHANGELOG.md · CREDITS.md
├─ .gitignore · .gitattributes · .env.example
├─ tasks.py                       cross-platform task runner: setup, dev, serve, test, build, backup, set-password …
├─ backend/
│  ├─ pyproject.toml              deps + pytest config (testpaths = backend/tests)
│  ├─ alembic.ini · migrations/
│  ├─ app/
│  │  ├─ main.py                  app factory, static files + SPA fallback, startup (migrate, seed, scheduler)
│  │  ├─ settings.py              env: DATA_DIR, VAULT_EXPORT_DIR, HOST, PORT, SYSTEM_TZ (default; the intro can change it), DEBUG
│  │  ├─ db.py                    engine, WAL pragmas, session
│  │  ├─ clock.py                 now_utc(), day_ist(); injectable for tests and the debug time-travel
│  │  ├─ models/                  SQLModel tables (one module per area)
│  │  ├─ api/                     routers: auth, hero, quests, logs, journal, config, content, settings, data, debug
│  │  ├─ services/                DB ↔ game glue: completion, daily_gen, seeding, reset, backup, export_import, vault_journal
│  │  ├─ game/                    PURE (no web, no DB imports)
│  │  │  ├─ defaults.yaml         every number (curves, XP caps, loot odds, buff effects, HP/MP targets, tiers)
│  │  │  ├─ config.py             typed GameConfig (pydantic): defaults ⊕ overrides from the DB, validated
│  │  │  ├─ curves.py resources.py quests.py loot.py buffs.py ranks.py ledger.py streaks.py
│  │  │  └─ parser.py             command-palette grammar ("sleep 7.5", "deep 90 lean"); later reused by POST /api/log
│  │  └─ seed/lore.py             extract ```yaml blocks from HERO_LORE.md → typed records
│  └─ tests/                      test_curves, test_pacing, test_resources, test_daily_gen, test_seed_idempotent,
│                                 test_fresh_start, test_ledger_undo, test_idempotency, test_ist_boundary, test_reset …
├─ frontend/
│  ├─ package.json                browserslist; scripts: dev, build, lint, test, e2e
│  ├─ vite.config.ts · tailwind.config.cjs · postcss.config.cjs · eslint.config.js · .stylelintrc.json
│  ├─ playwright.config.ts        projects: iphone-6s, iphone-17, legion-100, legion-125, legion-150, legion-200
│  ├─ index.html                  viewport-fit=cover, apple-touch-icon, standalone meta
│  ├─ public/                     manifest.webmanifest, icons (180×180 touch icon), favicon
│  └─ src/
│     ├─ main.tsx · App.tsx · routes.tsx (lazy pages)
│     ├─ api/                     fetch client (credentials, CSRF header, error → System message), types
│     ├─ state/                   hero store (useSyncExternalStore), optimistic quest ticks, settings
│     ├─ ui/                      the kit: SystemWindow, Tile, XpBar, ResourceBar, StatBadge, RankBadge, QuestCard,
│     │                           SystemMessage, BuffChip, Countdown, DitherCard, TodoField, BottomNav, LeftRail …
│     ├─ moments/                 MomentQueue, AwakeningOverlay, LevelUpOverlay, LootReveal (Ph2), RankUpOverlay (Ph2)
│     ├─ fx/                      tier detection, html classes, Comfort, pixel-size snapping (--px-* from devicePixelRatio)
│     ├─ sound/                   synth.ts (Web Audio voices), unlock-on-first-tap
│     ├─ styles/                  tokens.css (CSS variables), base.css, fonts.css
│     ├─ assets/sprites/          artificer.png (64×64 strip, 2 frames), village map vignette + dither patterns (SVG)
│     ├─ pages/                   Status, Quests, Chronicle, Settings (Phase 1); the rest in later phases
│     └─ dev/                     DebugOverlay (?debug=1), TypeTest (/dev/type)
│  └─ tests/e2e/
├─ design/  STYLE_GUIDE.md · sprites/ (source pixel maps)
├─ docs/    ARCHITECTURE.md · API.md (Phase 3) · DEVICE_CHECKLIST.md
├─ data/    ⛔ gitignored: system.db, backups/, exports/, archive/, secrets
└─ vault/   ⛔ gitignored: the Obsidian vault; the app writes to vault/The System/
```

### Keeping `data/` and `vault/` private and unscanned

- `.gitignore`: `data/`, `vault/`, `.venv/`, `node_modules/`, `frontend/dist/`, `*.db*`, `.env`,
  `playwright-report/`, `test-results/`. A `git check-ignore` test in `tasks.py check` asserts both folders are
  ignored, so a later `.gitignore` edit can't silently leak them.
- Vite: `server.watch.ignored: ['**/vault/**', '**/data/**']`, and Vite's root is `frontend/`, so it never crawls the repo root.
- uvicorn `--reload` watches only `backend/app`. pytest `testpaths` is `backend/tests`. Tailwind `content` is
  `frontend/src/**` and `frontend/index.html` only. ESLint and stylelint run only on `frontend/src`.
- ripgrep-based tools (including Claude Code's search) respect `.gitignore`.

---

## 4. Data model

Times are stored in **UTC**. Every "today" is the local day in the player's time zone (stored in columns named `day_ist` for historical reasons, as a `YYYY-MM-DD` string). IDs are created by the
**server** (lore ids such as `d_sleep` for content; ULIDs for events), because `crypto.randomUUID` doesn't exist over plain HTTP.

### 4.1 Content (seeded from lore, editable in the app)

Every content row has `source ('lore'|'user')`, `user_modified bool` and `needs_input bool` (for TODOs). Seeding
upserts by `id` and never overwrites a field when `user_modified` is set.

| Table | Key fields |
|---|---|
| `hero` | single row: name, class, title_id, rank (null = Unranked), region_id, journey_start, home, born_year, height_cm, body_targets (json) |
| `stat` | code (STR…CHA), name, meaning, colour |
| `region` | id, order, name, subtitle, dates, rank_on_clear, description, state (locked/active/cleared) |
| `gate_item` | id, region_id, text, auto_rule (string from lore, evaluated by `game/ranks.py`), done_at, done_by (manual/auto) |
| `quest_template` | id, kind (daily/weekly/recurring), title, flavour, flavour_by_weekday json, stat, secondary_stat, xp, xp_by_weekday json, stat_by_weekday json, crystals, completion json, day, every, active, in_recovery_week |
| `quest` | instance or one-off: id, template_id?, type (daily/weekly/main/side/gate), region_id, title, flavour, primary_stat, secondary_stat, xp, crystals, due_date, completion_kind, target_value, status, day_ist (for generated), stacking json (side), completed_at |
| `weapon`, `weapon_level_req` | id, name, skill; (weapon_id, level, text, needs_input) |
| `title` | id, title, unlock_rule, unlock_text |
| `achievement` | (reuses `titles_and_achievements`; kept separate for Phase 2 money milestones) |
| `buff_rule` | id, type, name, rule, effect, cleanse |
| `reward_item` | id, name, price |
| `party_class` | id, name, role, gives, recruit |
| `treasury_target` | id, name, target_formula / target_inr, milestones json, note, needs_input |
| `system_line` | key, template |
| `countdown` | id, label, date, kind (since/until), sort |
| `schedule_block` | weekday/weekend, time, block — from `weekday_schedule`; feeds the **Next event** panel |
| `scroll` | title, url, region_id |
| `game_config_override` | key (dotted path), value json, updated_at. **Every number in the game is editable**: defaults live in `game/defaults.yaml`, and an override row wins. The UI shows "default: 50 · yours: 60 · reset" |

### 4.2 Progress (cleared by New Game)

| Table | Key fields |
|---|---|
| `ledger_event` | id, created_at_utc, day_ist, source (quest/loot/level_reward/gate/review/manual/reward_purchase), source_id, hero_xp, stat, stat_xp, crystals, multiplier, note, reversed_by. **Append-only. The source of truth for XP, stats, levels and Crystals** |
| `hero_snapshot` | cached totals derived from the ledger (level, xp, stat xps, crystals, rank, title); `rebuild_snapshot()` recreates it |
| `quest_completion` | id, quest_id, day_ist, idempotency_key (unique), value, ledger_event_ids json, undone_at |
| `activity_log` | id, kind (sleep/deep_work/training/meditation/study/spend/save/relapse/weight/…), day_ist, value, unit, tag, note, created_at_utc |
| `journal_entry` | day_ist (unique), energy 1–5, mood, happened, felt, differently, wins, tomorrow_one, free_text, exported_hash |
| `streak` | template_id or 'hero', current, best, last_day; `freeze_tokens` on hero |
| `loot_drop`, `inventory_item`, `loot_state` (pity counter) | Phase 2 |
| `title_unlock`, `achievement_unlock` | id, unlocked_at, day_ist |
| `buff_state` | rule_id, active_from, active_to, multiplier, cleanse_quest_id |
| `artifact`, `reward_purchase`, `person`, `interaction`, `treasury_entry`, `review`, `forge_item` | Phases 2–3 |
| `system_message` | id, created_at_utc, key, text, read |

### 4.3 App

| Table | Key fields |
|---|---|
| `setting` | key/value: effects_tier (auto/full/lite/minimal), comfort, sound, vault_export_dir, recovery_week_until, … |
| `auth` | password_hash (argon2), updated_at |
| `session` | token_hash, created_at, expires_at (30 days), user_agent |
| `login_attempt` | ip, at (rate limit: 5 per 15 min) |
| `meta` | schema_version, seeded_lore_hash, journey_start |

### 4.4 Content added at your request

- Main quest **"Know your burn rate"** (`mm00`, Village money line, FOC). It completes when 30 distinct days have
  `spend` logs. The Treasury then shows **"Suggested Emergency Fund: 6 × ₹<30-day average> — accept / edit"**.
  Until then, `monthly_expenses` stays a TODO, and the gate item `g_v_savings` shows "needs monthly expenses". I'll
  add this quest to the `main_quests_village_money` block in `HERO_LORE.md` (content stays in lore). The
  quest is seeded in Phase 1 and its auto-completion and suggestion arrive with the Treasury in Phase 2.
- Known costs come from the lore (`treasury.known_costs`), empty by default.

---

## 5. Key flows

- **Daily generation:** on the first request of each local day, `services/daily_gen` creates that day's quest
  instances from the active templates (weekday-aware, Recovery-Week-aware). It's idempotent through a unique
  `(template_id, day_ist)` constraint, and there's no cron.
- **Completing a quest:** `POST /api/quests/{id}/complete` with an `Idempotency-Key`. It follows the game-engine
  contract exactly (caps → multipliers clamped to [0.8, 1.2] → loot → events in order) and returns
  hero + events + system_messages in one response. The UI ticks optimistically and plays the moments
  from the response. **Undo** writes reversal events.
- **Logs:** `POST /api/logs` (`sleep 7.5` → `activity_log`), then re-evaluates the `linked_log` quests for that day
  and auto-completes them through the same completion service. The response includes the new HP and MP.
- **Fresh start / New Game:** type `NEW GAME` → backup + JSON export → copy the progress tables into
  `data/archive/archive_<ts>.db` → clear progress → re-seed → reset the hero and set journey_start to today (local).
- **Backups:** inside the app, a background task runs at 03:00 local, and also at startup if the newest backup is
  more than 24 h old (the laptop sleeps). It uses the SQLite online backup API to `data/backups/`, keeps 14, and
  `tasks.py backup` runs one now. JSON export/import (all-or-nothing in one transaction) lives in Settings.
- **Journal → vault:** saving an entry writes `vault/The System/Days/YYYY/YYYY-MM-DD.md` in the Day-note
  format from `obsidian-vault-sync` (frontmatter, `system/day` + `chronicle` tags, Journal section, end
  marker). It rewrites only the part above `%% the-system:end %%`, writes atomically, and skips the write when the
  hash matches. If the folder is unset or unwritable, a zip download is offered instead.

---

## 6. Meeting the device-compat rules

| Rule | How |
|---|---|
| Safari 15.4 floor | `browserslist: ["iOS >= 15.4", "Safari >= 15.4", "last 2 Chrome versions", "last 2 Edge versions"]` |
| Vite target | `build.target` and `build.cssTarget` set explicitly to cover `safari15.4`/`ios15.4` + `es2020` + current Chrome/Edge. The exact strings Vite 8 accepts are verified in the first Phase 1 commit, and a test greps `dist/` for syntax newer than the target |
| Tailwind v3 | `tailwindcss ~3.4.19`, `future.hoverOnlyWhenSupported`, the screens from device-compat (`xs 375 … 3xl 1600, 4xl 2200`) |
| Unsupported APIs / CSS | `eslint-plugin-compat` and `stylelint-no-unsupported-browser-features` fail `tasks.py check`. No `@container`, `color-mix`, `@property`, nesting, `text-wrap: balance`, View Transitions, `toSorted`, `Object.groupBy`, `requestIdleCallback`… |
| Plain HTTP on the LAN | No service worker, clipboard, share or `randomUUID` in core paths. All of them sit behind feature detection. IDs come from the server |
| Viewport height | `min-height: 100vh; min-height: 100dvh;` (fallback first). No critical layout depends on dvh |
| iOS | `viewport-fit=cover`, `env(safe-area-inset-*)` padding, a 180×180 touch icon, standalone meta, inputs ≥ 16 px, `touch-action: manipulation`, 44×44 targets |
| Performance | Effects tiers (style guide §9). Animate only transform and opacity. Routes are lazy. Initial JS ≤ 250 KB gzipped, checked by a size test in `tasks.py check` |
| Big screen | Root font 18 px at ≥ 1600 and 20 px at ≥ 2200. Pixel font sizes are snapped to the current `devicePixelRatio` and set in px (style guide §4.2), re-computed on `resize` so Chrome zoom changes stay crisp |
| Testing | Playwright projects `iphone-6s` (WebKit 375×667 @2, iOS 15 UA), `iphone-17` (402×874 @3), `legion-100` (2560×1600 @1), **`legion-125` (2048×1280 @1.25)**, `legion-150` (1707×1067 @1.5), `legion-200`. Each main page gets a screenshot, a no-horizontal-scroll check, 44 px targets on phones, and a first daily quest visible on the 6s. Plus `/dev/type` screenshots |
| Real devices | `?debug=1` overlay (viewport, DPR, insets, tier, UA, **iOS version parsed from the UA**, HTTPS yes/no, last 20 errors) and `docs/DEVICE_CHECKLIST.md`. The first real-device test confirms the 6s's exact iOS version |

---

## 7. Security and access (laptop phase)

- `uvicorn` binds `0.0.0.0:8420`. The phones open `http://<laptop-LAN-IP>:8420` on home Wi-Fi.
- **Windows Firewall** (documented in the README, run once in an admin PowerShell). Your Wi-Fi network must be set to *Private*:
  `New-NetFirewallRule -DisplayName "The System (8420)" -Direction Inbound -Protocol TCP -LocalPort 8420 -Action Allow -Profile Private`
- **Login is always on:** single password (`tasks.py set-password`, hashed with argon2). Session cookie is `HttpOnly`,
  `SameSite=Lax`, `Secure` only over HTTPS, and lasts 30 days. Login is rate-limited. Mutating requests require a custom
  `X-System` header as a cheap CSRF guard. There is no CORS (same origin).
- Never port-forwarded or exposed publicly. No telemetry and no third-party runtime calls (fonts, icons and sounds are bundled).
- The README notes that the laptop's IP can change (reserve it in the router), and that the app is unreachable while the laptop sleeps.

---

## 8. Scripts (same commands on Windows and Linux)

One Python entry point, `tasks.py`, with no shell-specific syntax:

| Command | Does |
|---|---|
| `python tasks.py setup` | create `.venv`, `pip install -e backend[dev]`, `npm ci` in `frontend/` |
| `python tasks.py set-password` | prompt for and store the login password |
| `python tasks.py dev` | uvicorn `--reload` on 8420 + Vite dev server (proxying `/api`) for laptop work |
| `python tasks.py serve` | build the frontend, migrate, run one process on `0.0.0.0:8420` (what the phones use) |
| `python tasks.py test` | pytest + vitest |
| `python tasks.py check` | lint (ESLint compat, stylelint compat, tsc), bundle size, `git check-ignore data vault`, tests |
| `python tasks.py e2e` | Playwright device projects |
| `python tasks.py backup` / `restore <file>` | SQLite online backup / restore |

The deploy-time additions (Dockerfile or systemd unit, `scripts/deploy.sh`, Tailscale serve) come later, when the server is ready.

---

## 9. Build order inside Phase 1 (after your OK)

1. Skeleton: `tasks.py`, backend app factory, frontend toolchain with compat linters and the Vite target, `.gitignore` checks.
2. `game/` pure modules + tests (curves, pacing, HP/MP, daily generation, ledger, undo, idempotency, local boundary).
3. Models, migrations, lore seeding (idempotent) and the fresh-start test.
4. Completion and log APIs, auth.
5. The UI kit + the Status Window laid out as a panel grid (fresh-start empty states for Phase 2–3 panels) + Daily panel + moments (Awakening, level-up) + sound + the Artificer sprite.
6. Chronicle + vault journal export. Settings (effects, Comfort, sound, config editor, export/import, New Game).
7. Backups, `/dev/type`, `?debug=1`, Playwright projects, README, then the demo script and device checklist.

Each feature gets its own commit.
