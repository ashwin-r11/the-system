# The System — Style Guide

Status: **v2, Phase 0** · Direction **C** (phosphor terminal + pixel dashboard + dithered cards)

> One sentence: **a calm, dim phosphor-green status terminal you can leave open for hours, which
> lights up in colour only when you earn something.**

---

## 0. The look

The look is a dashboard of framed panels in dim phosphor green, with colour reserved for rewards.

### 0.1 What the screen is made of

- **A top bar:** `[ <NAME>'S STATUS ]` in pixel type, a thin rule running across the screen, and the local
  date and time on the right (`Sat, Dec 06, 2026 · 19:42`).
- **A left rail:** pixel-icon + label rows. The active row has a filled dark-green background, a brighter
  border, bright text and a ▶ marker. A short motto sits at the bottom in italic body text.
- **A dashboard grid of framed panels.** Each panel has a bracketed pixel header (`[ DAILY QUESTS ]`),
  a thin rule under the header, a thin green border and small corner ticks.
- **The hero panel:** the sprite in a framed stage on the left. On the right: the name (large pixel),
  `Class :` and `Title :` with aligned colons, a **Rank** badge box top-right, `Level ··· XP` above a green
  XP bar, then HP (heart icon, coral bar) and MP (diamond icon, blue bar).
- **The stat strip:** six tiles. Each has a coloured pixel icon, the stat code, and a big number in that stat's colour.
- **Daily quests:** square pixel checkboxes, the quest name, and `+XP` right-aligned.
- **A world map preview:** a pixel-art landscape with a path, a village and a current-position marker.
- **The system feed:** `19:40 > Quest cleared: … +50 XP` in mono, with key words tinted.
- **Streak:** a small heatmap plus a flame and a big number with `Day Streak` under it.
- **Active buffs** and **Next event** (icon, time until, progress bar).
- **Rewards & Collections:** a rarity legend with gem icons, **parchment dither cards** with framed corners,
  and a collection-progress panel.

### 0.2 Fresh start

On day one every panel shows an honest empty state: Level 00, **Unranked**, title "Unawakened", every
stat 0, streak 0, no buffs, an empty Vault. Quotes and lines come from `HERO_LORE.md` and the intro
answers; the app never invents personal facts.

### 0.3 Panels by phase (so the layout looks complete from day one)

| Panel | Phase 1 (fresh start) | Full |
|---|---|---|
| Hero, Daily Quests, Stats, System Feed | Live | Live |
| Streak | Live (0 days, empty heatmap) | Live |
| Next Event | Live: the next block from `weekday_schedule` and the countdowns | Live |
| Active Buffs | "No active effects" | Phase 2 |
| World Map | Starting Village art with the other five regions as fogged silhouettes, not clickable | Phase 2 |
| Rewards & Collections | One Title card ("Unawakened"), then empty slots with dashed outlines; progress 0% | Phase 2–3 |

---

## 1. What makes the references feel the way they do

1. **One-colour world, so colour means something.** The world is green. Stat colours identify things;
   rarity and rank colours celebrate them.
2. **Frames inside frames.** Rail, panels, tiles and cards are all hard-edged boxes. Hierarchy comes
   from nesting, border brightness and brackets, not from shadows or blur. That's cheap, so it works on the 6s.
3. **Pixel type for UI, plain type for prose.** Headers, labels, numbers and short rows are pixel type.
   Long text (quest flavour, journal) is a clean sans.
4. **Dense, but with a strict grid.** Every panel has the same header, the same padding and the same
   number-over-label tiles.
5. **Parchment cards are the treasure.** The light cards are the only big bright surfaces on screen, so
   collected things feel physical and valuable.

---

## 2. Comfort rules (long-session requirements)

- No `#00FF00`, no `#000000`. The text is a soft phosphor green on a lifted green-black.
- Body text is about **10.6:1** on panels (normal) and **7.9:1** (Comfort). That's comfortable, not maximal.
- **Nothing moves at idle** except the sprite's 2-frame idle (paused in Lite and Minimal). No flicker,
  no animated scanlines, no pulsing.
- CRT effects only during reward moments, and never in Lite or Minimal.
- At most a **static** texture at 3% opacity (Full only, off in Comfort).
- **Comfort mode** (a separate toggle, for night use): dims text and accents, removes glow and the texture,
  and darkens the parchment.

---

## 3. Palette

CSS variables in `frontend/src/styles/tokens.css`, mapped into the Tailwind v3 theme. Contrast ratios
are against `--panel`.

### 3.1 The world

| Token | Normal | Comfort | Role |
|---|---|---|---|
| `--bg` | `#091A12` | `#07140E` | Page background |
| `--panel` | `#0B1C14` | `#09170F` | Panel fill (only a hair above the background) |
| `--tile` | `#10241A` | `#0D1D15` | Stat tiles, quest rows on hover/focus |
| `--well` | `#06120C` | `#050F0A` | Bar tracks, inputs, the sprite stage |
| `--nav-active` | `#1B4329` | `#163821` | Active rail row, selected tab |
| `--line` | `#2B4E37` | `#23402D` | Thin inner rules, dividers, bar track borders |
| `--frame` | `#427D54` | `#365F45` | Panel borders, header rules, top-bar rule (3.6:1, it's decoration) |
| `--frame-hi` | `#5CC578` | `#4A9D61` | Corner ticks, active rail border, focus ring |
| `--text` | `#A3D4B0` (10.6) | `#8DB89A` (7.9) | Values, quest names, feed lines |
| `--text-2` | `#7FA88B` (6.6) | `#6E937A` (5.1) | Labels: `Class :`, timestamps, `Day Streak` |
| `--text-muted` | `#557A61` (3.6) | same | Disabled and placeholders only, never for information |
| `--phosphor` | `#91E5B5` (11.8) | `#86C79E` | Name, panel headers, top-bar title |
| `--on-active` | `#C8F5D3` (9.3 on `--nav-active`) | `#AEDDBB` | Text on the active rail row |
| `--glow` | `rgba(145,229,181,.30)` | `transparent` | Full tier only, on the name, the level and the rank badge |

### 3.2 Bars, stats, resources

| Token | Hex | Ratio | | Token | Hex | Ratio |
|---|---|---|---|---|---|---|
| `--xp` | `#5CC578` | 8.2 | | `--stat-str` | `#E3A27A` peach-orange | 8.2 |
| `--hp` | `#CA6F5F` coral | 5.0 | | `--stat-agi` | `#E6DC9A` straw | 12.7 |
| `--mp` | `#579CBD` steel blue | 5.8 | | `--stat-vit` | `#80DA96` leaf | 10.4 |
| `--gold` | `#D8C06E` | 9.8 | | `--stat-int` | `#77B5CC` sky | 7.8 |
| `--warning` | `#D9B25E` | 9.0 | | `--stat-foc` | `#A88DCB` lavender | 6.2 |
| `--debuff` | `#C79A9A` muted rose (never red) | 7.0 | | `--stat-cha` | `#E1B0B4` rose | 9.3 |

### 3.3 Rewards and rank

| Rarity | On dark (gems, borders, bursts) | Ink on parchment |
|---|---|---|
| Common | `#8FA596` | `#44523F` |
| Rare | `#6DAECA` | `#104E65` |
| Epic | `#A97CCB` | `#5A2F86` |
| Legendary | `#ECD17D` | `#6E5100` |

Rank badges (a framed box with a big letter). The gem ladder brightens and gains
glow as it climbs:

| Unranked | E | D | C | B | A | S |
|---|---|---|---|---|---|---|
| `--text-muted` dashed frame, `—` | `#C08E52` copper | `#4FC9BE` teal | `#6E95E8` sapphire | `#B479E0` amethyst | `#E86A72` ruby | `#F2D06A` sun-gold |
| — | none | none | 1 px glow | 2 px | 2 px | 4 px + dither halo |

The reward colours are softer than typical game neon, so we keep them soft. They're still
the most saturated colours on the screen.

### 3.4 Parchment (dither cards)

| Token | Normal | Comfort |
|---|---|---|
| `--paper` | `#D5D6BF` | `#AEAF9B` |
| `--paper-edge` | `#B9BBA5` (inner frame, rivets) | `#93947F` |
| `--ink` | `#1A2016` (11.3:1) | same (7.5:1) |

Rarity ink on Comfort parchment falls to 3.3–4.3:1, so it's used only for **large bold** card labels (≥ 18 px bold, where the minimum is 3:1).

---

## 4. Typography

### 4.1 Families (OFL, self-hosted woff2 via `@fontsource/*`)

| Role | Font | Where |
|---|---|---|
| **Pixel UI** | **Departure Mono** (11 px design grid) | Top bar, rail labels, panel headers, name, `Class :` lines, Level/XP, stat codes and numbers, quest rows, feed, buffs, card headers and names, countdowns |
| **Fallback mono** | **JetBrains Mono** 400/700 | Used for pixel-UI text only when the crispness check (§4.3) fails, plus the command palette input |
| **Body** | **IBM Plex Sans** 400/600 (italic for the rail motto) | Quest flavour, journal, forms, settings prose |

### 4.2 Pixel sizes snap to the screen (how the look stays crisp at every zoom)

A pixel font is crisp only when one design pixel covers a **whole number of device pixels**. So pixel
sizes aren't fixed CSS values. Each size token names a *target* scale `k` (design pixel ≈ k CSS px), and a
tiny script picks the nearest crisp size for the current `devicePixelRatio`:

```
n    = max(1, round(k × DPR))        device pixels per design pixel
size = 11 × n / DPR  (CSS px)        → exactly crisp at this DPR
```

It runs at startup and on `resize` (Chrome zoom changes the DPR and fires `resize`), and writes
`--px-s`, `--px-m`, `--px-l`, `--px-xl` and `--px-xxl` on `<html>`. Before the script runs, CSS fallbacks
apply (22/22/33/44/88 px). The sizes are set in px, never rem, so the 18 and 20 px root sizes on wide screens
don't knock them off the grid.

| Token | k | Use | DPR 1 (2560 @100%) | DPR 1.25 (2048 @125%) | DPR 1.5 | DPR 2 (6s) | DPR 3 (17) |
|---|---|---|---|---|---|---|---|
| `--px-s` | 1.5 | Rows: quests, feed, rail, buffs, card text | 22 | 17.6 | 14.7 | 16.5 | 18.3 |
| `--px-m` | 2 | Panel headers, top bar, stat codes, `Class :` | 22 | 26.4 | 22 | 22 | 22 |
| `--px-l` | 3 | Name, stat numbers, streak number | 33 | 35.2 | 36.7 | 33 | 33 |
| `--px-xl` | 4 | Level number | 44 | 44 | 44 | 44 | 44 |
| `--px-xxl` | 8 | Overlay headlines (LEVEL UP, AWAKENING) | 88 | 88 | 88 | 88 | 88 |

At DPR 1 the small and medium tokens land on the same size. Hierarchy then comes from colour
(`--phosphor` headers vs `--text` rows) and brackets.

**Risk to check in Phase 1:** browsers can position glyphs at fractional horizontal offsets, which
softens pixel text even at a crisp size. Pixel text is left-aligned in containers whose widths are snapped
the same way. If `/dev/type` still shows blur at DPR 1.25 on a 125%-zoom laptop, `--px-s` switches to JetBrains Mono at
that DPR only, and the larger sizes stay pixel.

### 4.3 Font rendering test: `/dev/type` (built in Phase 1, checked every phase)

- Every token at the current DPR on `--panel`, `--tile` and `--paper`, Normal and Comfort, with a readout of
  `devicePixelRatio`, `n`, the computed size, and a crisp ✓/✗.
- A zoomed-in canvas capture of one glyph, so blur is obvious.
- `₹ 1,23,456` in all three families. If one lacks the rupee sign, a `unicode-range` fallback covers it.
- Glow on/off side by side (legibility with glow off on Windows ClearType).
- Playwright screenshots in `iphone-6s` (2), `iphone-17` (3), `legion-100` (1), `legion-125` (1.25) and
  `legion-150` (1.5). The real-device checklist opens it on both phones and on a laptop at 100% and 125%.

### 4.4 Non-pixel scale (rem, grows on the big screen)

`text-body` 1 rem Plex Sans (**inputs always ≥ 16 px**) · `text-small` 0.875 rem · `text-lead` 1.125 rem 600.

---

## 5. Grid, spacing, frames

- **Base unit 4 px**: spacing 4, 8, 12, 16, 24, 32. Panel gap 12 px (phone) and 16 px (laptop).
- **Radius 0.** Square corners only.

### 5.1 Panel (`SystemWindow`)

```
 ┌─╴                                      ╶─┐   corner ticks: 2px × 8px L-shapes in --frame-hi
 │ [ DAILY QUESTS ]                         │   header: --px-m, --phosphor, brackets included
 │ ───────────────────────────────          │   header rule: 1px --frame, stops short of the right edge
 │  ☐ Deep block              +50 XP        │
 └─╴                                      ╶─┘   border: 1px --frame on --panel
```

- Border 1 px `--frame`, plus a second 1 px `--line` inset 3 px inside it (a faint double frame).
  Corner ticks are drawn with pseudo-elements. No shadows.
- **Hero panel and sprite stage:** a slightly heavier frame with notched corners (`clip-path` polygon,
  autoprefixed) and a `--well` stage behind the sprite.
- **Stat tiles:** `--tile` fill, 1 px `--frame`, centred `icon + CODE` on top, and the number in `--px-l` in the stat colour below.
- **Rank badge:** a 2 px frame in the rank colour, `Rank` in `--px-s` over the letter in `--px-l`, and small corner rivets.
- **Bars:** a `--well` track with a 1 px `--line` border. The fill is solid in the bar colour with a 1 px lighter top
  edge (no segments). Values sit to the right in `--px-s`: `72 / 100`. On fill, the
  bar advances in small steps (`steps()`), so the motion still feels pixel.
- **Checkboxes:** 20 px square, 2 px `--frame` border, and a filled pixel ✓ in `--xp` when done.
- **Rail row:** 44 px tall, pixel icon + label. Active: `--nav-active` fill, 2 px `--frame-hi` border, `--on-active` text, ▶ icon.
- **Glow** (Full only): on the name, the level number and the rank badge. Lite allows one glowing element (the level).
- **Texture** (Full, not in Comfort): a static 4 px-period scanline at 3% on `--bg`. Never animated.

### 5.2 Parchment dither cards (`DitherCard`)

A `--paper` face with an inner `--paper-edge` frame and **corner rivets**. The header is
`◆ RARE ◆` in `--px-m` and the rarity ink, with gem icons on both sides. The art box holds original pixel art in ink,
shaded with a Bayer 4×4 dither (SVG pattern) and `image-rendering: pixelated`. Below it, the name (`--px-s`, ink,
centred in an even-width box) and the effect line. The outer frame is 2 px of the rarity colour on dark.
Collected cards sit in a row; empty slots are dashed `--line` outlines.

---

## 6. Iconography, sprite and art

- **Pixelarticons** (MIT, 24 px grid) is the main set, coloured per use: stat icons in their stat
  colour, HP heart in `--hp`, MP diamond in `--mp`, and rarity gems in rarity colours. Free **Hugeicons** fill gaps.
- Icon sizes snap the same way as the pixel font (24 px grid, `n = round(k × DPR)`), and use `shape-rendering="crispEdges"`.

### The Artificer sprite (original)

- A **hooded young builder** with a satchel, holding a **lantern**, standing on a patch of grass, lit in
  phosphor green. Drawn on a **64 × 64** grid with at most 10 colours from this palette (greens, plus copper for
  leather and buckles, plus lantern gold). It's an original design, not a likeness of any game character.
- Scaled with the same DPR snapping (target 3 CSS px per sprite pixel on the laptop, about 192 px; 1.5 on phones,
  about 96–107 px, which keeps the 6s status block under 260 px).
- **Idle:** 2 frames (breath plus lantern flicker), 900 ms each, stepped with `transform: translateX` + `steps(2)`.
  Paused in Lite and Minimal. It's the only idle motion in the app.
- Phase 2: a gear set per rank, swapped during the rank-up moment.
- Sources live in `design/sprites/` (PNG strip + a text pixel map, so it stays editable).

### Other art

Phase 1 needs only the sprite and the Village map vignette. Phase 2 adds the full world map, loot items,
rank seals and the Title crest. Phase 3 adds the night-landscape vignette and Artifact art. It's all original pixel art
on 32 or 64 grids, in this palette.

---

## 7. Motion

| Token | Value | Use |
|---|---|---|
| `--dur-fast` | 180 ms | Tick, toggle, XP float, bar step |
| `--dur-mid` | 360 ms | Panel open, toast, tab change |
| `--dur-grand` | 900 ms per beat | Level-up, Awakening, rank-up |
| `--ease-snap` | `cubic-bezier(.2,.8,.2,1)` | Everyday UI |
| `--ease-drama` | `cubic-bezier(.65,0,.35,1)` | Overlays, reveals |
| `steps(n)` | — | Bar fills, number rolls, sprite frames |

Only `transform` and `opacity` are animated. `will-change` is applied only during a moment.

| Moment | Full | Lite (6s) | Minimal / reduced motion |
|---|---|---|---|
| **Quest tick** (≤ 300 ms) | The box fills with a pixel ✓ (scale 0.8 → 1), `+50 XP` floats up 16 px and fades, the XP bar steps forward, the stat number ticks, a new feed line slides in, blip | Same, no glow | Instant |
| **Loot reveal** | 500 ms face-down parchment card with a dither shimmer → flip (scaleX 1 → 0 → 1) → rarity-colour burst (≤ 40 square particles) → card face | Shimmer then colour | Card fades in |
| **Level-up** | Dim 150 ms → CRT power-on (the panel opens from a 2 px line, scaleY, 300 ms) → `LEVEL UP` at `--px-xxl` → level number rolls with `steps()` 600 ms → stat diff types in → tap to dismiss | Same order, no bloom, one glow | Fade panel with numbers |
| **Awakening** (once, 2–3 s) | Screen to `--bg` → one scan line sweeps down → the `awakening` System line types out → `AWAKENING` → the copper Rank E badge stamps in (scale 1.2 → 1) → title banner "Village Apprentice" → the Unranked badge is replaced on the hero panel | Same text and order | Fade sequence |
| **Rank-up** (Phase 2) | Gate seal shatters into pixel shards → rank badge forms → sprite gear swap → map fog dissolves in dither steps | Simplified | Fades |
| **Debuff** | Chip fades in (muted rose), calm System line naming the cleanse quest | Same | Same |

A `MomentQueue` plays events in order (rank-up, Awakening, level-up, title, loot, stat level-up). One tap skips;
logging is never blocked for more than one tap. Overlays are `aria-modal` with focus trapped, Esc to skip, and
focus returned to where it was. Feed lines are announced with `aria-live="polite"`.

Motion references (60fps.design, reward filter): **stagger → pop → settle**, counters run after the
container lands, the climax comes on the last beat.

---

## 8. Sound

Synthesised chiptune with the Web Audio API (square and triangle waves, short envelopes), so there are no files
and nothing to license. Voices: `tick`, `xp`, `loot-shimmer`, one sting per rarity, `level-up` (4-note arpeggio
≈ 700 ms), `awakening` (6-note arpeggio + drone ≈ 2 s), `rank-up` (Phase 2). **On by default**, one mute toggle
(top bar and Settings). The audio unlocks on the first tap (iOS). Master gain 0.25. Never at idle. Every moment is
complete without sound.

---

## 9. Effects tiers and Comfort

| Setting | Glow | Texture | Particles | CRT in moments | Sprite idle | Blur |
|---|---|---|---|---|---|---|
| **Full** (modern phones, laptops) | name, level, rank | static 3% | ≤ 60 | yes | yes | behind overlays only |
| **Lite** (auto on the 6s) | level only | no | ≤ 12 | simplified | static | none |
| **Minimal** (reduced motion or chosen) | no | no | none | fades | static | none |
| **Comfort** (toggle, any tier) | none | none | — | — | — | — plus dimmer text and accents, darker parchment |

Classes on `<html>`: `fx-full|fx-lite|fx-minimal` + `comfort`. The tier is auto-detected (device-compat),
overridable in Settings, and stored on the server (`localStorage` is only a try/catch cache).

---

## 10. Layout (the grid, and how it folds)

**≥ 1600 (a 2560 px screen at 100%, or 2048 at 125%):** Top bar across the screen; a 200–240 px
left rail; then a 12-column grid (max content width 2200 px, centred):

```
 [ ROBIN'S STATUS ]  ───────────────────────────────────── Wed, Dec 09, 2026 · 07:12
 ┌rail┐ ┌ HERO (cols 1–6) ─────────┐ ┌ DAILY QUESTS (7–9) ┐ ┌ WORLD MAP (10–12) ┐
 │    │ └──────────────────────────┘ │                    │ │                   │
 │    │ ┌STR┐┌AGI┐┌VIT┐┌INT┐┌FOC┐┌CHA┐ (cols 1–9)        │ │                   │
 │    │ ┌ SYSTEM FEED ┐┌ STREAK ┐┌ ACTIVE BUFFS ┐┌ NEXT EVENT ┐  (3 + 3 + 3 + 3)
 │    │ ┌ REWARDS & COLLECTIONS (cols 1–9) ───────────┐ ┌ COLLECTION PROGRESS ┐
 └────┘
```

**1024–1599:** rail + two columns. Left: hero, stats (3 × 2), feed, streak. Right: daily quests, map, buffs,
next event. Rewards run full width below.

**< 640 (both iPhones), one column, bottom bar:**
1. Compact top bar (`[ STATUS ]` + time), padded for the safe area.
2. Hero block **≤ 260 px on the 6s**: sprite (≈ 96 px) left; name, title, rank badge, `Level 00` (`--px-xl`), XP bar; HP and MP bars.
3. **Daily Quests immediately after**, so the first quest is visible without scrolling on the 6s.
4. Stats (3 × 2 tiles), Next event, Streak, Buffs, Feed, Rewards (cards in a 2-column grid, no horizontal scroll), Map.
5. Bottom bar: Status, Quests, Map, Chronicle, More (pixel icons, 56 px + safe area; the active tab uses the rail's active style).

---

## 11. Writing (System voice)

Lines come from `system_lines` in `HERO_LORE.md`: `[ SYSTEM ]` header, numbers first, calm, terse, never mocking.
The feed format is `HH:MM > Completed: Deep block (+50 XP)`. TODO placeholders read
`[ TODO: monthly expenses — tap to set ]` in `--warning` with a dashed 1 px border, editable in place.

---

## 12. Sources

| Source | What it gave |
|---|---|
| [60fps.design](https://60fps.design/shots/filter/reward) | Reward choreography timing (stagger → pop → settle) |
| [Component Gallery](https://component.gallery/) | Tabs, modal, combobox (command palette), progress bar and toast patterns |
| [Pixelarticons](https://pixelarticons.com/), [Hugeicons](https://hugeicons.com/) | Icons (MIT free sets) |
