# FEL style guide

Rewritten from the code on 2026-12-26. The code is the authority; where this file and the code disagree, the code wins
and this file is the bug. The earlier guide (DM Sans, Plus Jakarta Sans, light and dark themes, `bg-primary`) described
a look the app no longer has.

The app is dark only. One ink, one card surface, seven accents, two page faces, six type roles, one kit.

---

## 1. Colour: `lib/design/tokens.ts`

Every colour has a name. Use the name; do not write a hex or a white-alpha by hand.

| Token | Tailwind class stem | Value | Use |
|---|---|---|---|
| `bg` | `fel-bg` | `#050505` | the page ink |
| `surface` | `fel-surface` | `#0c0c11` | the one card material |
| `surface2` | `fel-surface-2` | `#161d27` | a raised or selected surface |
| `line` | `fel-line` | `#232c38` | hairlines and card borders |
| `text` | `fel-text` | `#f2f5f9` | body text |
| `textSoft` | `fel-soft` | `#c3cad3` | secondary text |
| `textDim` | `fel-dim` | `#8b97a5` | supporting lines |
| `textQuiet` | `fel-quiet` | `#7d8794` | the quietest text that still passes 4.5:1 |
| `cyan` | `fel-cyan` | `#00E5FF` | the app's one action colour, eyebrows, links |
| `gold` | `fel-gold` | `#FFD700` | coins, wins, warnings that are not errors |
| `ember` | `fel-ember` | `#FF7A2F` | hoops, heat |
| `crimson` | `fel-crimson` | `#FF3366` | errors, destructive actions, combat |
| `emerald` | `fel-emerald` | `#00FF9D` | success, gains |
| `violet` | `fel-violet` | `#A855F7` | shards, craft |
| `indigo` | `fel-indigo` | `#7B61FF` | craft, story |
| `them` | `fel-them` | `#facc15` | the rival side on the HUD only |
| `info` | `fel-info` | `#9ad7ff` | a quiet HUD read only |
| `violetText`, `indigoText` | `fel-violet-text`, `fel-indigo-text` | `#ad5ff7`, `#876fff` | violet or indigo as text (the accents themselves fail contrast as text) |

The four text steps (`TEXT_LADDER`) each clear 4.5:1 on each of the three surfaces; `lib/design/tokens.test.ts` measures it.

### See-through white and black: `SEE_THROUGH`

White or black at an alpha has a name too (owner, 2026-12-26: "Yes, exact-match tokens"). Four families, named for what
they do. The number is the alpha in percent, and the value is exactly what the hand-written class was:
`text-fel-white-60` is `text-white/60`, `rgb(255 255 255 / 0.6)`.

| Family | Class | Steps | Use |
|---|---|---|---|
| `white` | `text-fel-white-NN` | 50, 55, 60, 65, 70, 75, 80, 85, 90 | white text that lets the surface through. 50 is the lowest step because white under 50 % fails 4.5:1 on the ink |
| `wash` | `bg-fel-wash-NN` | 5, 10, 15 | a faint white fill: a quiet panel (5), a hover or a pressed chip (10), a lit one (15) |
| `wire` | `border-fel-wire-NN` | 5, 6, 8, 10, 15, 20, 25, 30 | a white hairline: a card edge (10), a divider (5 to 8), an edge that should be seen (15 to 30) |
| `backdrop` | `bg-fel-backdrop-NN` | 30, 40, 50, 60, 70, 75, 80 | a black fill: an inset well (30, 40), a caption plate over a picture (50, 60), a scrim under a sheet (70 to 80) |

Rules:

- **Nothing was rounded, and nothing is to be.** A step exists because that exact alpha was already used at least 20
  times. `wire-5`, `wire-6` and `wire-8` are three steps because the pages hold three values; folding them into one
  is a visible change and the owner's call.
- **An alpha with no step has no token.** `text-white/45`, `border-white/12`, `bg-black/85` and the like (about 160
  uses) stay written by hand and stay counted as hand-made. Do not add a step to make one pass; pick the nearest step
  only with the owner's yes.
- **No opacity modifier on these.** The alpha is in the name. `lib/design/see-through.test.ts` fails a `/NN` after one.
- For new work on a solid surface, prefer the solid ladder (`text-fel-soft`, `text-fel-dim`, `border-fel-line`): it is
  the same on every surface. Reach for see-through only when what is behind must show (a picture, a gradient, a game).
- `text-fel-dim` is **not** `text-fel-white-50` and `border-fel-line` is **not** `border-fel-wire-10`. They are
  different colours; swapping one for the other is a look change.

`lib/design/see-through.test.ts` holds all of it: each token compiles to the same declaration as its hand-written class,
and each family sorts in the stylesheet where `white` and `black` sorted (see the trap, below).

Do:

```tsx
<p className="text-fel-dim">Your week, your bests, your record.</p>
<div className="border border-fel-line bg-fel-surface" />
<span className="text-fel-cyan/80" />            // an accent with alpha is fine: the token carries it
```

Don't:

```tsx
<p className="text-white/40" />                  // under the floor, and by hand
<p className="text-white/60" />                  // has a name: text-fel-white-60
<div className="bg-[#0c0c11]" />                 // the same value, unnamed
<div style={{ color: '#ffb020' }} />             // amber is not in the set (the Marketplace used to be this)
```

For inline styles (a colour built from data, a canvas), import `COLOR` and use `COLOR.cyan`. For a room drawn with
inline styles, use `HUB_LOOK` (section 5).

### The ratchet

`lib/design/token-ratchet.test.ts` holds the numbers in `lib/design/token-ratchet.json`: the share of colour classes
that are tokens may only rise (13.2 % at the audit; on 2026-12-26, 23.8 % after the exact hex matches, 69.5 % after
the see-through scale and 75.7 % after the same rename in `components/games`); hex literals, arbitrary colour classes and white/black alpha classes written by hand may each
only fall; no folder may hold more hand-made colours than it did. A see-through token counts as a token; a
`white/NN` or `black/NN` written by hand counts as hand-made whether or not a step exists for it.
Measure with `npx tsx scripts/probes/quality-audit/token-ratchet.ts`; save a lower baseline with `--write`. Never raise
the baseline to pass.

### The trap: "the same hex" is not "the same picture"

Tailwind 3.3 writes classes of the same property in class-name order, and when two of them meet on one element the
later one in the stylesheet wins, whatever order you typed them in. `bg-[#00E5FF]` sorts before `bg-black/40`;
`bg-fel-cyan` sorts after it. So this element changes colour when the hex is renamed to its token:

```tsx
<div className={`bg-black/40 ${on ? 'bg-[#00E5FF]' : ''}`} />   // black wins today
<div className={`bg-black/40 ${on ? 'bg-fel-cyan' : ''}`} />    // cyan wins after the "exact" rename
```

When you migrate a colour, check that no other class of the same property and variant can land on the same element
(or use one conditional that picks exactly one class). The 2026-12-26 hex migration left 198 exact matches alone for
this reason. `components/auth-form.tsx`, `workout-view.tsx`, `soundtrack/soundtrack-dock.tsx`,
`coach-store/store-offer-links.tsx`, `age-step.tsx` and one line of `signature-view.tsx` are pinned word for word by
tests and were left too.

The see-through scale has the same trap and one more. `text-white` sorts before `text-white/60` and after
`text-fel-white-60`; `border-transparent` sorts before `border-white/10` and after `border-fel-wire-10`. So:

```tsx
<p className={`text-white/60 ${on ? 'text-white' : ''}`} />        // white/60 wins today (a bug, but the picture)
<p className={`text-fel-white-60 ${on ? 'text-white' : ''}`} />    // white wins after the rename
```

`scripts/probes/quality-audit/see-through-codemod.mts` does the rename and holds these back: it compiles every class,
old and new, with the app's config and renames a class only where nothing it can meet on its element changes sides.
Run it without `--write` to see what it would do; `--held=<file>` lists what it left and why. On 2026-12-26 it renamed
4,153 classes and held back 143. It left `components/games` (phase 3 of the quality plan), `components/closet` (being
rebuilt on another branch) and 16 files a test pins word for word (named in the script, each with its test).

---

## 2. Type: `lib/design/type.ts`

Faces are local files loaded with `next/font/local` in `app/layout.tsx` (no network font; `lib/design/fonts.test.ts`
holds it): Barlow Condensed (`font-display`, `--font-display`) for titles and numbers, IBM Plex Sans (`font-sans`,
`--font-sans`) for reading, JetBrains Mono (`font-mono`) for columns of figures that must line up, not for labels or
sentences. A fourth face, Chakra Petch (`--fel-font-display`, the `fel-heading` class and the in-game cards), is the
older console face: it is still on the start card and the HUD; do not add it to a new page.

Six roles. Use `TYPE.<role>`; do not set a size by hand.

| Role | Phone / wide | What it is |
|---|---|---|
| `TYPE.display` | 44 / 64 px, extra-bold, uppercase | a tab's hero title |
| `TYPE.title` | 30 / 36 px, bold | a page's title |
| `TYPE.heading` | 20 px, bold, uppercase | a section or a sheet |
| `TYPE.body` | 16 px | reading text; legal and disclosure text is never smaller |
| `TYPE.small` | 14 px, medium | a supporting line of at most `MAX_SMALL_WORDS` (12) words |
| `TYPE.label` | 12 px, semibold, uppercase, tracked | eyebrows, tabs, tags |

`lineSize(text)` picks `small` or `body` by the word count. `NUM` is the class for a big figure.

Do:

```tsx
<h2 className={`${TYPE.heading} text-white`}>The feed</h2>
<p className={`${lineSize(lede)} text-fel-dim`}>{lede}</p>
```

Don't:

```tsx
<h2 className="text-[19px] font-black tracking-wide" />
<p className="font-mono text-xs" />               // typewriter for a sentence
```

---

## 3. Space and shape: `lib/design/space.ts`

`SPACE` (Tailwind steps 1, 2, 3, 4, 6, 8, 12), `LAYOUT` (20 px gutter, 32 px between sections, a 1080 px column),
`RADII` (12, 16, 20 for a card, 28, pill). Every tap target is at least 44 px (`min-h-11`).

---

## 4. The page frame

Every page title goes through the kit. `components/ui/fel/title.scan.test.ts` fails a raw `<h1` outside it; the
allow-list in that test only shrinks.

| Use | For |
|---|---|
| `TabPage` (`components/shell/tab-page.tsx`) | a tab or a page with the standard column: eyebrow, title, lede, optional hero |
| `HeroHeader` | a full-bleed picture header with one primary action |
| `PageHeader` | eyebrow, title, lede, an optional back link and aside, inside your own layout |
| `Title kind="hero" \| "page" \| "sheet"` | just the `<h1>`, at 44/64, 30/36 or 20 px |

```tsx
<PageHeader eyebrow="Wallet" title="Your balances" lede="Earned by training and playing." back={{ href: '/profile', label: 'Profile' }} />
<Title kind="sheet">Pause</Title>
```

---

## 5. The kit: `components/ui/fel`

| Component | Use |
|---|---|
| `PrimaryCta` | the one main action of a screen. One a page. Cyan |
| `Chip` | every secondary action and door |
| `MediaCard`, `StatCard`, `ListRow` | cards and rows |
| `SegmentedTabs` | switching views in place |
| `StatRing`, `BigNumber` | a score, a figure |
| `EmptyState` | nothing here yet: one line and one way forward |
| `Skeleton`, `SkeletonGroup` | the shape of what is loading |
| `PageEnter`, `enterDelay` | the entrance |
| `LoadingScreen` (`page-states.tsx`) | a route's `loading.tsx` |
| `ErrorScreen` (`page-states.tsx`) | a route's `error.tsx`: plain words, Retry, a way home, never the error text |

Also part of the system:

- `HUB_LOOK` (`lib/design/hubLook.ts`): the same look as inline styles, built only from the tokens, for rooms drawn
  with inline styles (the Marketplace and FEL Kitchens).
- `StoreTabs` (`components/shop/store-tabs.tsx`): the tab row every shop page carries. Tabs come from
  `lib/nav/store.ts`; a tab whose room is closed is not shown.
- `PlayLead` (`components/shell/play-lead.tsx`): Play's four tiles, which follow the player (`lib/nav/playLead.ts`).

### Loading and failing

```tsx
// app/<section>/error.tsx
'use client';
export default function Error(p: { error: Error; reset: () => void }) {
  return <ErrorScreen {...p} homeHref="/train" homeLabel="Back to Train" />;
}
```

A `loading.tsx` makes Next stream the page, and a streamed page answers 200 before it can `redirect()` or
`notFound()`. So a `loading.tsx` may only sit above pages that do neither; `tests/quality/page-states.test.tsx` fails
one that does. That is why `/play`, `/train` and `/profile` have a failure screen and no loading file today.

### In a game: `components/games/tv-hud`

A game's HUD is drawn with the HUD pieces (`HudFrame`, `HudPlate`, `HudChip`, `Scorebug`, `ScoreValue`, `HudLine`,
`HudBanner`, `HudMeter`), never with the page kit above. Since 2026-12-26 `tv-hud/kit.tsx` adds the screens around
play: `HudTopBar` (the score / clock row: split, wrapping, stacked or in-flow), `HudButton` (primary, secondary, quiet;
48 px), `HudSheet` (the pause frame: mode name in the mode's accent, title, actions, a part that scrolls) and
`HudCountdown`. A host draws its score row with `HudTopBar` and leaves pause, countdown and end card to `BootSplash`
and `EndScreen`; `tv-hud/kit.scan.test.ts` holds that, with a not-yet list that only shrinks. The kit's pause and
countdown ship behind `ui.inGameKit` (0) for the modes in `lib/ui/inGameKit.ts`: add a mode there only with before /
after pictures at three sizes (`scripts/probes/quality-p3/states.mts`).

---

## 6. Navigation

- A room that is not open is on no menu and still opens by its address. `lib/nav/rooms.ts` is the one list; a menu asks
  `roomOpen(href)` or filters with `openOnly(items)`. To reopen a room, delete its line.
- A new link into a closed room without asking the list fails `lib/nav/rooms.test.ts`.
- The doors under each tab come from `lib/nav/doors.ts`; every page must be reachable (`lib/nav/reachability.test.ts`).

---

## 7. Words

- Plain words. No build-log voice ("schema layer", "server-authoritative", "ledger", "resolve") on a player's page.
  `scripts/lang-guard-tests.ts` and `tests/quality/copy-sweep.test.ts` hold it.
- Say a currency or a score in full where it is first met: "Lab Credits", "PRQ: your readiness score".
- Grades are honest from the first run. An F is an F.
- Legal, disclosure and consent text is never reworded in a look pass, and is never under 16 px.
- No `[OWNER`, `[PLACEHOLDER]` or debug marker reaches a visitor:
  `tests/public-pages/no-markers-any-public-route.test.tsx` draws every public route.
- New on-screen strings in a converted folder go in `messages/en/*.json` and through `t()`
  (`tests/i18n-ratchet.test.ts`).

---

## 8. Before you call a look change done

Take before and after pictures at 390 x 844, 844 x 390 and 1440 x 900 with
`scripts/probes/visual-pass/screens-static.mts <outDir> --port=N --only=scene,scene`, and open them. For a change that
should not be visible, diff the two sets: the rig's own noise is about 0.016 % of pixels.

A new look that the owner has not seen ships behind a knob at 0 (`lib/ui/firstRun.ts`, `lib/feel-panel/knobs.ts`), as
`ui.oneStartCard` does.

---

## 9. Infrastructure in the root layout

`app/layout.tsx` is the one place for app-wide providers and chrome. Do not remove an entry without a reason. Today it
mounts: `Providers` (session), `ChunkLoadErrorHandler` (prevents a known chunk-load race), `Toaster`, `StatusRail` and
`TabBar` (the top bar and the tabs), `NavScrollTop`, `ServiceWorkerRegistrar`, `InstallPrompt`, `PartyDock`,
`SoundtrackDock`, `CityBackChip` and `AttributionCapture`.
