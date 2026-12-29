import type { TextLayoutEvent } from 'react-native'

// How far a collapsing bar's headline travels, and where: from its place in the
// page head to the title of the top bar, as one title that shrinks on its way,
// as kanso-ui's does. It is a shared-element transition whose progress is how
// far the page has scrolled, never a clock. Both ends are laid out by the bar
// as they are without it. This reads where the platform drew them and works out
// what takes the one onto the other; the bar draws it, by transforms and
// opacities alone, from the scroll's one value on the UI thread.
//
// - **The headline moves, and the top bar's title only takes its place.** The
//   bar so ends as it always has, whatever the headline: on one line, cut at its
//   end, in the room between the slots. Where the two are the same words in one
//   place they change in a step: letters drawn twice are heavier, since their
//   soft edges add up, and letters part drawn are lighter.
// - **It hangs from the start of its first baseline**, the one point the two
//   ends share whatever their type.
// - **It has a factor for each axis.** Its height goes by the two type sizes as
//   they were drawn, since Android grows a large text by less than a small one
//   and the top bar's stops growing at 1.4. Its width goes by the words as each
//   end sets them, since the two roles differ in letter spacing: by the type
//   size alone a long line would end some dp off.
// - **It is small, and in its column, before it reaches the controls**, and
//   until its baseline is the title's it rises with the page and no more.
// - **Words that do not fit beside the controls fade as it shrinks**, behind a
//   patch in the bar's colour that starts softly at the end of the room. A bar
//   one sees through has no colour to do that with.
// - **Later lines are gone before they would leave the bar**, or reach the
//   subtitle coming up under them. Where there is no time for that, or the words
//   would pass the bar's own edge, it does not travel.
// - **Words of the other direction than the bar's travel only whole**, on one
//   line. They are aligned to the bar's start and read from its end, so the
//   letters a cut or a second line leaves there are others at each end.
//
// Material's CollapsingTextHelper does the same on Android: it moves and scales
// one text between two measured places, and blends two layouts only where their
// lines differ. It draws the end of its travel itself, where this hands over.
//
// Lengths are in dp and places are physical, as transforms are. Down is from the
// top of the bar's row, and an offset is how far the bar has collapsed.

/** A view's box in the one that holds it, as a layout event gives it. */
type Box = {
  readonly height: number
  readonly width: number
  readonly x: number
  readonly y: number
}

/** The bar's two ends as they were drawn, where each has been. */
type Ends = {
  /** The headline in the top bar's type, in a room that no words fill. */
  readonly copy?: Lines
  /** The headline's own box in the page head's lines. */
  readonly headline?: Box
  /** The headline as the page head draws it. */
  readonly large?: Lines
  readonly leading?: Box
  /** The headline and its subtitle, in the page head. */
  readonly lines?: Box
  /** A view of no height at the start of the row. */
  readonly probe?: Box
  readonly row?: Box
  /** The top bar's two lines, in the row. */
  readonly small?: Box
  /** The headline as the top bar draws it. */
  readonly smallLines?: Lines
  /** The top bar's subtitle, in its two lines. */
  readonly smallSubtitle?: Box
  readonly smallSubtitleLines?: Lines
  /** The top bar's title, in its two lines. */
  readonly smallTitle?: Box
  /** The page's own subtitle, in the page head's lines. */
  readonly subtitle?: Box
  readonly subtitleLines?: Lines
  readonly trailing?: Box
}

/** What the bar says of itself, beside what was drawn. */
type Given = {
  readonly hasLeading: boolean
  readonly hasSubtitle: boolean
  readonly hasTrailing: boolean
  /** How much of the bar the scroll takes. */
  readonly head: number
  /** Whether what is behind the bar shows through its colour. */
  readonly isSheer: boolean
  /** How wide the labels that the buttons give up are together. */
  readonly labels: number
  /** The letter spacing of each end, as it grows with the text size. */
  readonly tracking: { readonly large: number; readonly small: number }
}

/** What is read of a text's lines. */
type Lines = {
  /** The first line's baseline, from the text's top. */
  readonly baseline: number
  /** How tall a capital letter is, by which two sizes of a face compare. */
  readonly cap: number
  readonly count: number
  /** How far the first line goes under its baseline. */
  readonly descent: number
  /** Whether any of it has a capital letter with an accent. */
  readonly isAccented: boolean
  /** Whether its words run right to left, whichever way it is laid out. */
  readonly isRightToLeft: boolean
  /** The last line's height. */
  readonly last: number
  /** The letters it has. */
  readonly letters: number
  /** How wide its words would be on one line. */
  readonly whole: number
  /** Its widest line. */
  readonly widest: number
}

/** The patch over the words that go past the room, in the headline's own dp. */
type Patch = {
  readonly isMirrored: boolean
  /** How much of its width the soft edge takes. */
  readonly soft: number
  /**
   * How far it is from where the headline starts, the same either way it is laid
   * out: an app that runs right to left swaps a view's `left` for its `right`.
   */
  readonly start: number
  readonly width: number
}

type Span = { readonly from: number; readonly to: number }

/** What the bar draws a headline on its way from. */
type Travel = {
  /** Where the headline's first baseline is the title's. */
  readonly dock: number
  /** Where it has the title's size and column. */
  readonly early: number
  /** Whether its words go under the buttons while they have their labels. */
  readonly isUnderLabels: boolean
  /** What the headline has under its first line. */
  readonly later: number
  /** How far it rises past the page, where the page leaves it short. */
  readonly lift: number
  /** The start of its first baseline, in its own box. */
  readonly origin: { readonly x: number; readonly y: number }
  readonly patch: Patch | undefined
  readonly scale: { readonly x: number; readonly y: number }
  /** How far it goes sideways. */
  readonly shift: number
  /** Where the top bar's subtitle comes in. */
  readonly small: Span | undefined
  /** Where the page's own subtitle goes. */
  readonly subtitle: Span | undefined
  /** Where the title takes over: one offset, or from the first of it. */
  readonly swap: Span
}

// The least of the scroll left once the headline is in the title's place.
const SWAP = 8

// How much of the way up the headline takes to shrink and to move aside, at the
// most. It is quicker where it would reach the slots' controls before that.
const EARLY = 0.62

// How it does: most of it at first, and never past its end.
const EASE = 1.7

// The length of the change where the two hold other words past the headline's
// first line. A step would be seen there, so they cross.
const CROSSING = 16

// How far before the end of the room the words that go past it begin to fade.
const SOFT = 24

// How far the title's words may end from the headline's before the two are seen
// as two, as with an icon that is as large in one as in the other.
const SAME = 3

// How much of the last line of the page's own subtitle the top bar has yet to
// cover as its own begins to come in, and as what is left of it begins to fade.
const COMES = 0.75
const FADES = 0.25

// The least of the scroll the top bar's subtitle comes in over, and the most
// under a headline of one line, whose own subtitle has gone by then.
const LEAST_ARRIVAL = 2
const SINGLE_ARRIVAL = 4

// How far above its baseline a line of small text draws, in capital letters'
// heights: a tall small letter, or an accent on a capital one.
const TALL = 1.1
const ACCENTED = 1.3

// A capital letter and its accent, taken apart.
const ACCENT = /[A-Z][\u0300-\u036f]/u

// Words whose first letter is one of a script that runs right to left. The
// platforms set a text by its first letter that has a direction, whatever the
// layout's own, and say nothing of it with the lines. Figures, marks and emoji
// have none, and words without any letter run left to right.
const RIGHT_TO_LEFT =
  /^[^A-Za-z\u{00aa}\u{00b5}\u{00ba}\u{00c0}-\u{00d6}\u{00d8}-\u{00f6}\u{00f8}-\u{02b8}\u{0370}-\u{0590}\u{0904}-\u{1fff}\u{200e}\u{2c00}-\u{d7ff}\u{f900}-\u{fb1c}\u{ff21}-\u{ffdc}\u{10000}-\u{107ff}\u{11003}-\u{1e7ff}\u{20000}-\u{3ffff}]*[\u{05be}-\u{064a}\u{066d}-\u{06ef}\u{06fa}-\u{08c7}\u{200f}\u{fb1d}-\u{fdff}\u{fe70}-\u{fefc}\u{10800}-\u{10fff}\u{1e800}-\u{1efff}]/u

// How far short of the whole collapse a page may come to rest, by the slack
// `useAppBarCollapse` leaves the room at a page's end.
const REST = 1

/**
 * Where the page's own subtitle goes and the top bar's comes in. The one goes
 * under the foot of the top bar by itself, and the other follows how much of its
 * last line, which `line` is the way of, is covered. The top bar's never comes
 * in over the headline, which is clear of its place from `clear`. One of a
 * single line is so just before it stands on the title, at `dock`, and has its
 * subtitle whole under it by then; one of several says no `dock`.
 */
function handOver(
  line: Span,
  {
    clear,
    dock,
    end,
  }: {
    readonly clear: number
    readonly dock: number | undefined
    readonly end: number
  },
): Record<'small' | 'subtitle', Span> {
  const length = line.to - line.from
  const comes =
    dock === undefined
      ? line.to - length * COMES
      : Math.min(line.to - length / 2, dock - SINGLE_ARRIVAL)
  const from = Math.min(Math.max(comes, clear), end - LEAST_ARRIVAL)
  const whole =
    dock === undefined ? line.to : Math.min(dock, from + SINGLE_ARRIVAL)
  return {
    small: { from, to: Math.min(Math.max(whole, from + LEAST_ARRIVAL), end) },
    subtitle: { from: line.to - length * FADES, to: line.to },
  }
}

/** Whether the bar is laid out right to left, which a view may set for it. */
function isMirroredBy({ probe, row }: Ends): boolean {
  return probe !== undefined && row !== undefined && probe.x > row.width / 2
}

/** A text's lines, or nothing where the platform says too little of them. */
function linesOf(
  lines: TextLayoutEvent['nativeEvent']['lines'],
): Lines | undefined {
  const first = lines.at(0)
  const last = lines.at(-1)
  if (first === undefined || last === undefined) {
    return undefined
  }
  const { ascender, capHeight, descender, height, width, y } = first
  const widths = lines.map((line) => line.width)
  const isKnown =
    [ascender, descender, y, ...widths].every((value) =>
      Number.isFinite(value),
    ) && [capHeight, height, width].every((value) => value > 0)
  return isKnown
    ? {
        baseline: y + ascender,
        cap: capHeight,
        count: lines.length,
        descent: descender,
        isAccented: lines.some(({ text }) =>
          ACCENT.test(text.normalize('NFD')),
        ),
        isRightToLeft: RIGHT_TO_LEFT.test(
          lines.map(({ text }) => text).join(''),
        ),
        last: last.height,
        letters: lines.reduce((sum, { text }) => sum + text.length, 0),
        // Android counts the space a line breaks at in its width, so the lines
        // come to the words on one line.
        whole: widths.reduce((sum, value) => sum + value, 0),
        widest: Math.max(...widths),
      }
    : undefined
}

// Before what calls it, since a worklet is a value there and holds what it calls
// as it is made.
/** How far `at` is from one point to another, held between 0 and 1. */
function partOf(at: number, from: number, to: number): number {
  'worklet'
  if (to <= from) {
    return at >= from ? 1 : 0
  }
  return Math.min(Math.max((at - from) / (to - from), 0), 1)
}

/** The patch from where the words begin to fade to the bar's own edge. */
function patchOver({
  aside,
  edge,
  isMirrored,
  room,
  scale,
}: {
  readonly aside: number
  readonly edge: number
  readonly isMirrored: boolean
  readonly room: number
  readonly scale: Travel['scale']
}): Patch {
  const soft = Math.max(0, Math.min(SOFT, room - aside)) / scale.x
  const at = Math.max(0, room - aside) / scale.x - soft
  const width = Math.max(0, (edge - aside) / scale.x - at)
  return {
    isMirrored,
    soft: Math.min(soft, width),
    start: at,
    width,
  }
}

/**
 * The headline's transform once the bar has collapsed by `at`, from its box's
 * top left corner. `cut` is how much of its foot its box is moved up to leave
 * out, for what it holds to be moved down by.
 */
function placeAt(
  { dock, early, lift, origin, scale, shift }: Travel,
  at: number,
  cut: number,
) {
  'worklet'
  const done = 1 - (1 - partOf(at, 0, early)) ** EASE
  const x = 1 + (scale.x - 1) * done
  const y = 1 + (scale.y - 1) * done
  return [
    { translateX: shift * done + (1 - x) * origin.x },
    {
      translateY:
        lift * done + Math.max(0, at - dock) + (1 - y) * origin.y - cut * y,
    },
    { scaleX: x },
    { scaleY: y },
  ] as const
}

/**
 * How much of the top bar's title is drawn, and the headline is the rest of it.
 * `seen` is how much of it the buttons' labels leave: a headline of the same
 * words stands in its place until that is all of it, and they change in a step.
 */
function titleAt({ swap }: Travel, at: number, seen: number): number {
  'worklet'
  const arrived = partOf(at, swap.from, swap.to)
  if (swap.to > swap.from) {
    return arrived * seen
  }
  return seen < 1 ? 0 : arrived
}

/**
 * How the headline gets from one end to the other, or nothing where the two have
 * not been drawn yet or it cannot be drawn right.
 */
function travelBetween(ends: Ends, given: Given): Travel | undefined {
  const { copy, headline, large, lines, probe, row, small } = ends
  const { smallLines, smallTitle } = ends
  if (
    copy === undefined ||
    headline === undefined ||
    large === undefined ||
    lines === undefined ||
    probe === undefined ||
    row === undefined ||
    small === undefined ||
    smallLines === undefined ||
    smallTitle === undefined ||
    (given.hasLeading && ends.leading === undefined) ||
    (given.hasTrailing && ends.trailing === undefined) ||
    row.height <= 0
  ) {
    return undefined
  }
  const isMirrored = isMirroredBy(ends)
  // Words start at the edge of their box. Where a line says it starts is not
  // read: React Native keeps the lines it has measured by their words and room
  // and not by their direction, so it can say where they started in the other.
  const startOf = (box: Box) => (isMirrored ? box.width : 0)
  const origin = { x: startOf(headline), y: large.baseline }
  const start = lines.x + headline.x + origin.x
  const shift = small.x + smallTitle.x + startOf(smallTitle) - start
  // The same lengths along the line, from the headline's start.
  const aside = isMirrored ? -shift : shift
  const room = isMirrored ? start - small.x : small.x + small.width - start
  const edge = isMirrored ? start : row.width - start
  const scale = { x: copy.whole / large.whole, y: smallLines.cap / large.cap }

  const top = row.height + lines.y + headline.y
  const from = top + large.baseline
  const to = small.y + smallTitle.y + smallLines.baseline
  const way = from - to
  // Where the headline is in the title's place, with some scroll left to change
  // over in. A slot much taller than the title leaves less than that, and there
  // the headline makes up for it on its way.
  const end = given.head - REST
  const dock = Math.min(way, end - SWAP)
  if (dock <= 0) {
    return undefined
  }
  // Where the headline, at its small size, would reach the slots' controls.
  const foot = Math.max(
    0,
    ...[
      given.hasLeading ? ends.leading : undefined,
      given.hasTrailing ? ends.trailing : undefined,
    ].map((slot) => (slot === undefined ? 0 : slot.y + slot.height)),
  )
  const reaches = from - foot - large.baseline * scale.y
  const early = Math.max(1, Math.min(dock * EARLY, reaches))

  const own = given.hasSubtitle ? ends.subtitle : undefined
  const under = own === undefined ? undefined : row.height + lines.y + own.y
  // Where the last of its lines, docked, would meet what comes up under it: the
  // subtitle, or the foot of the bar. A headline of one line is in the top bar.
  const below = (headline.height - large.baseline) * scale.y
  const crosses = (under ?? row.height + given.head) - (to + below)
  const isSingle = large.count === 1
  const last = isSingle ? end : Math.min(end, crosses)
  const goes = aside + large.widest * scale.x
  const spills = goes > room + 0.5
  const isCut = spills || copy.whole > smallTitle.width + 0.5
  if (
    (!isSingle && crosses < dock + SWAP) ||
    goes > edge + 0.5 ||
    (given.isSheer && (spills || given.labels > 0)) ||
    (large.isRightToLeft !== isMirrored && (isCut || !isSingle))
  ) {
    return undefined
  }

  // Two roles of one face differ by their letter spacing alone, so anything else
  // is something the title does not draw smaller, such as an icon.
  const apart =
    copy.whole -
    large.whole * scale.y -
    copy.letters * (given.tracking.small - given.tracking.large * scale.y)
  const isOther = !isSingle || isCut || Math.abs(apart) > SAME
  const swap = {
    from: dock,
    to: isOther ? Math.min(last, dock + CROSSING) : dock,
  }

  const travel: Travel = {
    dock,
    early,
    isUnderLabels: given.labels > 0 && goes > room - given.labels + 0.5,
    later: headline.height * (1 - 1 / large.count),
    lift: dock - way,
    origin,
    patch: spills
      ? patchOver({ aside, edge, isMirrored, room, scale })
      : undefined,
    scale,
    shift,
    small: undefined,
    subtitle: undefined,
    swap,
  }
  if (!given.hasSubtitle) {
    return travel
  }
  const { smallSubtitle, smallSubtitleLines, subtitleLines } = ends
  if (
    own === undefined ||
    under === undefined ||
    smallSubtitle === undefined ||
    smallSubtitleLines === undefined ||
    subtitleLines === undefined
  ) {
    return undefined
  }
  // From the end of the shrinking the headline comes up a dp for each of the
  // scroll, until what hangs under its line is past the subtitle's letters.
  const letters =
    small.y +
    smallSubtitle.y +
    smallSubtitleLines.baseline -
    smallSubtitleLines.cap * (smallSubtitleLines.isAccented ? ACCENTED : TALL)
  const past = dock + to + large.descent * scale.y - letters
  // An offset meets the foot of the row by what is that far under it.
  const covered = under + own.height - row.height
  return {
    ...travel,
    ...handOver(
      { from: covered - subtitleLines.last, to: covered },
      {
        clear: isSingle ? Math.max(early, Math.min(dock, past)) : swap.to,
        dock: isSingle ? dock : undefined,
        end,
      },
    ),
  }
}

function traced(ends: Ends, given: Given): Travel | undefined {
  const way = travelBetween(ends, given)
  // @ts-expect-error -- probe
  globalThis.__probe?.({ ends, given, impl: 'now', way: way ?? null })
  return way
}

export { isMirroredBy, linesOf, partOf, placeAt, SOFT, titleAt, traced as travelBetween }
export type { Box, Ends, Given, Lines, Patch, Span, Travel }
