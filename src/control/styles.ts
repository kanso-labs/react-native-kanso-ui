import { StyleSheet } from 'react-native'

import { withOpacity } from '../theme/color'
import { themedStyles } from '../theme/styles'

// The row a selection control draws, as web's src/control draws it for
// Checkbox, Radio and Switch alike: the control's 40dp state layer, the label
// beside it, and the description or error under the label rather than under
// the control.
//
// **The row is Kanso's** (its `k-check`, `k-radio` and `k-switch`): the label
// in `t-body`, 15 on 20, in `ink`, 12dp after the control, and disabled `ink`
// at Kanso's 38%. The control keeps Material Design's 40dp state layer round
// it, which Kanso's states guide takes over as its own: the layer is what a
// hover, a focus and a press paint, and the 20dp box or ring sits in its
// middle. That layer leaves 10dp either side of a 20dp box, so the row adds
// the other 2dp of Kanso's 12 between the layer and the label; the switch,
// whose track fills its layer's width, adds the whole 12, through `wide`.
//
// The line under the label stays Material Design's, body small in on surface
// variant or error, as web's does: it is the field chrome's message, which
// the fields share, and moves with them.
//
// The pages give two sizes, a 40dp state layer and a 48dp target. The layer
// is drawn; the target is the `hitSlop` the control takes, which reaches the
// 4dp past the layer each way without moving anything. Literals, as on web:
// they are one page's layer and one page's target rather than steps of the
// control scale, and a theme resizing its buttons should move neither.
const LAYER_SIZE = 40

const controlStylesOf = themedStyles(
  ({ colors, radii, spacing, stateLayerOpacity }) =>
    StyleSheet.create({
      // The 40dp state layer, which centres what the control draws in it.
      disc: {
        alignItems: 'center',
        borderRadius: radii.circle,
        flexShrink: 0,
        height: LAYER_SIZE,
        justifyContent: 'center',
        width: LAYER_SIZE,
      },
      // The label's padding, which centres its first line on the layer
      // whether the label is one line or wraps to several, is `useControlLine`'s,
      // from the line as it is drawn.
      //
      // `minWidth: 0` is for React Native Web, where a text in a row keeps
      // CSS's automatic minimum, the width of its longest word, so a label
      // with nowhere to break ran past the row rather than breaking inside
      // it. Yoga has no such minimum, so on a device it changes nothing.
      label: {
        color: colors.ink,
        flexShrink: 1,
        minWidth: 0,
      },
      labelDisabled: {
        color: withOpacity(colors.ink, stateLayerOpacity.kansoDisabledContent),
      },
      message: {
        color: colors.onSurfaceVariant,
      },
      messageError: {
        color: colors.error,
      },
      // Under the label rather than under the control, so it starts where
      // the label's text does, on whichever side the layout starts from.
      messages: {
        marginStart: LAYER_SIZE + spacing.kanso2xs,
        marginTop: spacing.xs,
      },
      // The control, then the label. The row is at least the layer's
      // height and grows with a label that wraps or a larger text size.
      //
      // The row is what takes focus, and the control in it draws the ring,
      // so a browser's own ring round the whole row would be a second
      // treatment for one focus. Solid as well as no width: a browser's ring
      // is the `auto` style, which ignores the width.
      row: {
        alignItems: 'flex-start',
        columnGap: spacing.kanso2xs,
        flexDirection: 'row',
        minHeight: LAYER_SIZE,
        outlineStyle: 'solid',
        outlineWidth: 0,
      },
      // A switch's row, beside a track that fills its layer's width: the
      // whole of Kanso's 12dp.
      wide: {
        columnGap: spacing.kansoMd,
      },
    }),
)

export { controlStylesOf, LAYER_SIZE }
