---
version: alpha
name: FeedMind
description: A daily paper for YouTube. One frame holds every screen, a sidebar on computers and a tab bar on phones, and one column of text runs through all of them. Near-black canvas in dark (#0C0C0E), white in light, both at parity. Actions are ink, black on light and white on dark; blue is kept for one meaning, time. The signature is a time bar drawn to scale, where the full width is the video and the coloured part is the reading time. One type family, Schibsted Grotesk, drawn for a news publisher; Sora sets the wordmark only. Structure comes from alignment, spacing and 1px rules, never from boxes. Bilingual, French and English.

colors:
  # The light values are canonical; dark ones are in `colors-dark` below.

  # Surfaces
  canvas: "#FFFFFF"           # --canvas (page floor)
  surface: "#FCFCFC"          # --surface (alert dialogs)
  surface-sunken: "#FFFFFF"   # --surface-sunken (dropdown lists)
  surface-subtle: "#F2F2F2"   # --surface-subtle (hover, current page, skeletons)

  # Ink: text hierarchy
  ink: "#16171C"              # --ink (titles, body)
  ink-soft: "#3A3B42"         # --ink-soft (takeaways: long text)
  ink-muted: "#5A5C68"        # --ink-muted (meta, hints, titles already read)

  # Action: the solid button and what is switched on
  action: "#16171C"           # --action
  action-on: "#FFFFFF"        # --action-on
  ring-focus: "#0766EE"       # --ring-focus (focus outline)

  # Time: the only blue of the interface
  accent-time: "#1F49B6"      # --accent-time (reading time, coloured part of the bar)
  time-track: "#D9DAE1"       # --time-track (rest of the bar: the video's length)

  # Lines
  hairline: "#E4E4E4"         # --hairline (rules)
  field-line: "#B9BAC4"       # --field-line (border of a field or an outline button)

  # Signal: status colors (paired with -on for foreground)
  signal-danger: "#D40924"        # --signal-danger
  signal-danger-on: "#F8F8F8"     # --signal-danger-on
  signal-success: "#00AD65"       # --signal-success
  signal-success-on: "#F8F8F8"    # --signal-success-on
  signal-warning: "#E5AE00"       # --signal-warning
  signal-warning-on: "#191000"    # --signal-warning-on

# Dark mode overrides, read by designmd-live. Same format as globals.css .dark {}.
colors-dark:
  canvas: "#0c0c0e"
  surface: "oklch(0.21 0.01 264)"
  surface-sunken: "oklch(0.16 0.01 264)"
  surface-subtle: "oklch(0.22 0.012 264)"
  ink: "#f1f1f5"
  ink-soft: "#c9cad4"
  ink-muted: "#a3a4b2"
  action: "#f1f1f5"
  action-on: "#0c0c0e"
  ring-focus: "#8ba4ff"
  accent-time: "#8ba4ff"
  time-track: "#3a3b45"
  hairline: "#25262d"
  field-line: "#3a3b45"
  signal-danger: "oklch(0.7 0.19 25)"
  signal-danger-on: "oklch(0.15 0 0)"
  signal-success: "oklch(0.7 0.17 158)"
  signal-success-on: "oklch(0.12 0.01 158)"
  signal-warning: "oklch(0.82 0.16 86)"
  signal-warning-on: "oklch(0.16 0.04 86)"

typography:
  hero:
    fontFamily: "Schibsted Grotesk, -apple-system, system-ui, sans-serif"
    fontSize: "calc(100cqw / var(--hero-ems, 5.5))"
    fontWeight: 700
    lineHeight: "0.95"
    letterSpacing: -0.045em
  section:
    fontFamily: "Schibsted Grotesk, -apple-system, system-ui, sans-serif"
    fontSize: "clamp(32px, 5vw, 56px)"
    fontWeight: 700
    lineHeight: "1.08"
    letterSpacing: -0.025em
  display-lg:
    fontFamily: "Schibsted Grotesk, -apple-system, system-ui, sans-serif"
    fontSize: 36px
    fontWeight: 700
    lineHeight: "1.1"
    letterSpacing: -0.015em
  display-md:
    fontFamily: "Schibsted Grotesk, -apple-system, system-ui, sans-serif"
    fontSize: 28px
    fontWeight: 700
    lineHeight: "1.2"
    letterSpacing: -0.01em
  title-xl:
    fontFamily: "Schibsted Grotesk, -apple-system, system-ui, sans-serif"
    fontSize: 20px
    fontWeight: 600
    lineHeight: "1.4"
  title-md:
    fontFamily: "Schibsted Grotesk, -apple-system, system-ui, sans-serif"
    fontSize: 16px
    fontWeight: 600
    lineHeight: "1.4"
  title-sm:
    fontFamily: "Schibsted Grotesk, -apple-system, system-ui, sans-serif"
    fontSize: 14px
    fontWeight: 600
    lineHeight: "1.4"
  body-xl:
    fontFamily: "Schibsted Grotesk, -apple-system, system-ui, sans-serif"
    fontSize: 18px
    fontWeight: 400
    lineHeight: "1.5556"
  body-lg:
    fontFamily: "Schibsted Grotesk, -apple-system, system-ui, sans-serif"
    fontSize: 16px
    fontWeight: 400
    lineHeight: "1.6"
  body:
    fontFamily: "Schibsted Grotesk, -apple-system, system-ui, sans-serif"
    fontSize: 14px
    fontWeight: 400
    lineHeight: "1.55"
  body-sm:
    fontFamily: "Schibsted Grotesk, -apple-system, system-ui, sans-serif"
    fontSize: 13px
    fontWeight: 400
    lineHeight: "1.5"
  caption:
    fontFamily: "Schibsted Grotesk, -apple-system, system-ui, sans-serif"
    fontSize: 12px
    fontWeight: 500
    lineHeight: "1.4"

rounded:
  xs: 2px
  sm: 4px
  md: 6px
  lg: 8px
  xl: 12px
  2xl: 16px
  full: 9999px

spacing:
  xxs: 4px
  xs: 8px
  sm: 12px
  md: 16px
  lg: 24px
  xl: 32px
  xxl: 48px
  section: 64px
  page-top: 96px

z:
  background: -10
  base: auto
  content: 10
  overlay-local: 20
  decoration: 30
  sticky: 40
  overlay: 50

motion:
  duration:
    fast: 150ms
    normal: 200ms
    slow: 300ms
    slower: 500ms
    slowest: 700ms
  easing:
    out: "cubic-bezier(0, 0, 0.2, 1)"
    in-out: "cubic-bezier(0.4, 0, 0.2, 1)"

components:
  button-default:
    backgroundColor: "{colors.action}"
    textColor: "{colors.action-on}"
    typography: "{typography.title-sm}"
    rounded: "{rounded.lg}"
    padding: 0 16px
    height: 40px
  button-outline:
    backgroundColor: transparent
    textColor: "{colors.ink}"
    typography: "{typography.title-sm}"
    rounded: "{rounded.lg}"
    padding: 0 16px
    height: 40px
  button-ghost:
    backgroundColor: transparent
    textColor: "{colors.ink-muted}"
    typography: "{typography.title-sm}"
    rounded: "{rounded.lg}"
    padding: 0 16px
    height: 40px
  button-destructive:
    backgroundColor: "{colors.signal-danger}"
    textColor: "{colors.signal-danger-on}"
    typography: "{typography.title-sm}"
    rounded: "{rounded.lg}"
    padding: 0 16px
    height: 40px
  sidebar:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.title-sm}"
    width: 264px
  tab-bar:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.caption}"
  feed-row:
    backgroundColor: transparent
    textColor: "{colors.ink}"
    typography: "{typography.body-lg}"
  summary-reader:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.body-lg}"
    width: 760px
    height: 100dvh
  creator-chip:
    backgroundColor: transparent
    textColor: "{colors.ink}"
    typography: "{typography.title-sm}"
    rounded: "{rounded.full}"
    height: 44px
  text-input:
    backgroundColor: transparent
    textColor: "{colors.ink}"
    typography: "{typography.body-lg}"
    rounded: "{rounded.lg}"
    padding: 0 16px
    height: 48px
  avatar:
    backgroundColor: "{colors.surface-subtle}"
    textColor: "{colors.ink}"
    typography: "{typography.caption}"
    rounded: "{rounded.full}"
  email-digest:
    backgroundColor: "#FFFFFF"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    padding: 20px 28px
---

## Overview

FeedMind is a **daily paper for YouTube**: something to read, not something to watch. Every choice below follows from that.

- **One frame.** Every screen of the product sits in the same shell: a 264px sidebar from 1024px, a tab bar below. A page brings its content, never a layout. There is no panel, menu or window that duplicates a page.
- **One column.** Title, rule, text. The left edge of the title, the text and the bar is the same line, on every screen.
- **Blue means time.** Reading time and the time bar, nothing else. Buttons are ink. The one other blue is the focus outline, which only the keyboard shows.
- **The time bar**, drawn to scale: full width is the length of the video, the coloured part is the reading time at 230 words per minute (`convex/lib/readingTime.ts`). Never decorative: without a known length there is no bar.
- **No boxes.** Alignment, spacing and 1px rules make the structure. The price table is the only frame of the product.
- **Dark and light at parity.** Dark is the default. The reader follows the theme like everything else.
- **French and English**, same rules, both checked: French is a fifth longer.

> **Source of truth**: `src/app/globals.css`. When a token changes, update it there first, then here.

## Colors

Three layers:

1. **Primitives**: the raw values, in `:root` and `.dark` of `globals.css`.
2. **Semantic tokens**: the vocabulary of this file (`canvas`, `ink`, `action`, `accent-time`, `hairline`…).
3. **Aliases**: the shadcn names (`--color-primary`, `--color-background`…) made by the bridge in `@theme inline`. Components use those utilities.

### Surfaces

- **Canvas** (light #FFFFFF / dark #0C0C0E): the page, the sidebar, the reader. Pure black tires the eyes over long reading. Bridge: `--color-background`.
- **Surface** (light #FCFCFC / dark #16181D): the few things that float in the middle of the page, such as a confirmation. Bridge: `--color-card`.
- **Surface-sunken** (light #FFFFFF / dark #0B0D12): dropdown lists. Bridge: `--color-popover`.
- **Surface-subtle** (light #F2F2F2 / dark #181B20): hover, current page in the sidebar, skeletons. Bridge: `--color-muted`, `--color-accent`, `--color-secondary`.

### Ink

- **Ink** (light #16171C / dark #F1F1F5): titles and text. Bridge: `--color-foreground`.
- **Ink-soft** (light #3A3B42 / dark #C9CAD4): takeaways and the detail under a point: long text that must stay under its title. Bridge: `--color-soft-foreground`.
- **Ink-muted** (light #5A5C68 / dark #A3A4B2): dates, lengths, hints, and the title of a video already read. Bridge: `--color-muted-foreground`.

### Action

- **Action / Action-on** (light #16171C on #FFFFFF, dark #F1F1F5 on #0C0C0E): the solid button, a switch that is on, the chosen chip. One solid button per screen. Bridge: `--color-primary` / `--color-primary-foreground`.
- **Ring-focus** (light #0766EE / dark #8BA4FF): focus outline. Bridge: `--color-ring`.

### Time

- **Accent-time** (light #1F49B6 / dark #8BA4FF): the words "3 min read" and the coloured part of the bar. Bridge: `--color-time`.
- **Time-track** (light #D9DAE1 / dark #3A3B45): the rest of the bar. Bridge: `--color-time-track`.

### Lines

- **Hairline** (light #E4E4E4 / dark #25262D): rules between days, rows and sections. Bridge: `--color-border`.
- **Field-line** (light #B9BAC4 / dark #3A3B45): the border of something you can act on, a field or an outline button. Stronger than a rule, so the two are never confused. Bridge: `--color-input`.

### Signal

Each has its `-on` colour for text on top of it. **Danger** (light #D40924 / dark #E62B34): errors, deleting. **Success** (light #00AD65 / dark #00BD74): a confirmation. **Warning** (light #E5AE00 / dark #F2BB25): a degraded answer, a limit.

### Bridge to shadcn

```css
@theme inline {
  --color-background:   var(--canvas);
  --color-foreground:   var(--ink);
  --color-primary:      var(--action);
  --color-muted:        var(--surface-subtle);
  --color-border:       var(--hairline);
  --color-input:        var(--field-line);
  --color-time:         var(--accent-time);
  /* …and so on. See globals.css for the full bridge. */
}
```

**Never declare `--primary`, `--background`, `--card`, etc. directly in `:root`.**

## Typography

**Schibsted Grotesk** (variable, 400 to 700) for everything: 700 for page and day titles, 600 for video titles, buttons and reading times, 400 for reading. **Sora** 700 sets the wordmark and nothing else. No serif, no monospace.

### Hierarchy

Each style is one Tailwind utility that sets size, weight, line height and letter spacing together. Never add `font-*`, `leading-*` or `tracking-*` beside it.

| Token | Tailwind | Size | Weight | Line | Family | Use |
|---|---|---|---|---|---|---|
| `{typography.hero}` | `text-hero` | as wide as its container | 700 | 0.95 | Schibsted Grotesk | Landing H1 only |
| `{typography.section}` | `text-section` | 32–56px | 700 | 1.08 | Schibsted Grotesk | Landing section titles |
| `{typography.body-xl}` | `text-body-xl` | 18px | 400 | 1.56 | Schibsted Grotesk | First paragraph of a summary, landing introduction and paragraphs |
| `{typography.display-lg}` | `text-display-lg` | 36px | 700 | 1.10 | Schibsted Grotesk | Page and day titles from 1024px, marketing page titles |
| `{typography.display-md}` | `text-display-md` | 28px | 700 | 1.20 | Schibsted Grotesk | Page and day titles on phones, summary title, prices, dialog title |
| `{typography.title-xl}` | `text-title-xl` | 20px | 600 | 1.40 | Schibsted Grotesk | Title of a video in the feed, of a panel, of a summary on phones; wordmark |
| `{typography.title-md}` | `text-title-md` | 16px | 600 | 1.40 | Schibsted Grotesk | Row of the settings, point of a summary |
| `{typography.title-sm}` | `text-title-sm` | 14px | 600 | 1.40 | Schibsted Grotesk | Button, form label, sidebar entry, reading time beside its bar |
| `{typography.body-lg}` | `text-body-lg` | 16px | 400 | 1.60 | Schibsted Grotesk | Takeaways in the feed, reading prose (email digest, long summaries) |
| `{typography.body}` | `text-body` | 14px | 400 | 1.55 | Schibsted Grotesk | **Default body** — paragraphs, lists, card descriptions |
| `{typography.body-sm}` | `text-body-sm` | 13px | 400 | 1.50 | Schibsted Grotesk | Helper text, dense rows |
| `{typography.caption}` | `text-caption` | 12px | 500 | 1.40 | Schibsted Grotesk | Labels, captions, badges, tab bar, avatar initials |

### Principles

- **12px is the floor**, everywhere.
- **Reading text is 15 to 18px**, in lines of 75 characters at most. Buttons and sidebar entries are 14px.
- **No global tabular figures**: they pull apart the punctuation ("1 h 37"). `tabular-nums` only where numbers are stacked and compared, such as the hours of a list.
- `text-pretty` on titles that sit beside a picture, `text-balance` on short titles that stand alone.
- No capitals, no eyebrow label above a title.

## Layout

### Spacing

Base unit 4px, nine tokens. Use the names (`gap-md`, `py-xl`), for margins, padding and gaps.

| Token | Size | Use |
|---|---|---|
| `{spacing.xxs}` | 4px | Title and its hint |
| `{spacing.xs}` | 8px | Icon and its text, label and its field |
| `{spacing.sm}` | 12px | Lines of one video |
| `{spacing.md}` | 16px | Side margin on phones, gap between columns |
| `{spacing.lg}` | 24px | Between groups |
| `{spacing.xl}` | 32px | Side margin from 768px, above and below a video |
| `{spacing.xxl}` | 48px | Top of a page on computers |
| `{spacing.section}` | 64px | Between days |
| `{spacing.page-top}` | 96px | Landing |

The closer two things are in meaning, the closer they are on screen: spacing inside a group is always smaller than around it. Component sizes (`h-11`, `max-w-[976px]`) are not spacing.

### The frame

`src/components/frame/AppFrame.tsx` picks one of three:

| Frame | Pages | What it draws |
|---|---|---|
| `app` | feed, demo, creators, settings, plans when signed in | Sidebar (`lg`) or wordmark row and tab bar; content 976px at most, margins included |
| `site` | plans for visitors, documents, public summary, 404 | A 64px header as wide as the page under it (`SITE_TEXT` 728px, `SITE_WIDE` 1120px) |
| `bare` | landing, sign-in, onboarding | Nothing |

What the feed shows is in the address (`/?creator=…`, `/?view=favorites`, `/?view=search`): the back button, a reload and a shared link all work.

### Breakpoints

| Name | Width | What changes |
|---|---|---|
| Phone | < 768px | 16px margins, 44px controls |
| Tablet | 768 to 1023px | 32px margins; still the tab bar |
| Computer | 1024px and more | Sidebar; the reader opens on the right |

A feed row follows its own width (container query at 600px), not the window's.

### Touch targets

44px on phones for anything that can be pressed, 40px on computers.

## Elevation, Motion, Layers

Only what covers the page has a shadow or a veil (`bg-black/60`). `ease-out`, and five durations (`duration-fast` 150ms, `normal` 200, `slow` 300, `slower` 500, `slowest` 700); no numeric duration. Movement explains where something comes from (the reader slides in from the right) and stops under `prefers-reduced-motion`. No reveal on scroll.

| Token | Tailwind | Use |
|---|---|---|
| `{z.content}` | `z-10` | Above a component's own background |
| `{z.overlay-local}` | `z-20` | Inside one component |
| `{z.decoration}` | `z-30` | Drawn pointer of the landing clips |
| `{z.sticky}` | `z-40` | Tab bar, sticky headers |
| `{z.overlay}` | `z-50` | Reader, dialogs, dropdown lists |

## Shapes

`rounded-lg` (8px) for buttons, fields and thumbnails; `rounded-xl` (12px) for dialogs and the price table; `rounded-full` for avatars and chips. No bare `rounded`, no arbitrary radius.

Icons: lucide, one stroke of 1.75 set in `globals.css`, 20px alone or 16px beside text. An icon never stands in for an unclear word: the tab bar has labels.

Pictures: YouTube thumbnails (16/9) and creators' own avatars. No illustration, no gradient, no texture.

## Components

### Sidebar and tab bar

**`{component.sidebar}`**: wordmark, Feed, Favorites, Search, then the creators by name (they are the reason to come back), then the account, which opens the settings. The current page is a `{colors.surface-subtle}` fill. **`{component.tab-bar}`**: the same five places with icon and label; the current one in `{colors.ink}`. In the demo, the bottom of the sidebar invites to create an account.

### Buttons

**`{component.button-default}`** is the action the screen is for: one per screen. **`{component.button-outline}`** is the usual button. **`{component.button-ghost}`** is for tools (copy, export, close). **`{component.button-destructive}`** only confirms a deletion inside a dialog; the button that opens it is outline with red text. Hover changes the fill, never the size.

### Fields

**`{component.text-input}`**: transparent, `{colors.field-line}` border, visible label above, 16px text (below that, iOS zooms in). Focus: border and outline in `{colors.ring-focus}`. An error is written under the field and announced.

### Feed

**Day header**: the day, its reading time against its video time, and the day's own time bar across the column.

**`{component.feed-row}`**: creator and hour, title, takeaway in full, time bar; the thumbnail on the right (116px, 256px from 600px). A press opens the reader; a press on the thumbnail plays the video. A video already read has a muted title and a check. Rows are separated by a rule, and hover underlines the title.

**`{component.creator-chip}`**: phones and tablets only, above the feed. Avatar and name, always both.

### Summary

**`{component.summary-reader}`**: the full height of the window on the right side, full screen on phones, in the current theme. Tools on top (favorite, copy, MD, PDF), then the same header as a feed row, a rule, the first paragraph larger, then the points: each claim a heading, its detail under it, no bullets. The video plays in place of its thumbnail.

The public page (`/summary/[token]`) uses the same header and text (`src/components/summary/`), always light: it continues the email.

### Settings, creators, plans

Settings are one page: section name on the left, what it does and its control on the right, a rule between sections. Creators: search on top, the list below; when a smaller plan pauses some of them, a title, a sentence and the way to the plans sit between the two. Plans: one table of three columns, one solid button.

### Empty, loading, error

An empty page keeps its title. The line under it says why the page is empty, and the reason is the real one: nobody followed, nothing published yet, email not confirmed. Then the one action that fills it, and, for the feed and the creators, three creators to follow in one tap (`SuggestedCreators`), each with their latest video summed up. No icon, no rule above. Nothing under a field (a search with no result) uses `EmptyState`. Loading draws the shape of what comes (`Skeleton`), never a spinner on an empty page. An error says what happened and what to do.

### White sheet

On the landing, the email and the summaries are documents: white (`data-theme="light"`), `{rounded.xl}`. Each one is made of the product's own components or follows its template: never draw a summary that FeedMind does not show. When a control opens another place, that place is shown beside it, tied by a 2px `{colors.ink}` line.

### Email digest

**`{component.email-digest}`** (React Email, light only): one block per video with its creator, length, thumbnail, title, takeaway and an ink button to its public page; then creators, privacy, unsubscribe. System fonts and inline styles, for email clients.

The other emails (welcome, sign-in link, address check, deleted account) use the same name in ink, colours and button, from `emails/theme.ts`. The name is an image, `public/logo-feedmind.png`, with its white background inside: Gmail turns an email dark by itself, and a black name on nothing would vanish.

## Do's and Don'ts

- **Do** check dark and light, French and English, phone and computer on every change.
- **Do** use the shadcn names in code (`bg-primary`, `text-muted-foreground`), never a hex, a raw Tailwind palette (`text-zinc-500`) or `style={{ color }}`.
- **Don't** use blue for a button, a link, a badge or an active state. An inline link is ink and underlined.
- **Don't** open a window for something that has a page.
- **Don't** put a card in the feed, a card in a card, a gradient, a glow, a texture or a shadow on something that does not float.
- **Don't** repeat in a label what the title already says.

### Documented exceptions

1. **The filmed mail client** (`landing/record/RecordPanes.tsx`): it mimics another app.
2. **`global-error.tsx`**: inline styles, because Tailwind may not have loaded.
3. **Email templates** (`emails/`): email HTML needs inline styles.

## File Status

- **Format**: DESIGN.md `alpha` (Google Labs). **Check**: `pnpm audit:tokens`.
- **Source of truth**: `src/app/globals.css`.
- **Where to look**: `src/components/frame/` (sidebar, tab bar, headers, page titles), `src/components/ui/`, `src/components/feed/`, `src/components/summary/`, `src/components/creators/`, `src/app/profile/page.tsx`, `emails/digest.tsx`.
- **Last checked against `globals.css`**: 2026-12-27.
