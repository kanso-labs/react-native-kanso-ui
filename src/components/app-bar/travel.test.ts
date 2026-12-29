import { describe, expect, it } from '@jest/globals'

import type { Bar, Case } from '../../testing/app-bar'
import type { Ends, Travel } from './travel'

import { barOf, CAP, TARGET, UNDER, WINDOW } from '../../testing/app-bar'
import { linesOf, partOf, placeAt, titleAt, travelBetween } from './travel'

// Where a headline is on its way into the top bar, worked out from boxes and
// lines like the ones a platform reports.

// Where a headline is drawn once the bar has collapsed by `at`: its first
// baseline and its foot down from the top of the row, the start of its words
// and how large they are.
function drawnAt({ ends, travel }: ReturnType<typeof travelling>, at: number) {
  const { headline, large, lines, row } = known(ends)
  const [{ translateX }, { translateY }, { scaleX }, { scaleY }] = placeAt(
    travel,
    at,
    0,
  )
  const top = row.height + lines.y + headline.y - at + translateY
  const start = lines.x + headline.x + translateX
  return {
    baseline: top + large.baseline * scaleY,
    cap: large.cap * scaleY,
    foot: top + headline.height * scaleY,
    // What the last line's letters have under it.
    ink:
      top +
      (headline.height -
        headline.height / large.count +
        large.baseline +
        (large.cap / CAP) * UNDER * 0.8) *
        scaleY,
    start:
      start +
      (travel.origin.x > headline.width / 2 ? headline.width : 0) * scaleX,
    whole: large.whole * scaleX,
    xOf: (x: number) => start + x * scaleX,
  }
}

function known({ copy, headline, large, lines, row, small, smallLines }: Ends) {
  if (
    copy === undefined ||
    headline === undefined ||
    large === undefined ||
    lines === undefined ||
    row === undefined ||
    small === undefined ||
    smallLines === undefined
  ) {
    throw new TypeError('expected both ends to be laid out')
  }
  return { copy, headline, large, lines, row, small, smallLines }
}

// The offsets from the top of the page to the end of the collapse.
function offsetsOf({ given }: Bar, step = 0.5): number[] {
  return Array.from(
    { length: Math.floor(given.head / step) + 1 },
    (_unused, index) => index * step,
  )
}

// The way of a headline in a bar one sees through.
function sheer(of: Case) {
  const { ends, given } = barOf({ ...of, isSheer: true })
  return travelBetween(ends, given)
}

// How long the change of titles is where the title's own box is `width` wide.
function swapIn(of: Case, width: number) {
  const { ends, given } = barOf(of)
  const { smallTitle } = ends
  if (smallTitle === undefined) {
    throw new TypeError('expected a title')
  }
  const travel = travelBetween(
    { ...ends, smallTitle: { ...smallTitle, width } },
    given,
  )
  if (travel === undefined) {
    throw new TypeError('expected the headline to travel')
  }
  return travel.swap.to - travel.swap.from
}

// Where the top bar's title is.
function titleOf({ ends, travel }: ReturnType<typeof travelling>) {
  const { small, smallLines } = known(ends)
  return {
    baseline: small.y + smallLines.baseline,
    start: small.x + (travel.origin.x > WINDOW / 2 ? small.width : 0),
  }
}

// A bar whose headline travels.
function travelling(of: Case = {}): Bar & { readonly travel: Travel } {
  const bar = barOf(of)
  const travel = travelBetween(bar.ends, bar.given)
  if (travel === undefined) {
    throw new TypeError('expected the headline to travel')
  }
  return { ...bar, travel }
}

const TWO = ['Headline', 'of two lines']
const THREE = ['Headline', 'of three', 'lines']
// Whole in the page head, and past a room beside a wide slot.
const TOO_LONG = ['A headline too']
const WIDE = 150

const PLACES: [string, Case][] = [
  ['lg', {}],
  ['md', { size: 'md' }],
  ['no way back', { leading: false }],
  ['a kicker and a subtitle', { kicker: true, subtitle: true }],
  ['two lines', { lines: TWO }],
  ['three lines and a subtitle', { lines: THREE, subtitle: true }],
  ['too long', { lines: TOO_LONG, trailing: WIDE }],
  ['larger text', { text: { large: 1.5, small: 1.3 } }],
  ['the largest text', { lines: TWO, text: { large: 1.75, small: 1.4 } }],
  ['right to left', { isMirrored: true }],
  ['two lines right to left', { isMirrored: true, lines: TWO }],
]

describe('a headline on its way into the bar', () => {
  describe.each(PLACES)('with %s', (_name, of) => {
    it('rises with the page until its baseline is the title’s, and stays', () => {
      const bar = travelling(of)
      const start = drawnAt(bar, 0).baseline
      const title = titleOf(bar).baseline

      expect(start - bar.travel.dock).toBeCloseTo(title)
      for (const at of offsetsOf(bar)) {
        expect(drawnAt(bar, at).baseline).toBeCloseTo(
          Math.max(start - at, title),
        )
      }
    })

    it('starts as the page head draws it', () => {
      const bar = travelling(of)

      expect(placeAt(bar.travel, 0, 0)).toEqual([
        { translateX: 0 },
        { translateY: 0 },
        { scaleX: 1 },
        { scaleY: 1 },
      ])
    })

    it('has the title’s start and size once it docks', () => {
      const bar = travelling(of)
      const { copy, smallLines } = known(bar.ends)

      for (const at of offsetsOf(bar).filter((one) => one >= bar.travel.dock)) {
        const drawn = drawnAt(bar, at)
        expect(drawn.start).toBeCloseTo(titleOf(bar).start)
        expect(drawn.cap).toBeCloseTo(smallLines.cap)
        expect(drawn.whole).toBeCloseTo(copy.whole)
      }
    })

    it('only ever shrinks, and jumps nowhere', () => {
      const bar = travelling(of)
      const way = offsetsOf(bar).map((at) => drawnAt(bar, at))
      const steps = way.slice(1).map((now, index) => ({
        now,
        was: way[index] ?? now,
      }))

      expect(steps.length).toBeGreaterThan(100)
      for (const { now, was } of steps) {
        expect(now.cap).toBeLessThanOrEqual(was.cap)
        expect(was.cap - now.cap).toBeLessThan(0.6)
        expect(Math.abs(now.start - was.start)).toBeLessThan(2)
        expect(Math.abs(now.baseline - was.baseline)).toBeLessThan(0.51)
      }
    })

    it('is small and in its column before it is among the controls', () => {
      const bar = travelling(of)
      const { small } = bar.ends
      const { row } = known(bar.ends)
      const foot = (row.height + TARGET) / 2

      expect(small).toBeDefined()
      expect(bar.travel.early).toBeLessThanOrEqual(bar.travel.dock * 0.62)
      const among = offsetsOf(bar)
        .map((at) => drawnAt(bar, at))
        .filter(({ baseline, cap }) => baseline - cap < foot)
      expect(among.length).toBeGreaterThan(0)
      for (const { start } of among) {
        expect(start).toBeCloseTo(titleOf(bar).start)
      }
    })
  })

  it('takes the first 62% of its way to shrink in a bar with no controls', () => {
    const { travel } = travelling({ leading: false, trailing: 0 })

    expect(travel.early).toBeCloseTo(travel.dock * 0.62)
  })

  it('is drawn where it was once its box leaves its later lines out', () => {
    const { given, travel } = travelling({ lines: TWO })
    const [across, down, ...sizes] = placeAt(travel, given.head, 0)
    const cut = placeAt(travel, given.head, travel.later)

    expect(cut).toEqual([
      across,
      { translateY: down.translateY - travel.later * travel.scale.y },
      ...sizes,
    ])
  })

  it('is held at the start by a page pulled past its top', () => {
    const { travel } = travelling()

    expect(placeAt(travel, -40, 0)).toEqual(placeAt(travel, 0, 0))
  })

  it('makes up for a slot so tall that the title sits low in the row', () => {
    const bar = travelling({ slot: 100 })

    expect(bar.travel.lift).toBeLessThan(0)
    expect(bar.given.head - bar.travel.dock).toBeCloseTo(9)
    expect(drawnAt(bar, bar.travel.dock).baseline).toBeCloseTo(
      titleOf(bar).baseline,
    )
  })
})

describe('the change of titles', () => {
  it.each([
    ['lg', {}],
    ['md', { size: 'md' }],
    ['a subtitle', { subtitle: true }],
    ['larger text', { text: { large: 1.5, small: 1.3 } }],
    ['right to left', { isMirrored: true }],
  ] satisfies [string, Case][])(
    'is a step where the two are drawn alike, with %s',
    (_name, of) => {
      const bar = travelling(of)
      const { dock } = bar.travel

      expect(bar.travel.swap).toEqual({ from: dock, to: dock })
      for (const at of offsetsOf(bar, 0.25)) {
        expect(titleAt(bar.travel, at, 1)).toBe(at >= dock ? 1 : 0)
      }
    },
  )

  // The two roles differ by their letter spacing, which adds up over a line.
  it('is a step for a long line too, which each end spaces by its own', () => {
    const { travel } = travelling({
      leading: false,
      lines: ['Headline of one long li'],
      size: 'md',
      text: { large: 0.7, small: 0.7 },
      trailing: 0,
    })

    expect(travel.swap).toEqual({ from: travel.dock, to: travel.dock })
  })

  it.each([
    ['a later line', { lines: TWO }],
    ['later lines and a subtitle', { lines: THREE, subtitle: true }],
    ['an end the row cuts', { lines: TOO_LONG, trailing: WIDE }],
    ['a view as large at either end', { icon: 24 }],
  ] satisfies [string, Case][])(
    'is a short crossing from the dock on, with %s',
    (_name, of) => {
      const { travel } = travelling(of)
      const { from, to } = travel.swap

      expect(from).toBe(travel.dock)
      expect(to - from).toBeGreaterThanOrEqual(8)
      expect(to - from).toBeLessThanOrEqual(16)
      expect(titleAt(travel, from, 1)).toBe(0)
      expect(titleAt(travel, (from + to) / 2, 1)).toBeCloseTo(0.5)
      expect(titleAt(travel, to, 1)).toBe(1)
    },
  )

  it('waits for a button’s label, which leaves the headline in its place', () => {
    const { given, travel } = travelling()

    expect(titleAt(travel, given.head, 0)).toBe(0)
    expect(titleAt(travel, given.head, 0.9)).toBe(0)
    expect(titleAt(travel, given.head, 1)).toBe(1)
  })

  it.each([
    ['two lines', { lines: TWO }],
    ['three', { lines: THREE }],
    ['two and a subtitle', { lines: TWO, subtitle: true }],
    ['three and a subtitle', { lines: THREE, size: 'md', subtitle: true }],
    [
      'two over a title that grows by more',
      {
        lines: TWO,
        size: 'md',
        subtitle: true,
        text: { large: 1, small: 1.2 },
      },
    ],
    [
      'two of the largest text',
      { lines: TWO, text: { large: 1.75, small: 1.4 } },
    ],
  ] satisfies [string, Case][])(
    'has the later lines gone before they would leave the bar, with %s',
    (_name, of) => {
      const bar = travelling(of)
      const { lines, row } = known(bar.ends)
      const { given, travel } = bar

      const foot =
        row.height +
        (bar.ends.subtitle === undefined
          ? given.head
          : lines.y + bar.ends.subtitle.y)
      const seen = offsetsOf(bar).filter((at) => titleAt(travel, at, 1) < 1)
      expect(seen.length).toBeGreaterThan(0)
      for (const at of seen) {
        expect(drawnAt(bar, at).foot).toBeLessThanOrEqual(foot - at + 0.5)
      }
    },
  )
})

describe('words past the room', () => {
  it.each([
    ['left to right', false],
    ['right to left', true],
  ])(
    'go under a soft edge that is whole where it ends, %s',
    (_name, isMirrored) => {
      const bar = travelling({
        isMirrored,
        lines: TOO_LONG,
        trailing: WIDE,
      })
      const { patch } = bar.travel
      const { headline, large, small } = known(bar.ends)
      if (patch === undefined) {
        throw new TypeError('expected a patch')
      }
      const { xOf } = drawnAt(bar, bar.travel.early)
      const along = (at: number) => (isMirrored ? headline.width - at : at)
      const near = along(patch.start)
      const far = along(patch.start + patch.width)
      const solid = isMirrored ? near - patch.soft : near + patch.soft
      const end = isMirrored ? small.x : small.x + small.width

      expect(patch.isMirrored).toBe(isMirrored)
      expect(xOf(solid)).toBeCloseTo(end)
      expect(Math.abs(xOf(near) - end)).toBeCloseTo(24)
      // To the bar's own edge, past all the words.
      expect(xOf(far)).toBeCloseTo(isMirrored ? 0 : WINDOW)
      const last = xOf(
        isMirrored ? headline.width - large.widest : large.widest,
      )
      expect(isMirrored ? last < end : last > end).toBe(true)
    },
  )

  it('are a later line’s as well', () => {
    const lines = ['A', 'headline of lengths']

    expect(travelling({ lines, trailing: 150 }).travel.patch).toBeDefined()
  })

  it('have none where they fit', () => {
    expect(travelling().travel.patch).toBeUndefined()
    expect(travelling({ lines: TWO }).travel.patch).toBeUndefined()
  })
})

// The title's box is as wide as the row's lines it is in, so the two say the same
// of a bar as it is laid out today. Told apart by hand, either is enough.
describe('a title that is cut', () => {
  it('crosses over where its own box is narrower than its words', () => {
    const { copy, small } = known(barOf().ends)

    expect(copy.whole).toBeLessThan(small.width)
    expect(swapIn({}, copy.whole)).toBe(0)
    expect(swapIn({}, copy.whole - 1)).toBeGreaterThan(0)
  })

  it('crosses over where its words go past the room, however wide its box', () => {
    const of = { lines: TOO_LONG, trailing: WIDE }
    const { copy, small } = known(barOf(of).ends)

    expect(copy.whole).toBeGreaterThan(small.width)
    expect(swapIn(of, copy.whole + 1)).toBeGreaterThan(0)
  })
})

describe('words under a button’s label', () => {
  it.each([
    ['go under one that reaches them', ['A headline of a length'], true],
    ['do not where they end before it', ['Headline'], false],
  ])('%s', (_name, lines, expected) => {
    const { travel } = travelling({ labels: true, lines })

    expect(travel.isUnderLabels).toBe(expected)
    expect(travelling({ lines }).travel.isUnderLabels).toBe(false)
  })

  it('go under it without going past the room', () => {
    const { travel } = travelling({
      labels: true,
      lines: ['Headline of a room'],
    })

    expect(travel.isUnderLabels).toBe(true)
    expect(travel.patch).toBeUndefined()
  })
})

describe('the subtitle', () => {
  const SHOWN = 0.3
  const STEP = 0.25

  // For how much of the scroll the two are in sight, and neither, and the top
  // bar's is over the headline's letters. What the row covers is not in sight.
  function watch(of: Case) {
    const bar = travelling({ ...of, subtitle: true })
    const { ends, travel } = bar
    const { lines, row, small } = known(ends)
    const { smallSubtitle, smallSubtitleLines, subtitle, subtitleLines } = ends
    if (
      travel.small === undefined ||
      travel.subtitle === undefined ||
      smallSubtitle === undefined ||
      smallSubtitleLines === undefined ||
      subtitle === undefined ||
      subtitleLines === undefined
    ) {
      throw new TypeError('expected a subtitle at either end')
    }
    const letters =
      small.y +
      smallSubtitle.y +
      smallSubtitleLines.baseline -
      smallSubtitleLines.cap
    const seen = { both: 0, neither: 0, over: 0 }
    for (const at of offsetsOf(bar, STEP)) {
      const baseline =
        row.height + lines.y + subtitle.y + subtitleLines.baseline - at
      const own =
        partOf(baseline, row.height, row.height + subtitleLines.cap) *
        (1 - partOf(at, travel.subtitle.from, travel.subtitle.to))
      const top = partOf(at, travel.small.from, travel.small.to)
      seen.both += own > SHOWN && top > SHOWN ? STEP : 0
      seen.neither += own <= SHOWN && top <= SHOWN ? STEP : 0
      seen.over +=
        top > 0 && titleAt(travel, at, 1) < 1 && drawnAt(bar, at).ink > letters
          ? STEP
          : 0
    }
    return { ...bar, seen }
  }

  it.each([
    ['md', {}],
    ['lg', {}],
    ['md', { kicker: true }],
    ['lg', { kicker: true }],
    ['md', { text: { large: 1.3, small: 1.3 } }],
    ['lg', { text: { large: 1.6, small: 1.4 } }],
  ] satisfies ['lg' | 'md', Case][])(
    'is handed over within 4dp under one line at %s, with %j',
    (size, of) => {
      const { seen, travel } = watch({ ...of, size })

      expect(seen.neither).toBeLessThanOrEqual(4)
      expect(seen.both).toBeLessThanOrEqual(4)
      expect(seen.over).toBe(0)
      expect(travel.small?.to).toBeLessThanOrEqual(travel.dock)
    },
  )

  it.each([
    ['md', TWO],
    ['md', THREE],
    ['lg', TWO],
    ['lg', THREE],
  ] satisfies ['lg' | 'md', string[]][])(
    'is handed over within 7dp under several lines at %s, with %j',
    (size, lines) => {
      const { seen, travel } = watch({ lines, size })

      expect(seen.both).toBeLessThanOrEqual(7)
      expect(seen.neither).toBeLessThanOrEqual(4)
      expect(seen.over).toBe(0)
      expect(travel.small?.from).toBeGreaterThanOrEqual(travel.swap.to)
    },
  )

  it('waits for later lines beside a slot taller than the bar', () => {
    const { travel } = travelling({ lines: TWO, slot: 104, subtitle: true })

    expect(travel.small?.from).toBeGreaterThanOrEqual(travel.swap.to)
  })

  it('waits longer under a capital letter with an accent', () => {
    const { ends, given, travel } = travelling({ size: 'md', subtitle: true })
    const { smallSubtitleLines } = ends
    if (smallSubtitleLines === undefined) {
      throw new TypeError('expected a subtitle')
    }
    const accented = travelBetween(
      {
        ...ends,
        smallSubtitleLines: { ...smallSubtitleLines, isAccented: true },
      },
      given,
    )

    expect(accented?.small?.from).toBeGreaterThan(travel.small?.from ?? 0)
  })

  it('has none to hand over in a bar without one', () => {
    const { travel } = travelling()

    expect(travel.small).toBeUndefined()
    expect(travel.subtitle).toBeUndefined()
  })
})

describe('a headline that stays', () => {
  it.each([
    'copy',
    'headline',
    'large',
    'leading',
    'lines',
    'probe',
    'row',
    'small',
    'smallLines',
    'smallSubtitle',
    'smallSubtitleLines',
    'smallTitle',
    'subtitle',
    'subtitleLines',
    'trailing',
  ] as const)('does until the bar knows its %s', (name) => {
    const { ends, given } = barOf({ subtitle: true })

    expect(travelBetween(ends, given)).toBeDefined()
    expect(travelBetween({ ...ends, [name]: undefined }, given)).toBeUndefined()
  })

  it('does where one sees through the bar and words go past the room', () => {
    const spills = { lines: TOO_LONG, trailing: WIDE }
    expect(sheer({})).toBeDefined()
    expect(sheer(spills)).toBeUndefined()
    expect(sheer({ labels: true })).toBeUndefined()
  })

  it('does where the words would pass the bar’s own edge', () => {
    const { ends, given } = barOf({
      lines: ['A', 'headline of a length'],
      size: 'md',
      text: { large: 1, small: 1.5 },
    })

    expect(travelBetween(ends, given)).toBeUndefined()
  })

  it('does where the later lines have no 8dp to go in', () => {
    const { ends, given } = barOf({
      lines: TWO,
      size: 'md',
      subtitle: true,
      text: { large: 1, small: 1.75 },
    })

    expect(travelBetween(ends, given)).toBeUndefined()
  })
})

// Such words start at the far end of their line, where a cut or a second line
// leaves other letters at each end.
describe('words of the other direction than the bar’s', () => {
  it.each([
    ['left to right in a bar right to left', true],
    ['right to left in a bar left to right', false],
  ])('travel whole on one line alone, %s', (_name, isMirrored) => {
    const wayOf = (of: Case) => {
      const { ends, given } = barOf({ foreign: true, isMirrored, ...of })
      return travelBetween(ends, given)
    }

    expect(wayOf({})).toEqual(travelling({ isMirrored }).travel)
    expect(wayOf({ lines: TOO_LONG, trailing: WIDE })).toBeUndefined()
    expect(wayOf({ lines: TWO })).toBeUndefined()
    // Of its own direction it goes on doing both.
    expect(
      wayOf({ foreign: false, lines: TOO_LONG, trailing: WIDE }),
    ).toBeDefined()
    expect(wayOf({ foreign: false, lines: TWO })).toBeDefined()
  })
})

describe('the lines of a text', () => {
  const line = {
    ascender: 40,
    capHeight: 30,
    descender: 12,
    height: 52,
    text: 'Headline',
    width: 100,
    x: 0,
    xHeight: 20,
    y: 0,
  }

  it('are read where the platform says enough of them', () => {
    expect(
      linesOf([line, { ...line, height: 50, text: 'too', width: 60, y: 52 }]),
    ).toEqual({
      baseline: 40,
      cap: 30,
      count: 2,
      descent: 12,
      isAccented: false,
      isRightToLeft: false,
      last: 50,
      letters: 11,
      whole: 160,
      widest: 100,
    })
  })

  it.each(['É', 'E\u0301'])('have an accent on a capital %s', (text) => {
    expect(linesOf([{ ...line, text }])?.isAccented).toBe(true)
    expect(linesOf([{ ...line, text: text.toLowerCase() }])?.isAccented).toBe(
      false,
    )
  })

  it.each([
    ['כותרת', true],
    ['عنوان', true],
    ['12 כותרת', true],
    ['📅 כותרת Headline', true],
    ['\u200fHeadline', true],
    ['Headline כותרת', false],
    ['見出し כותרת', false],
    ['Überschrift', false],
    ['$1,245.32', false],
    ['١٢', false],
    ['', false],
  ])('run the way of the first letter with one, as %j', (text, expected) => {
    expect(linesOf([{ ...line, text }])?.isRightToLeft).toBe(expected)
  })

  it('run the way of a later line where the first has no letter', () => {
    const lines = [
      { ...line, text: '12 ' },
      { ...line, text: 'כותרת' },
    ]

    expect(linesOf(lines)?.isRightToLeft).toBe(true)
  })

  // React Native keeps the lines it has measured whatever way they are set.
  it('are the same wherever the platform says they start', () => {
    expect(linesOf([{ ...line, x: 227 }])).toEqual(linesOf([line]))
  })

  it('are none where it draws none, or says too little', () => {
    const { ascender: _ascender, ...without } = line

    expect(linesOf([])).toBeUndefined()
    expect(linesOf([{ ...line, width: 0 }])).toBeUndefined()
    expect(linesOf([{ ...line, capHeight: 0 }])).toBeUndefined()
    // @ts-expect-error -- what a platform that leaves one out hands over
    expect(linesOf([without])).toBeUndefined()
  })
})
