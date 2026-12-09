# HERO_LORE.md — the starter world and seed data for The System

This file is the **source of truth for content**. The fenced `yaml` blocks are seed data: they are parsed
on first run (idempotently). Prose sections explain intent.

This is the **generic starter world**. Each player's own details (name, class, home town, time zone,
sleep and focus targets, main goal, motto, currency) come from the **intro** the app runs after the first
login, and everything here can be edited later in Settings. `TODO` means "the player fills it in": the app
shows a clear placeholder and never invents a value. `today` means "the day the app is first started".

Feel free to rewrite this file for your own world before the first run (or edit things in the app later).

---

## 1. The hero

```yaml
hero:
  name: "Hero"                  # replaced by the intro
  class: "Adventurer"           # replaced by the intro
  starting_title: "Unawakened"
  starting_rank: null           # Unranked until Awakening (Lv 0 -> 1), which grants rank E
  starting_level: 0
  starting_xp: 0
  starting_stats: { STR: 0, AGI: 0, VIT: 0, INT: 0, FOC: 0, CHA: 0 }
  starting_crystals: 0
  starting_region: "village"
  journey_start: "today"
  home: null
  born_year: null
  height_cm: null
  baseline: null                # measured by the "Measure the vessel" quest
  body_targets_12_months: {}
  body_tracking:
    weight: weekly
```

### Fresh start rule

Every hero starts **from zero**: Level 0, 0 XP, Unranked, title "Unawakened"; all six stats at 0; every
weapon at level 0; 0 Crystals; no streaks; an empty Vault. Only actions logged from the journey start count.

Awakening (Lv 0 → Lv 1 at 50 XP) grants rank E and the title "Village Apprentice". With a few dailies it
lands on day one.

---

## 2. The north star

The intro asks for a motto and one main goal. The motto shows on the Status Window and in the rail.

---

## 3. Stats, resources and what feeds them

| Stat | Feeds from |
|---|---|
| STR | Strength training, bodyweight skills |
| AGI | Cardio, sport, mobility |
| VIT | Sleep on time, fixed wake, good food, rest days, health care |
| INT | Study, reading, courses, projects, notes |
| FOC | Deep-work blocks, meditation, journaling, reviews, money discipline |
| CHA | Writing, talks, meeting people, calls home, helping others |

Resources: **HP** from sleep, **MP** from deep-work minutes (target set in the intro), **Gold** = real money
toward Treasury targets.

---

## 4. Ranks, regions and gates (the world map)

Six regions along one path. Ranks rise only when a region's gate is fully cleared.

```yaml
regions:
  - id: village
    order: 1
    name: "Starting Village"
    subtitle: "Habits, base stats, first gold"
    dates: "TODO"
    rank_on_clear: "D"
    description: "No bosses here. Build the daily habits, raise base stats and put away your first savings."
  - id: forest
    order: 2
    name: "Forest of Foundations"
    subtitle: "The core skills of your path"
    dates: "TODO"
    rank_on_clear: "C"
    description: "Go deep on the fundamentals your main goal needs."
  - id: guild
    order: 3
    name: "Guild Hall"
    subtitle: "Mentors, friends, a party"
    dates: "TODO"
    rank_on_clear: "B"
    description: "Find people ahead of you and beside you. Nobody clears the later regions alone."
  - id: forge
    order: 4
    name: "The Forge"
    subtitle: "Build something real"
    dates: "TODO"
    rank_on_clear: "A"
    description: "Turn skill into a finished thing other people can use."
  - id: capital
    order: 5
    name: "The Capital"
    subtitle: "Recognition and reach"
    dates: "TODO"
    rank_on_clear: "S"
    description: "Your work is known and relied on."
  - id: citadel
    order: 6
    name: "The Summit"
    subtitle: "Your big goal"
    dates: "TODO"
    rank_on_clear: null
    description: "The endgame you set for yourself."
```

```yaml
gates:
  village:            # E -> D
    - { id: g_v_habits,   text: "12+ weeks of steady sleep and training", auto: "12 consecutive weeks with >=5 nights >=7h sleep and >=4 training sessions" }
    - { id: g_v_savings,  text: "At least 3 months of expenses saved", auto: "treasury.emergency >= 3 * monthly_expenses" }
    - { id: g_v_learning, text: "One learning path finished and written about", auto: null }
    - { id: g_v_mentor,   text: "One mentor you can message, and who replies", auto: "guild has a Sage with bond >= 2" }
  forest:             # D -> C
    - { id: g_f_skill,    text: "A real project that uses your core skill", auto: null }
    - { id: g_f_posts,    text: "3 learning-in-public posts", auto: null }
  guild:              # C -> B
    - { id: g_g_party,    text: "A small party: a mentor, a peer and a friend you meet regularly", auto: null }
    - { id: g_g_paid,     text: "Paid for the skill you are building", auto: null }
  forge:              # B -> A
    - { id: g_fo_ship,    text: "Shipped something other people use", auto: null }
  capital:            # A -> S
    - { id: g_c_known,    text: "Invited to share your work", auto: null }
  citadel:            # endgame, no rank
    - { id: g_ci_goal,    text: "Your big goal, done", auto: null }
```

---

## 5. Daily quest templates

Weekday-aware. All dailies reset at local midnight. The intro lets the player pick which ones to keep.

```yaml
daily_templates:
  - id: d_sleep
    title: "Restoration"
    flavour: "Sleep 7.5 hours or more. HP is the root of every other stat."
    stat: VIT
    xp: 40
    crystals: 3
    completion: { kind: linked_log, log: sleep, op: ">=", value: 7.5 }
  - id: d_wake
    title: "Rise with the sun"
    flavour: "Wake at the same time every day, weekends included."
    stat: VIT
    xp: 20
    crystals: 2
    completion: { kind: check }
  - id: d_train
    title: "Training ground"
    flavour_by_weekday:
      mon: "Strength: pull and core."
      tue: "Cardio: 30–45 min, easy enough to talk."
      wed: "Strength: legs and push."
      thu: "Sport or play: anything that makes you move."
      fri: "Skills and mobility."
      sat: "Intervals or a long walk, then stretch."
      sun: "Rest day: a walk or full rest. Recovery is training."
    stat_by_weekday: { mon: STR, tue: AGI, wed: STR, thu: AGI, fri: STR, sat: AGI, sun: VIT }
    xp_by_weekday:   { mon: 50, tue: 50, wed: 50, thu: 50, fri: 50, sat: 60, sun: 30 }
    crystals: 3
    completion: { kind: check }
  - id: d_deep
    title: "Deep block"
    flavour: "60 minutes on your main goal. Phone in another room, one written goal."
    stat: INT
    secondary_stat: FOC
    xp: 50
    crystals: 3
    completion: { kind: linked_log, log: deep_work, op: ">=", value: 60, unit: minutes }
  - id: d_light
    title: "Lamplight study"
    flavour: "45 minutes of reading, a course or notes."
    stat: INT
    xp: 30
    crystals: 2
    completion: { kind: duration, value: 45, unit: minutes }
  - id: d_meditate
    title: "Still the mind"
    flavour: "10 minutes of breath focus. Same muscle as focus."
    stat: FOC
    xp: 20
    crystals: 2
    completion: { kind: duration, value: 10, unit: minutes }
  - id: d_journal
    title: "Chronicle"
    flavour: "Five lines: what happened, what I felt, what I'll do differently."
    stat: FOC
    xp: 30
    crystals: 2
    completion: { kind: linked_log, log: journal_entry }
  - id: d_noshorts
    title: "Ward against corruption"
    flavour: "No short-form video today. Endless scrolling drains MP."
    stat: FOC
    xp: 20
    crystals: 2
    completion: { kind: check, default_hint: "tick at night if clean" }
  - id: d_protein
    title: "Fuel"
    flavour: "Eat real food with enough protein, and drink water."
    stat: VIT
    xp: 20
    crystals: 1
    completion: { kind: check }
  - id: d_atom
    title: "Capture"
    flavour: "One note in your own words, linked to something you already know."
    stat: INT
    xp: 20
    crystals: 1
    completion: { kind: check }
```

---

## 6. Weekly and recurring quests

```yaml
weekly_templates:
  - { id: w_savepoint, title: "Save Point", flavour: "Weekly review, 45 minutes. The run continues from here.", stat: FOC, xp: 150, crystals: 15, day: sun }
  - { id: w_short_post, title: "Signal fire", flavour: "Share one thing you made or learned this week.", stat: CHA, xp: 60, crystals: 5 }
  - { id: w_call_home, title: "Hearth", flavour: "Call home or a close friend. The Healer keeps the party alive.", stat: CHA, xp: 40, crystals: 4 }
  - { id: w_batch_cook, title: "Provisioning", flavour: "Cook ahead for the week.", stat: VIT, xp: 40, crystals: 4, day: sun }
  - { id: w_treasury, title: "Count the coffers", flavour: "Log this week's spending and savings.", stat: FOC, xp: 40, crystals: 4 }
recurring_templates:
  - { id: r_blog, title: "Chronicle for the realm", flavour: "Publish a longer piece: one claim, one piece of evidence, one thing to try.", stat: CHA, xp: 150, crystals: 15, every: "2 weeks" }
  - { id: r_meetup, title: "Tavern gathering", flavour: "One meetup or event. Message two people within 48 hours after.", stat: CHA, xp: 100, crystals: 10, every: "1 month" }
  - { id: r_monthly_review, title: "Moon review", flavour: "Monthly: did each habit move you toward your main goal? Drop one that didn't.", stat: FOC, xp: 200, crystals: 20, every: "1 month" }
  - { id: r_quarterly_review, title: "Season boss: quarterly review", flavour: "Check the gate, pick the next learning target and get feedback from one person you trust.", stat: FOC, xp: 400, crystals: 40, every: "3 months" }
  - { id: r_body_test, title: "Trial of the body", flavour: "Retest your baseline numbers.", stat: STR, xp: 120, crystals: 10, every: "3 months" }
```

---

## 7. Main quests: Starting Village

Your own main goal is added by the intro. These starter quests suit almost anyone.

```yaml
main_quests_village_prep:
  - { id: mv00, title: "Measure the vessel", flavour: "Record a day-one baseline: weight, a strength test and a 12-minute walk or run.", stat: VIT, xp: 100, crystals: 10 }
  - { id: mv01, title: "Set the clock", flavour: "Fixed wake time and bedtime for 7 straight days.", stat: VIT, xp: 150, crystals: 15 }
  - { id: mv02, title: "Consult the healer", flavour: "Book a routine health check-up.", stat: VIT, xp: 100, crystals: 10 }
  - { id: mv03, title: "First three trials", flavour: "Complete your first 3 training sessions.", stat: STR, xp: 100, crystals: 10 }
  - { id: mv04, title: "Open the ledger", flavour: "Start tracking your spending.", stat: FOC, xp: 80, crystals: 8 }
  - { id: mv07, title: "Hearth cooking", flavour: "Learn 3 meals you can cook alone.", stat: VIT, xp: 100, crystals: 10 }
  - { id: mv11, title: "Forge the routine", flavour: "Write down your weekday routine (wake, train, deep block, work, light block, sleep).", stat: FOC, xp: 80, crystals: 8 }
  - { id: mv12, title: "First Save Point", flavour: "Run your first weekly review.", stat: FOC, xp: 100, crystals: 10 }
main_quests_village_money:
  - { id: mm00, title: "Know your burn rate", flavour: "Log everything you spend for 30 days. The System then suggests an Emergency Fund target from your real average, which you can accept or change.", stat: FOC, xp: 200, crystals: 20, completion: { kind: linked_log, log: spend_days, op: ">=", value: 30 } }
  - { id: mm01, title: "Seed the treasury", flavour: "Emergency fund reaches 1 month of expenses.", stat: FOC, xp: 200, crystals: 20 }
  - { id: mm02, title: "Steady stream", flavour: "Start an automatic monthly investment, however small.", stat: FOC, xp: 200, crystals: 20 }
  - { id: mm03, title: "Know your shield", flavour: "Check what health cover you have.", stat: VIT, xp: 100, crystals: 10 }
  - { id: mm04, title: "Three moons of safety", flavour: "Emergency fund reaches 3 months of expenses.", stat: FOC, xp: 400, crystals: 40 }
```

### Village traps

- **Comfort grinding:** an easy routine with no pressure can quietly become years. The gate protects you.
- **Side-quest sprawl:** while in the village, only start a new project if it feeds the main quest.
- **Doing everything at once:** if a week collapses, keep three things: sleep, work and one learning block.

---

## 8. Main quests: later regions (outline)

```yaml
main_quests_forest:
  - { id: mf01, title: "Map the territory", flavour: "List the core skills your main goal needs, and pick the first one.", stat: INT, xp: 250, crystals: 25 }
  - { id: mf02, title: "Fifty reps", flavour: "50 practice exercises in your core skill.", stat: INT, xp: 500, crystals: 50 }
  - { id: mf03, title: "Teach it back", flavour: "Publish a post explaining something you learned.", stat: CHA, xp: 250, crystals: 25 }
main_quests_guild:
  - { id: mg01, title: "Find the scholars", flavour: "Join one community around your goal.", stat: CHA, xp: 100, crystals: 10 }
  - { id: mg04, title: "Prove your worth", flavour: "Ship one public project.", stat: INT, xp: 800, crystals: 80 }
main_quests_forge:
  - { id: mfo01, title: "Build the thing", flavour: "Finish a project someone else uses.", stat: INT, xp: 800, crystals: 80 }
main_quests_capital:
  - { id: mc01, title: "Share the craft", flavour: "Give a talk or write a guide others rely on.", stat: CHA, xp: 400, crystals: 40 }
main_quests_citadel:
  - { id: mci01, title: "Reach the summit", flavour: "Complete your big goal.", stat: INT, xp: 2000, crystals: 200 }
```

---

## 9. The Arsenal (weapons and their level requirements)

Every weapon starts at level 0. Requirements beyond those listed are `TODO`, added at reviews.

```yaml
weapons:
  - id: sword
    name: "Blade of Craft"
    skill: "Your main professional or creative skill"
    start_level: 0
    levels:
      1: "Finish one small project with it"
      2: "Finish a project you are proud to show"
      3: TODO
  - id: staff_of_proof
    name: "Tome of Knowledge"
    skill: "Structured learning: courses, books, practice"
    start_level: 0
    levels:
      1: "Finish one course or book"
      2: "Finish three"
      3: TODO
  - id: silver_tongue
    name: "Silver Tongue"
    skill: "Writing and speaking"
    start_level: 0
    levels:
      1: "First post published since journey start"
      2: "6 posts published since journey start"
      3: "First talk given"
      4: TODO
```

---

## 10. The Guild: party classes

The roster starts empty; the player adds real people.

```yaml
party_classes:
  - { id: healer,  name: "Healer",  role: "Friends, family, a doctor or counsellor", gives: "Restores HP; prevents burnout", recruit: "Now" }
  - { id: sage,    name: "Sage",    role: "A mentor a few years ahead", gives: "Shortcuts, warnings, introductions", recruit: "Now" }
  - { id: knight,  name: "Knight",  role: "Peers who build and ship", gives: "Turns ideas into working things", recruit: "Now" }
  - { id: mage,    name: "Mage",    role: "Deep experts in your field", gives: "Depth and rigour", recruit: "Forest of Foundations" }
  - { id: rogue,   name: "Rogue",   role: "Honest critics", gives: "Finds the holes before anyone else does", recruit: "Guild Hall" }
  - { id: bard,    name: "Bard",    role: "Writers and connectors", gives: "Carries your work further", recruit: "The Capital" }
  - { id: tank,    name: "Tank",    role: "An institution: employer, school, community", gives: "Absorbs risk: salary, credibility, resources", recruit: "Guild Hall onward" }
reminders:
  no_contact_days: { healer: 21, sage: 21 }
```

---

## 11. Buffs, debuffs and cursed items

```yaml
buff_rules:
  - { id: well_rested,  type: buff,   name: "Well Rested",  rule: "last 3 nights all >= 7.5h sleep", effect: "+10% all XP" }
  - { id: iron_body,    type: buff,   name: "Iron Body",    rule: ">= 4 training sessions this week", effect: "+10% STR and AGI XP" }
  - { id: in_the_zone,  type: buff,   name: "In the Zone",  rule: "MP reached 100 today", effect: "+10% INT XP for the rest of the day" }
  - { id: fatigued,     type: debuff, name: "Fatigued",     rule: "last night < 6h sleep", effect: "-10% XP", cleanse: "Next night >= 7.5h (Restoration)" }
  - { id: exhausted,    type: debuff, name: "Exhausted",    rule: "2 of last 3 nights < 6h", effect: "HP warning; System suggests a rest day", cleanse: "A rest day plus one night >= 7.5h" }
  - { id: corrupted,    type: debuff, name: "Corrupted",    rule: "short-form video relapse logged", effect: "-10% FOC XP", cleanse: "3 clean days in a row (Ward against corruption)" }
  - { id: isolated,     type: debuff, name: "Isolated",     rule: "no guild interaction or Hearth quest in 10 days", effect: "System suggests calling someone", cleanse: "Log any interaction" }
  - { id: burnout,      type: debuff, name: "Burnout Warning", rule: "14-day average sleep < 6.5h OR energy <= 2 on 5 of the last 7 journal entries", effect: "System offers Recovery Week", cleanse: "Complete a Recovery Week" }
recovery_week:
  daily_templates_kept: [d_sleep, d_deep, d_journal]
  note: "Plan halved for one week: sleep, work, one learning block. Dropping the rest is the correct move, not a failure."
```

---

## 12. Titles and achievements

```yaml
titles_and_achievements:
  - { id: t_unawakened,   title: "Unawakened",           unlock: "start" }
  - { id: t_apprentice,   title: "Village Apprentice",   unlock: "Awakening (reach Lv 1)" }
  - { id: t_first_light,  title: "First Light",          unlock: "first daily quest completed" }
  - { id: t_early_riser,  title: "Early Riser",          unlock: "7 days of on-time wake" }
  - { id: t_iron_will,    title: "Iron Will",            unlock: "30-day hero streak" }
  - { id: t_chronicler,   title: "Chronicler",           unlock: "30 journal entries" }
  - { id: t_clean_mind,   title: "Clean Mind",           unlock: "30 days without short-form video" }
  - { id: t_iron_body,    title: "Iron Body",            unlock: "12 straight weeks with >= 4 training sessions" }
  - { id: t_treasurer,    title: "Treasurer",            unlock: "emergency fund reaches 1 month of expenses" }
  - { id: t_war_chest,    title: "War Chest",            unlock: "emergency fund full (6 months)" }
  - { id: t_voice,        title: "Voice of the Village", unlock: "6 posts published" }
  - { id: t_herald,       title: "Herald",               unlock: "first talk given" }
  - { id: t_awakened,     title: "Truly Awakened",       unlock: "hero level 10" }
  - { id: t_graduate,     title: "Village Graduate",     unlock: "rank D" }
  - { id: t_summit,       title: "Summit Reached",       unlock: "final gate cleared" }
```

---

## 13. Treasury

```yaml
treasury:
  currency: TODO                  # set by the intro
  known_costs: {}
  monthly_expenses: TODO          # drives the Emergency Fund target
  targets:
    - { id: emergency, name: "Emergency Fund", target: "6 × monthly_expenses", milestones: ["1 month", "3 months", "6 months"] }
    - { id: sip,       name: "Long-term investing", start_monthly_inr: TODO, note: "Start small; raise it with every pay rise." }
  rules:
    - "Save at least half of every raise."
    - "No 'guaranteed return' schemes."
  spend_categories: [rent, food, transport, bills, health, learning, fun, gifts, other]
```

---

## 14. Reward Shop (starter items; edit these)

```yaml
reward_shop:
  - { id: rs_meal,   name: "Favourite meal out",            price: 150 }
  - { id: rs_movie,  name: "Guilt-free movie night",        price: 80 }
  - { id: rs_lazy,   name: "Guilt-free lazy day",           price: 200 }
  - { id: rs_gear,   name: "New training gear",             price: 400 }
  - { id: rs_game,   name: "New game or book",              price: 600 }
  - { id: rs_custom, name: "TODO: your own big reward",     price: 1500 }
```

---

## 15. Weekly rhythm (for the Status Window "Next event" panel)

```yaml
weekday_schedule:
  - { time: "07:00", block: "Wake, water, 10 min daylight" }
  - { time: "07:15", block: "Training" }
  - { time: "08:15", block: "Breakfast" }
  - { time: "09:00", block: "Deep block on your main goal" }
  - { time: "13:00", block: "Lunch and a walk" }
  - { time: "19:00", block: "Dinner, call home or friends" }
  - { time: "20:00", block: "Light block: reading or notes" }
  - { time: "21:00", block: "Free time: no output rule" }
  - { time: "22:15", block: "Screens off, five-line journal" }
  - { time: "22:30", block: "Sleep" }
weekend:
  saturday: "A longer deep block, training, friends"
  sunday: "Save Point (45 min), cook ahead, rest"
```

---

## 16. Hobbies

```yaml
hobbies:
  - { name: "Pure rest (films, music, games)", verdict: "pure rest", cap: "one evening slot a day", xp: 0 }
```

Rest hobbies give **no XP on purpose**: rest doesn't owe output.

---

## 17. Reading list (ancient scrolls)

```yaml
scrolls:
  - { title: "TODO: the first book on your path", url: null, region: village }
```

---

## 18. System voice

The System is calm, terse and a little ceremonial. Short lines, bracketed headers, numbers up front.
It praises effort plainly, never mocks, and treats rest as part of the quest.

```yaml
system_lines:
  awakening:        "[ SYSTEM ] Awakening complete. Lv 0 → Lv 1. Rank E granted. Title unlocked: Village Apprentice. The journey begins."
  quest_complete:   "[ SYSTEM ] Quest cleared: {title}. +{xp} XP  {stat} +{stat_xp}"
  daily_all_clear:  "[ SYSTEM ] All daily quests cleared. The road remembers."
  level_up:         "[ SYSTEM ] Level up. Lv {old} → Lv {new}. {xp_to_next} XP to the next threshold."
  loot_common:      "[ SYSTEM ] Item obtained."
  loot_legendary:   "[ SYSTEM ] A legendary drop. The System rarely gives these."
  gate_progress:    "[ SYSTEM ] Gate detected: {gate}. Requirements {done}/{total}."
  rank_up:          "[ SYSTEM ] Gate cleared. Rank {old} → Rank {new}. A new region is revealed."
  hp_low:           "[ SYSTEM ] HP low. Rest is a quest too."
  debuff_fatigued:  "[ SYSTEM ] Status: Fatigued. Cleanse: Restoration tonight."
  burnout_warning:  "[ SYSTEM ] Warning: sustained strain detected. Recommend Recovery Week. Halving the load is the correct move."
  stacking_test:    "[ SYSTEM ] New side quest. Does it feed the main goal, the body, the money or the output?"
  morning:          "[ SYSTEM ] Day {n} of the journey. Today's daily quests are ready."
  countdown:        "[ SYSTEM ] {days} days until {event}."
  oath:             "[ SYSTEM ] One quest at a time."
  missed_day:       "[ SYSTEM ] A missed day is not a lost run. Streak freeze used. Continue."
```

---

## 19. Key dates

```yaml
countdowns:
  - { label: "Journey start", date: "today", kind: since }
calendar_facts: []
```
