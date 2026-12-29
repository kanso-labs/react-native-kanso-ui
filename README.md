# Kanso UI for React Native

[![npm version][npm-version-shield]][npm]
[![npm downloads][npm-downloads-shield]][npm]
[![License][license-shield]][license] [![Build][build-shield]][build-workflow]
[![Test][test-shield]][test-workflow] [![Coverage][coverage-shield]][codecov]

Kanso UI's Material Design components for React Native, built on the same design
tokens and theming as
[`@kanso-labs/kanso-ui`](https://github.com/kanso-labs/kanso-ui).

A theme is the web library's: a set of `--kui-*` custom properties with values
in CSS syntax, as kanso-ui's `tokens.css` declares them, so one theme object
serves a web app and a native app alike.

## Installation

```bash
npm install @kanso-labs/react-native-kanso-ui
```

It needs a handful of React Native libraries beside it, listed under
[Peer dependencies](#peer-dependencies).

## Theming

`ThemeScope` themes everything inside it, and takes the same props as
kanso-ui's: `theme`, a map of `--kui-*` properties to CSS values, and `scheme`,
which pins the scope to light or dark and paints its surface. Left unset, the
scheme follows the scope around it, or the device's appearance at the root. A
nested scope's map applies over its parent's.

```tsx
import { type KuiTheme, ThemeScope } from '@kanso-labs/react-native-kanso-ui'

// The same object a web app hands kanso-ui's ThemeScope.
const brand: KuiTheme = {
  '--kui-color-primary': '#006a6a',
  '--kui-radius-md': '16px',
}

export default function App() {
  return (
    <ThemeScope style={{ flex: 1 }} theme={brand}>
      <Screen />
    </ThemeScope>
  )
}
```

`productTheme` draws everything inside in a product's colours. Kanso's brand is
ink and paper, and a product brings one colour of its own: it keeps its palette
as data, the product roles in light and in dark, eleven it must set and two,
`spotlightTonal` and `ring`, it may, and builds its theme once with
`defineProductTheme`, the same function kanso-ui takes it through. The function
holds the palette to Kanso's contrast targets in both schemes and throws a
`ProductThemeError` naming every pair that misses one.

```tsx
import {
  defineProductTheme,
  ThemeScope,
} from '@kanso-labs/react-native-kanso-ui'

// The product's own colours, kept in its own package.
import { palette } from './palette'

// Once, at module scope: the scope resolves each theme object once.
const productTheme = defineProductTheme(palette)

export default function App() {
  return (
    <ThemeScope productTheme={productTheme} style={{ flex: 1 }}>
      <Screen />
    </ThemeScope>
  )
}
```

The scope draws the theme's light or dark map in whichever scheme it is in: its
own `scheme`, or the one pinned around it, or the device's. A scheme pinned
inside it keeps the product. A scope inside can set another `productTheme`,
which replaces it in every colour that follows a product role, and nothing
outside those colours changes. `theme` overrides, a scope's own and those around
it, apply over the product.

`useTheme()` reads the tokens in the values React Native styles take, with the
keys of kanso-ui's token modules, so `var(--kui-color-primary)` on web is
`useTheme().colors.primary` here. Lengths are in dp, durations in milliseconds,
and an easing is the four points `Easing.bezier()` takes.

A value React Native cannot evaluate, such as a `calc()` or a `color-mix()`,
keeps its property at the library's default, and a development build names it in
a warning.

The outermost `ThemeScope` also hosts what the library draws above the screen,
over everything inside it, so it belongs at the root of the app and fills it, as
the one above does. What draws there follows the scope it was opened in rather
than the root's.

### Fonts

Neither package ships a font. On iOS and Android a type role draws in the first
family its token names when the app has registered that family with
[expo-font](https://docs.expo.dev/versions/latest/sdk/font/), under that name,
and otherwise in the platform's monospaced face for the mono family, which code,
keycaps and amounts draw in, and in the system font for the rest. expo-font is
an optional peer, so an app without it draws in those faces throughout.

iOS and Android draw each weight from a file of its own, so a role set at a
weight its family's file does not hold falls back to the nearest face that file
has. A role therefore first looks for the face of its weight, registered under
the family's name followed by the face's, and then for the family itself. The
rule holds for every weight, from `Thin` at 100 through `Light`, `Regular`,
`Medium`, `SemiBold` and `Bold` to `Black` at 900: the display, headline and
title-large roles, set in Roboto Serif at 300, look for `Roboto Serif Light`,
the 500 label roles for `Roboto Flex Medium`, and the mono roles, at 500, for
`Roboto Mono Medium`.

```tsx
import { useFonts } from 'expo-font'

const [loaded] = useFonts({
  'Roboto Flex': require('./assets/RobotoFlex-Regular.ttf'),
  'Roboto Flex Medium': require('./assets/RobotoFlex-Medium.ttf'),
  'Roboto Mono': require('./assets/RobotoMono-Regular.ttf'),
  'Roboto Mono Medium': require('./assets/RobotoMono-Medium.ttf'),
  'Roboto Serif': require('./assets/RobotoSerif-Regular.ttf'),
  'Roboto Serif Light': require('./assets/RobotoSerif-Light.ttf'),
})
```

The `@expo-google-fonts` packages export each face under a key of their own,
such as `RobotoSerif_300Light`, which no role looks for, so register their files
under the names above:

```tsx
import { RobotoSerif_300Light } from '@expo-google-fonts/roboto-serif'

const [loaded] = useFonts({ 'Roboto Serif Light': RobotoSerif_300Light })
```

Under React Native Web the token's whole list goes to CSS, as it does on web.

### Upgrading to Kanso's tokens

From 0.18.0 the library draws in Kanso's tokens, from
`@kanso-labs/kanso-ui-core` 0.5.0: the violet primary becomes ink, the
containers neutral greys, and the display, headline and title-large roles take
weight 300. An app adopts it in a change of its own, since everything it draws
looks different.

- `--kui-color-scrim` carries its own opacity, 40% in light and 60% in dark, and
  modals draw it at full strength. An app that sets an opaque scrim, such as
  `#000000`, would sit every dialog, sheet and picker on solid black, so give it
  an alpha, such as `rgba(0, 0, 0, 0.32)`, or drop it.
- An app in a product's colours hands `ThemeScope` its product theme rather than
  a colour map of its own, as under
  [Upgrading to a product's own colour](#upgrading-to-a-products-own-colour).
- Register the faces of the weights the roles are set at, as above, or the 300
  roles draw in the family's regular face.

### Upgrading to Kanso's actions family

Button, ButtonGroup, IconButton, SplitButton, Fab, FabMenu and Link take Kanso's
look: its colours, type, focus ring, boundaries and shadows, over Material
Design's expressive shapes, sizes, springs and button groups. Every name and
prop still compiles, but these defaults and sizes change what a call site draws:

- **`Fab` and `FabMenu` default to ink.** `tone` defaults to `ink`, where it was
  `primary`, and Fab's `variant` to `filled`, where it was `tonal`, as Kanso's
  FAB is an ink button. Pass `tone="accent"` for the product's colour, or
  `variant="tonal"` for the quieter container.
- **The FAB has one size, 56dp.** `size="lg"` (80dp) and `size="xl"` (96dp)
  render at `md` and warn in development; drop the prop.
- **Button and IconButton stop at 56dp.** `size="xl"` (96dp) and `size="xxl"`
  (136dp) render at `lg` and warn in development, on ButtonGroup and SplitButton
  too; use `lg`.
- **A standard ButtonGroup sets its buttons 8dp apart at every size**, and a
  connected one 2dp.
- **Buttons take Kanso's padding**, 16, 20 and 32dp a side at `xs`, `md` and
  `lg`, so a button with the same label is wider than before; `xs` sets its
  label at 14dp.
- **A selectable button holds its bold width.** A toggle, or a button in a
  selecting group, turns its label bold once selected, and is as wide unselected
  as selected, so selecting it moves nothing beside it.

**`--kui-*` overrides aimed at the family need Kanso's names.** The family reads
Kanso's roles and steps now, so an override of a Material Design property in a
`ThemeScope`'s `theme` no longer reaches it, with no error to say so: a
`--kui-color-primary` still recolours every family that has not moved, and
leaves Button, Fab, FabMenu and Link as they were. Override the property on the
right for the family, and keep the one on the left for the rest of the library
until its family moves:

| No longer reaches the family                                                                                                                                                                                            | Override instead                                                                                                                              |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `--kui-color-primary`, `--kui-color-on-primary`, `--kui-color-inverse-surface`, `--kui-color-inverse-on-surface`                                                                                                        | `--kui-color-ink`, `--kui-color-on-ink`                                                                                                       |
| `--kui-color-secondary`, `--kui-color-secondary-container`, `--kui-color-tertiary`, `--kui-color-tertiary-container` and their `on-` roles, for a FAB's `tone="secondary"` and `"tertiary"` and a selected tonal toggle | `--kui-color-ink`, `--kui-color-on-ink`, and `--kui-color-container` for the tonal form                                                       |
| `--kui-color-primary`, `--kui-color-primary-container` and their `on-` roles, for a text button, a link and an accent or primary FAB                                                                                    | `--kui-color-accent`, `--kui-color-on-accent`, `--kui-color-accent-soft`, `--kui-color-on-accent-soft`                                        |
| `--kui-color-secondary-container`, `--kui-color-surface`, `--kui-color-surface-container*`, `--kui-color-on-surface*`                                                                                                   | `--kui-color-container`, `--kui-color-kanso-surface`, `--kui-color-ink`, `--kui-color-ink-muted`                                              |
| `--kui-color-error`, `--kui-color-on-error`, for a critical button                                                                                                                                                      | `--kui-color-critical`, `--kui-color-on-critical`                                                                                             |
| `--kui-color-outline-variant`                                                                                                                                                                                           | `--kui-color-outline`                                                                                                                         |
| `--kui-color-primary`, as the focus ring                                                                                                                                                                                | `--kui-color-focus-ring`                                                                                                                      |
| `--kui-radius-*`                                                                                                                                                                                                        | `--kui-radius-kanso-*`                                                                                                                        |
| `--kui-spacing-*`                                                                                                                                                                                                       | `--kui-spacing-kanso-*`                                                                                                                       |
| `--kui-sizing-control-*`, `--kui-sizing-icon-*`                                                                                                                                                                         | `--kui-sizing-kanso-control-*`, `--kui-sizing-kanso-icon-*`                                                                                   |
| `--kui-shadow-elevation1` to `--kui-shadow-elevation4`                                                                                                                                                                  | `--kui-shadow-kanso-1`, `--kui-shadow-kanso-2`                                                                                                |
| `--kui-typography-label-large-*`, `-title-medium-*`, `-title-large-*`, `-headline-*`                                                                                                                                    | `--kui-typography-t-label-strong-*`, `--kui-typography-t-body-strong-*`, `--kui-typography-t-body-small-size`, `--kui-typography-weight-bold` |
| `--kui-state-layer-opacity-*`                                                                                                                                                                                           | `--kui-state-layer-opacity-kanso-*`                                                                                                           |

What a reader sees changes too, with nothing to edit: a filled button is ink, a
text button and a link take the product's accent, an outlined control's edge is
the `outline` role, and a selected toggle keeps its variant — filled fills ink,
outlined turns its edge ink, tonal lifts to the surface inside an ink edge, and
a standard icon toggle turns its muted icon ink — with its label bold. A press
is Kanso's 12%, the ripple or the flat layer and never both, nothing lifts under
a pointer, the FAB's corner tightens as it is pressed, and the family's focus
ring is 2dp in the `focus-ring` role. Under a product theme, `filled` stays ink
and `accent` is the variant in the product's colour.

A `Link` draws in the accent, and keeps its underline in every state, so it is
marked by more than its colour, as WCAG 1.4.1 asks. Under the base the accent is
ink, the colour of the text around it, and the underline alone tells the link
apart; a product's colour adds the accent as a second cue. Kanso UI on the web
thickens that underline from 1px to 2px under a pointer; React Native has no
property for an underline's thickness, so here the rule stays as the platform
draws it, on React Native Web too.

A standard IconButton toggle has no container, so at rest its selection shows
only in its icon's colour, `ink-muted` unselected and `ink` selected, a pair
below 3:1. Give it a second cue: a different glyph once selected, such as a
filled icon for the selected state and an outlined one for the unselected, as
Material Design's standard toggle does.

**Deprecated, and kept working until a later breaking release:**

| Deprecated                                           | What it draws now                      | Use instead                                                |
| ---------------------------------------------------- | -------------------------------------- | ---------------------------------------------------------- |
| Button's and IconButton's `size="xl"`, `"xxl"`       | `lg`, 56dp, with a development warning | `size="lg"`                                                |
| Fab's and FabMenu's `size="lg"`, `"xl"`              | `md`, 56dp, with a development warning | No `size`                                                  |
| Fab's and FabMenu's `tone="primary"`                 | `accent`                               | `tone="accent"`                                            |
| Fab's and FabMenu's `tone="secondary"`, `"tertiary"` | `ink`                                  | `tone="ink"`, the default                                  |
| Button's `variant="elevated"`                        | Kanso's raised surface                 | `variant="tonal"` or `variant="outlined"`                  |
| Link's `underline="hover"`, `"none"`                 | As before                              | The default underline; `tone="inherit"` for a quieter link |

### Upgrading to Kanso's selection family

Checkbox, CheckboxGroup, RadioGroup, Switch, Chip, ChipGroup, SegmentedControl
and Slider take Kanso's look: its colours, type, focus ring, boundaries and
state layers, over Material Design's shape morphs, springs and ripples. Every
name and prop still compiles, but these change what a call site draws:

- **A selected or checked control is ink in every product.** A checked box, a
  chosen radio, a switch that is on and a selected chip fill with `ink`, and a
  chosen segment lifts onto `kanso-surface` inside an `outline` edge. Only a
  slider's filled track takes the product's accent.
- **SegmentedControl draws no check.** The chosen segment's cues are its lifted
  surface and its label turning `ink` at weight 600. `showSelectedIcon` now
  defaults to `false`; `true` still draws the check and warns in development.
- **SegmentedControl sits in a sunken track**, `surface-sunken` with 4dp of
  padding and 2dp between 36dp pill segments, where it was a 40dp outlined row
  of joined segments. Its segments stay one width, the widest label's.
- **Slider has one size.** A 6dp track in a 48dp row, with a 24dp thumb that
  grows to 28dp while dragged. The value is always shown at the end of a head
  row beside the label, and the indicator that rose over the thumb while it
  moved is gone.
- **A chip keeps its width when selected.** A selectable chip without an icon
  holds the check's room as padding while unselected, so it is wider at rest
  than before. Chips are 32dp pills, 8dp apart in a ChipGroup.
- **A switch's thumb is 22dp once on**, where it was 24dp, and it slides and
  grows on Kanso's spring. A switch that is off darkens its thumb to `ink-muted`
  while it is hovered, focused, pressed or dragged, so the thumb holds 3:1
  against the state layer drawn over its track.
- **Group labels are Kanso's legend**, 13dp at weight 500 in `ink-muted`, on
  CheckboxGroup, RadioGroup, ChipGroup and Slider, and a control's own label is
  15dp in `ink`, 12dp from the control.
- **An invalid checkbox or switch is `critical`**, Kanso's error colour, where
  it was `error`. An invalid group's legend and the message under any member
  follow the fields, as the next section says.

**`--kui-*` overrides aimed at the family need Kanso's names.** As for the
actions family above, an override of a Material Design property still reaches
every family that has not moved and silently stops reaching this one. Override
the property on the right for the family:

| No longer reaches the family                                                                                                                                                                                                                                                                         | Override instead                                                                                                                                                                                                                                                                                |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--kui-color-primary`, `--kui-color-on-primary`, `--kui-color-primary-container`, `--kui-color-on-primary-container`, `--kui-color-on-surface`, `--kui-color-on-surface-variant`, for a checked box, a chosen radio, a switch that is on with its thumb and the thumb's icon, a thumb and the labels | `--kui-color-ink`, `--kui-color-on-ink`, `--kui-color-ink-muted`                                                                                                                                                                                                                                |
| `--kui-color-secondary-container`, `--kui-color-on-secondary-container`, `--kui-color-secondary`, `--kui-color-on-secondary`, for a selected chip and a chosen segment                                                                                                                               | `--kui-color-ink`, `--kui-color-on-ink`, `--kui-color-kanso-surface`                                                                                                                                                                                                                            |
| `--kui-color-primary`, `--kui-color-secondary-container`, `--kui-color-on-secondary-container`, `--kui-color-inverse-surface`, `--kui-color-inverse-on-surface`, for a slider's track, its stops and its value                                                                                       | `--kui-color-accent`, `--kui-color-on-accent`, `--kui-color-container`, `--kui-color-ink`                                                                                                                                                                                                       |
| `--kui-color-surface-container-highest`, `--kui-color-surface-container-low`, `--kui-color-surface`, for a switch's track, an elevated chip and the controls' fill                                                                                                                                   | `--kui-color-surface-sunken`, `--kui-color-kanso-surface`                                                                                                                                                                                                                                       |
| `--kui-color-outline`, `--kui-color-outline-variant`                                                                                                                                                                                                                                                 | `--kui-color-outline` still applies; `--kui-color-outline-variant` no longer does                                                                                                                                                                                                               |
| `--kui-color-error`, `--kui-color-on-error`, for an invalid box, its tick and an invalid switch                                                                                                                                                                                                      | `--kui-color-critical`, `--kui-color-on-critical`, which also colours the family's legend and message once the fields move                                                                                                                                                                      |
| `--kui-color-primary`, as every member's focus ring, and `--kui-color-secondary`, as the Slider's                                                                                                                                                                                                    | `--kui-color-focus-ring`                                                                                                                                                                                                                                                                        |
| `--kui-radius-sm`, for a chip's corners, and `--kui-radius-pill`, for a segment and a slider's track                                                                                                                                                                                                 | `--kui-radius-kanso-*`. `--kui-radius-circle` still rounds the state layers, a radio's ring, a switch's handle, a slider's thumb and the remove button, and `--kui-radius-pill` a switch's track                                                                                                |
| `--kui-spacing-sm`, `--kui-spacing-md`, `--kui-spacing-lg`                                                                                                                                                                                                                                           | `--kui-spacing-kanso-*`. `--kui-spacing-xs` still sets a group's row gap and the space above the group's message, while `--kui-spacing-kanso-xs` sets the space above a checkbox's or switch's own message, and `--kui-spacing-md` and `--kui-spacing-lg` still lay out a horizontal RadioGroup |
| `--kui-sizing-control-*`                                                                                                                                                                                                                                                                             | `--kui-sizing-kanso-control-*`                                                                                                                                                                                                                                                                  |
| `--kui-shadow-elevation*`                                                                                                                                                                                                                                                                            | `--kui-shadow-kanso-1`                                                                                                                                                                                                                                                                          |
| `--kui-typography-label-large-*`, `-body-large-*`, `-body-medium-*`                                                                                                                                                                                                                                  | `--kui-typography-t-body-*`, `--kui-typography-t-body-small-*`, `--kui-typography-t-label-*`, `--kui-typography-weight-*`, `--kui-typography-font-family-mono`                                                                                                                                  |
| `--kui-state-layer-opacity-*`                                                                                                                                                                                                                                                                        | `--kui-state-layer-opacity-kanso-*`                                                                                                                                                                                                                                                             |

TokenField's tokens draw the chip as they did before.

**Deprecated, and kept working until a later breaking release:**

| Deprecated                                   | What it draws now                                           | Use instead                                                        |
| -------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------ |
| RadioGroup's `orientation="horizontal"`      | The radios along a line, with a development warning         | No `orientation`, or a SegmentedControl for a short row of choices |
| Chip's `elevated`                            | The outlined chip, with a development warning               | No `elevated`                                                      |
| Chip's `variant="suggestion"`                | The assist chip, with a development warning                 | `variant="assist"`                                                 |
| SegmentedControl's `showSelectedIcon`        | The check before a chosen label, with a development warning | No `showSelectedIcon`                                              |
| Slider's `size="sm"`, `"md"`, `"lg"`, `"xl"` | `xs`, the one size, with a development warning              | No `size`                                                          |
| Slider's `icon`                              | Nothing, with a development warning                         | Name what the slider sets in `label`                               |

### Upgrading to Kanso's inputs family

The field chrome, the label, the box and the line under it, and TextField,
TextArea, NumberField, SearchField, Select, ComboBox and Autocomplete take
Kanso's look: its colours, type, focus ring and boundaries. The field draws no
transitions, as Kanso's draws none; only Select's and ComboBox's chevron still
turns, on Material Design's motion. DateField, TimeField, ColorField,
TokenField, DatePicker, DateRangePicker and TimePicker take the chrome alone;
their segments' focus, tokens, triggers, calendars and dials draw as they did
before. Every name and prop still compiles, but these change what a call site
draws:

- **The label sits above the box**, 13dp at weight 500 in `ink-muted`, and wraps
  rather than being cut short. It no longer floats into the box, so a field is
  the label's line taller than before; an empty field shows its `placeholder`
  from the start, and TextField and TextArea now take one.
- **The box is one bordered box**, 48dp tall on `kanso-surface` with a 1dp
  `outline` border and a 12dp corner, where it was 56dp, filled or outlined.
  TextArea is at least 96dp.
- **Focus draws an `ink` border and a 2dp `focus-ring` outline** 1dp outside the
  box. A pointer or a press over the box draws nothing.
- **An invalid field is `critical`**: a 2dp border, and the message after
  Kanso's 16dp `error` icon, at weight 500. The label stays `ink-muted`.
- **Read-only fills the box with `surface-sunken`**, and disabled fades the
  border to `ink` at 12% and the content to `ink` at 38%: the label, the value
  or the placeholder, the icons and the description alike.
- **Icons are 20dp**, `ink-muted` at the start and `ink` at the end, 12dp from
  the box's edge.
- **NumberField's stacked steppers sit inside the box's end**, drawn 32 by 23dp,
  an `ink` glyph over Kanso's 8% and 12% layers. Each takes its press over half
  the box, 32 by 24dp, reaching over the border in layout rather than through
  `hitSlop`, short of Kanso's 48dp because two 48dp targets in one 48dp box
  would overlap; `steppers="horizontal"` keeps the whole 48dp.
- **SearchField is Kanso's pill**: 48dp on `surface-sunken`, the 20dp search
  icon 16dp in, a 2dp `focus-ring` outline 2dp outside it while focused, and
  Clear search as the extra-small icon button. Kanso draws no 3:1 boundary round
  the pill; with Android's high-contrast text, iOS's darker system colours or a
  browser's forced colours on, it takes a 1dp `ink` border.
- **Select's and ComboBox's lists open on `kanso-surface`** with Kanso's 12dp
  corner and `kanso-2` shadow. Their rows are ListBox's and are unchanged.
  ComboBox's toggle is the 20dp chevron, its 48dp target kept clear of the typed
  text.
- **A focused field at either end of a Dialog's body keeps its ring**: the body
  keeps 4dp of room inside its scrolling where a header or a footer meets it.
- **The selection family's legend and message follow the fields.** An invalid
  group's legend and the message under any checkbox, switch, radio group or chip
  group are `critical`, where they were `error`, and the message is `t-caption`
  opening on Kanso's `error` icon. A disabled legend is `ink` at 38%, where it
  was `on-surface` at 38%, and a disabled control's description fades with its
  label.

**`--kui-*` overrides aimed at the family need Kanso's names.** As for the
families above, an override of a Material Design property still reaches every
family that has not moved and silently stops reaching this one:

| No longer reaches the family                                                                                                                                                                                         | Override instead                                                                                                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--kui-color-primary`, for the focused indicator and label, the caret, and the focus ring of NumberField's steppers and ComboBox's toggle                                                                            | `--kui-color-ink` for the focused border and the caret, `--kui-color-focus-ring` for every ring                                                                                                          |
| `--kui-color-on-surface`, `--kui-color-on-surface-variant`, for the value, the label, the icons, the help line, the segments, a disabled legend, and the message under a checkbox, switch, radio group or chip group | `--kui-color-ink`, `--kui-color-ink-muted`                                                                                                                                                               |
| `--kui-color-error`, `--kui-color-on-error-container`, for an invalid field, its message and icon, the hovered invalid indicator, and the selection family's invalid legend and message                              | `--kui-color-critical`                                                                                                                                                                                   |
| `--kui-color-surface-container-highest`, `--kui-color-surface-container-high`, for the filled box and the search bar                                                                                                 | `--kui-color-kanso-surface`, `--kui-color-surface-sunken`                                                                                                                                                |
| `--kui-color-surface-container-low`, for the list Select and ComboBox open                                                                                                                                           | `--kui-color-kanso-surface`                                                                                                                                                                              |
| `--kui-color-outline`, for the outlined box                                                                                                                                                                          | `--kui-color-outline` still applies, as every box's border                                                                                                                                               |
| `--kui-radius-xs`, `--kui-radius-pill`, `--kui-radius-circle`, for the box, the list, the search bar and ComboBox's toggle                                                                                           | `--kui-radius-kanso-md`, `--kui-radius-kanso-pill`. `--kui-radius-xs` still rounds a focused date or time segment                                                                                        |
| `--kui-spacing-*`                                                                                                                                                                                                    | `--kui-spacing-kanso-*`. `--kui-spacing-xs`, `-xxs` and `-sm` still space the segments and a token field's pills, and `--kui-sizing-control-xs` still sets a token field's line                          |
| `--kui-sizing-control-*`, `--kui-sizing-icon-*`                                                                                                                                                                      | `--kui-sizing-kanso-control-lg`, `--kui-sizing-kanso-icon-md`, `--kui-sizing-kanso-icon-sm`                                                                                                              |
| `--kui-shadow-elevation*`, for the list's shadow                                                                                                                                                                     | `--kui-shadow-kanso-2`                                                                                                                                                                                   |
| `--kui-typography-body-large-*`, `-body-small-*`, for the value, the label, the segments, the help line, and the message under a checkbox, switch, radio group or chip group                                         | `--kui-typography-t-body-*`, `--kui-typography-t-label-*`, `--kui-typography-t-caption-*`                                                                                                                |
| `--kui-motion-duration-short2`, `--kui-motion-duration-short3`, `--kui-motion-easing-standard`, for the label's float and the indicator's stroke                                                                     | Nothing: the field draws no transitions. They still turn Select's and ComboBox's chevron                                                                                                                 |
| `--kui-state-layer-opacity-*`: `-hover`, `-pressed`, `-disabled-container` and `-disabled-content`, for the steppers, the search bar, ComboBox's toggle and the disabled field                                       | `--kui-state-layer-opacity-kanso-*`. The box itself draws no layer. `--kui-color-primary` and `--kui-color-on-primary` still fill a focused date or time segment, and every picker's dialog is unchanged |

**Deprecated, and kept working until a later breaking release:**

| Deprecated                                      | What it draws now                                   | Use instead        |
| ----------------------------------------------- | --------------------------------------------------- | ------------------ |
| Every field's `floatingLabel`                   | The label above the box, with a development warning | No `floatingLabel` |
| Every field's `variant`, `filled` or `outlined` | Kanso's bordered box, with a development warning    | No `variant`       |

### Upgrading to Kanso's content family

Avatar, Badge, Card, Divider, ListItem, List and Table take Kanso's look: its
colours, type, layers, focus ring and hairlines. ListBox, Tree, Menu and the
navigation drawer draw the rows they drew before. Every name and prop still
compiles, but these change what a call site draws:

- **Avatar is Kanso's**: 28dp, 36dp or 56dp, with initials in the voice face, in
  three tones, `neutral` (`container` under `ink`, the default), `ink` (`ink`
  under `on-ink`) and `accent` (`accent-soft` under `on-accent-soft`), which
  marks no person. It keeps two initials where Kanso's page draws one, since two
  tell more people apart. `group` draws an 8dp square for a team or a shared
  space.
- **Badge is an `ink` pill**: the count at least 20dp tall, 11/16 at weight 700
  with tabular figures under `on-ink`, and the dot 6dp. Over an icon it wears a
  2dp ring in the colour of the ground it sits on, which a Card, a selected List
  or Table row, a List, NavigationBar and NavigationRail tell it, and which is
  `paper` elsewhere; in the line or in the flow it wears none. A new `label` is
  what a screen reader hears in the mark's place.
- **Card is drawn on `kanso-surface`**, with a 24dp corner and 16dp of padding:
  `elevated` takes `shadow-1`, and `outlined` a 1dp `divider` border, `outline`
  on an interactive card. An interactive card takes Kanso's 8%, 10% and 12%
  layers of `ink` and no longer lifts. A disabled card fills at 12% of `ink` and
  fades what it holds to 38%.
- **Divider is a `divider` hairline**, its insets 16dp. A new `label` draws the
  now line: an `accent` rule 2dp thick beside a 26dp `accent` pill holding the
  label in `on-accent`, at 12/16 and weight 700.
- **ListItem and List draw Kanso's row**: at least 60dp tall, or 44dp under the
  new `density="compact"`, 16dp in with 12dp between the slots, and centred
  whatever it holds. The title is 16/22 at weight 500 in `ink`, the supporting
  line and the overline 13/18 in `ink-muted`, and a trail written as text is set
  in mono, 15/20 at weight 500 with tabular figures. A selected row is
  `accent-soft` under `on-accent-soft` with a semibold title. Hover, focus and
  press are Kanso's layers of `ink`, the focus ring is 2dp of `focus-ring`
  inside the row, and a disabled row is `ink` at 38% with its slots faded to
  38%.
- **List draws a `divider` hairline above every row after the first** of a
  group, has no padding above its first row or below its last, and is drawn on
  `paper`, or on the Card it sits in, where it was `surface`. Its section
  headings are `t-label` in `ink-muted`, its empty row `t-body` in `ink-muted`,
  and its loading row stands as tall as its rows.
- **Table is Kanso's compact table**: a 40dp header in `t-label` and `ink-muted`
  over a `divider` rule, 44dp rows in `t-body-small` and `ink` with `divider`
  hairlines between them, a selected row `accent-soft` under `on-accent-soft`,
  and Kanso's layers and inset ring. A column's edge is `outline`, `ink` while
  it is dragged. A new `caption` draws the table's title over it in the voice
  face at 22/28, and names it. With a caption, the call site's `style` lands on
  a view holding the caption and the table, while `ref` stays on the `FlatList`
  that holds the rows. A new `align="end"` on a column and its cells sets a
  column of figures in mono at weight 500 with tabular digits.

**`--kui-*` overrides aimed at the family need Kanso's names.** As for the
families above, an override of a Material Design property still reaches every
family that has not moved and silently stops reaching this one:

| No longer reaches the family                                                                                                                                                                                       | Override instead                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `--kui-color-primary-container`, `--kui-color-secondary-container`, `--kui-color-tertiary-container`, `--kui-color-positive-container`, `--kui-color-negative-container` and their `on-` roles, for Avatar's tones | `--kui-color-container`, `--kui-color-ink`, `--kui-color-on-ink`, `--kui-color-accent-soft`, `--kui-color-on-accent-soft`       |
| `--kui-color-error`, `--kui-color-on-error`, for Badge                                                                                                                                                             | `--kui-color-ink`, `--kui-color-on-ink`, and `--kui-color-paper` for its ring                                                   |
| `--kui-color-surface`, `--kui-color-surface-container-low`, `--kui-color-surface-container-highest`, for Card and List                                                                                             | `--kui-color-kanso-surface`, `--kui-color-surface-sunken`, `--kui-color-paper`                                                  |
| `--kui-color-outline-variant`, for Divider, Card's border and every rule between rows                                                                                                                              | `--kui-color-divider`. `--kui-color-outline` still draws an interactive card's border and a table's column edges                |
| `--kui-color-on-surface`, `--kui-color-on-surface-variant`, for a row's text, a table's cells and headers, the empty and footer text, and the state layers of Card, a row and a table                              | `--kui-color-ink`, `--kui-color-ink-muted`                                                                                      |
| `--kui-color-primary-container`, `--kui-color-on-primary-container`, `--kui-color-primary`, for a selected List or Table row and a dragged column edge                                                             | `--kui-color-accent-soft`, `--kui-color-on-accent-soft`, `--kui-color-ink`                                                      |
| `--kui-color-primary`, as the focus ring of Card, ListItem, a List row, a Table row and a table's sort header                                                                                                      | `--kui-color-focus-ring`                                                                                                        |
| `--kui-radius-circle`, `--kui-radius-sm`, `--kui-radius-md`, `--kui-radius-pill`, for Avatar, Card and Badge                                                                                                       | `--kui-radius-kanso-pill`, `--kui-radius-kanso-sm`, `--kui-radius-kanso-2xl`                                                    |
| `--kui-shadow-elevation1`, `--kui-shadow-elevation2`, for Card                                                                                                                                                     | `--kui-shadow-kanso-1`                                                                                                          |
| `--kui-spacing-*`, for Card's padding, Divider's insets, a row and a cell                                                                                                                                          | `--kui-spacing-kanso-*`                                                                                                         |
| `--kui-sizing-row-*`, `--kui-sizing-icon-sm`, for a row's height and a sorted column's arrow                                                                                                                       | `--kui-sizing-kanso-row`, `--kui-sizing-kanso-row-compact`, `--kui-sizing-kanso-avatar-*`, `--kui-sizing-kanso-icon-sm`         |
| `--kui-typography-body-*`, `-label-*`, `-title-small-*`, for Avatar, Badge, a row, a section heading and a table                                                                                                   | `--kui-typography-t-body-*`, `-t-body-strong-*`, `-t-body-small-*`, `-t-label-*`, `-t-caption-*`, `-t-figure-*`, `-t-section-*` |
| `--kui-state-layer-opacity-*`: `-hover`, `-focus`, `-pressed`, `-disabled-container` and `-disabled-content`, for Card, a row and a table                                                                          | `--kui-state-layer-opacity-kanso-*`                                                                                             |

**Deprecated, and kept working until a later breaking release:**

| Deprecated                                                                    | What it draws now                            | Use instead                                  |
| ----------------------------------------------------------------------------- | -------------------------------------------- | -------------------------------------------- |
| Avatar's `tone`, `primary`, `secondary`, `tertiary`, `positive` or `negative` | `tone="neutral"`, with a development warning | `tone="neutral"` or `tone="ink"`             |
| Card's `variant="filled"`                                                     | `surface-sunken`, with a development warning | `variant="elevated"` or `variant="outlined"` |

### Upgrading to Kanso's status family

Meter, ProgressIndicator and LoadingIndicator take Kanso's look: its colours,
type and motion, and two components join them, InlineAlert and StatusMark. Every
name and prop still compiles, but these change what a call site draws:

- **Meter is Kanso's meter**: a 4dp `container` track with 2dp corners and the
  fill in `accent` from its start, with no stop indicator and no gap, where it
  was Material Design's three-part line. The label is `t-label` in `ink-muted`,
  and the value is set in mono in `t-body-small`'s size at weight 500 with
  tabular figures in `ink`, 6dp above the track. Its tones are `accent`, the
  default, `ink`, `positive` and `negative`, the last two still with their
  glyph. New props draw Kanso's variants: `segments` for one segment per item,
  up to eight; `late` to hatch that many after the done ones in `caution`;
  `size="lg"` for the 8dp thick meter; `target` for a marker across it; and
  `caption` for the line under it, which also describes the meter, read after
  the value on iOS and Android. Meter's role is `progressbar`, as Kanso's page
  asks, since screen readers announce the `meter` role unevenly: a test that
  finds it by `getByRole('meter')` must look for `progressbar`. Its value text
  comes from `valueLabel` as before, and a segmented meter without one draws the
  count, "2/4", rather than a percentage. A `target` reaches a screen reader
  only in words, so name it in `caption` or `valueLabel`. It no longer eases to
  a new value.
- **ProgressIndicator's linear line is Kanso's bar** by default: the same 4dp
  track and an `accent` bar, with no stop and no gap. Indeterminate, a bar 40%
  of the track slides across it every 1.4s, where two bars swept it every 2s.
  `shape="wavy"` and `buffer` keep Material Design's line, its stop and gap and
  its two-bar sweep, as the expressive forms, recoloured to `accent` and
  `container`. The default `tone` is `accent`.
- **ProgressIndicator's ring is `accent` on `container`.** An indeterminate ring
  now draws its whole track under the arc, as Kanso's spinner does. The wavy
  ring is 40dp, where it was 48, with its wave scaled to fit; a ring of either
  shape is 40dp unless `diameter` says otherwise, and Kanso's range is 24 to 40.
  Menu's loading ring is 24dp, where it was 20.
- **LoadingIndicator is 40dp**, where it was 48, and takes a new `size="sm"` for
  24dp. Its shape is `accent`, and a contained one sits on a `container` circle,
  where it was `on-primary-container` on `primary-container`.
- **Under reduced motion** the indeterminate line stands still as the whole
  track with the bar over it at 66% opacity, the wavy one included. Kanso's page
  gives 40%, but that is under 3:1 against the page in the light scheme, under
  the sample product colour and under several demo schemes, and the still bar is
  all a sighted reader sees of the wait. The ring turns once every 2.4s with its
  arc held at a quarter of the circle, LoadingIndicator holds its shape and
  turns once every 2.4s, and the buffer's dots stop. Each used to slow down
  instead.
- **InlineAlert is new**: Kanso's inline alert, a short message beside what it
  is about, in four tones, `caution`, `positive`, `info` and `critical`, each
  with its own icon and a bold lead, and at most one action, the library's
  Button with the `action` object Snackbar and EmptyState take. `live` makes one
  added after the screen opened a status, or an alert when critical, which iOS
  and Android say as it arrives, when its lead and detail are text. If its
  action goes while it holds focus, focus moves to its words. On iOS and Android
  a press, which is how a VoiceOver or TalkBack double-tap reaches it, counts as
  focus until the alert first changes its tone or words after it, or takes the
  action out, so a slow retry still finds the cursor, relabelled action and all,
  or for 10 seconds when nothing changes.
- **StatusMark is new**: a small shape before a label, four shapes for a row's
  type and four states, `done`, `next`, `late` and `now`, at two sizes. The mark
  is hidden from screen readers, so the label says the state in words.

**`--kui-*` overrides aimed at the family need Kanso's names.** As for the
families above, an override of a Material Design property still reaches every
family that has not moved and silently stops reaching this one:

| No longer reaches the family                                                                          | Override instead                                                                                                                                                                          |
| ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--kui-color-primary`, for the fill, the bar, the arc, the stop and LoadingIndicator's shape          | `--kui-color-accent`                                                                                                                                                                      |
| `--kui-color-secondary-container`, for the track                                                      | `--kui-color-container`                                                                                                                                                                   |
| `--kui-color-primary-container`, `--kui-color-on-primary-container`, for a contained LoadingIndicator | `--kui-color-container`, `--kui-color-accent`                                                                                                                                             |
| `--kui-color-on-surface-variant`, for the label                                                       | `--kui-color-ink-muted`, and `--kui-color-ink` for the value                                                                                                                              |
| `--kui-color-on-surface`, for an `inherit` indicator outside a slot                                   | `--kui-color-ink`                                                                                                                                                                         |
| `--kui-typography-label-large-*`, for the label and the value                                         | `--kui-typography-t-label-*` for the label, `--kui-typography-font-family-mono` and `--kui-typography-t-body-small-*` for the value, `--kui-typography-t-caption-*` for a meter's caption |
| `--kui-spacing-sm`, between the label and the value and before a meter's glyph                        | `--kui-spacing-kanso-sm`                                                                                                                                                                  |
| `--kui-spacing-xs`, between the label row and the line                                                | Nothing: the 6dp above the line is Kanso's own                                                                                                                                            |
| `--kui-radius-pill`, `--kui-radius-circle`, for Kanso's line and LoadingIndicator                     | Nothing for the line, whose 2dp corners are Kanso's own; `--kui-radius-kanso-pill` for LoadingIndicator                                                                                   |
| `--kui-motion-duration-medium1`, for Meter's move to a new value                                      | Nothing: Kanso's meter does not move                                                                                                                                                      |

The wavy and buffered lines keep Material Design's pill corners, so
`--kui-radius-pill` and `--kui-radius-circle` still reach them. The family draws
no focus ring of its own: InlineAlert's action is Button, whose ring reads
`--kui-color-focus-ring`.

**Deprecated, and kept working until a later breaking release:**

| Deprecated                           | What it draws now                                  | Use instead     |
| ------------------------------------ | -------------------------------------------------- | --------------- |
| Meter's `tone="primary"`             | The `accent` meter, with a development warning     | `tone="accent"` |
| ProgressIndicator's `tone="primary"` | The `accent` indicator, with a development warning | `tone="accent"` |

### Upgrading to Kanso's Dialog and Sheet

Dialog and Sheet take Kanso's look, as kanso-ui's do. Every name and prop still
compiles, but these change what a call site draws:

- **Dialog is Kanso's question**: the `surface` fill with Kanso's 28dp corner
  and `shadow-3`, between 280 and 400dp wide, where it was 560 at most, with
  16dp of room around it over the scrim, where it had 24. It pads 24 all round
  and leaves 16 between the title, the body and the actions, where the actions
  had 24 above them. The title is set in the voice face at 26/32 and
  `t-section`'s weight, and the body in `ink-muted` at 15/22. It rises 16dp as
  it fades in over 300ms, and under reduced motion only fades; it used to scale
  in, and to appear at once under reduced motion. A dialog of the default role
  still fills the window below 600dp, in Kanso's colours, with its title at
  `t-section`'s 22/28 and `divider` hairlines.
- **A dialog's body keeps Kanso's 16dp gaps.** A body whose content fits draws
  its first and last lines 16dp from the title and from the actions. One that
  scrolls is clipped 16dp from them, where it was clipped 12dp from them, and
  its lines sit 4dp further in, the room a focused control's ring needs.
- **Use the library's buttons for the answers.** Kanso's dialog puts Cancel
  first as a `text` button and the action last as the ink `filled` button, or
  `critical` for a destructive one, whose label says what it does. A call site
  that draws both answers as text buttons still renders, in the colours it asked
  for.
- **Sheet is Kanso's task sheet**: the `surface` fill with `shadow-3`. The
  bottom sheet has Kanso's 28dp corner on its top corners, 20dp at its sides and
  a 36 by 4dp handle in `outline` 10dp below its top edge, where it had a 32 by
  4 bar with 22dp above and below; a handle that moves the sheet between its
  heights is a 48dp button with the bar at its centre. The side sheet is 360dp
  wide, where it was 400, never wider than the window less 32dp, with the 28dp
  corner on its inner corners, where it had 16, and 24dp all round. The title
  row holds the title, in the voice face at `t-section`, and Close, 8dp apart;
  the parts sit 16dp apart with no hairlines between them; and each action spans
  the row, so Kanso's one main action does, with a second stacked 8dp below it
  rather than beside it, and 24dp under the last. Actions used to start at the
  leading edge of a 72dp bar over a hairline. A sheet's body that scrolls is
  clipped 16dp from the title row and from the actions. A sheet slides in over
  300ms, where it took 250, and under reduced motion fades in and out, where it
  appeared at once.
- **Focus moves into a dialog or a sheet as it opens on the web.** An alert
  dialog focuses Cancel, never a `critical` button; a dialog or a sheet focuses
  the first control in its body, or else the first in its footer that is not
  `critical`, and passes over a control below a collapsed bottom sheet's fold,
  focusing its handle instead. With nothing else to focus, the panel takes focus
  itself. A field's own `autoFocus` still wins, and so does focus the call site
  moves, or that another surface opened over it takes: a dialog, a picker or a
  popover, from inside the surface or drawn beside it. Focus used to stay on the
  button that opened the surface, since React Native Web's `Modal` tried to
  focus as it mounted, while still hidden. On iOS and Android the screen reader
  is still sent to the title as the surface shows, or to a field its own
  `autoFocus` focused as it opened, and back to its opener as it goes; a surface
  with no title sends it to the body's text, or else to its first action that is
  not `critical`, or else to the panel, and warns in a development build. The
  text comes first there, where the web's keyboard focus goes to Cancel, because
  a screen reader's focus is a reading cursor: one that lands on Cancel reads
  "Cancel" alone, never what it cancels. The body's text is a string body, or
  the first of the library's `Text` in it, the outer one where one is drawn
  inside another; a body written with React Native's own `Text` sends it to the
  panel.
- **A dialog's or a sheet's body that scrolls draws Kanso's `focus-ring`** when
  a keyboard focuses it, 2dp inside its edge, where it drew the browser's own
  outline.
- **Escape, the scrim and Android's back gesture cancel a dialog**, a
  destructive one included, as Kanso's page asks. They always did by default;
  the stories that turned them off for an alert dialog no longer do.
- **A pending Button or IconButton draws Kanso's 24dp spinner in every size**,
  where the ring was the label's type size or the icon's. It fits the 32dp `xs`
  button with 4dp to spare above and below.

**`--kui-*` overrides aimed at a dialog or a sheet need Kanso's names.** As for
the families above, an override of a Material Design property still reaches
every component that has not moved and silently stops reaching these two:

| No longer reaches a dialog or a sheet                                                                                 | Override instead                                                                                                                      |
| --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `--kui-color-surface-container-high` (Dialog), `--kui-color-surface-container-low` (Sheet)                            | `--kui-color-kanso-surface`                                                                                                           |
| `--kui-color-on-surface`, and `--kui-color-on-surface-variant` for a sheet's title                                    | `--kui-color-ink`                                                                                                                     |
| `--kui-color-on-surface-variant`, for a body handed as a string and a sheet's handle                                  | `--kui-color-ink-muted` for the body, `--kui-color-outline` for the handle                                                            |
| `--kui-color-outline-variant`, for the full-screen dialog's hairlines and the sheet's                                 | `--kui-color-divider` for the full-screen dialog; a sheet has none                                                                    |
| `--kui-color-primary`, for the ring on a sheet's handle button                                                        | `--kui-color-focus-ring`                                                                                                              |
| `--kui-shadow-elevation3` (Dialog), `--kui-shadow-elevation1` (Sheet)                                                 | `--kui-shadow-kanso-3`                                                                                                                |
| `--kui-radius-xl` (Dialog and the bottom sheet), `--kui-radius-lg` (the side sheet), `--kui-radius-pill` (the handle) | `--kui-radius-kanso-3xl`; `--kui-radius-kanso-pill` for the handle button, and nothing for the bar, whose 2dp corners are Kanso's own |
| `--kui-typography-headline-small-*`, `--kui-typography-title-large-*`, for the titles                                 | `--kui-typography-t-section-*`; the centred dialog's 26/32 is Kanso's own, and takes only `-font`, `-weight` and `-tracking`          |
| `--kui-typography-body-medium-*`, for a body handed as a string                                                       | `--kui-typography-t-body-*`; the dialog's 22dp line is Kanso's own                                                                    |
| `--kui-spacing-*`                                                                                                     | `--kui-spacing-kanso-*`                                                                                                               |
| `--kui-motion-duration-medium1`, for a dialog's and a sheet's entry                                                   | `--kui-motion-duration-medium2`, Kanso's medium; the curve is still `--kui-motion-easing-emphasized-decelerate`                       |
| `--kui-state-layer-opacity-*`, for a sheet's handle button                                                            | `--kui-state-layer-opacity-kanso-*`                                                                                                   |

`--kui-sizing-row-sm` still sets the full-screen dialog's 56dp bars,
`--kui-motion-duration-medium1` still times a bottom sheet settling after a
drag, and the exit and the scrim's fade still take
`--kui-motion-duration-short2` and `-short3`, on
`--kui-motion-easing-emphasized-accelerate` for the exit and
`--kui-motion-easing-standard` for the fade.

Nothing is deprecated: no prop or value of either component changes.

### Upgrading to Kanso's Snackbar, Tooltip and EmptyState

Snackbar, Tooltip and EmptyState take Kanso's look, as kanso-ui's do. Every name
and prop still compiles, but these change what a call site draws:

- **Snackbar is Kanso's ink strip**: `ink` with Kanso's 12dp corner and
  `shadow-2`, at least 48dp tall, padded 6dp top, bottom and end and 16dp at the
  start, with 12dp between its parts, and at most 560dp wide from 600dp up,
  where it was between 320 and 576. Its message is `t-body-small` in `on-ink`.
  Its action is the library's `text` Button in `accent-on-ink` and its close
  button the library's IconButton in `on-ink`, both 36dp tall with their focus
  ring in `accent-on-ink`, each with a 48dp-tall target inside the strip. They
  sit Kanso's 12dp apart, so Close's target is 48dp wide as well. A failure
  leads with its glyph in `on-ink`, where it was in the inverse error. It rises
  16dp as it fades in over 300ms, and under reduced motion only fades; it used
  to rise its own height, and appear at once under reduced motion. It fades out
  over 150ms as it closes, where it went at once, and still goes at once under
  reduced motion; `onClose` runs as the fade starts, and for the fade the
  message is hidden from screen readers and its controls are disabled, so a test
  that queries Undo by role then finds none. Under forced colours on the web it
  keeps a 1dp border, and its controls' ring is `Highlight`.
- **A snackbar with an action now leaves on its own when no screen reader is
  running.** 0.21.0 and earlier kept every message with an action until it was
  closed; now, with neither VoiceOver nor TalkBack running, it leaves after ten
  seconds, so a call site counting on Undo staying on screen adds it with
  `timeout: 0`. While a screen reader is running it still stays until it is
  closed, and under React Native Web, which cannot tell whether one is running,
  it always does, as kanso-ui's does. A message alone leaves after six seconds,
  where it left after five. A `timeout` shorter than six seconds, or ten with an
  action, is held to that, and a development build warns once; `0` is still
  until closed. A message that stays never holds up the next: a newer message
  still replaces it.
- **A snackbar's region is a live region on Android.** The region it appears in
  is a polite live region, kept a native view of its own so it is not flattened
  away, and TalkBack reads the message as it appears there. It is still
  announced as well until a device pass confirms the region alone is read, so
  TalkBack may say it twice. iOS still announces it, and the web still reads it
  from its live region.
- **Tooltip is Kanso's label**: `ink` with Kanso's 8dp corner and `shadow-2`, at
  most 240dp wide, where it was 320, its label `t-caption` in `on-ink`, padded
  6dp above and below and 10dp at the ends. It opens 4dp below the control,
  where it opened 8dp above it, and a resting pointer opens it after 500ms,
  where it waited 1500. It fades in and out over 150ms, where it grew from its
  trigger's edge, and under reduced motion appears and goes at once. A long
  press still opens it on touch. Under forced colours on the web it keeps a 1dp
  border.
- **A tooltip's label is the control's name, not its hint.** `purpose` is new,
  as on web: `name`, the default, leaves the control's own `aria-label` as what
  a screen reader reads, and no longer hands the label over as the control's
  hint as well, which read the same word twice. Pass `purpose="hint"` for a
  tooltip that adds a shortcut or a word the name does not hold; that label is
  the control's hint, as every tooltip's was.
- **EmptyState is Kanso's column.** `first` and `status` draw the four status
  marks, outlined, over the title, in place of a mark holding the app's icon,
  with 32dp above and below, 20dp at the sides and 12dp between the parts. The
  title is `t-section` in `ink`, the line `t-body` in `ink-muted` on a 22dp line
  and at most 320dp wide, where it was 280, and the button is Kanso's 48dp
  `accent` Button for `first` and `tonal` for `status`, where it was `filled`
  and `outlined`. The section's row draws its icon in a 40dp `container` circle
  in `ink`, and `done` its check in `ink`.

**Deprecated:** `icon` on EmptyState's `first` and `status` layouts draws
nothing, since the marks take its place, and a development build warns once.
Remove it. The section's row, `size="inline"`, still draws its icon.

**`--kui-*` overrides aimed at these three need Kanso's names.** As for the
families above, an override of a Material Design property still reaches every
component that has not moved and silently stops reaching these:

| No longer reaches Snackbar, Tooltip or EmptyState                                                    | Override instead                                                                                  |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `--kui-color-inverse-surface`                                                                        | `--kui-color-ink`                                                                                 |
| `--kui-color-inverse-on-surface`                                                                     | `--kui-color-on-ink`                                                                              |
| `--kui-color-inverse-primary`, for a snackbar's action                                               | `--kui-color-accent-on-ink`                                                                       |
| `--kui-color-inverse-error`, for a snackbar's failure glyph                                          | `--kui-color-on-ink`                                                                              |
| `--kui-color-primary-container`, `--kui-color-surface-container-highest`, for an empty state's marks | `--kui-color-container` for the row's circle; the status marks take their own                     |
| `--kui-color-on-primary-container`, `--kui-color-primary`, for an empty state's glyph and check      | `--kui-color-ink`                                                                                 |
| `--kui-color-on-surface`, `--kui-color-on-surface-variant`, for an empty state's title and line      | `--kui-color-ink`, `--kui-color-ink-muted`                                                        |
| `--kui-radius-xs` (Snackbar, Tooltip), `--kui-radius-pill` (EmptyState's row)                        | `--kui-radius-kanso-md` (Snackbar), `--kui-radius-kanso-sm` (Tooltip), `--kui-radius-kanso-pill`  |
| `--kui-shadow-elevation3` (Snackbar)                                                                 | `--kui-shadow-kanso-2`, which the tooltip now takes too                                           |
| `--kui-typography-body-medium-*` (Snackbar, EmptyState), `--kui-typography-body-small-*` (Tooltip)   | `--kui-typography-t-body-small-*`, `--kui-typography-t-body-*`, `--kui-typography-t-caption-*`    |
| `--kui-typography-title-large-*`, for an empty state's title                                         | `--kui-typography-t-section-*`                                                                    |
| `--kui-typography-label-large-*`, for a snackbar's action                                            | Button's own, as anywhere else                                                                    |
| `--kui-sizing-control-sm`, for the row's circle                                                      | `--kui-sizing-kanso-control-md`; the column's button takes `--kui-sizing-kanso-control-lg`        |
| `--kui-spacing-*`                                                                                    | `--kui-spacing-kanso-*`; the tooltip's 4, 6 and 10dp and the strip's 6dp are Kanso's own literals |
| `--kui-motion-duration-medium1` (Snackbar), `--kui-motion-duration-short3` (Tooltip)                 | `--kui-motion-duration-medium2`, `--kui-motion-duration-short2`                                   |

### Upgrading to Kanso's AppBar, Breadcrumbs and Tabs

AppBar, Breadcrumbs and Tabs take Kanso's look, as kanso-ui's do. Every name and
prop still compiles, but these change what a call site draws:

- **AppBar is Kanso's 56dp top bar on `paper`.** `sm` is the top bar alone, 56dp
  where it was 64, its headline `t-section` in `ink`. `md` and `lg` set Kanso's
  page head under the top bar, the headline `t-headline` at `md` and `t-display`
  at `lg` in `ink`, over a `t-body-small` subtitle in `ink-muted`, where they
  were Material Design's flexible bars; `md` is 128dp tall, or 150 with a
  subtitle, and `lg` 140 or 162, where they were 112 or 136 and 120 or 152. A
  kicker over the headline is `t-label` in `ink-muted`, tracked 0.2dp. Both
  slots hand their icons `ink` at Kanso's 24dp, and the edges are 16dp in. A
  scrolled bar draws a 1dp `divider` rule along its foot, where it filled itself
  with `surface-container`; under forced colours on the web the rule is a border
  in the system's text colour. A collapsed bar keeps its subtitle and drops its
  kicker. `useAppBarScroll` collapses to the 56dp bar.
- **Breadcrumbs are Kanso's trail**: `t-body-small` in `ink-muted` at weight
  500, each link underlined in `outline`, and the page you are on in `ink` at
  weight 600, with an 18dp chevron in `ink-muted` and 6dp between the parts. A
  crumb's link has a 32dp target on the web. Link takes a new `underlineColor`
  for the rule, which iOS and the web draw and Android draws in the text's
  colour. A trail its call site leaves unnamed is called "Breadcrumbs" in the
  locale's words, and on iOS and Android the current item reads as the current
  page, "Third item, current page".
- **Tabs are Kanso's one tab bar**: 48dp tabs, each as wide as its label, though
  at least 48dp on iOS and Android, and 24dp from the next, in a bar that
  scrolls sideways when they do not fit. The label is `t-label-strong`,
  `ink-muted` at weight 500 and `ink` at 600 when selected, with a 3dp `ink`
  indicator as wide as the label, over a `divider` hairline. Selection is never
  the accent. Hover, focus and press lay `ink` at Kanso's 8, 10 and 12%, and
  focus is Kanso's ring outside the tab. An icon sits before the label at 20dp,
  where a primary tab stacked a 24dp one over it, and a badge 6dp after the
  label. **`layout` now defaults to `scrollable`**, so a bar that divided its
  width into equal sections now gives each tab its label's width; pass
  `layout="fixed"` to keep the old sharing while you move off it. The indicator
  still slides, and still moves at once under reduced motion.

**Deprecated:** each of these still works, and a development build warns once.

- `align="center"` on AppBar still centres the text. Leave `align` out: Kanso's
  bars start their text at the start.
- `variant="secondary"` on Tabs draws the one bar Kanso has. Leave `variant`
  out.
- `layout="fixed"` on Tabs still divides the bar into equal sections. Leave
  `layout` out.

**New and ignored:** AppBar takes kanso-ui's `variant` and `search` so a call
site can share them with the web, and draws the phone bar whatever they hold: a
development build warns once that `variant="web"` and `search` do nothing here.
The bar's headline is never the product's name, which is not a heading on a
phone either.

**`--kui-*` overrides aimed at these three need Kanso's names.** As for the
families above, an override of a Material Design property still reaches every
component that has not moved and silently stops reaching these:

| No longer reaches AppBar, Breadcrumbs or Tabs                                                                        | Override instead                                                                                                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--kui-color-surface`, `--kui-color-surface-container`                                                               | `--kui-color-paper`; a scrolled bar's rule and the tabs' hairline take `--kui-color-divider`                                                                                                             |
| `--kui-color-on-surface`                                                                                             | `--kui-color-ink`                                                                                                                                                                                        |
| `--kui-color-on-surface-variant`                                                                                     | `--kui-color-ink-muted`                                                                                                                                                                                  |
| `--kui-color-primary`, for a selected tab and its indicator                                                          | `--kui-color-ink`                                                                                                                                                                                        |
| `--kui-color-outline-variant`, for the tabs' hairline                                                                | `--kui-color-divider`; a crumb's underline takes `--kui-color-outline`                                                                                                                                   |
| `--kui-typography-title-large-*`, `--kui-typography-headline-medium-*`, `--kui-typography-display-small-*`           | `--kui-typography-t-section-*`, `--kui-typography-t-headline-*`, `--kui-typography-t-display-*`                                                                                                          |
| `--kui-typography-label-medium-*`, `--kui-typography-label-large-*`, `--kui-typography-title-medium-*`, for a kicker | `--kui-typography-t-label-*`                                                                                                                                                                             |
| `--kui-typography-label-large-*`, for a crumb                                                                        | `--kui-typography-t-body-small-*`                                                                                                                                                                        |
| `--kui-typography-title-small-*`, for a tab                                                                          | `--kui-typography-t-label-strong-*`                                                                                                                                                                      |
| `--kui-sizing-control-md`, `--kui-sizing-icon-lg`, for a tab                                                         | `--kui-sizing-kanso-control-lg`, `--kui-sizing-kanso-icon-md`                                                                                                                                            |
| `--kui-sizing-icon-lg`, for the app bar's slots                                                                      | `--kui-sizing-kanso-icon-lg`                                                                                                                                                                             |
| `--kui-spacing-*`, except `--kui-spacing-xxl`                                                                        | `--kui-spacing-kanso-*`; the crumbs' 6dp, a tab's 6dp and the kicker's 0.2dp tracking are Kanso's literals. `--kui-spacing-xxl` still sets the tabs' 32dp edge fade and how far a revealed tab clears it |
| `--kui-state-layer-opacity-*`, for a tab's hover, focus, press and disabled label                                    | `--kui-state-layer-opacity-kanso-*`                                                                                                                                                                      |
| `--kui-radius-*`, for a tab's state layer                                                                            | `--kui-radius-kanso-sm`                                                                                                                                                                                  |
| `--kui-motion-duration-medium1`, `--kui-motion-easing-emphasized`, for the app bar's fill                            | Nothing: the bar's rule appears at once. The tabs' indicator still reads both                                                                                                                            |

### Upgrading to Kanso's Menu, NavigationBar and NavigationPane

Menu and NavigationBar take Kanso's look, as kanso-ui's do, NavigationPane is
new, and NavigationRail and NavigationTree are deprecated in its favour. Every
name and prop still compiles, but these change what a call site draws:

- **NavigationBar is Kanso's 72dp bar at every width.** It is `kanso-surface`
  with a 1dp `divider` hairline along its top, where it was surface container at
  64dp, padded 8dp above its destinations, 12dp below and 4dp at either end.
  Each destination is an equal column, its icon in a 56dp by 32dp pill and its
  label under it in `t-caption`. The current pill is `ink` with its icon in
  `on-ink`, and its label `ink` at weight 700; every other icon and label is
  `ink-muted` at 500, where they were secondary container, secondary and on
  surface variant. The fill fades in and out over `duration-short2` as the
  current destination changes, where it grew from 40% over `duration-long2`, and
  moves at once under reduced motion. The layers are Kanso's 8, 10 and 12% in
  the pill's content colour, and the ring Kanso's, round the whole destination.
  A badge's ring is the bar's surface.
- **The bar no longer turns horizontal from the medium window size class.** Each
  destination's label stays under its icon however wide the window is, and the
  bar measures nothing off screen. Put the same destinations in a
  `NavigationPane` on a wide screen instead. No prop brings the horizontal form
  back.
- **A destination takes `currentIcon`, `isCurrent` and `badgeLabel`.**
  `currentIcon` is drawn while the destination is current, in place of `icon`,
  so its shape changes as well as its colour. `isCurrent` marks a destination
  current in place of the exact `selectedRoute` match, for a route nested under
  it. `badgeLabel` is what the badge says in words, which follows the label in
  the destination's name while the badge is drawn: a call site that wrote the
  count into `aria-label`, `aria-label="Second item, 3 new"`, can pass
  `badgeLabel="3 new"` instead. `NavigationTabBar` hands `tabBarIcon` and a
  `tabBarLabel` function `on-ink` or `ink-muted`, and `ink` or `ink-muted`,
  where it handed on secondary container and on surface variant, and always
  `below-icon`.
- **NavigationPane is new**: Kanso's 248dp column at the start of a wide screen,
  flat on `paper`, holding rows of an icon and a label in `ink-muted`, 44dp on
  the web and at least 48dp, the touch target, on iOS and Android, and under a
  `NavigationPane.Section` heading a short list of places the reader returns to,
  each led by an avatar and ending in a mono `trailing` figure. The current row
  is lifted onto `kanso-surface` with `shadow-1`, carries an `accent` selection
  bar, and sets its label in `ink` at 600. A count stands at the row's end; a
  dot stays on the icon. Each row is a link; the current one reports itself
  selected on iOS and Android and as the page on the web.
- **Menu is Kanso's surface**: `kanso-surface` with Kanso's 12dp corner and
  `shadow-2`, between 220dp and 280dp wide, where it was surface container low
  with the 4dp corner and the second elevation, between 112dp and 280dp, with
  4dp above and below its items, where it had 8. An item is 16dp in at either
  end, where it was 12, at least 48dp tall, with its label in `t-body` and
  `ink`, its icons at 20dp in `ink-muted`, and Kanso's layers and ring. A chosen
  item keeps the surface, its check and a label at 600 saying so, where it took
  tertiary container. A disabled item is `ink` at 38%. A section's heading is
  `t-label` in `ink-muted`, and a divider the `divider` hairline with 4dp either
  side.
- **`isCritical` on `Menu.Item` is new**, and draws a destructive item's label
  and icon in `critical`. Put it last, after a `Menu.Divider`.

**Deprecated:** NavigationRail and NavigationTree. Both keep working, drawn as
before, and a development build warns once; they will be removed in a later
breaking release. Put their destinations in a `NavigationPane`, a group in a
`NavigationPane.Section`, and a page deeper than the pane in `Breadcrumbs`.

**`--kui-*` overrides aimed at these need Kanso's names.** As for the families
above, an override of a Material Design property still reaches every component
that has not moved and silently stops reaching these:

| No longer reaches Menu or NavigationBar                                    | Override instead                                                                                                |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `--kui-color-surface-container` (NavigationBar)                            | `--kui-color-kanso-surface`                                                                                     |
| `--kui-color-surface-container-low` (Menu)                                 | `--kui-color-kanso-surface`                                                                                     |
| `--kui-color-secondary-container`, `--kui-color-on-secondary-container`    | `--kui-color-ink`, `--kui-color-on-ink`, for the current pill                                                   |
| `--kui-color-secondary`, `--kui-color-on-surface-variant`                  | `--kui-color-ink`, `--kui-color-ink-muted`                                                                      |
| `--kui-color-tertiary-container`, `--kui-color-on-tertiary-container`      | none: a chosen menu item has no container                                                                       |
| `--kui-color-on-surface` (Menu)                                            | `--kui-color-ink`                                                                                               |
| `--kui-color-outline-variant`, for a menu's divider                        | `--kui-color-divider`                                                                                           |
| `--kui-radius-xs` (Menu), `--kui-radius-pill` (NavigationBar's pill)       | `--kui-radius-kanso-md` for Menu's corners and a bar destination's; the pill's 16dp is fixed at half its height |
| `--kui-shadow-elevation2` (Menu)                                           | `--kui-shadow-kanso-2`                                                                                          |
| `--kui-typography-label-medium-*`, `--kui-typography-label-large-*`        | `--kui-typography-t-caption-*` (NavigationBar), `t-body-*` (Menu)                                               |
| `--kui-typography-title-small-*`, for a menu's section heading             | `--kui-typography-t-label-*`                                                                                    |
| `--kui-spacing-*`                                                          | `--kui-spacing-kanso-*`                                                                                         |
| `--kui-sizing-icon-*`                                                      | `--kui-sizing-kanso-icon-lg` (NavigationBar), `--kui-sizing-kanso-icon-md` (Menu)                               |
| `--kui-sizing-row-xs` (Menu's loading row)                                 | none: the row is the 48dp touch target                                                                          |
| `--kui-state-layer-opacity-*`                                              | `--kui-state-layer-opacity-kanso-*`                                                                             |
| `--kui-motion-duration-long2`, `--kui-motion-easing-emphasized` (the pill) | `--kui-motion-duration-short2`, `--kui-motion-easing-standard`                                                  |

### Upgrading to Kanso's Tag

Tag is Kanso's status pill, as kanso-ui's is. Every name and prop still
compiles, but these change what a call site draws:

- **A tag is a 26dp pill**, 10dp either side of its words at 12/16 and weight
  700 in `t-caption`'s face, and 5dp above and below them, where it was a label
  small tag on the 8dp corner with a 1dp border, a visible rule when outlined.
  It has no rule outside forced colours on the web, where it draws a 1dp border
  in `ink`, which the mode recolours.
- **The tones are Kanso's**: `neutral` is `ink` on `container`, where it was on
  surface variant on surface container highest, and `positive` and `negative`
  their soft fills under their own on-colours, where they took their containers.
  `accent`, `accent-soft`, `caution` and `critical` are new: the product colour
  for the one thing happening now, its quiet fill for what comes next, late or
  needing attention, and an error.
- **`icon` is new**: a 16dp icon before the words, in their colour, hidden from
  a screen reader since the words already say it. An icon passed among the
  children is still drawn as given, at 16dp.
- **The words wrap inside the pill rather than being cut off** when a tag is
  wider than what holds it, as a large text size can make it on a phone. They
  stay on one line otherwise.

**Deprecated, and kept working until a later breaking release:**

| Deprecated                    | What it draws now                                | Use instead          |
| ----------------------------- | ------------------------------------------------ | -------------------- |
| Tag's `tone="primary"`        | `tone="accent-soft"`, with a development warning | `tone="accent-soft"` |
| Tag's `variant`, `"outlined"` | the filled tag, with a development warning       | leave `variant` out  |

**`--kui-*` overrides aimed at Tag need Kanso's names:**

| No longer reaches Tag                                                                                    | Override instead                                                                                        |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `--kui-color-surface-container-highest`, `--kui-color-on-surface-variant`, `--kui-color-outline-variant` | `--kui-color-container`, `--kui-color-ink`                                                              |
| `--kui-color-primary-container`, `--kui-color-on-primary-container`, `--kui-color-primary`               | `--kui-color-accent-soft`, `--kui-color-on-accent-soft`                                                 |
| `--kui-color-positive-container`, `--kui-color-negative-container` and their on-colours                  | `--kui-color-positive-soft`, `--kui-color-negative-soft` and their on-colours                           |
| `--kui-color-positive`, `--kui-color-negative`, for the outlined tag's rule and words                    | `--kui-color-on-positive-soft`, `--kui-color-on-negative-soft`                                          |
| `--kui-radius-sm`, `--kui-spacing-xs`, `--kui-spacing-sm`, `--kui-spacing-xxs`                           | `--kui-radius-kanso-pill`, `--kui-spacing-kanso-xs`; the 26dp height, 10dp sides and 5dp ends are fixed |
| `--kui-typography-label-small-*`                                                                         | `--kui-typography-t-caption-*`, at `--kui-typography-weight-bold`                                       |

### Upgrading to a segmented Meter that speaks for itself

A segmented meter now says its count in words, so a screen reader hears "2 of 4"
where the bar draws "2/4", and with `late` set, "2 of 4, 1 late", in the
`I18nProvider`'s locale, with the locale's plural forms and its own comma. Under
the hatch it writes "1 late" in `caution` itself, so a `caption` that said only
that can go: left in, a reader hears it twice. That caption of the library's is
drawn for a sighted reader and left out of what a screen reader hears, since the
value already says it, until `valueLabel` or `valueText` replaces that value.
`caption={null}` draws none. `late` is now said, and captioned, as no more than
the segments the count leaves after the done ones.

`valueText` is new: what a screen reader hears as the value, in the product's
own words, such as "2 of 4 steps, 1 late", beside the same figures drawn. It
works on a continuous meter too. A `valueLabel` that only spelled the count out,
such as "2 of 4 done", can go, or move to `valueText`, since `valueLabel`
changes what is drawn as well.

A test that read a segmented meter's value as `'2/4'` reads `'2 of 4'` now. On
iOS and Android a caption of the call site's is still read after the value, as
part of it: "2 of 4, Target 3".

### Calendar's marked days

`Calendar` can mark days, as kanso-ui's does, with the same props: `markerKinds`
names the kinds of mark a product uses, each with a `label`, a `shape`
(`'dashes'` or `'dot'`) and a `tone` (`'neutral'` or `'caution'`); `markers`
lists the marked days as `{ date, kind }`; and `showMarkerLegend` draws a legend
under the months. The types are exported as `CalendarMarker`,
`CalendarMarkerKind`, `CalendarMarkerShape` and `CalendarMarkerTone`.

```tsx
<Calendar
  aria-label="Reading plan"
  markerKinds={{
    late: { label: 'Was due', shape: 'dashes', tone: 'caution' },
    session: { label: 'Session', shape: 'dot' },
  }}
  markers={[
    { date: new CalendarDate(2026, 12, 3), kind: 'late' },
    { date: new CalendarDate(2026, 12, 9), kind: 'session' },
  ]}
  showMarkerLegend
/>
```

- **The shape tells kinds apart**, and the tone only supports it, so two kinds
  in one calendar take two shapes. Dashes are a 14 × 3dp run, a dot 4dp, both
  inside the date's circle 4dp above its foot, so the cell keeps its size and
  today's outline and the selected fill stay whole.
- **At a large text size every date grows taller**, a capsule in a taller row,
  so the marks stay under the number. The web's circle stays 40px, since a
  browser's zoom grows it with the number.
- **A selected or disabled date draws its marks in its own text colour**,
  whatever the tone. A date from the month either side draws none.
- **A marked day's name adds each kind's `label`**, in `markerKinds` order,
  joined by the locale's list joiner, or ", " where that joiner is white space
  alone, as Thai's is: "Wednesday, September 9, 2026, Was due, Session", and "
  و" in Arabic. Hermes has no `Intl.ListFormat`, so on a device it is ", ".
- **Keep `markerKinds` and `markers` the same from render to render**, declared
  outside the component or memoised: a new array or object draws every date
  again. The marks are hidden from assistive technology.
- **The legend is a row of entries**, each the kind's mark and its words in body
  small. React Native has no list role, so each entry is read as its words,
  where the web reads a list.
- **Marks change nothing a reader can do**: a marked day is picked, skipped or
  ruled out as any other.
- **The dashes are drawn as three views**, since React Native has no gradient,
  and there are no forced colours outside the web; the shapes carry the meaning
  under iOS's Differentiate Without Color as they do everywhere.

### Kanso's Timeline

`Timeline` is new, kanso-ui's day in time order: `Timeline.Item` rows with a
time, a `StatusMark` and a title on Kanso's list row, a mark for now between
them, and the rows before now that are done folded behind a disclosure that says
how many it holds. It takes the web's props, and `now` is the product's, since
the timeline keeps no clock.

- **Every time is written with `Intl.DateTimeFormat`** in the `I18nProvider`'s
  locale and `formatOptions`. Options that pick no field, such as `timeZone`
  alone, keep the default hour and minute. On iOS and Android, Hermes writes
  `timeZone`, `hourCycle`, `hour12` and `timeStyle` as a browser does, but not
  `dayPeriod`: give it an `hour` beside it, and expect Android to ignore it and
  iOS to draw no "in the morning" forms.
- **A row is one element to a screen reader**, its time, title and supporting
  line, with its action an element of its own. The now mark is read in its place
  as "Now, 2:15 pm" and takes no focus. The disclosure is a button named
  "Earlier, 5 done" that says whether it is open, its two lines joined by the
  locale's list comma. On the web it is named by what it draws, with the comma
  drawn unseen.
- **On iOS and Android the name joins with ", " and the count takes `one` for 1
  and `other` otherwise**, since Hermes has no `Intl.ListFormat` and no
  `Intl.PluralRules`. So Japanese reads "これより前, 2件完了" there rather than
  the web's "、", and Arabic takes its `other` form. The library-wide fix is
  [#1020](https://github.com/kanso-labs/react-native-kanso-ui/issues/1020).
- **The rows are Views, not a list**: React Native has no `<ul>`, `<li>` or
  `<time>`, so only the web's rows carry the list roles, where a screen reader
  announces them.
- **The time column grows with the text size**: 72dp at the default size, times
  the device's font scale on iOS and Android and times how far the theme sets
  `t-figure-small` above its default, and never narrower, as web's column sized
  in `em` does.
- **Past a quarter of the timeline's width, the timeline stacks**: no time
  column, each time above its title, and the now mark's pill on its line at the
  start of the titles, so a title keeps its room rather than breaking inside a
  word. The timeline reads its own width before its first frame is drawn, so it
  opens in its final layout in a card or a split view narrower than the window
  too, and keeps it in step through a rotation or a change of text size. One
  narrower than 288dp stacks at the default size too.
- **A timeline sized to its content stacks below four columns**: one placed with
  `alignSelf: 'flex-start'`, or in a row without `flex`, is as wide as its
  content, so with short titles it stacks once that is under 288dp at the
  default size. The web gives such a timeline five columns, 360px at the default
  size and never wider than its container, so the same layout stays side by side
  there.
- **A time breaks only between its words**, and only a word wider than its room
  breaks inside itself. Every no-break space in a written time, U+202F or
  U+00A0, such as the one Android writes before the day period in "11:20 AM", is
  written as a plain space, as the web does, so the time can break there. A
  `timeLabel` is drawn as it is given. The earlier part opens to its own height
  and snaps open under reduced motion.
- **No forced colours**: iOS and Android draw none, and React Native Web has no
  mode of its own to keep the now mark's fills in.

### Kanso's SpotlightCard

`SpotlightCard` is new, kanso-ui's card for the one thing that needs the person
now, with `SpotlightCard.Action` for the actions that resolve it. It takes the
web's props but `headingLevel`, since React Native has no heading levels, and
draws in the `spotlight` roles kanso-ui-core 0.9.0 added, so a product theme
that sets them reaches it.

- **A badge on the card inverts**: its mark is `on-spotlight` with its count in
  `spotlight`, ringed in the card's fill, since an `ink` mark would sink into a
  spotlight that is `ink` itself in the light scheme. A Card, a Toolbar, a
  selected row or an overlay drawn on the card sets the `ink` mark back on its
  own fill, and so does a `ThemeScope` with a scheme of its own.
- **The two-up actions stack** where a label has no room in half the row, as a
  large text size makes it on a phone, rather than breaking the label word by
  word. The web lets the label wrap instead.
- **The title takes the whole row** where a run of a title given as text has no
  room beside the disc, as a large text size or one long word makes it on a
  phone, and the disc moves below it, as on the web. A run is a stretch no line
  break falls inside, split as the platforms and the web split a line: at
  breaking whitespace but never at a no-break space (U+00A0, U+2007, U+202F),
  after a hyphen or an en dash but not a slash, on either side of an em dash but
  never between two, at a soft hyphen, between two Han, Hiragana, Katakana or
  Hangul characters and between one and a Latin letter or a digit, before an
  opening bracket such as 「, after a character a line may not start with, such
  as 」, 。, a small kana or ー, and in Thai, Lao, Khmer and Myanmar at
  `Intl.Segmenter`'s word boundaries. So a title that wraps between runs, a
  Japanese one, a long Korean word or "Settings—notifications" among them, stays
  beside the disc. Hermes has no `Intl.Segmenter`, so there a title with any
  character in one of those four scripts is not measured, its Latin words
  included, and stays beside the disc. Android breaks at no soft hyphen while
  the title's hyphenation is off, so there a word with soft hyphens is one run,
  and moves the disc below it where the web and iOS break it beside the disc. A
  run wider than the whole row still breaks: with a hyphen on Android, as on the
  web, and between two letters with none on iOS, which has no hyphenation
  setting for a text.
- **A title given as an element stays beside the disc**, since React Native
  cannot measure an element's runs. The web moves it below the disc by CSS.
- **A card with no icon does not hyphenate** a word wider than its row, since it
  measures nothing; the web does.
- **The first frame draws neither the disc nor the title** until the title is
  measured, so no frame shows them in the wrong arrangement. The web lays them
  out right from the first frame.
- **The status drops under the eyebrow** where their row has no room for both,
  as a large text size makes it on a phone. The web's top row does not wrap.
- **The top row is one stop for a screen reader**, read as "1 of 3, Late", where
  the web reads the eyebrow and the status apart.
- **The status is a caution `Tag`**, so it takes Tag's look and its forced
  colours edge on the web.

### Upgrading to StatusMark's late hatch, three new states and a glyph

**A late mark is drawn hatched at every size.** `state="late"` at `md` and `lg`
was a plain `caution` fill; it is now a `caution` outline over Kanso's hatch,
stripes of `caution` and `caution-stripe` at 135°, as the canvas draws every
late mark and as the web library draws it, so late reads by its pattern and not
by its colour alone. Nothing to change at a call site, but a snapshot of a late
mark changes, and a test that read its `backgroundColor` finds none: the hatch
is an svg inside the mark.

- **Three states are new**: `missed`, an `ink` outline crossed by one stroke
  from its top right to its bottom left, or upright from the top corner to the
  bottom one on the diamond; `skipped`, an `ink-muted` outline with a bar across
  its middle; and `caution`, filled `caution`, for something that needs
  attention but is not late. Shape and state stay independent, so a product
  pairs them in its own code. `Timeline.Item` takes them too, and only its
  `done` rows fold.
- **`size="xl"` is new**: a 24dp box that holds a glyph, with each shape inside
  it so a row of mixed shapes lines up. `done` draws a check, `missed` a cross
  and `skipped` a minus; `glyph` replaces the state's own with an icon of the
  product's, which reads the slot's colour and size through `useIconStyle()`,
  and `null`, `false` or `''` draws none. Replacing or removing the glyph on
  `missed` or `skipped` leaves an outline that reads like `next`, and the words
  beside the mark tell them apart. The pill and the diamond fit their glyph with
  some inset, so a glyph whose ink runs to the edge of its square can cross
  their outline. `glyph` is ignored with `late`, whose hatch leaves no room, and
  at `md` and `lg`.
- **The glyphs are svg**, kanso-ui-core's check, close and minus paths thickened
  to about weight 700, the same glyphs the web draws, so no icon font has to
  load. A string cannot stand directly in a `View` on iOS and Android, so an
  icon of the product's drawn as text goes inside a `Text` with
  `allowFontScaling={false}`, and keeps the mark's size at a large text size, as
  the mark does.
- **The mark is hidden from screen readers at every size, glyph included**, so
  the label still says the state in words.
- **Forced colours, on the web build only**, draw the outlines, the stroke, the
  bar and the hatch in the mode's own `CanvasText`, `GrayText` and `Canvas`,
  `now` in `Highlight` with its glyph in `HighlightText`, as the web does, and a
  glyph on the other filled marks in `Canvas`.

### SwipeActions, on touch alone

`SwipeActions` is new, and this library's alone: a row with actions behind it,
revealed by a swipe, as a shortcut to actions the row already offers in its own
⋮ menu. kanso-ui has no swipe, so on the web the menu is the way to them, and it
is here too for a screen reader or a keyboard.

```tsx
<SwipeActions
  endActions={[
    { icon: <ClockIcon />, label: 'Remind me later', onAction: remind },
    {
      icon: <CloseIcon />,
      label: 'Delete',
      onAction: remove,
      tone: 'critical',
    },
  ]}
>
  <ListItem supporting="Supporting line" trailing={<RowMenu />}>
    Headline
  </ListItem>
</SwipeActions>
```

- **The row needs a menu with the same actions, in the same words.** The
  revealed buttons are hidden from assistive technology and take no focus, and
  the row offers them as no accessibility actions either: a row that holds its
  own controls is not one element to a screen reader, and the menu already lists
  them one stop away. The part adds no role, name or stop to the row, and while
  a screen reader runs, an open row draws nothing over its content, so its own
  controls stay reachable.
- **`endActions` come from the row's inline end and `startActions` from its
  start**, two at most on a side, each an icon over a word, `neutral` (`ink` on
  `container`) or `critical` (`on-critical` on `critical`) for one that
  destroys. Right to left the sides swap, so the end's actions come from the
  left.
- **The swipe is recognised after 10dp across**; a drag that moves 10dp up or
  down first is left to the scroll view around the row. Let go past half the
  actions' width, or flung, the row settles open on Kanso's fast spring, or at
  once under reduced motion.
- **One row is open at a time.** A press of an action, a touch anywhere else
  inside the outermost `ThemeScope` (which a scroll begins with), another row's
  swipe and `isDisabled` close it, and a tap on the open row's content closes it
  rather than pressing the row. `revealed`, `defaultRevealed` and
  `onRevealedChange` give the open side, `'start'`, `'end'` or `null`, and
  `isDisabled` says the close through `onRevealedChange`, so the row stays
  closed when it is enabled again.
- **A recycling list, such as FlashList, gives each row a `key`** of its item,
  or controls `revealed`, since it otherwise hands one item's open row to
  another.
- **Inside a Gesture Handler pager or scroll view, relate the gestures
  yourself.** The row's swipe sets no relation with the gestures around it, as
  Gesture Handler's own swipeable sets none, which a React Native `ScrollView`
  needs; a horizontal pager built on Gesture Handler recognises the same drag.
- **An action is the row's height and at least 88dp wide.** It grows to fit its
  word, up to its share of the row less 48dp, then wraps between its words, and
  the row stands as tall as its tallest action needs, so a word never truncates
  at a large text size.
- **On the web the same drag works with a pointer**, a mouse's or a finger's,
  through Gesture Handler, and the menu is the keyboard's way. The row is set to
  `touch-action: pan-y`, so a finger dragging up or down on it scrolls the page,
  and an open row's cover takes no focus.

### Kanso's GlyphPicker

`GlyphPicker` is new, kanso-ui's choice of one glyph from a few in view, drawn
as rows of cells. It is a radio group, as on the web.

```tsx
<GlyphPicker aria-label="Glyph" defaultValue="book">
  <GlyphPicker.Item label="Book" value="book">
    <BookIcon />
  </GlyphPicker.Item>
  <GlyphPicker.Item label="Flag" value="flag">
    <FlagIcon />
  </GlyphPicker.Item>
</GlyphPicker>
```

- **The group** takes `value`, `defaultValue` and `onChange`, `isDisabled`,
  `isReadOnly`, and `aria-label` or `aria-labelledby`, one of which its type
  requires. React Native links `aria-labelledby` on Android and the web alone,
  so iOS needs `aria-label`. Its `style`, `ref` and `testID` land on the group.
  A read-only group reads as one that can be chosen, since React Native has no
  read-only state to say, so give it an `accessibilityHint` that says the choice
  is fixed.
- **Each item** takes a `value`, a `label` in the product's words ("Book", never
  the glyph's file name) and the glyph as its children, and `isDisabled`. Its
  `style`, `ref` and `testID` land on the view around the cell, the box a layout
  positions; the rest land on the cell, its focus, hover and press handlers
  called beside the cell's own. Its role, checked state and name are the radio's
  own.
- **The choice is a ring, not a colour**: the chosen cell carries a 2dp `ink`
  ring inside its edge, and its glyph and fill do not change. A focused cell
  takes Kanso's `focus-ring` outline 2dp outside, so a cell chosen and focused
  shows both. A cell is 48dp square with `kanso-md` corners, its glyph at 24dp
  in `ink`, read through `useIconStyle`, and a disabled cell fades its glyph.
- **A screen reader hears a radio group**, and each cell as a radio named by its
  `label`, checked or not. The glyph is hidden from it.
- **There are no arrow keys on a device**: with a hardware keyboard each cell is
  a stop of its own, and Space or Enter chooses it. On the web build the cell
  takes Space itself, since React Native Web presses a radio for Enter alone,
  and the page does not scroll. The web's Left, Right, Up, Down, Home and End
  are not offered.
- **A choice draws again only the cell left and the cell chosen**, so a long set
  costs no more to choose in than a short one.
- **The picker draws no description and no error message.** A form puts its own
  beside it and ties them to the group, through `accessibilityHint` or a
  labelled neighbour, as on the web.

### Highlight

`Highlight` is new, kanso-ui's text part for the term a person searched for,
marked wherever it falls in a result's text. It is a nested text run, so it goes
inside the text that holds the result: the library's `Text`, a `ListItem`'s
headline or supporting line, or React Native's own `Text`.

```tsx
<ListItem supporting={<Highlight query={query}>{note}</Highlight>}>
  <Highlight query={query}>{title}</Highlight>
</ListItem>
```

- **Matching follows the locale**, through `Intl.Collator` in the
  `I18nProvider`'s locale, so case and accents are ignored: "cafe" marks "Café".
  The query is split at white space, a term's own overlapping repeats are marked
  at the first, and terms that meet or overlap are drawn as one mark. A
  character a person reads as one, an emoji with a skin tone, a flag or a
  keycap, is never split by a mark. It needs nothing Hermes lacks.
- **Each mark is the soft accent fill** (`accent-soft`) with its text in
  `on-accent-soft`, underlined, at the weight of the text around it. The
  underline is the platform's own, since React Native sets no thickness or
  offset for it.
- **iOS and Android draw the mark square**, since a nested run takes no corner
  radius or padding there. The web build takes the 4dp `kanso-xs` corners.
- **Nothing is read around the mark**: a screen reader reads the text once, as
  it would without the part.

### BarChart

`BarChart` is new, kanso-ui's small series drawn as bars, up to a couple of
weeks, with an optional goal. It takes kanso-ui's props.

```tsx
<BarChart
  formatValue={(minutes) => `${minutes} min`}
  goal={{ label: '100 min goal', metLabel: 'Goal met', value: 100 }}
  items={[
    { label: 'Mo', value: 100 },
    { label: 'Tu', value: 72 },
    { isCurrent: true, label: 'Today', value: 40 },
  ]}
  label="Minutes read, last 7 days"
/>
```

- **What it draws:** one column per item, each bar up to 28dp wide in `ink`, the
  current one in `accent` with its label bold in `ink`. A zero draws a 2dp stub.
  A goal draws a dashed rule in `outline` at its value, a check in `ink` over
  every bar that met it, and a legend naming both.
- **Columns turn into rows when their words do not fit.** The chart measures its
  widest label and value against a column's width, so at the largest text sizes
  in a phone's width, or with long labels, it draws one row per item: label,
  bar, value. Nothing is truncated and nothing scrolls.
- **A screen reader reads each item as one element**, "Mo, 100 min, Goal met",
  under the chart's `label` and the goal's words. The current item reports
  itself selected on iOS and Android, which VoiceOver and TalkBack say as
  "selected", so name it "Today" in its label. On the web the items are a list
  and the current one carries `aria-current`.
- **Where it differs from the web:** kanso-ui reads the series as a visually
  hidden table. React Native has no table element, so each item is the element a
  screen reader reads instead. The goal rule is a row of dashes rather than a
  dashed border, which Android draws only on a view bordered on every side.

### ProgressRing

`ProgressRing` is new, kanso-ui's large ring with its value written inside: a
clock counting down, or an amount toward a goal. It takes kanso-ui's props.

```tsx
<ProgressRing
  caption="Ends 3:00 pm"
  kind="timer"
  label="Practice session"
  maxValue={50}
  statusLabel="Running"
  value={22}
  valueLabel="28:00"
  valueText="28 minutes left"
/>
```

- **What it draws:** a 280dp ring with a 14dp stroke, or 340dp with 16dp at
  `size="lg"`, its track in `container` and its arc from twelve o'clock in
  `accent` while `active`, in `ink` while `paused` and as a whole ring in `ink`
  when `done`. Inside, the eyebrow opens on the accent pill, a pause glyph or a
  check, the number is in `t-figure-hero` or `t-figure-hero-large` with tabular
  figures, and one line sits under it.
- **It grows with the text**, with the theme's number size and the device's font
  scale, up to its container's width. A longer number, "1:28:00", is set smaller
  to fit inside the stroke. Nothing is truncated.
- **A screen reader reads it as one element.** A `timer` takes the timer role
  and is no live region, so it is not read at every tick; an `amount` is a
  progress bar with its value. A change of `status` after the first render is
  said once, in the label and `statusLabel`'s words, and nothing else is. That
  leaves the product three duties: pass a `statusLabel` that says the state,
  since the glyph beside it is hidden; do not announce the same change itself as
  well, or it is heard twice; and announce anything else it wants said in its
  own live region or announcement.
- **The arc moves** to a new value over the short motion duration, and holds
  still under reduced motion. Right to left, nothing is mirrored.
- **Where it differs from the web:** the arc's colour changes at once with the
  state, where kanso-ui eases it. `t-figure-hero` and `t-figure-hero-large`,
  from kanso-ui-core 0.10.0, are type roles here as everywhere else, so
  `useTypeRole('tFigureHero')` reads them.

### KeyValueList

`KeyValueList` is new, kanso-ui's label and value pairs for the details of one
thing: a token's access and expiry, a build's version and licence. It takes
kanso-ui's props.

```tsx
<KeyValueList
  aria-label="Build details"
  items={[
    { label: 'Access', value: 'Read and change' },
    {
      label: 'Expires',
      tag: <Tag tone="caution">Expires in 9 days</Tag>,
      value: '2026-12-14',
    },
    { isFigure: true, label: 'Version', value: '2.8.1' },
    {
      copyValue: 'b7e1c04f9a2d',
      isFigure: true,
      label: 'Commit',
      value: 'b7e1c04f9a2d',
    },
  ]}
/>
```

- **What it draws:** each label in `ink-muted` beside its value in `ink`, at
  `t-label`'s 13/18 at the regular weight, a figure in `t-figure-small` with
  tabular figures, a Tag 8dp after its value, and a Copy button at the end of a
  pair with `copyValue`. The label column is the widest label, at least 96dp and
  at most 40% of the list; a longer label wraps.
- **Beside on a wide list, above on a narrow one.** Below 286dp, or below 22
  times the list's own text, each label stands above its value. The text is the
  type role's size times the device's font scale, so the largest text sizes
  stack it at a wider width. Nothing is truncated.
- **A screen reader reads each pair as one element**, label then value, the
  Tag's words included, then the pair's Copy button, named "Copy Commit" and
  "Copied Commit" while it confirms. The value stays out of its name. A name for
  the list makes it a group.
- **The Copy button is CopyField's**, from the same module, so the two say and
  do the same, and it needs expo-clipboard as CopyField does: without it a pair
  draws no button.
- **Where it differs from the web:** React Native has no description list, no
  grid and no container query. Each pair is one `accessible` view rather than a
  `dt` and `dd`, the label column lines up by measure, and the list decides
  where its labels go from its own width rather than a container query. A pair
  with a Copy button is 48dp tall, the button's touch target, which sits in the
  layout because Android delivers no touch outside a view's parent; web's is the
  button's 32px.

### ReorderableList

`ReorderableList` is new, kanso-ui's rows a reader puts in order: a playlist, a
dashboard's widgets, a set of tabs. It takes kanso-ui's props, and one more,
`scrollRef`.

```tsx
const [rows, setRows] = useState([
  { id: 'first', label: 'First item' },
  { id: 'second', label: 'Second item' },
  { id: 'third', label: 'Third item' },
])

<ReorderableList
  aria-label="Order"
  items={rows}
  onMove={({ keys }) => {
    setRows((current) => keys.flatMap((key) => current.filter((row) => row.id === key)))
  }}
/>
```

- **What it draws:** each row at least 64dp tall, a divider above all but the
  first, holding a drag handle, the row's glyph at 24dp, its name in
  `t-body-strong` over its place, "3 of 5", in `t-label` and `ink-muted`, and
  move up and move down buttons, the first row's up and the last row's down
  disabled. A dragged row lies on `surface` inside a 2dp `accent` outline,
  reaching 8dp past the list either side, and a status line under the list says
  where it is.
- **It is controlled.** The list calls `onMove` once for each move, with `from`,
  `to`, the row's `id` and every id in the new order as `keys`, and draws the
  order it is handed next. A drag that ends where it began, or that the platform
  cancels, calls nothing.
- **A screen reader reads each row as one element**, its name and its place,
  with a "Move First item up" and a "Move First item down" action, leaving out
  the one an end disables, so VoiceOver's actions rotor and TalkBack's actions
  menu move a row without finding the buttons. After a move the list says "First
  item: now 3 of 5." once, and focus stays on the button that moved the row, or
  goes to the row's other arrow where an end has disabled that one.
- **In a ScrollView, pass its ref as `scrollRef`.** A drag then turns the scroll
  view's scrolling off until the finger lifts, so Android cannot take the pan
  for a scroll, and scrolls it while the finger is near its top or bottom edge.
  Without it a drag never scrolls.
- **Under reduced motion** the rows jump to their places rather than sliding.
- **Where it differs from the web:** a drag is a finger's alone, through React
  Native's PanResponder, so the list takes no gesture library. iOS and Android
  have no Space key to pick a row up with, so the handle is hidden from
  assistive technology, and the up and down buttons and the row's actions are
  the single-pointer alternative. `instructions`, and the `handle` and
  `useArrows` words, describe the web's keyboard handle; the list takes them so
  both libraries accept the same props, and reads nothing from them on iOS and
  Android. iOS has no live region, so during a drag the list announces each new
  place there, once per place.

### Upgrading to Tag's dashed variant

Tag takes `variant="dashed"`, kanso-ui's tag for what is not settled yet:
something not sent, someone not joined. It reads by its outline and its glyph,
not by colour.

```tsx
<Tag icon={<CloudUploadIcon />} variant="dashed">
  Not sent yet
</Tag>
```

- **What it draws:** no fill, a 1dp dashed border in `outline` and `ink` words,
  at the filled tag's 26dp height, width and type. The border comes out of the
  padding, 9dp beside it and 4dp above and below, so a dashed tag is as wide as
  a filled one with the same words. Under forced colours on the web the border
  stays dashed, in `ink`, which the mode recolours.
- **The icon says how it is unsettled**, a cloud for not sent or a clock for not
  joined, in `ink` at 16dp, hidden from a screen reader as any tag's is. Place
  it beside the `caution` tone with a glyph, for what needs a look.
- **`variant` is no longer deprecated as a whole.** Only `"outlined"` still
  warns, and still draws the filled tag.

**Breaking changes.** `TagVariant` is now `'dashed' | 'filled' | 'outlined'`,
and `TagProps` is a union: a dashed tag takes the `neutral` tone alone, so
`<Tag tone="caution" variant="dashed">` is a type error. Calls that pass a
literal `variant`, or none, compile as before. Three shapes no longer do:

- **A variable typed `TagVariant`, forwarded beside a tone**, as in
  `<Tag tone={tone} variant={variant}>`. Type the variable as
  `Exclude<TagVariant, 'dashed'>`.
- **`TagProps` spread, then `tone` overridden**, as in
  `<Tag {...props} tone="caution">`. Narrow the props first, with
  `props.variant !== 'dashed'`, or drop the `tone` and let the spread decide it.
- **`Omit` or `Pick` of `TagProps`, spread into `Tag`**, as in
  `type WrapperProps = Omit<TagProps, 'style'>` and then `<Tag {...props} />`.
  Neither distributes over a union, so the result has no dashed case left to
  narrow on. Omit through a distributive type instead,
  `type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never`,
  or build the wrapper's props from `TagProps` itself.

A tone that reaches a dashed tag anyway, from plain JavaScript or a cast, is
drawn as `neutral`, in `ink`.

### TextField's password toggle and one-time code

TextField takes two presets from kanso-ui, for sign-in, sign-up, reset and
confirmation screens:

```tsx
<TextField autoComplete="current-password" label="Password" passwordToggle />
<TextField label="Code" oneTimeCode={6} />
```

- **`passwordToggle`** makes the field a password field, with an `xs` standard
  IconButton toggle in the trailing slot: the eye struck through while the
  password is hidden, open while it shows. It keeps one name, "Show password" in
  the `I18nProvider`'s locale or `showPasswordLabel`, and reports its state:
  selected on iOS, on or off as a toggle button on Android, `aria-pressed` under
  React Native Web. A press leaves focus, the caret and the selection in the
  input. On a password field spellcheck, autocorrect and capitals are off. On
  iOS, once the password is hidden again, the next keystroke replaces what the
  field holds, as iOS does for any password field. `autoComplete` passes
  through, so `current-password` and `new-password` reach the platform's
  password autofill, which iOS reads as its `password` and `newPassword` content
  types. It is disabled with the field.
- **`oneTimeCode`** is the code's length. The input takes the platform's
  autofill for a code sent by text message, `textContentType="oneTimeCode"` on
  iOS, `autoComplete="sms-otp"` on Android and `one-time-code` on the web, the
  number pad, and the digits in the mono face with tabular figures, left to
  right in any layout: at the box's left on iOS and the web, and at the box's
  right, its start, under right to left on Android, which aligns them by the
  layout. A code typed or pasted with a space or a hyphen goes in as its digits,
  no more than the length. Once the field has been left, a value that is not the
  code's length in digits shows "Enter the 6-digit code", after any `validate`
  of the call site's own; emptying the field starts that over. Anything the call
  site writes itself wins.
- **What they refuse, as on web, with a development warning:** a `trailingIcon`
  beside `passwordToggle` is not drawn, `secureTextEntry={false}` beside it is
  not used, and `oneTimeCode` is ignored on a password field.
- **Where it differs from the web:** a password field is React Native's
  `secureTextEntry` rather than `type="password"`. The code's length is held by
  the field rather than by `maxLength`, which iOS and Android apply before the
  field could take a pasted separator out. On iOS the caret goes back to where
  it was after the password turns over, which the platform would otherwise put
  at the end; Android keeps it itself. In a `ScrollView`, pass
  `keyboardShouldPersistTaps="handled"`, or a tap on the toggle first closes the
  keyboard, as it does for any button there.

### Button's unavailable state

Button and IconButton take `unavailableReason`, kanso-ui's state for an action
that can't be taken for now, with the reason in words. A disabled button greys
out and says nothing.

```tsx
<Button icon={<CloudOffIcon />} unavailableReason="Needs a connection">
  Search
</Button>
<IconButton aria-label="Search" unavailableReason="Needs a connection">
  <SearchGlyph />
</IconButton>
<Button href="/search" unavailableReason={offline ? 'Needs a connection' : undefined}>
  Search
</Button>
```

- **What it draws, on every variant:** no fill, no shadow and no state layer, a
  1dp dashed edge in `outline`, and the label and icon in `ink-muted`, so the
  state doesn't rest on colour. The edge comes out of the padding, so the button
  keeps its height. Under forced colours on the web the dashes stay, and the
  edge, label and icon take `GrayText`.
- **Button** draws the reason after its label, joined by the locale's mark, " ·
  " in English and "・" in Japanese: "Search · Needs a connection". The reason
  is a text of its own, so a long one wraps onto a line of its own, never cut
  off.
- **IconButton** has no room for words, so it shows its name and the reason in a
  tooltip of its own while a pointer rests on it or a press is held on it. It
  needs no `Tooltip` around it.
- **What a screen reader reads:** the name, then the reason as the button's
  description: its accessibility hint on iOS and Android, after any hint of the
  call site's, and `aria-describedby` under React Native Web, after any id the
  call site names. It reports itself disabled, dimmed on VoiceOver and disabled
  on TalkBack. A VoiceOver user with Speak Hints turned off doesn't hear the
  reason, since it is read as the hint.
- **It takes no press.** None of `onPress`, `onLongPress`, `onPressIn` and
  `onPressOut` is called, a standard ButtonGroup neither widens it nor narrows
  its neighbours, a submit button submits nothing, a link goes nowhere, and a
  Popover or Menu it triggers doesn't open. IconButton's own tooltip still opens
  on a held press.
- **Where it is reached:** on iOS and Android a disabled button is already
  reached by VoiceOver and TalkBack, so there an unavailable one is the disabled
  state with its reason. Android turns the view's enabled state off either way,
  so a hardware keyboard passes over both. Under React Native Web it keeps its
  place in the tab order, where a disabled button leaves it.
- **What the types refuse:** a reason beside `isDisabled`, `isPending` or a
  toggle's props. It takes `string | undefined`, so a call site can pass one
  only while it holds. In a selecting ButtonGroup a button with a reason is
  disabled instead, and still draws and is described by its reason.

### AppBar that follows the scroll

`useAppBarCollapse` ties a `md` or `lg` AppBar to its screen's scroll. The page
head leaves with the content, dp for dp, and comes back when the content is at
its top again. The headline travels with it, shrinking and moving aside on its
way, and becomes the title of the top bar. Let go halfway, the bar settles at
the nearer end. All of it runs on the UI thread.

```tsx
const { bar, contentInset, scrollView } = useAppBarCollapse()

<View style={{ flex: 1 }}>
  <AppBar {...bar} headline="Headline" size="lg" />
  <Animated.ScrollView
    {...scrollView}
    contentContainerStyle={{
      paddingBottom: contentInset.bottom,
      paddingTop: contentInset.top,
    }}
    refreshControl={
      <RefreshControl
        onRefresh={refresh}
        progressViewOffset={contentInset.top}
        refreshing={refreshing}
      />
    }
    style={{ flex: 1 }}
  >
    …
  </Animated.ScrollView>
</View>
```

- **The bar is drawn over the top of the scroll view**, so the content has to
  start `contentInset.top` lower, on top of any padding of its own. A screen
  that leaves it out hides its first content, and a development build warns. The
  inset grows with a headline that wraps and with the device's text size.
- **`contentInset.bottom` is 0 on most screens.** One that overflows by less
  than the page head takes it as extra room at its end, so the bar can collapse
  whole. Content that fits under the expanded bar does not scroll. A page that
  can still scroll only part of the head, as one that fits may while the
  keyboard is open, settles open. One that gets shorter while it is scrolled,
  and is left with less than the head to scroll, is given the same room, and
  settles at the end nearer to where that left it: open from the first half of
  the head, and collapsed from the second. On the web it settles open.
- **The view that scrolls is one of Reanimated's**, or is drawn with one, such
  as `KeyboardAwareScrollView`. Spread `scrollView` before the screen's own
  props, and call its handlers from any of the same name the screen has, such as
  `onLayout` or `onTouchStart`. An `onScroll` of the screen's own is composed
  with `useComposedEventHandler([scrollView.onScroll, own])`, and
  `scrollView.ref` has the view's own `scrollTo`, which counts from the top of
  the content with the inset in it.
- **A `FlatList`** is Reanimated's `Animated.FlatList` with the same two
  paddings in its `contentContainerStyle`, and its ref is named by
  `useAppBarCollapse<FlatList<Item>>()`. Its `getItemLayout`, if it has one,
  adds `contentInset.top` to every offset. **A `SectionList`** is
  `Animated.createAnimatedComponent(SectionList)`, in the same way.
- **A sticky header** needs nothing more: it stops at the scroll view's top
  edge, which is the collapsed bar's foot.
- **A screen that opens scrolled** passes the offset it hands to `contentOffset`
  as `initialOffset`, and opens on the collapsed bar. React Native Web reads no
  `contentOffset`, so on the web the screen scrolls there itself.
- **The headline is one title on its way.** Its first line stops on the title's
  baseline, where the title takes its place. Later lines, and words that go past
  the room between the slots, are gone by then, and the page's own subtitle
  hands over to the top bar's as it goes under it.
- **The headline fades into the top bar instead** wherever it cannot travel: on
  the web, under reduced motion, with a `collapsedHeadline`, with the deprecated
  `align="center"`, where it is wider than the bar even at the title's size, on
  a bar one sees through that has words to hide, such as those past the room or
  under a `collapsesLabel` button's label, where a headline's later lines would
  have no time to go, and until the platform has said where both ends are drawn.
  So do words of the other direction than the bar's, such as English in a bar
  that runs right to left, where they take several lines or are cut in the top
  bar.
- **A link in `headline` takes no press while it is under the top bar**, on its
  way to the title's place, which is about half of the way for one line at `md`.
  It takes one again as the title. The bar does not rest there by itself.
- **`headline` is rendered three times on iOS and Android**, in the page head,
  in the top bar and once out of sight and of a screen reader's reach, to be
  measured, so an element there has its effects and refs three times. With a
  `collapsedHeadline` the third is left out.
- **Under reduced motion** the bar still follows the scroll, and rests where it
  is let go.
- **Collapsed, the headline is one line**, cut with an ellipsis. A screen reader
  reads the whole of it, and finds one heading throughout.
- **`collapsedHeadline` says something shorter there**, such as the figure alone
  out of a headline that holds one: `headline="You have 12 items left"` with
  `collapsedHeadline="12 items"`. A screen reader still reads the full
  `headline`, a component's words included, so leave out of it only what can
  wait for the top of the screen. On the web a link in `headline` still takes
  the keyboard's focus, and the bar shows the whole headline while it does.
- **`collapsedHeadline` is never cut**, since a figure without its last digits
  reads as another figure. Where the room between the slots is too narrow it is
  set smaller, and the subtitle with it, down to `label-small`, the library's
  smallest type, which grows with the device's text size as the line does. Where
  it does not fit even then the bar shows `headline`, cut at its end as any
  title is. Give `collapsedHeadlineFallback` where that cut could fall inside a
  figure too, such as the words before it: `"You have…"`. It is rendered twice,
  once out of sight to be measured, so an element there has its effects twice.
- **The collapsed headline and subtitle grow up to 1.4 times** with the device's
  text size, so a figure such as `$1,245.32` or `US$ 1,245.32` stays whole
  beside Back and two actions in a 360dp window. The page head, at the top of
  the page, grows them all the way, so nothing is lost at 200%. The limit is the
  library's own, from the width of the figures in that face; Flutter limits the
  title too, to 1.34 times in its
  [Material bar](https://github.com/flutter/flutter/blob/master/packages/flutter/lib/src/material/app_bar.dart)
  and 1.235 in its
  [iOS bar](https://github.com/flutter/flutter/blob/master/packages/flutter/lib/src/cupertino/nav_bar.dart).
- **A button in `trailing` can give up its label.** Give a Button with an `icon`
  `collapsesLabel`:
  `<Button collapsesLabel icon={<PlusGlyph />}>Add item</Button>`. It is its
  icon alone while the bar is collapsed, as Material Design's extended FAB
  becomes a FAB on scroll, and has its label again at the top. The label goes
  over `duration-medium1` as the headlines start to change over, or at once
  under reduced motion, and the top bar's title comes in only once it has gone:
  a headline that travels stands in its place until then. The headline's room is
  worked out for the button as its icon throughout. It is one button with one
  name, which a held press shows in a tooltip while the label is gone, so it
  needs no `Tooltip` around it. Where the row has no room for the label on one
  line even at the top, the button stays its icon. Outside a bar that collapses,
  without an `icon`, in a ButtonGroup and beside `unavailableReason` it changes
  nothing.
- **The kicker's controls go with it.** They are taken out once the kicker has
  gone under the top bar, so one that keeps state of its own starts again.

**Deprecated:** `useAppBarScroll`, whose bar changes at once, and on Android
only after the scroll has stopped. It still works, and a development build warns
once. `collapsed` and `scrolled` stay for a bar a screen sets itself.

### EmptyState's detail line

A done EmptyState, a list emptied, takes `detail`, kanso-ui's second line under
the sentence: what was just done, or where to go next.

```tsx
<EmptyState description="Nothing left here" detail="The last one was done just now." kind="done" />
<EmptyState
  description="Nothing left here"
  detail={<>Next: <Link href="/next">Label</Link></>}
  kind="done"
/>
```

- **What it draws:** the line in `ink-muted` at `t-body-small`, under the
  sentence and starting where it starts, beside the check, at the check's side
  right to left. The row grows from 56dp to the 72dp ListItem's two-line row
  takes, and further at a large text size: neither line is ever cut short.
- **What it holds:** it is a Text, so words and nested Text, a `Link` among
  them, as web's `<p>` takes phrasing content; a view inside it is not drawn as
  one. A Link there is read as a link by its name and takes its press as any
  Link does.
- **Leaving it out:** `''`, `null`, `false` and `undefined` draw nothing and
  keep the one-line row, so `detail={next && …}` works.
- **Only `done` takes it.** `detail` on `first`, `status` or the inline row is a
  type error.

### Popover's edge under forced colours

Under forced colours on the web, every popover now keeps a 1dp edge in place of
its fill, which the mode paints over, in `CanvasText`, as kanso-ui's popover and
this library's Tooltip and Dialog already do. Before, a popover had no edge in
that mode. iOS and Android have no such mode, and draw the popover as before.

### Popover's arrow

`Popover.Content` takes `arrow`, kanso-ui's point on the panel's edge, aimed at
the middle of its trigger. It is for a panel that opened on its own, beside a
control the reader did not press, which has to say which control it belongs to.
A panel the reader opened needs none, so it is off by default.

```tsx
<Popover isOpen={hintShown} onOpenChange={setHintShown}>
  <Button>Label</Button>
  <Popover.Content arrow side="bottom">
    <Popover.Title>Headline</Popover.Title>
  </Popover.Content>
</Popover>
```

- **What it draws:** a 14dp square with a 2dp corner, turned 45°, half of it out
  past the panel's edge facing the trigger, in the panel's fill, the one a
  `style` gives it included, and casting the panel's shadow. Nothing of it is
  drawn over the panel or what the panel holds, and it is hidden from a screen
  reader.
- **Where it goes:** on every side, on the trigger's middle, as the panel shifts
  along its side to fit the window and when it flips to the other side. It stays
  16dp past its half width from either end of the edge, clear of the corner.
  `align="start"` and `"end"` follow a right-to-left layout, and the arrow
  follows the panel.
- **The gap:** the point reaches 9dp past the panel, and the panel moves 9dp
  further out, so `sideOffset` is still the gap from the trigger to the point.
- **Under forced colours on the web** the arrow's outline runs out from the
  panel's 1dp edge, round the point and back. iOS and Android have no such mode.
- **The panel's content** keeps its corner: with an arrow the panel lets the
  point out past its edge, and the scrolling content takes over the corner's
  clip.

### Skeleton's delay

`Skeleton` takes `delay`, how long to wait after it mounts before it draws, in
milliseconds. A read that ends within it never shows a placeholder, so a fast
screen does not flash one and swap it straight out.

```tsx
<Skeleton delay={1000}>
  <Skeleton.Row leading={<Skeleton.Circle />} lines={2}>
    <Skeleton.Bar size="md" width="60%" />
    <Skeleton.Bar width="40%" />
  </Skeleton.Row>
</Skeleton>
```

- **Before the delay:** it renders nothing: no shapes, no progress bar, and so
  nothing for a screen reader to find or announce.
- **After it:** it draws as it does with no delay, one busy progress bar named
  "Loading" in the locale, with its shapes hidden from screen readers, and the
  fade starts then. Reduced motion holds the fade still, as ever; it leaves the
  wait alone, since waiting is not motion.
- **It counts from the mount.** A skeleton mounted again waits again, and one
  unmounted before its delay leaves no timer behind. A `delay` changed while it
  waits is counted from that same mount, so one that has already passed draws it
  at once; once drawn it stays drawn.
- **The default is `0`.** `0` or less draws in the first render, as before.
- **What the screen already knows stays outside it**, as real text, such as the
  title in the AppBar or a section heading, so it is there from the start.

### Upgrading to a product's own colour

From 0.20.0 the library carries no product's colours. `ThemeScope`'s `product`
prop and the `ThemeProduct` type are gone, with the product theme
`@kanso-labs/kanso-ui-core` 0.6.0 took out of its tokens. A product brings its
colour through `productTheme` instead, as kanso-ui does:

1. Keep the product's palette as data in the product's own code: a
   `ProductPalette`, each role in `productRoles` it sets at a `#rrggbb` or
   `rgba()` value in light and in dark.
2. Build its theme once, at module scope, with `defineProductTheme(palette)`,
   which throws a `ProductThemeError` listing each pair below its contrast
   target.
3. Replace `ThemeScope`'s `product` prop with `productTheme={productTheme}`.
   Those colours now live with the product that owns them, so its app builds the
   theme from its own palette.

The scope's scheme picks the theme's light or dark map, whether the scheme is
pinned on the scope, pinned around it, or the device's. Precedence, nearest
first:

- a `theme` override, on the product's scope or a scope inside it, then one on a
  scope around it, over
- the nearest scope's `productTheme`, which replaces any product around it in
  every colour that follows a product role, over
- the library's defaults in the scope's scheme.

This differs from kanso-ui, where a product's colours are declarations on the
scope's element, so an override declared around a product scope no longer
reaches inside it. Here an override in a `theme` around the product scope still
applies inside it. To keep one theme map working on both, pass the override as
the product scope's own `theme`.

The theme's derived colours, such as `primary` and `focus-ring`, are values of
their own rather than references to `accent`, so a `theme` that overrides
`--kui-color-accent` on a product scope moves the accent and leaves those as the
product set them. Override them too, or put the colour in the palette.

### Upgrading to kanso-ui-core 0.7.0

deps!: update @kanso-labs/kanso-ui-core to 0.7.0 (#952)

`defineProductTheme` throws a `ProductThemeError` for a palette whose
`spotlightTonal` leaves `onSpotlight` below 4.5:1 under the hover or pressed
state layer. Leave `spotlightTonal` out of the palette, in light and in dark, to
have it worked out: as much of `onSpotlight` mixed into `spotlight`, up to
Kanso's 16%, as keeps `onSpotlight` at 4.5:1 under the pressed layer. Or pick
one that holds 4.5:1 under the pressed layer.

### Upgrading to kanso-ui-core 0.8.0

`defineProductTheme` throws a `ProductThemeError` for a palette whose
`accentOnInk` falls below 4.5:1 on `ink` under the 12% pressed state layer, a
palette it accepted before. Pick an `accentOnInk` that holds 4.5:1 on `ink`
under the pressed layer, in light and in dark. The Neon and Terminal demo
schemes take deeper `accent-on-ink` values to hold it.

### Upgrading to kanso-ui-core 0.9.0

`ring` is a colour role of its own, `--kui-color-ring`, the colour a badge's
ring is drawn in where no container sets it. The library's defaults hold it at
`paper` in each scheme, so a theme that leaves `paper` alone sees no change. A
theme that sets `--kui-color-paper` by hand now sets `--kui-color-ring` to the
same value too, or its badges keep a ring in the default `paper`. A product
theme needs nothing: `paper` is not a product role, and `ring` is an optional
one, which `defineProductTheme` fills with `paper` when a palette leaves it out.
Code that maps every `ProductRole`, such as a `Record<ProductRole, …>`, gains a
`ring` entry. The seven demo schemes draw Kanso's translucent scrim rather than
an opaque one.

### Upgrading to AppBar's travelling headline

A `md` or `lg` AppBar with `collapse` from `useAppBarCollapse` moves its
headline into the top bar as the page scrolls, on iOS and Android, where it
faded one headline out and the other in. No prop, type or test ID changes, and
the bar at the top of the page and once it has collapsed is as it was.
[AppBar that follows the scroll](#appbar-that-follows-the-scroll) says when it
keeps the fade.

- **A test of the bar's opacities** may need a change if it hands the bar layout
  events. Without any, as in most Jest suites, the bar never learns where its
  headline is drawn and keeps the fade. Once it has, `app-bar-small` and
  `app-bar-large-words` stay at 1, and `app-bar-small-title` and
  `app-bar-headline` say which of the two is drawn.
- **A test that finds the headline by its words** with hidden elements included
  finds one more, `app-bar-copy`. Every view the bar draws for this has a
  `testID` that starts with `app-bar-`.
- **A page that gets shorter while it is scrolled** settles, where the bar could
  be left halfway.

## Peer dependencies

Beside `react` and `react-native`, the package needs `react-native-reanimated`,
which animates the ripple its controls draw when pressed and the corner a button
morphs between, the `react-native-worklets` Reanimated runs on,
`react-native-svg`, which draws the icons its controls show,
`react-native-safe-area-context`, whose insets keep what the library draws above
the screen clear of a notch, the status bar and the home indicator, and
`react-native-gesture-handler`, which carries a switch's handle across its track
when it is dragged. In an Expo app,

```bash
npx expo install react-native-gesture-handler react-native-reanimated react-native-safe-area-context react-native-svg react-native-worklets
```

installs the versions the SDK ships with, and Expo's Babel preset compiles the
package's animations. Outside Expo, Reanimated's install guide adds
`react-native-worklets/plugin` to the app's Babel configuration, which does the
same.

The insets come from safe-area-context's `SafeAreaProvider`, which Expo Router
puts around an app already; elsewhere, wrap the app in one. Without it, the
library keeps to the window's edge. `AppBar` and the panes of a `ListDetail` are
the exception: each measures its own insets through safe-area-context's
`SafeAreaView`, so it clears only the edges it actually meets, and on a device
it needs no provider. Under React Native Web that view reads the provider too.

Gesture Handler 2 and 3 both satisfy the peer. A `Switch` and a `Slider` each
draw Gesture Handler's root view around their own track, so an app need not wrap
itself in `GestureHandlerRootView` for them, and one that already does loses
nothing.

### The keyboard

A `Sheet`, a `Dialog` and a `SearchView` keep what they hold above the software
keyboard. React Native draws edge to edge on Android, so the keyboard covers the
window rather than shrinking it, and each of them is a `Modal`, a window of its
own, whose keyboard Android reports to nothing React Native listens to. Install
[react-native-keyboard-controller](https://kirillzyusko.github.io/react-native-keyboard-controller/),
an optional peer, and mount its provider at the root of the app, for those
reports to reach the library:

```bash
npx expo install react-native-keyboard-controller
```

```tsx
import { KeyboardProvider } from 'react-native-keyboard-controller'

;<KeyboardProvider navigationBarTranslucent statusBarTranslucent>
  <App />
</KeyboardProvider>
```

Without it, iOS keeps the overlays above the keyboard all the same, and Android
does so only for a field in the app's own window. A screen of the app's own is
the app's to keep clear, with the controller's `KeyboardAwareScrollView` or
`KeyboardAvoidingView`.

## Routing

A component with an `href` presses through the app's router once the app is
wrapped in `RouterProvider`, which takes the router's `navigate`. Without one,
and for any URL with a scheme of its own such as `https:` or `mailto:`, the
`href` is opened with React Native's `Linking.openURL`.

With Expo Router, the provider goes in the root layout:

```tsx
// app/_layout.tsx
import { RouterProvider } from '@kanso-labs/react-native-kanso-ui'
import { type Href, Stack, useRouter } from 'expo-router'

export default function RootLayout() {
  const router = useRouter()
  return (
    <RouterProvider navigate={(href) => router.push(href as Href)}>
      <Stack />
    </RouterProvider>
  )
}
```

The `as Href` is there for typed routes, which type `push` with the app's own
paths rather than any string.

With React Navigation, `useLinkTo` turns a path into a navigation through the
container's `linking` configuration, so the provider goes inside the container:

```tsx
import type { ReactNode } from 'react'

import { RouterProvider } from '@kanso-labs/react-native-kanso-ui'
import { NavigationContainer, useLinkTo } from '@react-navigation/native'

function Routed({ children }: { children: ReactNode }) {
  const linkTo = useLinkTo()
  return <RouterProvider navigate={linkTo}>{children}</RouterProvider>
}

export default function App() {
  return (
    <NavigationContainer linking={linking}>
      <Routed>
        <RootStack />
      </Routed>
    </NavigationContainer>
  )
}
```

## Localisation

Wrap the app in `I18nProvider`, as kanso-ui is wrapped in React Aria's, and the
components write in its locale: the library's own words, such as a pending
ring's name, a bottom sheet's handle, a list's or a menu's loading and empty
rows and a calendar's chevrons, and its numbers and dates, such as a
`Currency`'s amount, a field's count, a `Meter`'s value and a `Calendar`'s
month. A component given a `locale` of its own writes in that one instead.

Outside any provider, and for a locale the runtime cannot parse, the components
write in the device's. So an app that follows the device needs no provider, and
one with a language setting of its own passes the setting, falling back to the
device's first language from Expo Localization:

```tsx
// app/_layout.tsx
import { I18nProvider } from '@kanso-labs/react-native-kanso-ui'
import { useLocales } from 'expo-localization'
import { Stack } from 'expo-router'

export default function RootLayout() {
  const [device] = useLocales()
  const language = useLanguageSetting() // the app's own, or undefined

  return (
    <I18nProvider locale={language ?? device?.languageTag}>
      <Stack />
    </I18nProvider>
  )
}
```

`useLocale()` returns `{ direction, locale }`, as React Aria's does on web, for
an app's own formatting to match. The direction is `I18nManager`'s, which is
what React Native lays out by: the provider sets none, and an app turns its
layout over with `I18nManager.forceRTL` and a reload.

## Development

Install with the Node version in `.tool-versions`:

```bash
mise exec node@"$(awk '/^nodejs/{print $2}' .tool-versions)" -- npm install
```

| Task      | Command                  |
| --------- | ------------------------ |
| Test      | `npm test`               |
| Stories   | `npm run test:storybook` |
| Storybook | `npm run storybook`      |
| Lint      | `npm run lint`           |
| Build     | `npm run build`          |
| Verify    | `npm run package:check`  |

`npm run storybook` serves the components through React Native Web. Its Theme
control offers kanso-ui's seven demo schemes beside light and dark, and the
`Theming` section renders every component under each of them. To see the
components drawn by iOS or Android, run the on-device Storybook in `example/`,
an Expo app that reads the same stories. With the root installed:

```bash
cd example
npm install
npm start
```

Then open it in Expo Go from the QR code Expo prints. The device's light or dark
appearance picks the scheme the stories render in, apart from the `Theming`
pages, which each render in their own.

## License

[MIT](LICENSE.md)

[build-shield]:
  https://img.shields.io/github/actions/workflow/status/kanso-labs/react-native-kanso-ui/build.yaml?branch=main&label=Build
[build-workflow]:
  https://github.com/kanso-labs/react-native-kanso-ui/actions/workflows/build.yaml
[codecov]: https://codecov.io/gh/kanso-labs/react-native-kanso-ui
[coverage-shield]:
  https://img.shields.io/codecov/c/github/kanso-labs/react-native-kanso-ui?label=Coverage
[license]: ./LICENSE.md
[license-shield]:
  https://img.shields.io/github/license/kanso-labs/react-native-kanso-ui
[npm]: https://www.npmjs.com/package/@kanso-labs/react-native-kanso-ui
[npm-downloads-shield]:
  https://img.shields.io/npm/dm/@kanso-labs/react-native-kanso-ui
[npm-version-shield]:
  https://img.shields.io/npm/v/@kanso-labs/react-native-kanso-ui
[test-shield]:
  https://img.shields.io/github/actions/workflow/status/kanso-labs/react-native-kanso-ui/test.yaml?branch=main&label=Test
[test-workflow]:
  https://github.com/kanso-labs/react-native-kanso-ui/actions/workflows/test.yaml
