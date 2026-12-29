import { StyleSheet } from 'react-native'

import { withOpacity } from '../theme/color'
import { themedStyles } from '../theme/styles'

// The chrome's styles, apart from ./index.tsx so that file holds components
// alone. What follows the device's text size, the box's least height, is
// worked out where it renders, since a stylesheet is built once per theme and
// the text size can change under it.
//
// The anatomy is Kanso's TextField page, `k-field`, as web's src/field draws
// it: the label above the box in `t-label` and `ink-muted`, always visible;
// the box, a `radius-md` container on `kanso-surface` with a 1dp `outline`
// border, 48dp tall; the value in `t-body` and `ink`, the placeholder in
// `ink-muted`; and the line under it in `t-caption`, the hint in `ink-muted`
// or the error in `critical` after the `error` icon.
//
// Two of its metrics are not on the spacing scale, so each is worked out
// from the steps it sits between, as web's are: the 6dp between the label,
// the box and the line under it, and the 14dp of padding inside the box.

/** The box's border at rest, and with an error. */
const BORDER = 1
const BORDER_ERROR = 2

/**
 * How far the focus ring is drawn outside the box: Kanso's 1dp, and the
 * ring's own 2dp past that, which is the room a scrolling container keeps
 * for it.
 */
const RING_OFFSET = 1
const RING_WIDTH = 2

const fieldStylesOf = themedStyles(
  ({ colors, radii, sizing, spacing, stateLayerOpacity, typography }) => {
    // The 6dp between the label, the box and the line under it.
    const gap = spacing.kansoXs + spacing.kanso2xs
    // The 14dp from the box's border to the text.
    const padding = spacing.kansoMd + spacing.kanso2xs
    // Above and below the value's line, what is left of Kanso's 48dp once
    // the line and the border have theirs: 13dp around a 20dp line, and 12dp
    // inside an error's 2dp border, so the value never moves as the error
    // arrives or leaves. The line itself is the device's, set where the box
    // renders, so a larger text size grows the box rather than overrunning
    // it.
    const block = (sizing.kansoControlLg - typography.tBodyLineHeight) / 2

    return StyleSheet.create({
      // Text before or after the value on its line, in the value's type and
      // `ink-muted`.
      affix: {
        color: colors.inkMuted,
        flexShrink: 0,
      },
      // The control's line, holding the affixes beside it, 2dp apart.
      affixLine: {
        alignItems: 'baseline',
        flexDirection: 'row',
        flexGrow: 1,
        gap: spacing.kanso2xs,
      },
      // The box, `k-field__input`: one bordered box on `kanso-surface`. Its
      // border is the field's boundary, `outline` at 3:1 or more against the
      // box and the page in every scheme. The icons and the control's
      // column are a row inside it, 12dp apart, centred on the value's line.
      box: {
        alignItems: 'center',
        backgroundColor: colors.kansoSurface,
        borderColor: colors.outline,
        borderRadius: radii.kansoMd,
        borderWidth: BORDER,
        flexDirection: 'row',
        gap: spacing.kansoMd,
        paddingHorizontal: padding - BORDER,
        paddingVertical: block - BORDER,
      },
      // A text area's box: Kanso's 96dp at least, twice its field, with
      // 12dp above and below the text as Kanso's page pads a text area.
      boxArea: {
        alignItems: 'flex-start',
        minHeight: 2 * sizing.kansoControlLg,
        paddingVertical: spacing.kansoMd - BORDER,
      },
      boxAreaError: {
        paddingVertical: spacing.kansoMd - BORDER_ERROR,
      },
      // Disabled fades the border to `ink` at Kanso's 12%, as every family on
      // Kanso fades a control's container.
      boxDisabled: {
        borderColor: withOpacity(
          colors.ink,
          stateLayerOpacity.kansoDisabledContainer,
        ),
      },
      // The error's border: 2dp in `critical`, focused or not, with the
      // padding giving back what the border took, so nothing inside moves.
      boxError: {
        borderColor: colors.critical,
        borderWidth: BORDER_ERROR,
        paddingHorizontal: padding - BORDER_ERROR,
        paddingVertical: block - BORDER_ERROR,
      },
      // Focus: an `ink` border and a 2dp `focus-ring` ring 1dp outside the
      // box, on every focus, since typing goes there. An outline rather than
      // a border, so it moves nothing, and rather than a shadow, which a
      // high-contrast mode drops. An error's `critical` border wins over the
      // `ink` one, and the ring stays.
      boxFocused: {
        borderColor: colors.ink,
        outlineColor: colors.focusRing,
        outlineOffset: RING_OFFSET,
        outlineStyle: 'solid',
        outlineWidth: RING_WIDTH,
      },
      // The paddings beside an icon rather than text: 12dp from the box's
      // outer edge, less whichever border is drawn, so the icon stays put as
      // an error thickens the border.
      boxLeading: {
        paddingStart: spacing.kansoMd - BORDER,
      },
      boxLeadingError: {
        paddingStart: spacing.kansoMd - BORDER_ERROR,
      },
      // A box whose control takes as many lines as it needs, a token field's
      // or a date range's: Kanso's 48dp at least, holding its control at the
      // top, each line after the first adding its own height.
      boxLines: {
        alignItems: 'flex-start',
      },
      // Read-only, which Kanso's pages leave out, draws the box on
      // `surface-sunken`, the recess Kanso gives a field that takes no
      // typing, with the border left at 3:1 since the value can still be
      // focused and selected.
      boxReadOnly: {
        backgroundColor: colors.surfaceSunken,
      },
      boxTrailing: {
        paddingEnd: spacing.kansoMd - BORDER,
      },
      boxTrailingError: {
        paddingEnd: spacing.kansoMd - BORDER_ERROR,
      },
      // A box that is itself the control draws its focus with its border and
      // ring, so a browser's own ring would be a second treatment for one
      // focus: solid and no width, as the control's, until it is focused.
      boxTrigger: {
        outlineStyle: 'solid',
        outlineWidth: 0,
      },
      // The control's column, between the icons.
      column: {
        alignSelf: 'stretch',
        flexGrow: 1,
        flexShrink: 1,
        justifyContent: 'center',
        minWidth: 0,
      },
      columnLines: {
        justifyContent: 'flex-start',
      },
      // A multi-line control growing under React Native Web, over the copy
      // of its text that gives it its height.
      copied: {
        flexGrow: 1,
        flexShrink: 1,
        minWidth: 0,
      },
      // The copy: the control's type and wrapping, drawn in nothing.
      copy: {
        opacity: 0,
        pointerEvents: 'none',
      },
      // The count of characters, at the end of the message line in tabular
      // figures so it does not jitter as it counts.
      counter: {
        flexShrink: 0,
        fontVariant: ['tabular-nums'],
        marginStart: 'auto',
      },
      // The error's icon: Kanso's small 16dp icon, centred on the message's
      // first line, 4dp before its words.
      errorIcon: {
        flexShrink: 0,
        marginVertical:
          (typography.tCaptionLineHeight - sizing.kansoIconSm) / 2,
      },
      // The error's row: the icon, then the words, at the top of their first
      // line, 4dp apart.
      errorRow: {
        alignItems: 'flex-start',
        flexDirection: 'row',
        gap: spacing.kansoXs,
      },
      // The field, its label above its box and its line under it.
      field: {
        flexDirection: 'column',
      },
      // An icon slot, one line of the value tall and centring what it holds:
      // a 20dp icon fills it, and a button in it, a clear button or a
      // picker's trigger, reaches out into the box's padding evenly above
      // and below rather than making the box taller than its line makes it.
      icon: {
        alignItems: 'center',
        alignSelf: 'center',
        flexShrink: 0,
        justifyContent: 'center',
      },
      // Kanso's leading icon, `k-field__lead`: the text starts 44dp inside
      // the border, 13dp past the icon, the box's 12dp gap and the pixel the
      // icon's padding gave up.
      iconLeading: {
        marginEnd: BORDER,
      },
      // In a box of several lines, on the first.
      iconLines: {
        alignSelf: 'flex-start',
      },
      // Kanso's trailing icon, `k-field__trail`: the text ends as far before
      // it as it starts after a leading one.
      iconTrailing: {
        marginStart: BORDER,
      },
      // The control itself, `k-field__input`'s type and colour on a bare
      // control inside the box.
      input: {
        flexGrow: 1,
        flexShrink: 1,
        margin: 0,
        minWidth: 0,
        // The box draws the focus, so a ring around the control inside it
        // would be two treatments for one focus. Solid as well as no width:
        // a browser's own ring is the `auto` style, which ignores the width.
        outlineStyle: 'solid',
        outlineWidth: 0,
        padding: 0,
      },
      // A text area's text starts at the top of its lines, where Android
      // would centre it in them.
      inputMultiline: {
        textAlignVertical: 'top',
      },
      // The growing control, laid over the copy that sizes it.
      inputOverCopy: {
        bottom: 0,
        end: 0,
        overflow: 'hidden',
        position: 'absolute',
        start: 0,
        top: 0,
      },
      // A field's label above its box, `k-field__label`: `t-label`, 13dp at
      // weight 500, in `ink-muted`, 6dp over the box. It wraps rather than
      // being cut off, so a long or translated one stays whole.
      label: {
        color: colors.inkMuted,
        marginBottom: gap,
      },
      // One line of a multi-line control's type, drawn in nothing and out of
      // the layout, which sizes the control by the line the platform draws.
      measure: {
        opacity: 0,
        pointerEvents: 'none',
        position: 'absolute',
        start: 0,
        top: 0,
      },
      // The line under the box, `k-field__help`: the message at the start,
      // the counter at the end, 16dp between the two, 6dp under the box and
      // level with its edge, where the label above it starts too.
      messageLine: {
        alignItems: 'flex-start',
        flexDirection: 'row',
        gap: spacing.kansoLg,
        marginTop: gap,
      },
      // The line with nothing to show: out of the flow, so the field ends at
      // its box, and still there for the live region inside it, which has to
      // be in place before the error it announces arrives.
      messageLineCollapsed: {
        marginTop: 0,
        position: 'absolute',
      },
      // A date or a time's segments on the value's line, in a row, which
      // wraps onto a further line, and grows the box, once the box has no
      // more room, as it has none at a large OS text size: every segment on
      // the line is somewhere to type, so none of it can be cut off out of
      // sight. A range's two dates each keep their segments on one line of
      // their own, so a date moves to the next line whole.
      segments: {
        alignItems: 'center',
        flexDirection: 'row',
        flexWrap: 'wrap',
      },
      // One of a range's two dates, whose segments stay together.
      segmentsOfOne: {
        flexWrap: 'nowrap',
      },
      // A token field's pills and its control on the value's line, in a row
      // that wraps. A line is a pill's height at the least, so the control
      // after the pills sits on their line rather than above its middle.
      // 4dp between two on a line, where web has a space, and 8dp between
      // lines, which the pills' targets reach halfway into.
      wrap: {
        alignItems: 'center',
        columnGap: spacing.kansoXs,
        flexDirection: 'row',
        flexWrap: 'wrap',
        minHeight: sizing.controlXs,
        rowGap: spacing.kansoSm,
      },
    })
  },
)

export { BORDER, BORDER_ERROR, fieldStylesOf, RING_OFFSET, RING_WIDTH }
