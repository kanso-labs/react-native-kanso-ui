import type { StyleProp, TextStyle, ViewStyle } from 'react-native'
import type { Config, Node, Yoga } from 'yoga-layout/load'

import { Dimensions, StyleSheet } from 'react-native'
import {
  Align,
  Direction,
  Display,
  Edge,
  Errata,
  FlexDirection,
  Gutter,
  Justify,
  loadYoga,
  MeasureMode,
  PositionType,
  Wrap,
} from 'yoga-layout/load'

// A layout of a rendered tree in Yoga, the engine React Native lays its views
// out with on iOS and Android, for the cases Chromium cannot stand in for.
// Chromium runs CSS flexbox, which differs from Yoga where Yoga keeps a
// behaviour of its own. A percentage flex basis is resolved once and kept:
// Fabric marks a changed view dirty with `Node::setDirty`, which leaves the
// cached basis alone, so the basis outlives every commit, a change to the
// view's own props included. And under React Native's errata, a box holding a
// growing child is measured at its container's whole width rather than at
// its content's. A browser test passes over both, and the views they lay out
// run past their rows on a device.
//
// The tree is the one Testing Library renders, React Native's own host
// components, so a case lays out the component's real styles. Each host view
// becomes a Yoga node with its flattened style; a host text is a leaf that
// measures its words at a fixed advance per character, at its font size
// times the font scale the case sets, as a device scales it. The scale is read
// when `layoutOf` builds the tree, so a case that changes it builds the tree
// again rather than laying the same one out twice. That stands in for a font
// well enough for a case about boxes rather than words. The config
// is React Native's: `YGErrataAll`, as `YogaLayoutableShadowNode` lays out
// every tree, at a point scale of 1, so the lengths come out in whole dp. The
// tree is laid out left to right only, and a layout style key or value the
// harness does not model, such as a logical edge, `overflow: 'scroll'` or a
// `minWidth` of `'auto'`, throws rather than being dropped, so no case passes
// on half a style.
//
// A Yoga node keeps what it worked out between two layouts, as a device's
// does between two commits: a commit clones the views it changes and their
// ancestors, and each clone copies its node, cache and all. `restyle` changes
// one view's style between two layouts, which is how a device meets a stale
// value. It clears more than a commit does, though: yoga-layout's setters
// clear the cached basis on the restyled view and on its ancestors, where a
// device clears neither, and keeps whatever basis it worked out last. So
// `restyle` refuses a change to the view's own flex basis, through
// `flexBasis` or `flex`, and any restyle of a view that has a percentage flex
// basis or sits under one: in each case Jest would recompute a basis a device
// keeps. Under a basis in points or `auto` nothing differs, since a device
// works the first out to the same value again and the second on every
// layout.
//
// yoga-layout, the package, is Yoga built for JavaScript. Its release can be
// older than the copy React Native vendors, so it is the same engine, not
// necessarily the same commit: a case here pins what Yoga does, and a device
// is still the last word.

type Box = {
  readonly height: number
  readonly left: number
  readonly top: number
  readonly width: number
}

// A host view as Testing Library's renderer hands it, `screen.root` and the
// views under it.
type Host = {
  readonly children: readonly (Host | string)[]
  readonly props: {
    readonly allowFontScaling?: boolean
    readonly maxFontSizeMultiplier?: null | number
    readonly style?: StyleProp<TextStyle>
  }
  readonly type: string
}

type Laid = {
  /** A view's box, from the window's top start corner. */
  readonly boxOf: (view: Host) => Box
  /** Lays the tree out in a window of this size. */
  readonly layout: (width: number, height?: number) => void
  /** Frees the tree's nodes. */
  readonly release: () => void
  /**
   * Changes a view's style before the next `layout`. It throws on a change to
   * the view's own `flexBasis` or `flex`, and for a view with a percentage
   * flex basis or under one; see the comment at the top.
   */
  readonly restyle: (view: Host, style: ViewStyle) => void
}

type Length = `${number}%` | number
type Percent = `${number}%`

// The width of a character, and a line's height, as fractions of the font's
// size: a stand-in for a font; see the comment at the top.
const ADVANCE = 0.55
const LEADING = 1.2
const DEFAULT_FONT_SIZE = 14

let yoga: undefined | Yoga
let config: Config | undefined

/** Loads Yoga once: call it from `beforeAll`. */
async function loadLayout() {
  if (yoga === undefined) {
    yoga = await loadYoga()
    config = yoga.Config.create()
    config.setErrata(Errata.All)
    config.setPointScaleFactor(1)
  }
}

const ALIGN = new Map<unknown, Align>([
  ['auto', Align.Auto],
  ['baseline', Align.Baseline],
  ['center', Align.Center],
  ['flex-end', Align.FlexEnd],
  ['flex-start', Align.FlexStart],
  ['space-around', Align.SpaceAround],
  ['space-between', Align.SpaceBetween],
  ['space-evenly', Align.SpaceEvenly],
  ['stretch', Align.Stretch],
])

const DIRECTION = new Map<unknown, FlexDirection>([
  ['column', FlexDirection.Column],
  ['column-reverse', FlexDirection.ColumnReverse],
  ['row', FlexDirection.Row],
  ['row-reverse', FlexDirection.RowReverse],
])

const JUSTIFY = new Map<unknown, Justify>([
  ['center', Justify.Center],
  ['flex-end', Justify.FlexEnd],
  ['flex-start', Justify.FlexStart],
  ['space-around', Justify.SpaceAround],
  ['space-between', Justify.SpaceBetween],
  ['space-evenly', Justify.SpaceEvenly],
])

const WRAP = new Map<unknown, Wrap>([
  ['nowrap', Wrap.NoWrap],
  ['wrap', Wrap.Wrap],
  ['wrap-reverse', Wrap.WrapReverse],
])

// The style keys of each edge a margin, padding or border takes.
const MARGINS: readonly (readonly [keyof ViewStyle, Edge])[] = [
  ['margin', Edge.All],
  ['marginHorizontal', Edge.Horizontal],
  ['marginVertical', Edge.Vertical],
  ['marginTop', Edge.Top],
  ['marginBottom', Edge.Bottom],
  ['marginLeft', Edge.Left],
  ['marginRight', Edge.Right],
  ['marginStart', Edge.Start],
  ['marginEnd', Edge.End],
]

const PADDINGS: readonly (readonly [keyof ViewStyle, Edge])[] = [
  ['padding', Edge.All],
  ['paddingHorizontal', Edge.Horizontal],
  ['paddingVertical', Edge.Vertical],
  ['paddingTop', Edge.Top],
  ['paddingBottom', Edge.Bottom],
  ['paddingLeft', Edge.Left],
  ['paddingRight', Edge.Right],
  ['paddingStart', Edge.Start],
  ['paddingEnd', Edge.End],
]

const BORDERS: readonly (readonly [keyof ViewStyle, Edge])[] = [
  ['borderWidth', Edge.All],
  ['borderTopWidth', Edge.Top],
  ['borderBottomWidth', Edge.Bottom],
  ['borderLeftWidth', Edge.Left],
  ['borderRightWidth', Edge.Right],
  ['borderStartWidth', Edge.Start],
  ['borderEndWidth', Edge.End],
]

const INSETS: readonly (readonly [keyof ViewStyle, Edge])[] = [
  ['top', Edge.Top],
  ['bottom', Edge.Bottom],
  ['left', Edge.Left],
  ['right', Edge.Right],
  ['start', Edge.Start],
  ['end', Edge.End],
]

const GAPS: readonly (readonly [keyof ViewStyle, Gutter])[] = [
  ['gap', Gutter.All],
  ['rowGap', Gutter.Row],
  ['columnGap', Gutter.Column],
]

// The layout style keys React Native hands Yoga, as its `FlexStyle` type
// lists them, that the harness does not model. Every other key either is
// laid out below or only paints, such as a colour, a radius or a shadow.
const UNMODELLED = new Set([
  'inset',
  'insetBlock',
  'insetBlockEnd',
  'insetBlockStart',
  'insetInline',
  'insetInlineEnd',
  'insetInlineStart',
  'marginBlock',
  'marginBlockEnd',
  'marginBlockStart',
  'marginInline',
  'marginInlineEnd',
  'marginInlineStart',
  'paddingBlock',
  'paddingBlockEnd',
  'paddingBlockStart',
  'paddingInline',
  'paddingInlineEnd',
  'paddingInlineStart',
])

// Lays a flattened style onto a node, the layout properties React Native
// hands Yoga, each only where the style sets it.
function applyStyle(node: Node, style: TextStyle) {
  refuseUnmodelled(style)
  if (style.display !== undefined) {
    node.setDisplay(style.display === 'none' ? Display.None : Display.Flex)
  }
  if (style.position === 'absolute') {
    node.setPositionType(PositionType.Absolute)
  }
  set(style, 'flexDirection', enumOf(DIRECTION), (value) => {
    node.setFlexDirection(value)
  })
  set(style, 'flexWrap', enumOf(WRAP), (value) => {
    node.setFlexWrap(value)
  })
  set(style, 'justifyContent', enumOf(JUSTIFY), (value) => {
    node.setJustifyContent(value)
  })
  set(style, 'alignItems', enumOf(ALIGN), (value) => {
    node.setAlignItems(value)
  })
  set(style, 'alignSelf', enumOf(ALIGN), (value) => {
    node.setAlignSelf(value)
  })
  set(style, 'alignContent', enumOf(ALIGN), (value) => {
    node.setAlignContent(value)
  })
  set(style, 'flex', numberOf, (value) => {
    node.setFlex(value)
  })
  set(style, 'flexGrow', numberOf, (value) => {
    node.setFlexGrow(value)
  })
  set(style, 'flexShrink', numberOf, (value) => {
    node.setFlexShrink(value)
  })
  set(style, 'flexBasis', sizeOf, (value) => {
    node.setFlexBasis(value)
  })
  set(style, 'aspectRatio', numberOf, (value) => {
    node.setAspectRatio(value)
  })
  set(style, 'width', sizeOf, (value) => {
    node.setWidth(value)
  })
  set(style, 'height', sizeOf, (value) => {
    node.setHeight(value)
  })
  set(style, 'minWidth', lengthOf, (value) => {
    node.setMinWidth(value)
  })
  set(style, 'minHeight', lengthOf, (value) => {
    node.setMinHeight(value)
  })
  set(style, 'maxWidth', lengthOf, (value) => {
    node.setMaxWidth(value)
  })
  set(style, 'maxHeight', lengthOf, (value) => {
    node.setMaxHeight(value)
  })
  for (const [key, edge] of MARGINS) {
    set(style, key, sizeOf, (value) => {
      node.setMargin(edge, value)
    })
  }
  for (const [key, edge] of PADDINGS) {
    set(style, key, lengthOf, (value) => {
      node.setPadding(edge, value)
    })
  }
  for (const [key, edge] of BORDERS) {
    set(style, key, numberOf, (value) => {
      node.setBorder(edge, value)
    })
  }
  for (const [key, edge] of INSETS) {
    set(style, key, lengthOf, (value) => {
      node.setPosition(edge, value)
    })
  }
  for (const [key, gutter] of GAPS) {
    set(style, key, lengthOf, (value) => {
      node.setGap(gutter, value)
    })
  }
}

// Reads a style's value through one of the maps above.
function enumOf<T>(values: ReadonlyMap<unknown, T>) {
  return (value: unknown) => values.get(value)
}

function isPercent(value: unknown): value is Percent {
  return typeof value === 'string' && /^-?[\d.]+%$/u.test(value)
}

/**
 * Builds a Yoga tree from a rendered host tree, `screen.root`; see the
 * comment at the top. Call `loadLayout` first.
 */
function layoutOf(rendered: Host | null): Laid {
  if (yoga === undefined || config === undefined || rendered === null) {
    throw new Error('layoutOf needs loadLayout() first, and a rendered tree')
  }
  const engine = yoga
  const shared = config
  const nodes = new Map<Host, Node>()
  const parents = new Map<Host, Host>()
  // Each view's style as the last `restyle` left it.
  const styles = new Map<Host, TextStyle>()
  const current = (view: Host) => styles.get(view) ?? styleOf(view)

  const build = (view: Host): Node => {
    const node = engine.Node.create(shared)
    applyStyle(node, styleOf(view))
    nodes.set(view, node)
    if (view.type === 'Text') {
      node.setMeasureFunc(measureText(view))
      return node
    }
    for (const child of view.children) {
      if (typeof child !== 'string') {
        parents.set(child, view)
        node.insertChild(build(child), node.getChildCount())
      }
    }
    return node
  }

  const root = build(rendered)
  const find = (view: Host) => {
    const node = nodes.get(view)
    if (node === undefined) {
      throw new Error('the view is not in the laid-out tree')
    }
    return node
  }

  return {
    boxOf: (view) => {
      let node: Node | null = find(view)
      const { height, width } = node.getComputedLayout()
      let left = 0
      let top = 0
      while (node !== null) {
        const layout = node.getComputedLayout()
        left += layout.left
        top += layout.top
        node = node.getParent()
      }
      return { height, left, top, width }
    },
    layout: (width, height) => {
      root.calculateLayout(width, height, Direction.LTR)
    },
    release: () => {
      root.freeRecursive()
    },
    restyle: (view, style) => {
      const before = current(view)
      for (const key of ['flex', 'flexBasis'] as const) {
        if (key in style && style[key] !== before[key]) {
          throw new Error(
            `restyle would recompute through ${key} a basis a device keeps`,
          )
        }
      }
      for (
        let above: Host | undefined = view;
        above !== undefined;
        above = parents.get(above)
      ) {
        if (isPercent(current(above).flexBasis)) {
          throw new Error(
            'restyle would recompute a percentage flex basis a device keeps',
          )
        }
      }
      applyStyle(find(view), style)
      styles.set(view, { ...before, ...style })
    },
  }
}

// A length in points or a percentage. Anything else, such as `calc()`, which
// React Native does not lay out either, is left out.
function lengthOf(value: unknown): Length | undefined {
  return typeof value === 'number' || isPercent(value) ? value : undefined
}

// A host text, which measures its words on as few lines as its width allows;
// see the comment at the top.
function measureText(view: Host) {
  const style = styleOf(view)
  const size = (style.fontSize ?? DEFAULT_FONT_SIZE) * scaleOf(view)
  const line =
    style.lineHeight === undefined
      ? size * LEADING
      : style.lineHeight * scaleOf(view)
  const natural = Math.ceil(wordsOf(view).length * size * ADVANCE)

  return (width: number, widthMode: MeasureMode) => {
    const room =
      widthMode === MeasureMode.Undefined || Number.isNaN(width)
        ? natural
        : width
    const drawn =
      widthMode === MeasureMode.Exactly ? room : Math.min(natural, room)
    const lines = drawn > 0 ? Math.max(1, Math.ceil(natural / drawn)) : 1
    return { height: lines * line, width: drawn }
  }
}

function numberOf(value: unknown): number | undefined {
  return typeof value === 'number' ? value : undefined
}

// Throws on a layout style key the harness would otherwise drop; see the
// comment at the top. `zIndex` only orders drawing, `overflow` other than
// `scroll` lays out the same, and `boxSizing: 'border-box'` is Yoga's
// default.
function refuseUnmodelled(style: TextStyle) {
  const unmodelled = [
    ...Object.keys(style).filter((key) => UNMODELLED.has(key)),
    ...(style.boxSizing === 'content-box' ? ['boxSizing: content-box'] : []),
    ...(style.overflow === 'scroll' ? ['overflow: scroll'] : []),
    ...(style.direction === 'rtl' ? ['direction: rtl'] : []),
    ...(style.position === 'static' ? ['position: static'] : []),
    ...(style.display !== undefined &&
    style.display !== 'flex' &&
    style.display !== 'none'
      ? [`display: ${style.display}`]
      : []),
  ]
  if (unmodelled.length > 0) {
    throw new Error(`the harness does not lay out ${unmodelled.join(', ')}`)
  }
}

// The factor a device draws a host text's size at: the window's font scale,
// capped by `maxFontSizeMultiplier` where it is 1 or more, unless
// `allowFontScaling` is false.
function scaleOf(view: Host): number {
  const { allowFontScaling, maxFontSizeMultiplier } = view.props
  if (allowFontScaling === false) {
    return 1
  }
  const { fontScale } = Dimensions.get('window')
  return typeof maxFontSizeMultiplier === 'number' && maxFontSizeMultiplier >= 1
    ? Math.min(fontScale, maxFontSizeMultiplier)
    : fontScale
}

// Hands the value the style sets for `key`, as `read` reads it, to `apply`,
// and throws on a value `read` cannot read rather than dropping it.
function set<T>(
  style: TextStyle,
  key: keyof TextStyle,
  read: (value: unknown) => T | undefined,
  apply: (value: T) => void,
) {
  const value: unknown = style[key]
  if (value === undefined) {
    return
  }
  const laid = read(value)
  if (laid === undefined) {
    throw new Error(
      `the harness does not lay out ${key}: ${JSON.stringify(value)}`,
    )
  }
  apply(laid)
}

// A length that may also be `auto`.
function sizeOf(value: unknown): 'auto' | Length | undefined {
  return value === 'auto' ? value : lengthOf(value)
}

function styleOf(view: Host): TextStyle {
  return StyleSheet.flatten(view.props.style) ?? {}
}

// The words a host text draws, its nested texts' included.
function wordsOf(view: Host): string {
  return view.children
    .map((child) => (typeof child === 'string' ? child : wordsOf(child)))
    .join('')
}

export type { Box, Host, Laid }
export { layoutOf, loadLayout }
