# Design system

The app should feel like a well-made tool: calm, plain and quick to read in sunlight. If a screen looks impressive but a
farmer has to stop and work it out, it is wrong.

## Principles

1. **One screen, one job.** Each screen has a single main action.
2. **Show the facts first.** Product, quantity, price, date and person matter most. Give them the space.
3. **Ask for less.** Fill in what we know. Show only the required fields and put the rest under "More details".
4. **Three steps at most** for any common task, counted from the list to done.
5. **Say what will happen** before anything that commits stock or money.

## Never do this

- Gradients, on anything
- Emojis, in the interface, notifications or sample data
- Blur, glass effects, glows, coloured shadows, background shapes or patterns
- Stock illustrations or mascots, including on empty and sign-in screens. An empty screen has one plain icon
- A large coloured header, hero banner or greeting card
- Cards inside cards, or a card around everything. A group of rows is one panel, not a card for each
- An icon beside every label, or icons in coloured circles
- Rows of statistics tiles that nobody acts on
- Colours outside the tokens, or colour used only for decoration
- All-capitals labels, exclamation marks, or chatty text ("Great job!", "Let's get started")
- Animation that decorates, loops, or makes someone wait. See "Motion" for what is allowed
- `ColorScheme.fromSeed`: it tints every surface. Set the scheme from the tokens below.

`test/design_rules_test.dart` finds the breaches that are visible in code: gradients, emojis, blur, shadows, and colours, text
styles or spacing set outside `lib/core/theme/`. Fix the code, not the test. The rest needs your eyes.

## Colour

Greys do most of the work. Green marks the main action and the selected item.

| Token | Light | Dark | Use |
|---|---|---|---|
| `background` | `#FAFAFA` | `#09090B` | Screen |
| `surface` | `#FFFFFF` | `#18181B` | Cards, sheets, bars, fields |
| `border` | `#E4E4E7` | `#27272A` | Card edges and dividers |
| `controlBorder` | `#8C8C95` | `#71717A` | Edges of text fields and outlined buttons |
| `text` | `#18181B` | `#FAFAFA` | Main text |
| `textMuted` | `#71717A` | `#A1A1AA` | Secondary text |
| `primary` | `#347614` | `#6BBF3B` | Main button, selected tab, links |
| `onPrimary` | `#FFFFFF` | `#0B1F06` | Text on primary |
| `primarySoft` | `#E3F1DB` | `#1E3314` | Behind the selected tab's icon, nowhere else |

The primary green is a darker version of the logo's leaf green (about `#429219`). White text on the logo green has a
contrast of only 3.9:1; on `#347614` it is 5.6:1.

Status colours, as background / text:

| Tone | Light | Dark |
|---|---|---|
| `success` | `#DCFCE7` / `#166534` | `#052E16` / `#86EFAC` |
| `warning` | `#FEF3C7` / `#92400E` | `#451A03` / `#FCD34D` |
| `danger` | `#FEE2E2` / `#991B1B` | `#450A0A` / `#FCA5A5` |
| `info` | `#DBEAFE` / `#1E40AF` | `#172554` / `#93C5FD` |
| `neutral` | `#E4E4E7` / `#3F3F46` | `#27272A` / `#D4D4D8` |

**Keeping buttons and success apart:** both are green, so solid green always means "tap here". Success only ever appears
as a pale chip with a text label.

Chart colours (`context.colors.chart`) are the hues of the web portal's charts, so the same series looks the same in
both. They are used in charts and nowhere else: green, blue, light blue, yellow, orange, red, teal and indigo, a step
lighter in dark mode, with `grid` for the lines behind bars.

The theme follows the phone's setting.

## Type, spacing and shape

Use the phone's own font. It is familiar, adds nothing to the download and covers Sinhala and Tamil.

| Style | Size / line height | Weight | Use |
|---|---|---|---|
| `largeTitle` | 28 / 34 | 700 | Title of a tab, until its list is scrolled |
| `title` | 22 / 28 | 600 | Screen title, the key figure on a detail screen |
| `heading` | 17 / 24 | 600 | Section heading, main line of a list row |
| `body` | 16 / 24 | 400 | Text, fields |
| `fact` | 16 / 24 | 500 | The quantity in a list row |
| `button` | 16 / 24 | 600 | Buttons |
| `label` | 14 / 20 | 500 | Field labels, chips |
| `small` | 14 / 20 | 400 | Secondary lines |

Nothing is smaller than 14, except bottom navigation labels at 12. Use tabular figures for columns of numbers.

- **Spacing:** 4, 8, 12, 16, 24, 32. Screen edges 16, between sections 24.
- **Corners:** 8 for chips; 12 for buttons and fields; 16 for cards, groups of rows and sheets.
- **Depth:** no shadows. Separate things with space first, then a 1 px border.
- **Touch targets:** at least 48 × 48, with 8 between them.

## Components

**Buttons.** One filled button per screen, full width. On forms it stays at the bottom, above the keyboard. Other actions
are outlined or text buttons. Destructive actions use danger text with an outline and always ask first. Labels are verbs:
"Send request", not "Submit" or "OK". While working, the button is disabled and shows a small spinner.

**Floating button.** Only on Home, to open the assistant. It has a word as well as an icon, and no shadow.

**List rows.** Use rows, never tables:

```
Tomatoes                          Awaiting review
120 kg at Rs. 90.00 per kg
Green Valley Hotel, needed Thu, 3 Dec
```

Heading, then the `fact` (usually the quantity) in dark text, then one or two muted lines, with a status chip at the top
right. The whole row opens the detail screen. Rows that belong together share one rounded panel (`RowGroup`), 16 from the
screen edges, with dividers between them. `AsyncList` does this for you.

**Titles.** Screens that can be a tab use `MainAppBar`: a large title that shrinks when the list is scrolled.

**Search.** `SearchField`: a soft filled box without an outline, so it isn't mistaken for a form field.

**Bottom navigation.** The selected tab has a filled icon on a `primarySoft` pill.

**Detail screens.** `DetailHeader`: the product, the figure that matters in large type and the status chip. Then label
and value pairs in a `FactPanel`, then related items, with the main action fixed at the bottom. The top bar names the one
thing ("Order", not "Orders"). If nothing can be done, say why in one sentence.

**Forms.** One column, with the label above the field. Use a number keyboard for numbers, with the unit inside the field.
Use the platform date picker, set to the likeliest date. Server errors go at the top of the form. Keep what the user typed
when a send fails.

**Confirming.** A bottom sheet with the facts and the result, then two buttons:

> **Accept this request?**
> 120 kg of tomatoes from Nimal Perera at Rs. 90.00 per kg, on Thu, 3 Dec.
> You'll still need 80 kg.
> [Accept request] [Not now]

Use figures from the API, such as the amount remaining. Leave a line out if the API doesn't give it.

**Progress.** A plain bar with words: "120 of 200 kg arranged". No rings or gauges.

**Loading.** Plain grey placeholder rows on first load, without shimmer. Content then fades in once (`FadeIn`). Pull to refresh after that.

**AI at work.** `WorkingText`: what it is doing ("Thinking"), and three small dots that fade in turn. An answer takes many
seconds, and without movement it looks stuck. They stay still when animations are turned off on the phone.

**Motion.** Short (`Motion.short`, 200 ms, never over 250), once, and only to show what changed. Nothing moves when
animations are turned off on the phone: check `MediaQuery.disableAnimationsOf`.

**Empty.** Centred: the icon of what is missing, one sentence and, if useful, one button: "No orders yet. Orders appear here when a buyer accepts your request."

**Sheets.** Bottom sheets have a drag handle. No vibration anywhere.

**Feedback.** A short snackbar after success: "Request sent". Errors stay on the screen until resolved.

**Icons.** Outlined Material icons for navigation and well-known actions (search, scan, filter). If an icon needs
explaining, use a word. Rows that name a place or an action (More, Profile) have an icon on the left, beside the word. If they open something, they also have an arrow on the right.

**Charts.** Only on Home, below the to-do list (M43). Each is a `ChartCard`: title, one sentence on how to read it,
the chart and its legend. Use `BarsChart` (side by side or stacked) and `DoughnutChart`, at most five products across.
Nothing is pointed at: **Numbers** opens a sheet with every exact value, which is also what screen readers read.

**Weather.** The temperature and an outline icon at the top of Home; the icon comes from the weather's condition, not
from a downloaded picture, so it shows in both themes and on a weak signal.

**Avatar.** `InitialsAvatar`: the person's initials in a plain circle, at the top of Home (opens Profile) and on Profile.

## Status labels

Use the portal's wording everywhere. Map each status to a label and tone in one place, not in each screen.

| Status | Labels (tone) |
|---|---|
| Request | Awaiting review (warning), Accepted (success), Rejected (danger), Withdrawn (neutral), Cancelled (neutral) |
| Order | In progress (info), Ready (warning), Delivered (success), Cancelled (neutral) |
| Order piece | Pending (neutral), Confirmed (info), Received (success), Cancelled (danger) |
| Demand | Not supplied (neutral), Partly supplied (warning), Fulfilled (success), Over-supplied (danger) |
| Supply | Pending (neutral), Agreed (info), Supplied (success), Cancelled (danger) |
| Crop | Planned (neutral), Planted (info), Growing (info), Harvested (success), Failed (danger) |
| Lot | Awaiting inspection (neutral), Good (success), Use soon (warning), Extra (info), Past best-before (danger), Used up (neutral) |
| Quality | Excellent (success), Good (info), Fair (warning), Poor (danger) |

A status always has words; colour only supports them. Show an unknown status as plain neutral text, so a new backend value
doesn't crash an older app.

## Wording

- Short, everyday words in sentence case. Write for someone reading in a second language.
- Name things as the portal does: Market, My produce, My stocks, Orders, My requests.
- Keep internal terms off the screen: no "allocation", "FEFO", "feed post" or "entity". Say "Assign stock" and "Uses the
  stock that expires first".
- Dates: "Thu, 3 Dec", with the year only when it isn't this year. "Today" and "Tomorrow" are fine.
- Errors say what happened and what to do next, without blame.

## Accessibility

- Text contrast is at least 4.5:1. The colour pairs above meet this; check any new pair.
- Screens work with text at 200%. Let text wrap; don't fix heights around it.
- Leave room for Sinhala and Tamil, which can run much longer than English.
- Icon-only buttons have a tooltip, which screen readers also use.

## Checklist for every screen

- [ ] Can someone tell what this screen is for within three seconds?
- [ ] Is there exactly one filled button, or none?
- [ ] Is anything from "Never do this" on it?
- [ ] Can a field, line, icon or border be removed without losing anything? Remove it.
- [ ] Do loading, empty, error and very long names all look right?
- [ ] Does it work in light, in dark, at 200% text and on a 360-wide phone?
- [ ] Is it usable with one thumb?
