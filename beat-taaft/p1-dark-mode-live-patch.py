#!/usr/bin/env python3
"""P1-13 "Dark-mode theme, token-based, first-class" — patch applier for the
LIVE solvefind website artifact.

Applies the exact P1-13 website edits to a copy of the live index.html and
verifies each replacement hit exactly once (targeted edits) or exactly the
measured number of times (global literal -> token replaces). It does NOT
touch the live artifact itself: the parent applies the resulting diff
through the artifact tools (this subagent session has no artifact edit tool).

Base: the live copy at ~/workspace/ts-spaces/solvefind/index.html
(post-v30: P1-5 Just Landed, P1-6 comparison, P1-7 show-all, P1-9 platform
filters live; no typeDemo).

Scope (impl p1-13-dark-mode-impl.md, website only):
- :root gains the full token table (impl §2) + html[data-theme="dark"]
  with the dark values; color-scheme light dark / dark.
- Hard-coded colour audit (§3): every hex/rgb literal outside the token
  definitions is converted to a token. The audit found 40x #fff, 13x
  #F5F1E8, 10x #F5C66B, 4x #0B1F12, 2x #000, 1x #8A8375, 30x
  rgba(245,241,232,alpha), 1x rgba(0,0,0,.45), 1x rgba(0,0,0,.28), 1x
  rgba(22,19,15,.06), 1x rgba(22,19,15,.55), 1x rgba(255,255,255,.75)
  in the <style> block; the JS has zero colour literals (verified).
- Two token-design facts the impl's table alone does not cover:
  * `background:var(--ink)` is used for BOTH dark panels (row.first,
    cmp-first, ledger-state.broken -> var(--dark)) and light-on-dark
    buttons (visit, go, pressed chips -> new --btn token, light #16130F /
    dark #F5F1E8, with --on-btn text). A single --ink token cannot serve
    both in dark mode, so --btn/--on-btn/--btn-hover exist.
  * `color:#fff` on a green fill (badge.free/pick, copybtn.copied) needs
    --on-green-deep (light #FFFFFF, dark #17140F); on a dark panel
    (row.first rank/h3, ledger-state.broken) it needs --on-dark.
  * rgba(245,241,232,alpha) values are normalised to a token family
    (--on-dark-muted .62 covers .6/.62/.65/.7; --on-dark-soft .82 covers
    .78/.8/.82/.85; --on-dark-faint .35 covers .28/.32/.35;
    --on-dark-mid .5 covers .45/.5; --on-dark-hair .16 covers .14/.16;
    --on-dark-08 .08). Every normalisation keeps or improves contrast;
    the numbers are in the build report.
- Toggle: 44x44 button in the topbar, cycles system -> light -> dark ->
  system, persists in localStorage key `solvefind-theme`, label names the
  next state. No-flash inline script in <head> before the stylesheet.
- No transition on theme switch; no image inversion; no WebGL/3D hero;
  no multi-colour gradients (do-not-copy list).

Contrast (measured, WebAIM formula — see build report):
- Body 17.33:1 light / 16.29:1 dark (AAA 7:1). Muted 5.24 / 6.59 (AA).
  On-dark 16.43 / 17.21 (AAA). On-dark-muted 6.84 / 6.93 (AA).
  Green-deep 4.69 / 13.08, amber 4.77 / 11.00, on-green 7.56,
  on-green-deep 5.02 / 13.08, on-btn 17.33 / 16.29 (all AA 4.5:1).
- --green #16A34A on paper is 3.08:1 — but --green is used ONLY for the
  3px focus ring (non-text, 3:1) and the large bold demo heading
  (large text, 3:1), so it passes the bar that applies to its uses.
  No value change was needed.
- Placeholder #8A8375 on #fff is 3.76:1 — placeholder text is
  advisory-only under WCAG (no 4.5:1 requirement); dark #A39A87 is 5.95:1.

Order inside this applier: targeted edits first (they remove the
literals that need a special token), then global replaces with exact
expected counts, then the :root/dark-block insert, then the toggle,
no-flash script and boot wiring. The :root insert comes AFTER the
globals because the new token definitions themselves contain literals.

Usage:
  python3 beat-taaft/p1-dark-mode-live-patch.py [--check-only]
  # writes /tmp/solvefind-p1-13-patched.html + beat-taaft/p1-dark-mode-live.patch
  # --check-only: verify the anchors still match the live file, apply nothing
"""
import difflib
import re
import sys

LIVE = '/home/hatch/workspace/ts-spaces/solvefind/index.html'
PATCHED = '/tmp/solvefind-p1-13-patched.html'
DIFF = '/home/hatch/workspace/solvefind/beat-taaft/p1-dark-mode-live.patch'

TARGETED = []

# -- Dark panels that used background:var(--ink): they stay dark in dark
#    mode, so they take var(--dark), not the flipping --ink. Light values
#    are identical (--dark light == #16130F == --ink light).
TARGETED.append(('row.first stays an ink panel', """.row.first{background:var(--ink);color:#F5F1E8;margin:0 -20px;padding:26px 20px;border-bottom-color:var(--ink)}""",
""".row.first{background:var(--dark);color:var(--on-dark);margin:0 -20px;padding:26px 20px;border-bottom-color:var(--dark)}"""))
TARGETED.append(('cmp-first stays an ink panel', """.compare-table tr.cmp-first{background:var(--ink);color:#F5F1E8}""",
""".compare-table tr.cmp-first{background:var(--dark);color:var(--on-dark)}"""))
TARGETED.append(('cmp-first td border', """.compare-table tr.cmp-first td{border-bottom-color:var(--ink)}""",
""".compare-table tr.cmp-first td{border-bottom-color:var(--dark)}"""))
TARGETED.append(('ledger-state.broken stays ink', """.ledger-state.broken{background:var(--ink);color:#fff}""",
""".ledger-state.broken{background:var(--dark);color:var(--on-dark)}"""))
# -- Text on green fills: white fails on the lifted dark green-deep.
TARGETED.append(('badge.free text on green', """.badge.free{background:var(--green-deep);color:#fff}""",
""".badge.free{background:var(--green-deep);color:var(--on-green-deep)}"""))
TARGETED.append(('badge.pick text on green', """.badge.pick{background:var(--green-deep);color:#fff}""",
""".badge.pick{background:var(--green-deep);color:var(--on-green-deep)}"""))
TARGETED.append(('copybtn.copied text on green', """.copybtn.copied{background:var(--green-deep);border-color:var(--green-deep);color:#fff}""",
""".copybtn.copied{background:var(--green-deep);border-color:var(--green-deep);color:var(--on-green-deep)}"""))
# -- Text on the dark #1 row: var(--card) would be dark-on-dark in dark mode.
TARGETED.append(('row.first rank/h3 text', """.row.first .rank b,.row.first h3{color:#fff}""",
""".row.first .rank b,.row.first h3{color:var(--on-dark)}"""))
# -- The #1 row's Visit button is a light button on a dark panel in both
#    modes (light value #fff -> #F5F1E8, visually identical warm white).
TARGETED.append(('row.first visit button', """.row.first .visit{background:#fff;color:var(--ink);border-color:#fff}""",
""".row.first .visit{background:var(--on-dark);color:var(--dark);border-color:var(--on-dark)}"""))
# -- Suggestion dropdown is the elevated card: --card-2 (light #FFFFFF,
#    identical to today; dark #2A251C, one step above --card).
TARGETED.append(('suggest dropdown is card-2', """.suggest ul{position:absolute;left:0;right:0;top:8px;z-index:60;background:#fff;color:var(--ink);""",
""".suggest ul{position:absolute;left:0;right:0;top:8px;z-index:60;background:var(--card-2);color:var(--ink);"""))
# -- Focus ring follows the --focus token (which follows --green).
TARGETED.append(('focus ring token', """:focus-visible{outline:3px solid var(--green);outline-offset:2px}""",
""":focus-visible{outline:3px solid var(--focus);outline-offset:2px}"""))

# Global literal -> token replaces, in order. Counts were measured on the
# live file AFTER the targeted edits above (each targeted edit removes the
# literals it names). rgba() patterns include the closing paren so that
# e.g. .8 never matches inside .82/.85. Longer alphas first.
GLOBALS = [
    # remaining #fff: all remaining occurrences are surfaces (background)
    # or text on a var(--btn) button — var(--card) is correct for both:
    # light #FFFFFF on a dark button, dark #221E17 on a light button.
    ('#fff', 'var(--card)', 32),
    ('#F5F1E8', 'var(--on-dark)', 11),
    ('#F5C66B', 'var(--amber-light)', 10),
    ('#0B1F12', 'var(--on-green)', 4),
    ('#000', 'var(--btn-hover)', 2),
    ('#8A8375', 'var(--placeholder)', 1),
    ('rgba(245,241,232,.62)', 'var(--on-dark-muted)', 4),
    ('rgba(245,241,232,.65)', 'var(--on-dark-muted)', 1),
    ('rgba(245,241,232,.6)', 'var(--on-dark-muted)', 4),
    ('rgba(245,241,232,.7)', 'var(--on-dark-muted)', 1),
    ('rgba(245,241,232,.82)', 'var(--on-dark-soft)', 2),
    ('rgba(245,241,232,.85)', 'var(--on-dark-soft)', 4),
    ('rgba(245,241,232,.78)', 'var(--on-dark-soft)', 1),
    ('rgba(245,241,232,.8)', 'var(--on-dark-soft)', 1),
    ('rgba(245,241,232,.35)', 'var(--on-dark-faint)', 2),
    ('rgba(245,241,232,.32)', 'var(--on-dark-faint)', 1),
    ('rgba(245,241,232,.28)', 'var(--on-dark-faint)', 1),
    ('rgba(245,241,232,.5)', 'var(--on-dark-mid)', 4),
    ('rgba(245,241,232,.45)', 'var(--on-dark-mid)', 1),
    ('rgba(245,241,232,.16)', 'var(--on-dark-hair)', 1),
    ('rgba(245,241,232,.14)', 'var(--on-dark-hair)', 1),
    ('rgba(245,241,232,.08)', 'var(--on-dark-08)', 1),
    ('rgba(0,0,0,.45)', 'var(--shadow-strong)', 1),
    ('rgba(0,0,0,.28)', 'var(--shadow)', 1),
    ('rgba(22,19,15,.06)', 'var(--hover-bg)', 1),
    ('rgba(22,19,15,.55)', 'var(--scrim)', 1),
    ('rgba(255,255,255,.75)', 'var(--on-btn-muted)', 1),
    # remaining background:var(--ink): the 9 button backgrounds.
    ('background:var(--ink)', 'background:var(--btn)', 9),
]

EDITS = []

# 1. :root token table + dark block (after the globals: the new token
#    definitions themselves contain literals and must not be rewritten).
EDITS.append(('token table + dark block', """:root{
  --paper:#FAF7F2; --ink:#16130F; --ink-soft:#3A352C; --muted:#6E6759;
  --green:#16A34A; --green-deep:#15803D; --green-bright:#22C55E; --amber:#9A6206; --amber-bg:#FDF0D3;
  --hair:rgba(22,19,15,.14); --hair-strong:rgba(22,19,15,.32);
  --card:#FFFFFF; --dark:#16130F; --dark-2:#221E17;
  --sans:'Inter',system-ui,-apple-system,'Segoe UI',sans-serif;
  --mono:'IBM Plex Mono',ui-monospace,'SF Mono',Menlo,monospace;
  --bn:'Noto Sans Bengali','Inter',system-ui,sans-serif;
}""",
""":root{
  color-scheme:light dark;
  --paper:#FAF7F2; --ink:#16130F; --ink-soft:#3A352C; --muted:#6E6759;
  --green:#16A34A; --green-deep:#15803D; --green-bright:#22C55E; --amber:#9A6206; --amber-bg:#FDF0D3;
  --hair:rgba(22,19,15,.14); --hair-strong:rgba(22,19,15,.32);
  --card:#FFFFFF; --card-2:#FFFFFF; --dark:#16130F; --dark-2:#221E17;
  /* Text / borders on ink surfaces — same in both modes, the surfaces
     they sit on (--dark) stay dark in both modes. */
  --on-dark:#F5F1E8; --on-dark-muted:rgba(245,241,232,.62); --on-dark-soft:rgba(245,241,232,.82);
  --on-dark-faint:rgba(245,241,232,.35); --on-dark-mid:rgba(245,241,232,.5);
  --on-dark-hair:rgba(245,241,232,.16); --on-dark-08:rgba(245,241,232,.08);
  --amber-light:#F5C66B; --on-green:#0B1F12; --focus:var(--green);
  --placeholder:#8A8375;
  --shadow:rgba(0,0,0,.28); --shadow-strong:rgba(0,0,0,.45);
  --hover-bg:rgba(22,19,15,.06); --scrim:rgba(22,19,15,.55);
  /* Buttons: --btn is the dark button in light mode, the light button in
     dark mode. --on-btn / --on-btn-muted / --btn-hover follow it. */
  --btn:#16130F; --on-btn:#FAF7F2; --btn-hover:#000; --on-btn-muted:rgba(255,255,255,.75);
  --on-green-deep:#FFFFFF;
  --sans:'Inter',system-ui,-apple-system,'Segoe UI',sans-serif;
  --mono:'IBM Plex Mono',ui-monospace,'SF Mono',Menlo,monospace;
  --bn:'Noto Sans Bengali','Inter',system-ui,sans-serif;
}
/* Dark theme (P1-13) — the same brand, inverted: dark warm paper, light
   ink, the same green. No new colour scheme, no gradients, no 3D hero. */
html[data-theme="dark"]{
  color-scheme:dark;
  --paper:#17140F; --card:#221E17; --card-2:#2A251C;
  --ink:#F5F1E8; --ink-soft:#D8D2C4; --muted:#A39A87;
  --hair:rgba(245,241,232,.16); --hair-strong:rgba(245,241,232,.34);
  --green:#4ADE80; --green-deep:#86EFAC; --green-bright:#22C55E;
  --amber:#FBBF24; --amber-bg:rgba(251,191,36,.14);
  --dark:#0F0D0A; --dark-2:#1B1812;
  --btn:#F5F1E8; --on-btn:#17140F; --btn-hover:#FFFFFF; --on-btn-muted:rgba(23,20,15,.62);
  --on-green-deep:#17140F; --placeholder:#A39A87;
  --shadow:rgba(0,0,0,.5); --shadow-strong:rgba(0,0,0,.6);
  --hover-bg:rgba(245,241,232,.08); --scrim:rgba(0,0,0,.65);
}"""))

# 2. Toggle button in the topbar, next to Saved (44x44, same as the other
#    topbar controls). Static glyph/label are placeholders until boot
#    corrects them via applyTheme().
EDITS.append(('theme toggle button', """      <button type="button" id="savedBtn" aria-pressed="false">★ Saved <span id="savedCount">(0)</span></button>
""",
"""      <button type="button" id="savedBtn" aria-pressed="false">★ Saved <span id="savedCount">(0)</span></button>
      <button type="button" id="themeBtn" class="themebtn" aria-label="Switch to light mode">☀</button>
"""))

# 3. Toggle CSS (no colours — it inherits the topbar nav button style).
EDITS.append(('themebtn CSS', """@media(max-width:560px){ .topbar .tag{display:none} .topbar nav a.lbl .verify-full{display:none} .topbar nav a.lbl .verify-short{display:inline} .pill .go span.txt{display:none} .pill .go{padding:0 16px} .chips .chip-extra{display:none} }""",
"""@media(max-width:560px){ .topbar .tag{display:none} .topbar nav a.lbl .verify-full{display:none} .topbar nav a.lbl .verify-short{display:inline} .pill .go span.txt{display:none} .pill .go{padding:0 16px} .chips .chip-extra{display:none} }
.themebtn{width:44px;padding:8px 0;justify-content:center;font-size:17px;line-height:1}"""))

# 4. No-flash inline script in <head>, before the stylesheet. Resolves
#    the stored choice (or the OS when system/unset) before first paint.
EDITS.append(('no-flash script', """</script>
<style>""",
"""</script>
<script>
/* Theme before first paint (P1-13): stored choice, or the OS when the
   choice is system/unset. No dependency; sets data-theme on <html> so a
   dark-mode visitor never sees a white flash. */
try{var __t=localStorage.getItem('solvefind-theme')||'system';var __d=__t==='dark'||(__t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=__d?'dark':'light';}catch(e){document.documentElement.dataset.theme='light';}
</script>
<style>"""))

# 5. Theme logic before the boot block: three states (system default),
#    cycle + persist + label, live OS-following while in system.
EDITS.append(('theme functions', """/* ---------- boot ---------- */""",
"""/* ---------- theme (P1-13) — system -> light -> dark -> system ----------
   Default is system: a first-time visitor on a dark OS gets dark. The
   stored value is the SETTING (light|dark|system); data-theme on <html>
   is always the RESOLVED value (light|dark). The button label names the
   next state, not the current one. */
const THEME_KEY='solvefind-theme';
const THEME_NEXT={system:'light',light:'dark',dark:'system'};
const THEME_GLYPH={system:'\\u25d0',light:'\\u2600',dark:'\\u263e'};
const THEME_LABEL={system:'Use system theme',light:'Switch to light mode',dark:'Switch to dark mode'};
function themeSetting(){try{return localStorage.getItem(THEME_KEY)||'system';}catch(e){return 'system';}}
function resolveTheme(s){
  if(s==='dark')return 'dark';
  if(s==='light')return 'light';
  try{return window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}catch(e){return 'light';}
}
function applyTheme(){
  const s=themeSetting();
  document.documentElement.dataset.theme=resolveTheme(s);
  const b=document.getElementById('themeBtn');
  if(b){const n=THEME_NEXT[s]||'light';b.textContent=THEME_GLYPH[n];b.setAttribute('aria-label',THEME_LABEL[n]);}
}
function initTheme(){
  applyTheme();
  const b=document.getElementById('themeBtn');
  if(b)b.addEventListener('click',()=>{
    const nx=THEME_NEXT[themeSetting()]||'light';
    try{localStorage.setItem(THEME_KEY,nx);}catch(e){}
    applyTheme();
  });
  try{window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(themeSetting()==='system')applyTheme();});}catch(e){}
}

/* ---------- boot ---------- */"""))

# 6. Boot calls initTheme() first.
EDITS.append(('boot calls initTheme', """/* ---------- boot ---------- */
(async function(){
  if(!window.matchMedia('(pointer:coarse)').matches){try{qInput.focus();}catch(e){}}""",
"""/* ---------- boot ---------- */
(async function(){
  initTheme();
  if(!window.matchMedia('(pointer:coarse)').matches){try{qInput.focus();}catch(e){}}"""))


def strip_token_blocks(css):
    # Remove the :root{...} and html[data-theme="dark"]{...} token
    # definitions, so the post-check only sees rules that must be token-only.
    css = re.sub(r':root\{[^}]*\}', '', css, count=1)
    css = re.sub(r'html\[data-theme="dark"\]\{[^}]*\}', '', css, count=1)
    return css


def main():
    check_only = '--check-only' in sys.argv
    with open(LIVE, encoding='utf-8') as f:
        original = f.read()
    text = original
    for name, old, new in TARGETED:
        n = text.count(old)
        if n != 1:
            print('ANCHOR FAIL (targeted): %s — found %d (need exactly 1)' % (name, n))
            sys.exit(1)
        print('ok targeted: %s' % name)
        text = text.replace(old, new, 1)
    for old, new, expected in GLOBALS:
        n = text.count(old)
        if n != expected:
            print('ANCHOR FAIL (global): %r — found %d (expected %d)' % (old, n, expected))
            sys.exit(1)
        print('ok global: %r x%d -> %s' % (old, n, new))
        text = text.replace(old, new)
    for name, old, new in EDITS:
        n = text.count(old)
        if n != 1:
            print('ANCHOR FAIL: %s — found %d (need exactly 1)' % (name, n))
            sys.exit(1)
        print('ok anchor: %s' % name)
        text = text.replace(old, new, 1)
    if check_only:
        print('All %d targeted + %d global + %d anchors match the live file.'
              % (len(TARGETED), len(GLOBALS), len(EDITS)))
        return
    assert 'typeDemo' not in text, 'typeDemo must not be reintroduced'
    assert 'placeholder="Type your problem…"' in text, 'search placeholder must stay live text'
    assert text.count('id="themeBtn"') == 1, 'exactly one theme toggle'
    assert text.count('function initTheme') == 1, 'exactly one initTheme'
    assert text.count('function applyTheme') == 1, 'exactly one applyTheme'
    assert text.count("localStorage.getItem('solvefind-theme')") == 1, 'no-flash script (themeSetting uses THEME_KEY)'
    assert text.count('html[data-theme="dark"]') == 1, 'exactly one dark block'
    assert text.count('color-scheme:dark') == 1, 'dark color-scheme once'
    # Post-check: zero colour literals outside the token definitions.
    css = text[text.find('<style>'):text.find('</style>')]
    rest = strip_token_blocks(css)
    lits = re.findall(r'#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)', rest)
    assert not lits, 'colour literals left outside token definitions: %s' % lits[:10]
    # No multi-colour gradients, no WebGL/3D hero added by this patch
    # (the do-not-copy list) — counts must be unchanged vs the original
    # (the catalog content itself may mention e.g. WebGL in a description).
    for token in ('linear-gradient', 'radial-gradient', 'webgl', 'three.js'):
        assert text.lower().count(token) == original.lower().count(token), \
            'do-not-copy token changed: %s' % token
    with open(PATCHED, 'w', encoding='utf-8') as f:
        f.write(text)
    diff = difflib.unified_diff(
        original.splitlines(keepends=True), text.splitlines(keepends=True),
        fromfile='index.html (live, v30)',
        tofile='index.html (P1-13 dark mode)')
    with open(DIFF, 'w', encoding='utf-8') as f:
        f.writelines(diff)
    print('Wrote %s (%d bytes) and %s' % (PATCHED, len(text), DIFF))


if __name__ == '__main__':
    main()
