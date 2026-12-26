# P1-13 — Dark-mode theme, token-based, first-class — IMPLEMENTATION BRIEF

**Spec:** `analysis-2026-12-26.md` §4 item 13. **Analysis context:** §5
do-not-copy list (no full WebGL/3D hero, no multi-colour gradients);
TAAFT is light-only too, so this is "better in everything", not just
"better than TAAFT". **2026 bar:** a first-class dark theme is table
stakes for a tools directory; SolveFind's current palette is a warm
paper/ink design that must survive the inversion intact.
**Status:** SPEC ONLY before this brief. No artifact edited by this brief.
**Applies to:** website artifact `solvefind` (`site/index.html` CSS +
toggle) first, then app artifact `solvefind-app` (`client/src/theme.css`
+ `App.tsx`). Token-based — no hard-coded colours left.

---

## 1. Grounding — repo vs live (read before touching anything)

The builder sees the live code; live is the source of truth. The repo copies
below were read 26 Dec ~22:10 and may differ from live.

- **Website repo copy:** `~/workspace/solvefind/site/index.html` (HEAD
  `d45682d`, modified 26 Dec 14:28) — predates the fix round, trust-strip
  guard, placeholder fix, typeDemo removal. Anchors below are repo
  anchors; verify live. Do not reintroduce `typeDemo()`.
- **Website palette today (repo `:root`, ~lines 15–19 — verify live):**
  `--paper:#FAF7F2; --ink:#16130F; --ink-soft:#3A352C;
  --muted:#6E6759; --green:#16A34A; --green-deep:#15803D;
  --green-bright:#22C55E; --amber:#9A6206; --amber-bg:#FDF0D3;
  --hair:rgba(22,19,15,.14); --hair-strong:rgba(22,19,15,.32);
  --card:#FFFFFF; --dark:#16130F; --dark-2:#221E17`. The site is
  **already token-based in structure** — nearly every rule references
  a `var(--…)`. The work is: (a) audit for hard-coded colours that
  bypass the tokens (see §3 — there are several: `#fff`, `#F5F1E8`,
  `rgba(245,241,232,…)` in the topbar/hero/trust rules), (b) add the
  dark token values, (c) add the toggle + persistence.
- **App today:** `client/src/theme.css` already has `@theme` with
  `color-scheme: light dark` (~line 20) and a
  `@media (prefers-color-scheme: dark)` block (~line 47). The app has
  a dark *skeleton* — verify live how complete it is (which components
  follow it, whether there is a manual toggle). This brief completes
  it to the same standard as the website; it does not redesign the app.
- **No dark mode exists on either surface today** as a user-facing
  choice: no toggle, no persistence, no `data-theme` attribute. The
  app's `prefers-color-scheme` block is system-following only, if it
  is live at all.
- **Design constraint (non-negotiable):** the brand is warm paper +
  ink + green. Dark mode is the *same brand, inverted* — dark warm
  paper, light ink, the same green. It is not a new colour scheme, not
  a neon theme, not a multi-colour gradient (analysis §5 forbids
  those). The green accent (`--green-bright:#22C55E`) already works on
  dark; the light-mode green (`--green:#16A34A`) needs a dark-mode
  lift for contrast on dark surfaces (see §3 contrast table).

## 2. Token system — one set of tokens, two values each

### Website — `:root` + `[data-theme="dark"]`
All colour decisions go through these tokens. The table is the whole
theme: if a colour is not in this table, it does not exist in the CSS.

| Token | Light (current, keep) | Dark (new) | Used for |
|---|---|---|---|
| `--paper` | `#FAF7F2` | `#17140F` (warm dark, not pure black) | Page background |
| `--card` | `#FFFFFF` | `#221E17` | Cards, rows, modal, dropdowns |
| `--card-2` | — (new) | `#2A251C` | Elevated card (modal, suggestion dropdown) — light value `#FFFFFF` (same as `--card`; the distinction only matters in dark) |
| `--ink` | `#16130F` | `#F5F1E8` | Primary text |
| `--ink-soft` | `#3A352C` | `#D8D2C4` | Secondary text on paper |
| `--muted` | `#6E6759` | `#A39A87` | Muted text, hints, counts |
| `--hair` | `rgba(22,19,15,.14)` | `rgba(245,241,232,.16)` | Hairline borders |
| `--hair-strong` | `rgba(22,19,15,.32)` | `rgba(245,241,232,.34)` | Strong borders, input borders |
| `--green` | `#16A34A` | `#4ADE80` (lifted for contrast on dark) | Green text / accents on light surfaces in dark mode |
| `--green-deep` | `#15803D` | `#86EFAC` | Deep green text on dark |
| `--green-bright` | `#22C55E` | `#22C55E` (unchanged — already works on dark) | Green on ink surfaces |
| `--amber` | `#9A6206` | `#FBBF24` | Amber text (stale badges) |
| `--amber-bg` | `#FDF0D3` | `rgba(251,191,36,.14)` | Amber badge background |
| `--dark` | `#16130F` | `#0F0D0A` | Ink surfaces (topbar, hero, `.row.first`) — darkened one step so ink panels still read as panels on a dark page |
| `--dark-2` | `#221E17` | `#1B1812` | Secondary ink surface |
| `--on-dark` | — (new) | `#F5F1E8` | Text on `--dark` surfaces (light value `#F5F1E8`) |
| `--on-dark-muted` | — (new) | `rgba(245,241,232,.62)` | Muted text on `--dark` (light value same) |
| `--shadow` | — (new) | `rgba(0,0,0,.28)` | Dropdown/modal shadow (light value `rgba(0,0,0,.28)` — already used inline in `.suggest ul`) |
| `--focus` | `var(--green)` | `var(--green)` | Focus ring (follows the green token) |

- **Dark values are the brief's proposal, not gospel.** The builder
  verifies each one against the contrast table (§6) with a real
  measurement and adjusts the value (not the token structure) until it
  passes. A value that fails contrast is changed; a token is never
  bypassed to fix contrast.
- **`color-scheme`:** set `color-scheme: light dark` on `:root` and
  `color-scheme: dark` under `[data-theme="dark"]` so form controls,
  scrollbars and the browser chrome follow the theme.
- **The toggle switches `data-theme` on `<html>`** (`light` | `dark`),
  never a class on `<body>` — so the token override is one selector
  (`html[data-theme="dark"]`) and the attribute is visible in the DOM
  for testing.

### App — `theme.css` (`@theme` + Tailwind)
- Mirror the same token table in the app's `@theme` (Tailwind v4
  `@theme` inline tokens or CSS variables — whichever the live
  `theme.css` already uses; verify live). The app already declares
  `color-scheme: light dark` — keep it and drive the actual colours
  from the same token values as the website, so the two surfaces look
  like one product in both modes.
- The app's existing `@media (prefers-color-scheme: dark)` block is
  **replaced** by the `data-theme` mechanism (§4): system preference
  is the *default*, not a media-query override that fights the manual
  toggle. The media query must not remain as a competing rule — if it
  stays, a manual Light choice on a dark-system device would be
  overridden by the media query. Remove it or scope it under
  `html[data-theme="system"]` (see §4 for the three-state design).

## 3. Hard-coded colour audit (required before the toggle ships)

Before adding dark values, grep both codebases for colour literals
outside `:root` / `@theme` and convert every one to a token. Known
offenders in the repo website copy (verify live — the fix round may
have added more):

- `#fff` / `#FFFFFF` in `.suggest ul`, `.suggest li button`
  (dropdown background) → `var(--card)`.
- `#F5F1E8` in `.topbar`, `.hero`, `.trust .stat b`, `.row.first`
  (text on ink) → `var(--on-dark)`.
- `rgba(245,241,232,.62)` / `.35` / `.14` (muted text / borders on
  ink) → `var(--on-dark-muted)` / a `--on-dark-hair` token if needed.
- `rgba(0,0,0,.28)` (dropdown shadow) → `var(--shadow)`.
- `#0B1F12` in `.free-toggle[aria-pressed="true"]` (text on green)
  → new token `--on-green: #0B1F12` (same in both modes — the green
  fill is the same colour in both modes, so its text colour is too).
- Any `color:#fff` / `background:#fff` in rows, badges, modal, footer
  → the matching token.
- **The audit is a checklist item, not a vibe:** the acceptance test
  (§7) greps the shipped CSS for hex/rgb literals outside the token
  definitions and fails on any remaining one (with an allow-list for
  the token definitions themselves and for `transparent` /
  `currentColor`). The builder records the allow-list in the build
  report.

## 4. Toggle placement + persistence + system preference

### Three states, one default
- States: `light`, `dark`, `system` (follow the OS). **Default:
  `system`.** A first-time visitor on a dark OS gets dark; on a light
  OS gets light; no choice is forced. The toggle cycles
  `system → light → dark → system` OR offers a small menu — the brief
  picks the **cycle button** (one control, no menu component) with the
  current state shown in its label/icon. If the builder prefers a
  menu, record the swap; the persistence contract is identical.
- **Persistence:** `localStorage`, key `solvefind-theme` (website) /
  `sf-theme` (app — the app's existing `sf-` prefix; verify live what
  keys the app already uses and follow it). Value is `light` | `dark`
  | `system`. No cookie, no server storage — the theme is a device
  preference, not an account setting (there are no accounts).
- **No-flash script (required):** an inline `<script>` in `<head>`
  **before** the stylesheet, on both surfaces, that reads the stored
  value (or `matchMedia('(prefers-color-scheme: dark)')` when
  `system`/unset) and sets `document.documentElement.dataset.theme`
  before first paint. Without this, a dark-mode visitor sees a white
  flash on every load. The script is ~10 lines, no dependency, and is
  the single most important line in this brief for perceived quality.
- **`system` resolution:** when the stored value is `system` (or
  unset), the resolved theme follows
  `matchMedia('(prefers-color-scheme: dark)')`, and a `change` listener
  on that media query updates the theme live if the OS changes while
  the page is open. When the stored value is `light` or `dark`, the OS
  is ignored.
- **Cross-surface consistency:** the website and the app use different
  storage keys (different origins), so a choice on one does not carry
  to the other. That is acceptable and must not be "fixed" with a
  shared cookie — the surfaces are separate origins and the theme is
  per-device-per-surface. Note it in the methodology/about copy only
  if the owner asks; do not add UI copy about it.

### Toggle placement
- **Website:** in the topbar, right side, next to the wordmark/tag —
  a 44×44px button (touch target, same as the other topbar controls),
  `aria-label` that states the *action* ("Switch to dark mode" /
  "Switch to light mode" / "Use system theme" — the label names the
  next state, not the current one), with a sun/moon/system glyph drawn
  in text/SVG (no emoji — the site's icon rule). The topbar is sticky
  and present on every view, so the toggle is always reachable. It
  must not wrap the topbar on 390px — the topbar is one row that never
  stacks (repo comment, §1); verify the toggle fits at 390px or shrink
  the tag text first.
- **App:** in the app header (same position, right side), same size,
  same labels, same persistence key convention. If the app already has
  a header control cluster, the toggle joins it; it does not get its
  own bar.
- **The toggle must work on every view** (homepage, `?q=` deep link,
  tool page, Top-100 page when it lands, collections when they land).
  It is a global control, not a homepage control.

## 5. What changes visually (and what must not)

- **Everything inverts through the tokens.** The hero/topbar ink
  band darkens one step (`--dark` → `#0F0D0A`) so it still reads as a
  band on a dark page. The `.row.first` ink panel stays ink (it is
  already dark — in dark mode it lightens to `--dark-2` if the contrast
  check requires it; the panel's light text stays light).
- **Badges keep their meaning:** green = verified/free, amber = stale,
  muted = unverified. The hues are the same; only their lightness is
  adjusted for the dark surface (§2 table). A badge must never change
  colour *meaning* between modes.
- **No image inversion.** There are no tool logos (no-logos rule) and
  no photographic hero. If any decorative image exists, it is not
  inverted with a CSS filter — filters on images are a cheap trick
  that breaks the design. (If the builder finds an image that needs a
  dark variant, that is a design task, not a filter — flag it.)
- **Charts/graphs:** there are none on the site today. If a future
  chart lands, it reads the same tokens.
- **Focus rings stay visible** in both modes (`--focus` follows the
  green token; verify the 3px ring is visible on dark card surfaces).

## 6. Contrast / accessibility acceptance

Measure, don't eyeball. For each pair below, the contrast ratio is
measured (WebAIM formula, or the browser's built-in contrast check in
DevTools) in **both** modes:

| Pair | Minimum |
|---|---|
| Body text (`--ink` on `--paper`) | 7:1 (AAA for body text — the site's body is long-form; aim AAA, accept AA 4.5:1 only if a token value cannot reach AAA without breaking the brand) |
| Muted text (`--muted` on `--paper`) | 4.5:1 (AA) |
| Text on ink surfaces (`--on-dark` on `--dark`) | 7:1 |
| Muted on ink (`--on-dark-muted` on `--dark`) | 4.5:1 |
| Green text (`--green` on `--paper`, both modes) | 4.5:1 |
| Amber text (`--amber` on `--paper` / `--amber-bg`) | 4.5:1 |
| Button text on green fill (`--on-green` on `--green-bright`) | 4.5:1 |
| Focus ring vs adjacent surface | 3:1 (non-text contrast) |

- **Keyboard:** the toggle is a real `<button>`, focusable, with a
  visible focus ring in both modes; its state is announced
  (`aria-label` updates with the next action; optionally
  `aria-pressed` if implemented as a two-state toggle — with the
  three-state cycle, the label is the announcement mechanism).
- **Reduced motion:** the theme switch itself has no transition (an
  instant switch is correct — a fading theme change is disorienting).
  If the builder adds a `transition` on colours, it must be disabled
  under `prefers-reduced-motion`. Default: no transition.
- **`prefers-contrast: more`:** out of scope for this brief — note it
  as a follow-up if the owner asks. Do not add a contrast toggle here.

## 7. Code changes (exact)

### Website (`site/index.html` — live artifact)
1. `:root`: add the new tokens (`--card-2`, `--on-dark`,
   `--on-dark-muted`, `--shadow`, `--focus`, `--on-green`) with light
   values; add `html[data-theme="dark"]` block with the dark values
   from §2.
2. Audit + convert every hard-coded colour (§3) to a token.
3. `<head>`: add the no-flash inline script before the stylesheet.
4. Topbar: add the toggle button (44×44, `aria-label`, cycle behaviour).
5. Boot JS: read `solvefind-theme`, resolve `system` via
   `matchMedia`, set `data-theme`, wire the toggle (cycle + persist +
   update label), listen for OS changes while in `system`.
6. No change to search, ranking, votes, or any data file.

### App (`client/src/theme.css` + `client/src/App.tsx`)
1. `theme.css`: replace/augment the `@theme` tokens with the §2 table
   (same values as the website); remove or scope the standalone
   `@media (prefers-color-scheme: dark)` block so it cannot fight the
   manual toggle (§2).
2. `App.tsx` header: add the toggle button (same behaviour, key
   `sf-theme`); add the no-flash script to the app's HTML shell
   (`index.html` in the app — verify the file name live; the app is a
   Vite/full-stack artifact, so the shell may be `client/index.html`
   or generated — put the script wherever the shell lives, before the
   CSS loads).
3. Audit the app's Tailwind classes for hard-coded colours
   (`bg-white`, `text-black`, `bg-[#…]`, `text-[#…]`) and convert them
   to theme tokens / `dark:` variants driven by `data-theme` (if the
   app's Tailwind dark variant is class-based, configure it to use
   `[data-theme="dark"]` as the variant selector — do not use the
   media-query dark variant, or the manual toggle cannot work).

## 8. Acceptance criteria

1. Toggle cycles `system → light → dark → system`; the choice persists
   across reloads (localStorage) and across views; a fresh browser
   (no stored value) follows the OS.
2. No white flash on load in dark mode (no-flash script present and
   effective — verified by a cold load with dark stored / dark OS).
3. Contrast table (§6) passes in both modes, measured, with the numbers
   recorded in the build report.
4. Grep of the shipped CSS: zero hex/rgb literals outside the token
   definitions (allow-list recorded in the build report).
5. Every view renders correctly in dark mode: homepage, `?q=` deep
   link, detail modal open, suggestion dropdown open, Saved view,
   tool page (app), Top-100 page (when it lands — re-check then).
   Screenshots in both modes at 390px and 1280px in the build report.
6. The toggle fits the topbar at 390px (no wrap, no overflow).
7. The media-query dark block does not override a manual Light choice
   on a dark-system device (test explicitly: OS dark + stored Light →
   page is light).
8. No transition on theme switch (or disabled under reduced motion).
9. Probe suite `node probe-verify.js` still passes (display-only
   change). `bun run typecheck` passes.

## 9. Open questions / risks for the parent

- **Dark token values (§2)** are the brief's proposal, verified against
  the contrast table at build time. If a value fails, the builder
  adjusts the value — the owner does not need to pick hex codes.
- **Cycle button vs menu:** the brief picks the cycle button. If the
  owner prefers an explicit Light/Dark/System menu, that is a small
  swap — the persistence and token work is identical.
- **App's Tailwind dark-variant configuration** is unknown from the
  repo (whether it is media-based or class-based). The builder must
  read the live `theme.css` / Tailwind config first; if the dark
  variant is media-based, reconfiguring it is part of this brief, not
  a separate job.
- **The app's existing `prefers-color-scheme` block** may already give
  some users dark mode via the OS. This brief replaces that mechanism
  with the manual toggle + system default — the visible result for a
  dark-OS user with no stored choice is identical (dark), so no user
  loses a theme they had.
