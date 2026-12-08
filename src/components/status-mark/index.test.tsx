import type { ComponentRef } from 'react'
import type { StyleProp, TextStyle, ViewStyle } from 'react-native'
import type { TestInstance, TestNode } from 'test-renderer'

import { describe, expect, it, jest } from '@jest/globals'
import {
  checkPath,
  closePath,
  minusPath,
} from '@kanso-labs/kanso-ui-core/glyphs'
import {
  isHiddenFromAccessibility,
  render,
  screen,
} from '@testing-library/react-native'
import { createRef } from 'react'
import {
  I18nManager,
  Text as NativeText,
  PixelRatio,
  StyleSheet,
  View,
} from 'react-native'

import type { StatusMarkShape, StatusMarkSize, StatusMarkState } from '.'

import { StatusMark } from '.'
import { useIconStyle } from '../../glyphs/icon-style'
import { ThemeScope } from '../../theme-scope'
import { scopeFor } from '../../theme/scope'
import { LARGE_TEXT } from '../../theming/samples'
import { nativeWeight } from '../../typography/roles'

// An svg shape drawn as a plain element, so its paint and its ends read as
// written; react-native-svg's own hand the native side numbers.
jest.mock('react-native-svg', () => {
  const { Component, createElement } =
    jest.requireActual<typeof import('react')>('react')

  function plain(name: string) {
    return class extends Component {
      render() {
        return createElement(name, this.props)
      }

      setNativeProps() {}
    }
  }

  return {
    __esModule: true,
    ...jest.requireActual<object>('react-native-svg'),
    Line: plain('Line'),
    Path: plain('Path'),
    Rect: plain('Rect'),
  }
})

const { theme } = scopeFor('light', {})
const { colors, spacing, typography } = theme

const OFFSET = { marginTop: 4 }

const SIZES = ['lg', 'md', 'xl'] as const satisfies readonly StatusMarkSize[]

const STATES = [
  'caution',
  'done',
  'late',
  'missed',
  'next',
  'now',
  'skipped',
] as const satisfies readonly StatusMarkState[]

// The paths the mark's glyph draws.
function glyphPaths(): unknown[] {
  return shapesOf('Path').map((node): unknown => node.props.d)
}

// The svg a glyph is drawn in: the one with a 24-unit grid.
function glyphSvgs(): TestInstance[] {
  return hostsOf(mark()).filter(
    (node) => node.type === 'RNSVGSvgView' && node.props.vbWidth === 24,
  )
}

// The pattern drawn under the mark with `id`.
function patternOf(id: string) {
  return hostsOf(screen.getByTestId(id)).find(
    (node) => node.type === 'RNSVGPattern',
  )
}

const OWN = <OwnGlyph />

// What the slot handed the call site's own glyph.
function handed() {
  const { backgroundColor, width } = styleOf(
    screen.getByTestId('own-glyph', { includeHiddenElements: true }),
  )
  return { color: backgroundColor, size: width }
}

// Every host under `under`, itself included.
function hostsOf(under: TestInstance): TestInstance[] {
  const found: TestInstance[] = []
  const walk = (node: string | TestNode) => {
    if (typeof node === 'string') {
      return
    }
    found.push(node)
    for (const each of node.children) {
      walk(each)
    }
  }
  walk(under)
  return found
}

function mark(): TestInstance {
  const first = status().children.at(0)
  if (first === undefined || typeof first === 'string') {
    throw new TypeError('expected a view')
  }
  return first
}

// The outline drawn in svg: the shape with no fill.
function outline(): TestInstance {
  const found = shapesOf('Rect').find((node) => node.props.fill === 'none')
  if (found === undefined) {
    throw new Error('expected an outline')
  }
  return found
}

// A glyph of the call site's own, which reads the slot as an app's icon
// does, and draws a square of the slot's size in its colour.
function OwnGlyph() {
  const { color, size } = useIconStyle()

  return <View style={squareOf(color, size)} testID="own-glyph" />
}

// The svg shapes of a kind drawn inside the mark.
function shapesOf(type: string): TestInstance[] {
  return hostsOf(mark()).filter((node) => node.type === type)
}

// A square of `size` in `color`.
function squareOf(color: unknown, size: number): ViewStyle {
  return {
    backgroundColor: typeof color === 'string' ? color : undefined,
    height: size,
    width: size,
  }
}

function status() {
  return screen.getByTestId('status')
}

function styleOf(element: {
  props: { style?: StyleProp<TextStyle & ViewStyle> }
}): TextStyle & ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

describe('StatusMark', () => {
  describe('structure', () => {
    it('draws the mark before its label', async () => {
      await render(<StatusMark testID="status">First item · done</StatusMark>)

      expect(status().children).toHaveLength(2)
      expect(status().children.at(1)).toBe(
        screen.getByText('First item · done'),
      )
      expect(mark().children).toHaveLength(0)
    })

    it('draws the mark alone without a label', async () => {
      await render(<StatusMark testID="status" />)

      expect(status().children).toHaveLength(1)
    })

    // A label written as a condition, such as `{shown && label}`, renders
    // nothing when it is off, and the mark stands alone rather than beside an
    // empty label and the row's gap.
    it.each([
      ['false', false],
      ['an empty string', ''],
      ['null', null],
    ])('draws the mark alone for %s', async (_, children) => {
      await render(<StatusMark testID="status">{children}</StatusMark>)

      expect(status().children).toHaveLength(1)
      expect(mark().props['aria-hidden']).toBe(true)
    })

    // The label is one text beside the mark, so an element inside it stays
    // in the run of text with its spaces rather than taking the row's gap
    // either side of it, and iOS reads it as one element.
    it('keeps an element inside the label in its run of text', async () => {
      await render(
        <StatusMark testID="status">
          First item · <NativeText>01</NativeText>
        </StatusMark>,
      )

      expect(status().children).toHaveLength(2)
      expect(screen.getByText('First item · 01')).toBe(status().children.at(1))
    })

    it('puts the style, ref and testID on the row', async () => {
      const ref = createRef<ComponentRef<typeof View>>()
      await render(
        <StatusMark ref={ref} style={OFFSET} testID="status">
          First item
        </StatusMark>,
      )

      expect(styleOf(status()).marginTop).toBe(4)
      expect(typeof ref.current?.measure).toBe('function')
    })
  })

  // The label carries the meaning: a screen reader reads the words, never a
  // shape, a stroke or a glyph.
  describe('assistive technology', () => {
    it.each(
      SIZES.flatMap((size) => STATES.map((state) => [size, state] as const)),
    )(
      'hides the %s %s mark and all it draws, and reads the label',
      async (size, state) => {
        await render(
          <StatusMark size={size} state={state} testID="status">
            First item
          </StatusMark>,
        )

        expect(mark().props['aria-hidden']).toBe(true)
        for (const node of hostsOf(mark())) {
          expect(isHiddenFromAccessibility(node)).toBe(true)
        }
        expect(isHiddenFromAccessibility(screen.getByText('First item'))).toBe(
          false,
        )
      },
    )

    it("hides the call site's own glyph with the mark", async () => {
      await render(
        <StatusMark glyph={OWN} size="xl" state="now" testID="status">
          First item
        </StatusMark>,
      )

      expect(
        isHiddenFromAccessibility(
          screen.getByTestId('own-glyph', { includeHiddenElements: true }),
        ),
      ).toBe(true)
      expect(screen.queryByTestId('own-glyph')).toBeNull()
    })
  })

  // Kanso's `k-status`: ink-muted in t-label's size at weight 400, 8dp after
  // the mark, which is centred on the label.
  describe('the label', () => {
    it("is set in Kanso's status line", async () => {
      await render(<StatusMark testID="status">First item · done</StatusMark>)

      expect(styleOf(screen.getByText('First item · done'))).toMatchObject({
        color: colors.inkMuted,
        fontSize: typography.tLabelSize,
        fontWeight: nativeWeight(typography.weightRegular),
        lineHeight: typography.tLabelLineHeight,
      })
      expect(styleOf(status())).toMatchObject({
        alignItems: 'center',
        flexDirection: 'row',
        gap: spacing.kansoSm,
      })
    })
  })

  describe('shapes', () => {
    it.each([
      ['circle', 'md', 10, 10, 5],
      ['pill', 'md', 14, 8, 4],
      ['diamond', 'md', 8, 8, 1.5],
      ['square', 'md', 9, 9, 2.5],
      ['circle', 'lg', 16, 16, 8],
      ['pill', 'lg', 22, 12, 6],
      ['diamond', 'lg', 12, 12, 2],
      ['square', 'lg', 14, 14, 3.5],
      ['circle', 'xl', 24, 24, 12],
      ['pill', 'xl', 24, 14, 7],
      ['diamond', 'xl', 16, 16, 3],
      ['square', 'xl', 24, 24, 5],
    ] satisfies [StatusMarkShape, StatusMarkSize, number, number, number][])(
      'draws a %s at %s %d by %d with %ddp corners',
      async (shape, size, width, height, corner) => {
        await render(
          <StatusMark shape={shape} size={size} testID="status">
            First item
          </StatusMark>,
        )

        expect(styleOf(mark())).toMatchObject({
          borderRadius: corner,
          height,
          width,
        })
      },
    )

    it('is a circle by default', async () => {
      await render(<StatusMark testID="status">First item</StatusMark>)

      expect(styleOf(mark())).toMatchObject({
        borderRadius: 5,
        height: 10,
        width: 10,
      })
    })

    it.each([
      ['md', 1, 0],
      ['lg', 2, 0],
      ['xl', 4, 4],
    ] satisfies [StatusMarkSize, number, number][])(
      'turns the diamond and gives its corners room at %s',
      async (size, beside, above) => {
        await render(
          <StatusMark shape="diamond" size={size} testID="status">
            First item
          </StatusMark>,
        )

        expect(styleOf(mark())).toMatchObject({
          marginHorizontal: beside,
          marginVertical: above,
          transform: [{ rotate: '45deg' }],
        })
      },
    )

    // Every `xl` mark takes the whole 24dp box, so a row of mixed shapes
    // lines up: the pill 5dp above and below, the diamond's 22.6dp diagonal
    // 4dp all round.
    it.each([
      ['circle', 24, 24],
      ['pill', 24, 14 + 5 * 2],
      ['diamond', 16 + 4 * 2, 16 + 4 * 2],
      ['square', 24, 24],
    ] satisfies [StatusMarkShape, number, number][])(
      'takes a 24dp box at xl as a %s',
      async (shape, across, down) => {
        await render(
          <StatusMark shape={shape} size="xl" testID="status">
            First item
          </StatusMark>,
        )
        const style = styleOf(mark())

        expect(Number(style.width) + Number(style.marginHorizontal) * 2).toBe(
          across,
        )
        expect(Number(style.height) + Number(style.marginVertical) * 2).toBe(
          down,
        )
      },
    )
  })

  describe('states', () => {
    it.each([
      ['done', colors.ink],
      ['now', colors.accent],
      ['caution', colors.caution],
    ] satisfies [StatusMarkState, string][])(
      'fills %s',
      async (state, color) => {
        await render(
          <StatusMark state={state} testID="status">
            First item
          </StatusMark>,
        )

        expect(styleOf(mark()).backgroundColor).toBe(color)
      },
    )

    it('is done by default', async () => {
      await render(<StatusMark testID="status">First item</StatusMark>)

      expect(styleOf(mark()).backgroundColor).toBe(colors.ink)
    })

    it.each([
      ['md', 1.5],
      ['lg', 1.5],
      ['xl', 2],
    ] satisfies [StatusMarkSize, number][])(
      'outlines next at %s in the colour done fills with, and leaves it empty',
      async (size, width) => {
        await render(
          <StatusMark size={size} state="next" testID="status">
            First item
          </StatusMark>,
        )

        expect(styleOf(mark())).toMatchObject({
          borderColor: colors.ink,
          borderWidth: width,
        })
        expect(styleOf(mark()).backgroundColor).toBeUndefined()
      },
    )

    // Late reads by its pattern, not its colour alone, at every size: a
    // caution outline over 2dp stripes of caution and caution-stripe, 2dp
    // apart, or 3dp at xl.
    it.each([
      ['md', 1.5, 4],
      ['lg', 1.5, 4],
      ['xl', 2, 5],
    ] satisfies [StatusMarkSize, number, number][])(
      'hatches late at %s inside a caution outline',
      async (size, width, period) => {
        await render(
          <StatusMark size={size} state="late" testID="status">
            First item
          </StatusMark>,
        )
        const [ground, stripe] = shapesOf('Rect')

        expect(styleOf(mark()).backgroundColor).toBeUndefined()
        expect(ground.props).toMatchObject({
          fill: colors.cautionStripe,
          width: period,
        })
        expect(stripe.props).toMatchObject({ fill: colors.caution, width: 2 })
        expect(outline().props).toMatchObject({
          stroke: colors.caution,
          strokeWidth: width,
        })
      },
    )

    it('turns the stripes to 135° on every shape but the turned diamond', async () => {
      await render(
        <>
          <StatusMark state="late" testID="status" />
          <StatusMark shape="diamond" state="late" testID="diamond" />
        </>,
      )
      // 45° turns the upright stripes to 135° on screen; the diamond's own
      // turn does that for its stripes, which take none.
      const turn = Math.SQRT1_2

      expect(patternOf('status')?.props.patternTransform).toEqual([
        expect.closeTo(turn, 5),
        expect.closeTo(turn, 5),
        expect.closeTo(-turn, 5),
        expect.closeTo(turn, 5),
        0,
        0,
      ])
      expect(patternOf('diamond')?.props.patternTransform).toEqual([
        1, 0, 0, 1, 0, 0,
      ])
    })

    // Missed is an ink outline crossed from its top right to its bottom
    // left; in the turned diamond it runs upright, from the top corner to
    // the bottom one, which is the square's own diagonal from its top left.
    it.each([
      ['circle', 'from its top right to its bottom left', [10, 0, 0, 10]],
      ['pill', 'from its top right to its bottom left', [14, 0, 0, 8]],
      ['square', 'from its top right to its bottom left', [9, 0, 0, 9]],
      [
        'diamond',
        'upright, from its top corner to its bottom one',
        [0, 0, 8, 8],
      ],
    ] satisfies [StatusMarkShape, string, number[]][])(
      'crosses a missed %s %s',
      async (shape, _, [x1, y1, x2, y2]) => {
        await render(
          <StatusMark shape={shape} state="missed" testID="status">
            First item
          </StatusMark>,
        )
        const [line] = shapesOf('Line')

        expect(line.props).toMatchObject({
          stroke: colors.ink,
          strokeWidth: 1.5,
          x1,
          x2,
          y1,
          y2,
        })
        expect(String(line.props.clipPath)).toMatch(/^url\(#clip/u)
        expect(outline().props.stroke).toBe(colors.ink)
      },
    )

    // Skipped is an ink-muted outline with a level bar; in the turned
    // diamond that is the square's diagonal.
    it.each([
      ['circle', [0, 5, 10, 5]],
      ['pill', [0, 4, 14, 4]],
      ['square', [0, 4.5, 9, 4.5]],
      ['diamond', [0, 8, 8, 0]],
    ] satisfies [StatusMarkShape, number[]][])(
      'bars a skipped %s level through its middle',
      async (shape, [x1, y1, x2, y2]) => {
        await render(
          <StatusMark shape={shape} state="skipped" testID="status">
            First item
          </StatusMark>,
        )
        const [line] = shapesOf('Line')

        expect(line.props).toMatchObject({
          stroke: colors.inkMuted,
          strokeWidth: 1.5,
          x1,
          x2,
          y1,
          y2,
        })
        expect(outline().props.stroke).toBe(colors.inkMuted)
      },
    )

    it.each(['missed', 'skipped'] as const)(
      'gives %s its glyph rather than its stroke at xl',
      async (state) => {
        await render(
          <StatusMark size="xl" state={state} testID="status">
            First item
          </StatusMark>,
        )

        expect(shapesOf('Line')).toHaveLength(0)
        expect(outline().props.strokeWidth).toBe(2)
      },
    )
  })

  describe('the glyph', () => {
    it.each([
      ['done', checkPath, colors.onInk],
      ['missed', closePath, colors.ink],
      ['skipped', minusPath, colors.inkMuted],
    ] satisfies [StatusMarkState, string, string][])(
      'draws %s with its own at xl',
      async (state, path, color) => {
        await render(
          <StatusMark size="xl" state={state} testID="status">
            First item
          </StatusMark>,
        )
        const [svg] = glyphSvgs()

        expect(glyphPaths()).toEqual([path])
        expect(svg.props.color).toBe(color)
      },
    )

    // core's paths are Material Symbols' regular weight; a stroke of one
    // grid unit in the glyph's own colour draws them at about 700.
    it('thickens its own glyph with a round-joined stroke of one grid unit', async () => {
      await render(
        <StatusMark size="xl" state="done" testID="status">
          First item
        </StatusMark>,
      )
      const [path] = shapesOf('Path')

      expect(path.props).toMatchObject({
        stroke: 'currentColor',
        strokeLinejoin: 'round',
        strokeWidth: 1,
      })
    })

    it.each(['caution', 'next', 'now'] as const)(
      'draws none of its own on %s',
      async (state) => {
        await render(
          <StatusMark size="xl" state={state} testID="status">
            First item
          </StatusMark>,
        )

        expect(glyphSvgs()).toHaveLength(0)
        expect(mark().children).toHaveLength(0)
      },
    )

    it.each([
      ['circle', 16],
      ['pill', 14],
      ['diamond', 12],
      ['square', 16],
    ] satisfies [StatusMarkShape, number][])(
      'draws it at its size in a %s',
      async (shape, side) => {
        await render(
          <StatusMark shape={shape} size="xl" testID="status">
            First item
          </StatusMark>,
        )
        const [svg] = glyphSvgs()

        expect(svg.props).toMatchObject({ bbHeight: side, bbWidth: side })
      },
    )

    it('turns the glyph back upright in the diamond', async () => {
      await render(
        <StatusMark shape="diamond" size="xl" testID="status">
          First item
        </StatusMark>,
      )
      const holder = mark().children.at(0)

      expect(
        typeof holder === 'string' ? undefined : styleOf(holder ?? mark()),
      ).toMatchObject({ transform: [{ rotate: '-45deg' }] })
    })

    it.each([
      ['done', colors.onInk],
      ['next', colors.ink],
      ['now', colors.onAccent],
      ['missed', colors.ink],
      ['skipped', colors.inkMuted],
      ['caution', colors.onInk],
    ] satisfies [StatusMarkState, string][])(
      "replaces %s's with the call site's, in the slot's colour and size",
      async (state, color) => {
        await render(
          <StatusMark
            glyph={OWN}
            shape="pill"
            size="xl"
            state={state}
            testID="status"
          >
            First item
          </StatusMark>,
        )

        expect(
          screen.getByTestId('own-glyph', { includeHiddenElements: true }),
        ).toBeTruthy()
        expect(glyphPaths()).toEqual([])
        expect(handed()).toEqual({ color, size: 14 })
      },
    )

    it.each([
      ['null', null],
      ['false', false],
      ["''", ''],
    ])('draws none for %s', async (_, glyph) => {
      await render(
        <StatusMark glyph={glyph} size="xl" state="done" testID="status">
          First item
        </StatusMark>,
      )

      expect(glyphSvgs()).toHaveLength(0)
      expect(mark().children).toHaveLength(0)
    })

    it('is ignored with late, whose hatch leaves no room', async () => {
      await render(
        <StatusMark glyph={OWN} size="xl" state="late" testID="status">
          First item
        </StatusMark>,
      )

      expect(
        screen.queryByTestId('own-glyph', { includeHiddenElements: true }),
      ).toBeNull()
      expect(glyphSvgs()).toHaveLength(0)
    })

    it.each(
      (['md', 'lg'] as const).flatMap((size) =>
        (['done', 'missed', 'skipped'] as const).map(
          (state) => [size, state] as const,
        ),
      ),
    )('is ignored at %s, on %s too', async (size, state) => {
      await render(
        <StatusMark glyph={OWN} size={size} state={state} testID="status">
          First item
        </StatusMark>,
      )

      expect(
        screen.queryByTestId('own-glyph', { includeHiddenElements: true }),
      ).toBeNull()
      expect(glyphSvgs()).toHaveLength(0)
    })
  })

  // Right to left the row lays the label out before the mark, which keeps
  // its own drawing: the stroke from the top right, the glyph unturned.
  describe('right to left', () => {
    it('does not mirror the mark, its stroke or its glyph', async () => {
      jest.replaceProperty(I18nManager, 'isRTL', true)
      await render(
        <>
          <StatusMark state="missed" testID="status">
            First item
          </StatusMark>
          <StatusMark size="xl" testID="large">
            Second item
          </StatusMark>
        </>,
      )
      const [line] = shapesOf('Line')
      const large = screen.getByTestId('large').children.at(0)
      const drawn =
        typeof large === 'string' || large === undefined ? [] : hostsOf(large)

      expect(line.props).toMatchObject({ x1: 10, x2: 0, y1: 0, y2: 10 })
      for (const node of [...hostsOf(mark()), ...drawn]) {
        expect(JSON.stringify(styleOf(node).transform ?? [])).not.toMatch(
          /scaleX/u,
        )
      }
      jest.restoreAllMocks()
    })
  })

  // A mark is a graphic, not text: it keeps its size at the device's
  // largest text size and under a theme that doubles every type role.
  describe('a large text size', () => {
    it('keeps the mark and its glyph at their size while the label grows', async () => {
      jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(2)
      await render(
        <ThemeScope theme={LARGE_TEXT}>
          <StatusMark size="xl" testID="status">
            First item
          </StatusMark>
        </ThemeScope>,
      )
      const [svg] = glyphSvgs()

      expect(styleOf(mark())).toMatchObject({ height: 24, width: 24 })
      expect(svg.props).toMatchObject({ bbHeight: 16, bbWidth: 16 })
      expect(styleOf(screen.getByText('First item')).fontSize).toBe(
        typography.tLabelSize * 2,
      )
      jest.restoreAllMocks()
    })
  })

  describe('forced colours', () => {
    it('keeps the fill on iOS and Android', async () => {
      await render(<StatusMark testID="status">First item</StatusMark>)

      expect(styleOf(mark()).borderWidth).toBeUndefined()
    })
  })
})
