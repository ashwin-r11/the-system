# Changelog

## 0.2.0 — Shareable version, 2026-12-09

### Added
- First-login intro: a retro handheld-RPG dialog with Ledger, an original owl archivist sprite. Typewriter text, ▼ prompt,
  ▶ cursor menus (arrow keys, Enter, Space, Z or tap), text entry and a daily-quest picker. It sets the hero's name, class
  and home town, the time zone, HP and MP targets, active dailies, an optional main quest with a countdown, the motto and
  the currency. Answers are stored as user edits, so re-seeding never overwrites them. Settings → Run the intro again.
- `GET/POST /api/onboarding` and `POST /api/onboarding/reset`. Status carries `onboarded` and `timezone`.
- Configurable time zone: `SYSTEM_TZ` (default UTC), replaced by the intro's answer. Clocks, daily resets and backups follow it.
- Tests: onboarding pytest and an intro Playwright run on every device project.

### Changed
- HERO_LORE.md is now a generic starter world with no personal data. Lore dates may be `today`.

## 0.1.0 — Phase 1 (MVP core loop), 2026-12-09

### Added
- Hero, six stats, levels and XP on an append-only ledger. Undo writes reversal events, and the snapshot is always rebuilt from events.
- Fresh start at Level 0, Unranked, "Unawakened". Awakening at 50 XP grants rank E and Village Apprentice.
- Weekday-aware daily quests generated lazily per local day. Completion is idempotent (Idempotency-Key).
- HP from sleep (last night plus the 7-day average) and MP from deep work. `sleep 7.5` updates HP at once.
- Quick-log command parser and log-linked quests that clear themselves.
- Status Window: hero, stats, dailies, feed, streak heatmap, next event, countdowns, map preview, titles.
- Reward moments (Awakening, level-up, title) through a one-at-a-time queue, plus Web Audio chiptune sounds with one mute toggle.
- Original 64×64 Artificer sprite with a 2-frame idle (static in Lite and Minimal), and a Starting Village vignette.
- Chronicle five-line journal, which writes Obsidian Day notes and keeps your own "My notes" section.
- Settings: Full/Lite/Minimal effects and Comfort mode; editing of game numbers, quest templates and lore TODOs; JSON export and import; backups; vault path; New Game.
- Seeding from HERO_LORE.md (upsert that keeps your edits), including the main quest "Know your burn rate".
- Single-password login (argon2), 30-day sessions, rate limiting and a CSRF header.
- Nightly backup at 03:00 local time (14 kept). Restore through `tasks.py`.
- `?debug=1` overlay and the `/dev/type` font test. Pixel-font sizes snap to the device pixel ratio.
- Tests: 54 pytest and 14 vitest, plus 66 Playwright checks across iPhone 6s, iPhone 17 and a laptop at 100–200%.

### Changed
- STYLE_GUIDE §4.2: corrected three table cells that contradicted the snapping formula (k=1.5 and k=3 at DPR 1.5, k=2 at DPR 1.25).
