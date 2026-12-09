# Real-device checklist (Phase 1)

Playwright covers layout, tap sizes and the core loop on emulated devices. It can't prove real Safari 15 rendering, touch,
audio or home-screen behaviour. Run this list on your real phones before calling Phase 1 done. Tick each item, or write down what broke.

Start with `python tasks.py serve` on the laptop and open `http://<laptop-LAN-IP>:8420`.

## iPhone 6s (Safari, final iOS 15)
- [ ] `?debug=1` shows iOS **15.x**: write down the exact version here: ______. It should show DPR 2, a 375 × 667 viewport and tier **lite**.
- [ ] Login works. Reloading keeps you logged in.
- [ ] The Status Window shows the hero block, then Daily Quests, with the first daily visible without scrolling.
- [ ] Ticking a daily gives instant feedback (check plus +XP). Ticking again undoes it.
- [ ] The first sound plays after your first tap. Mute in the top bar silences everything.
- [ ] The Awakening moment plays, and one tap skips it.
- [ ] Quick log: `sleep 7.5` gives HP 96 (on a fresh hero with no earlier sleep logs).
- [ ] Chronicle saves, and the Chronicle daily clears.
- [ ] No sideways scrolling on any tab. The bottom nav clears the home indicator.
- [ ] Add to Home Screen opens full screen with a dark status bar.
- [ ] `/dev/type`: pixel text looks crisp, with no grey fringes.
- [ ] The sprite doesn't animate (Lite).

## iPhone 17 (Safari, latest iOS)
- [ ] `?debug=1` shows DPR 3, a 402-wide viewport and tier **full**. Safe-area insets are non-zero.
- [ ] The sprite's idle animation runs, and nothing else moves while idle.
- [ ] Same core loop as on the 6s: tick, undo, Awakening, `sleep 7.5`, Chronicle.
- [ ] Notch and Dynamic Island: the top bar isn't hidden. The home indicator doesn't cover the nav.

## Laptop (Chrome and Edge)
- [ ] At 100% (2560 wide): 4-column layout. The rail is on the left.
- [ ] At 125%: the same layout, and `/dev/type` text is crisp.
- [ ] At 150% and 200%: no overlap, and the text stays crisp.
- [ ] Ctrl+K opens the quick log. Esc closes it and skips moments.
- [ ] Settings → Effects Minimal, and Comfort: glow drops and nothing animates.
