import type { ComponentRef } from 'react'
import type { StyleProp, TextStyle, ViewStyle } from 'react-native'
import type { TestInstance, TestNode } from 'test-renderer'

import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { createRef } from 'react'
import { Platform, StyleSheet, View } from 'react-native'

import { Meter } from '.'
import { scopeFor } from '../../theme/scope'
import { nativeWeight } from '../../typography/roles'

const { theme } = scopeFor('light', {})
const { colors } = theme

const BYTES = {
  notation: 'compact',
  style: 'unit',
  unit: 'gigabyte',
} as const

const OFFSET = { marginTop: 4 }

function child(node: TestNode | undefined): TestInstance {
  if (node === undefined || typeof node === 'string') {
    throw new TypeError('expected a view')
  }
  return node
}

// Every host under the root that `test` holds for.
function hostsOf(test: (node: TestInstance) => boolean): TestInstance[] {
  return screen.root?.queryAll(test) ?? []
}

function meter() {
  return screen.getByRole('progressbar')
}

// The parts laid along the track: the fill and the marker, or the segments.
function parts() {
  return track().children.map((node) => child(node))
}

function styleOf(element: {
  props: { style?: StyleProp<TextStyle & ViewStyle> }
}): TextStyle & ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

// The track: the row under the head that the fill or the segments are laid
// in, the one with the segments' 2dp between its parts.
function track(): TestInstance {
  const [found] = meter().queryAll(
    (node) =>
      typeof node.type === 'string' &&
      styleOf(node).flexDirection === 'row' &&
      styleOf(node).gap === 2,
  )
  return child(found)
}

afterEach(() => {
  jest.restoreAllMocks()
})

describe('Meter', () => {
  describe('semantics', () => {
    it('is announced as a progress bar named by its label, as Kanso asks', async () => {
      await render(<Meter label="Label" value={40} />)

      expect(screen.getByRole('progressbar', { name: 'Label' })).toBeTruthy()
      expect(screen.queryByRole('meter')).toBeNull()
    })

    it('takes its name from aria-label when nothing shows one', async () => {
      await render(<Meter aria-label="Label" value={40} />)

      expect(screen.getByRole('progressbar', { name: 'Label' })).toBeTruthy()
    })

    it('carries its range and its value as a percentage', async () => {
      await render(<Meter label="Label" value={40} />)

      expect(meter().props).toMatchObject({
        'aria-valuemax': 100,
        'aria-valuemin': 0,
        'aria-valuenow': 40,
        'aria-valuetext': '40%',
      })
    })

    it('reads the value on the scale it is given', async () => {
      await render(<Meter label="Label" maxValue={5} minValue={1} value={4} />)

      expect(meter().props).toMatchObject({
        'aria-valuemax': 5,
        'aria-valuemin': 1,
        'aria-valuenow': 4,
        'aria-valuetext': '75%',
      })
    })

    it('clamps a value outside its scale', async () => {
      await render(<Meter label="Label" value={-20} />)

      expect(meter().props).toMatchObject({
        'aria-valuenow': 0,
        'aria-valuetext': '0%',
      })
    })

    it('draws a segmented meter as 2/4 and says it as 2 of 4', async () => {
      await render(<Meter label="Label" maxValue={4} segments={4} value={2} />)

      expect(meter().props['aria-valuetext']).toBe('2 of 4')
      expect(screen.getByText('2/4')).toBeTruthy()
    })

    it('says how many are late after the count, in the locale’s words', async () => {
      await render(
        <Meter label="Label" late={1} maxValue={4} segments={4} value={2} />,
      )

      expect(meter().props['aria-valuetext']).toBe('2 of 4, 1 late')
      expect(screen.getByText('2/4')).toBeTruthy()
    })

    it.each<[string, number, number, string]>([
      ['de-DE', 2, 2, '2 von 4, 2 verspätet'],
      ['pl-PL', 2, 2, '2 z 4, 2 spóźnione'],
      ['ru-RU', 2, 2, '2 из 4, 2 просрочено'],
      ['ar-AE', 2, 1, '2 من 4 ومتأخر واحد'],
      ['ja-JP', 2, 1, '4件中2件、1件遅れ'],
      ['ko-KR', 2, 1, '4개 중 2개, 1개 지연'],
      ['hu-HU', 2, 1, '4 közül 2, 1 késésben'],
      ['fi-FI', 2, 1, '2 neljästä, 1 myöhässä'],
      ['et-EE', 3, 0, '3 neljast'],
      ['tr-TR', 1, 2, 'dörtte 1, 2 gecikmiş'],
      ['zh-TW', 2, 1, '4 項中的 2 項、1 項逾期'],
    ])(
      'says it in %s in that locale’s words, plural form and comma',
      async (locale, value, late, said) => {
        await render(
          <Meter
            label="Label"
            late={late}
            locale={locale}
            maxValue={4}
            segments={4}
            value={value}
          />,
        )

        expect(meter().props['aria-valuetext']).toBe(said)
      },
    )

    // A runtime without Intl.ListFormat, such as an older Hermes, still
    // renders, and joins with a plain comma. zh-CN is a locale no other test
    // here renders, so the separator kept per locale cannot answer from a
    // run that had the formatter; its own list comma is "、".
    it('joins with a comma where Intl.ListFormat is missing', async () => {
      const format = Object.getOwnPropertyDescriptor(Intl, 'ListFormat')
      Object.defineProperty(Intl, 'ListFormat', {
        configurable: true,
        value: undefined,
      })

      try {
        await render(
          <Meter
            label="Label"
            late={1}
            locale="zh-CN"
            maxValue={4}
            segments={4}
            value={2}
          />,
        )

        expect(meter().props['aria-valuetext']).toBe('4 项中的 2 项, 1 项逾期')
      } finally {
        if (format !== undefined) {
          Object.defineProperty(Intl, 'ListFormat', format)
        }
      }
    })

    it('says no more late than the segments left after the done ones', async () => {
      await render(
        <Meter label="Label" late={5} maxValue={4} segments={4} value={3} />,
      )

      expect(meter().props['aria-valuetext']).toBe('3 of 4, 1 late')
    })

    it('says valueText in place of its own sentence, drawing the same', async () => {
      await render(
        <Meter
          caption={null}
          label="Label"
          late={1}
          maxValue={4}
          segments={4}
          value={2}
          valueText="2 of 4 steps, 1 late"
        />,
      )

      expect(meter().props['aria-valuetext']).toBe('2 of 4 steps, 1 late')
      expect(screen.getByText('2/4')).toBeTruthy()
    })

    it('says valueText on a continuous meter too', async () => {
      await render(
        <Meter label="Label" value={64} valueText="About two thirds" />,
      )

      expect(meter().props['aria-valuetext']).toBe('About two thirds')
      expect(screen.getByText('64%')).toBeTruthy()
    })

    it("keeps a segmented meter's valueLabel", async () => {
      await render(
        <Meter
          label="Label"
          maxValue={4}
          segments={4}
          value={2}
          valueLabel="2 of 4 done"
        />,
      )

      expect(meter().props['aria-valuetext']).toBe('2 of 4 done')
    })

    // A hint can be turned off on both platforms, so the caption is read as
    // part of the value rather than as one.
    it.each(['ios', 'android'] as const)(
      'reads its caption after the value on %s',
      async (os) => {
        jest.replaceProperty(Platform, 'OS', os)
        await render(
          <Meter
            caption="Target 3"
            label="Label"
            maxValue={4}
            segments={4}
            value={2}
          />,
        )

        expect(meter().props['aria-valuetext']).toBe('2 of 4, Target 3')
        expect(meter().props.accessibilityHint).toBeUndefined()
        expect(meter().props['aria-describedby']).toBeUndefined()
      },
    )

    describe.each(['ios', 'android', 'web'] as const)('on %s', (os) => {
      it('writes the library’s late caption, drawn but not heard twice', async () => {
        jest.replaceProperty(Platform, 'OS', os)
        await render(
          <Meter label="Label" late={1} maxValue={4} segments={4} value={2} />,
        )
        const caption = screen.getByText('1 late', {
          includeHiddenElements: true,
        })

        expect(caption.props['aria-hidden']).toBe(true)
        expect(meter().props['aria-valuetext']).toBe('2 of 4, 1 late')
        expect(meter().props['aria-describedby']).toBeUndefined()
      })

      it('describes the meter by its late caption beside a valueText', async () => {
        jest.replaceProperty(Platform, 'OS', os)
        await render(
          <Meter
            label="Label"
            late={1}
            maxValue={4}
            segments={4}
            value={2}
            valueText="Second step"
          />,
        )
        const caption = screen.getByText('1 late', {
          includeHiddenElements: true,
        })

        const { 'aria-describedby': describedBy, 'aria-valuetext': said } =
          meter().props as Record<string, unknown>
        const web = os === 'web'

        expect({ describedBy, said }).toEqual({
          describedBy: web ? (caption.props.nativeID as unknown) : undefined,
          said: web ? 'Second step' : 'Second step, 1 late',
        })
      })

      it('describes the meter by its late caption beside a valueLabel', async () => {
        jest.replaceProperty(Platform, 'OS', os)
        await render(
          <Meter
            label="Label"
            late={1}
            maxValue={4}
            segments={4}
            value={2}
            valueLabel="Two done"
          />,
        )
        const caption = screen.getByText('1 late', {
          includeHiddenElements: true,
        })

        const { 'aria-describedby': describedBy, 'aria-valuetext': said } =
          meter().props as Record<string, unknown>
        const web = os === 'web'

        expect({ describedBy, said }).toEqual({
          describedBy: web ? (caption.props.nativeID as unknown) : undefined,
          said: web ? 'Two done' : 'Two done, 1 late',
        })
      })
    })

    it('draws no caption with caption={null}', async () => {
      await render(
        <Meter
          caption={null}
          label="Label"
          late={1}
          maxValue={4}
          segments={4}
          value={2}
        />,
      )

      expect(
        screen.queryByText('1 late', { includeHiddenElements: true }),
      ).toBeNull()
      expect(meter().props['aria-valuetext']).toBe('2 of 4, 1 late')
    })

    it('writes no late caption when nothing is late', async () => {
      await render(<Meter label="Label" maxValue={4} segments={4} value={2} />)

      expect(
        screen.queryByText(/late/u, { includeHiddenElements: true }),
      ).toBeNull()
    })

    it('reads the value alone without a caption', async () => {
      await render(<Meter label="Label" value={64} />)

      expect(meter().props['aria-valuetext']).toBe('64%')
    })

    it('is described by its caption under React Native Web, by its id', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await render(<Meter caption="Target 50%" label="Label" value={64} />)
      const caption = screen.getByText('Target 50%')

      expect(caption.props.nativeID).toBeDefined()
      expect(meter().props['aria-describedby']).toBe(caption.props.nativeID)
      expect(meter().props['aria-valuetext']).toBe('64%')
      expect(meter().props.accessibilityHint).toBeUndefined()
    })

    it('hides the glyph a tone draws from a screen reader', async () => {
      await render(<Meter label="Label" tone="negative" value={94} />)
      const glyphs = hostsOf((node) => node.type === 'RNSVGSvgView')

      expect(glyphs.length).toBeGreaterThan(0)
      for (const glyph of glyphs) {
        expect(glyph.props.accessibilityElementsHidden).toBe(true)
      }
    })
  })

  describe('value', () => {
    it('shows the value beside the label', async () => {
      await render(<Meter label="Label" value={40} />)

      expect(screen.getByText('Label')).toBeTruthy()
      expect(screen.getByText('40%')).toBeTruthy()
    })

    it('hides the value when asked, and still announces it', async () => {
      await render(<Meter label="Label" showValue={false} value={40} />)

      expect(screen.queryByText('40%')).toBeNull()
      expect(meter().props['aria-valuetext']).toBe('40%')
    })

    it('writes the value itself under a unit format, in the locale', async () => {
      await render(
        <Meter
          formatOptions={BYTES}
          label="Label"
          locale="de-DE"
          maxValue={512}
          value={318}
        />,
      )
      const written = new Intl.NumberFormat('de-DE', BYTES).format(318)

      expect(screen.getByText(written)).toBeTruthy()
      expect(meter().props['aria-valuetext']).toBe(written)
    })

    it('says the value in words given a valueLabel', async () => {
      await render(<Meter label="Label" value={4} valueLabel="Fourth item" />)

      expect(screen.getByText('Fourth item')).toBeTruthy()
      expect(meter().props['aria-valuetext']).toBe('Fourth item')
    })

    it('draws no label row when there is neither a label nor a value', async () => {
      await render(<Meter aria-label="Label" showValue={false} value={40} />)

      expect(meter().children).toHaveLength(1)
      expect(meter().children.at(0)).toBe(track())
    })
  })

  describe('appearance', () => {
    it("sets the label in t-label and ink-muted, and the value in mono's tabular figures in ink", async () => {
      await render(<Meter label="Label" value={40} />)
      const label = styleOf(screen.getByText('Label'))
      const value = styleOf(screen.getByText('40%'))
      const { typography } = theme

      expect(label).toMatchObject({
        color: colors.inkMuted,
        fontSize: typography.tLabelSize,
        lineHeight: typography.tLabelLineHeight,
      })
      expect(value).toMatchObject({
        color: colors.ink,
        fontSize: typography.tBodySmallSize,
        fontVariant: ['tabular-nums'],
        fontWeight: nativeWeight(typography.weightMedium),
        lineHeight: typography.tBodySmallLineHeight,
      })
    })

    it('fills a 4dp container track with 2dp corners in accent from its start', async () => {
      await render(<Meter label="Label" value={40} />)
      const [fill] = parts()

      expect(styleOf(track())).toMatchObject({
        backgroundColor: colors.container,
        borderRadius: 2,
        height: 4,
        overflow: 'hidden',
      })
      expect(styleOf(fill)).toMatchObject({
        backgroundColor: colors.accent,
        width: '40%',
      })
      expect(parts()).toHaveLength(1)
    })

    it('stands 6dp under its head row', async () => {
      await render(<Meter label="Label" value={40} />)

      expect(styleOf(meter()).gap).toBe(6)
    })

    it.each([
      ['ink', 'ink'],
      ['negative', 'negative'],
      ['positive', 'positive'],
    ] satisfies [
      'ink' | 'negative' | 'positive',
      'ink' | 'negative' | 'positive',
    ][])('fills in %s', async (tone, role) => {
      await render(<Meter label="Label" tone={tone} value={40} />)

      expect(styleOf(parts()[0]).backgroundColor).toBe(colors[role])
    })

    it('draws the thick meter 8dp with 4dp corners', async () => {
      await render(<Meter label="Label" size="lg" value={40} />)

      expect(styleOf(track())).toMatchObject({ borderRadius: 4, height: 8 })
    })

    it('draws one segment per item, the done ones in the tone', async () => {
      await render(<Meter label="Label" maxValue={4} segments={4} value={2} />)
      const fills = parts().map((part) => styleOf(part).backgroundColor)

      expect(fills).toStrictEqual([
        colors.accent,
        colors.accent,
        colors.container,
        colors.container,
      ])
      expect(styleOf(track()).backgroundColor).toBeUndefined()
    })

    it('draws no more than eight segments', async () => {
      await render(<Meter label="Label" segments={12} value={50} />)

      expect(parts()).toHaveLength(8)
    })

    it('hatches the late segments after the done ones, and turns the caption caution', async () => {
      await render(
        <Meter
          caption="1 late"
          label="Label"
          late={1}
          maxValue={4}
          segments={4}
          value={2}
        />,
      )
      const [, , late, rest] = parts()

      expect(
        late.queryAll((node) => node.type === 'RNSVGPattern'),
      ).toHaveLength(1)
      expect(styleOf(late).backgroundColor).toBeUndefined()
      expect(styleOf(rest).backgroundColor).toBe(colors.container)
      expect(
        rest.queryAll((node) => node.type === 'RNSVGPattern'),
      ).toHaveLength(0)
      expect(
        styleOf(screen.getByText('1 late', { includeHiddenElements: true })),
      ).toMatchObject({
        color: colors.caution,
        fontWeight: nativeWeight(theme.typography.weightBold),
      })
    })

    it('draws its caption in t-caption and ink-muted otherwise', async () => {
      await render(<Meter caption="Supporting line" label="Label" value={40} />)

      expect(
        styleOf(
          screen.getByText('Supporting line', { includeHiddenElements: true }),
        ),
      ).toMatchObject({
        color: colors.inkMuted,
        fontSize: theme.typography.tCaptionSize,
      })
    })

    it("marks the target in the fill's content colour where it crosses the fill", async () => {
      await render(<Meter label="Label" target={50} tone="ink" value={64} />)
      const [, marker] = parts()

      expect(styleOf(marker)).toMatchObject({
        backgroundColor: colors.onInk,
        start: '50%',
        width: 2,
      })
    })

    it('marks the target in ink where it falls on the empty track', async () => {
      await render(<Meter label="Label" target={80} value={64} />)
      const [, marker] = parts()

      expect(styleOf(marker)).toMatchObject({
        backgroundColor: colors.ink,
        start: '80%',
      })
    })

    // Centred there, the marker would lie half on the fill and half on the
    // track, and neither colour holds 3:1 against both. On the track beside
    // the fill, in ink, it would abut a fill of its own colour.
    it('draws a target at the value wholly inside the fill’s end, in its content colour', async () => {
      await render(<Meter label="Label" target={64} value={64} />)
      const [, marker] = parts()

      expect(styleOf(marker)).toMatchObject({
        backgroundColor: colors.onAccent,
        marginStart: -2,
        start: '64%',
      })
    })

    it('draws a target at an empty meter’s start on the track, in ink', async () => {
      await render(<Meter label="Label" target={0} value={0} />)
      const [, marker] = parts()

      expect(styleOf(marker)).toMatchObject({
        backgroundColor: colors.ink,
        marginStart: 0,
        start: '0%',
      })
    })

    // A fill narrower than the marker would be covered whole by it, in the
    // fill's content colour, against the track.
    it('draws a target at a value too narrow to hold it after the fill, in ink', async () => {
      await render(<Meter label="Label" target={1} value={1} />)
      await fireEvent(track(), 'layout', {
        nativeEvent: { layout: { height: 4, width: 150, x: 0, y: 0 } },
      })
      const [, marker] = parts()

      expect(styleOf(marker)).toMatchObject({
        backgroundColor: colors.ink,
        marginStart: 0,
        start: '1%',
      })
    })

    it('keeps a target at a value wide enough to hold it inside the fill', async () => {
      await render(<Meter label="Label" target={2} value={2} />)
      await fireEvent(track(), 'layout', {
        nativeEvent: { layout: { height: 4, width: 150, x: 0, y: 0 } },
      })
      const [, marker] = parts()

      expect(styleOf(marker)).toMatchObject({
        backgroundColor: colors.onAccent,
        marginStart: -2,
        start: '2%',
      })
    })

    it('draws a target at a full value wholly on the fill, in its content colour', async () => {
      await render(<Meter label="Label" target={100} value={100} />)
      const [, marker] = parts()

      expect(styleOf(marker)).toMatchObject({
        backgroundColor: colors.onAccent,
        marginStart: -2,
        start: '100%',
      })
    })

    it('centres a target away from the value on it', async () => {
      await render(<Meter label="Label" target={80} value={64} />)
      const [, marker] = parts()

      expect(styleOf(marker).marginStart).toBe(-1)
    })

    it('draws no marker on a segmented meter', async () => {
      await render(
        <Meter label="Label" maxValue={4} segments={4} target={2} value={2} />,
      )

      expect(parts()).toHaveLength(4)
    })

    it.each(['negative', 'positive'] as const)(
      'draws a glyph before the value under %s, in its colour',
      async (tone) => {
        await render(<Meter label="Label" tone={tone} value={40} />)
        const [glyph] = hostsOf((node) => node.type === 'RNSVGSvgView')

        expect(glyph.props.color).toBe(colors[tone])
        expect(glyph.props.width).toBe(theme.sizing.kansoIconSm)
      },
    )

    it('draws no glyph under accent or ink', async () => {
      await render(<Meter label="Label" tone="ink" value={40} />)

      expect(hostsOf((node) => node.type === 'RNSVGSvgView')).toHaveLength(0)
    })

    it('does not move to a new value, as Kanso asks', async () => {
      const { rerender } = await render(<Meter label="Label" value={40} />)
      await rerender(<Meter label="Label" value={80} />)

      expect(styleOf(parts()[0]).width).toBe('80%')
    })
  })

  describe('deprecations', () => {
    it('draws tone="primary" as the accent, with a warning in development', async () => {
      const warn = jest
        .spyOn(console, 'warn')
        .mockImplementation(() => undefined)
      await render(<Meter label="Label" tone="primary" value={40} />)

      expect(styleOf(parts()[0]).backgroundColor).toBe(colors.accent)
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining(`Meter's tone="primary" is deprecated`),
      )
    })
  })

  it('puts the style, ref and testID on the meter as a whole', async () => {
    const ref = createRef<ComponentRef<typeof View>>()
    await render(
      <Meter
        label="Label"
        ref={ref}
        style={OFFSET}
        testID="meter"
        value={40}
      />,
    )

    expect(screen.getByTestId('meter')).toBe(meter())
    expect(styleOf(meter())).toMatchObject(OFFSET)
    expect(typeof ref.current?.measure).toBe('function')
  })
})
