import type { TextLayoutEvent } from 'react-native'

import type { Ends, Given } from '../components/app-bar/travel'

import { linesOf } from '../components/app-bar/travel'
import { scopeFor } from '../theme/scope'

// A collapsing app bar as a platform would lay it out and report it, for the
// tests of a headline that travels. Its boxes are by the sizes the component
// gives it and its text is in a face of its own, since Jest draws none; what a
// device draws is a device's to say.

const { spacing, typography } = scopeFor('light', {}).theme

const ROW = 56
const TARGET = 48
const INSET = spacing.kansoLg
// A target's glyph, rather than its edge, is at the inset.
const SLOT = INSET - 12
const GAP = spacing.kansoXs
const WINDOW = 360

// The face: how far it goes over its baseline and under it, how tall a capital
// is and how wide a letter, for each of its size.
const OVER = 0.97
const UNDER = 0.24
const CAP = 0.73
const LETTER = 0.52

// How wide the labels of the slot's buttons are together.
const LABELS = 72

type Bar = {
  readonly boxes: Pick<Ends, BoxName>
  readonly ends: Ends
  readonly given: Given
  readonly texts: Readonly<Record<TextName, ReportedLines | undefined>>
}

type BoxName = Exclude<keyof Ends, TextName>

type Case = {
  /** Whether the words run the other way than the bar is laid out. */
  readonly foreign?: boolean
  /** How wide a view among the words is, which is as wide at any size. */
  readonly icon?: number
  readonly isMirrored?: boolean
  readonly isSheer?: boolean
  readonly kicker?: boolean
  readonly labels?: boolean
  readonly leading?: boolean
  /** The headline's lines in the page head. */
  readonly lines?: readonly string[]
  readonly size?: 'lg' | 'md'
  /** How tall the slots are. */
  readonly slot?: number
  readonly subtitle?: boolean
  /** How much a text of each end grows. */
  readonly text?: { readonly large: number; readonly small: number }
  /** How wide the trailing slot is. */
  readonly trailing?: number
}

type ReportedLines = TextLayoutEvent['nativeEvent']['lines']

type Role = 'tBodySmall' | 'tDisplay' | 'tHeadline' | 'tSection'

type TextName =
  | 'copy'
  | 'large'
  | 'smallLines'
  | 'smallSubtitleLines'
  | 'subtitleLines'

type Words = {
  readonly box: { readonly height: number; readonly width: number }
  readonly lines: ReportedLines
}

// The bar of a case as it would be laid out, and as it would report it.
function barOf({
  foreign = false,
  icon = 0,
  isMirrored = false,
  isSheer = false,
  kicker = false,
  labels = false,
  leading = true,
  lines = ['Headline'],
  size = 'lg',
  slot = TARGET,
  subtitle = false,
  text = { large: 1, small: 1 },
  trailing = TARGET,
}: Case = {}): Bar {
  const from = leading ? SLOT + TARGET + GAP : INSET
  const until = trailing > 0 ? SLOT + trailing + GAP : INSET
  const room = WINDOW - from - until
  const measure = WINDOW - INSET * 2
  const mirror = (x: number, width: number, whole: number) =>
    isMirrored ? whole - x - width : x
  const words = (
    said: readonly string[],
    role: Role,
    scale: number,
    width: number,
  ) =>
    setIn(isMirrored === foreign ? said : said.map(hebrewOf), role, {
      icon,
      isMirrored,
      scale,
      width,
    })

  const joined = lines.join(' ')
  const large = words(
    lines,
    size === 'lg' ? 'tDisplay' : 'tHeadline',
    text.large,
    measure,
  )
  const title = words([joined], 'tSection', text.small, room)
  const copy = words([joined], 'tSection', text.small, 1e4)
  const under = setIn(['Supporting line'], 'tBodySmall', {
    icon: 0,
    isMirrored,
    scale: text.large,
    width: measure,
  })
  const smallUnder = setIn(['Supporting line'], 'tBodySmall', {
    icon: 0,
    isMirrored,
    scale: text.small,
    width: room,
  })
  const gap = spacing.kanso2xs
  const smallHeight =
    title.box.height + (subtitle ? gap + smallUnder.box.height : 0)
  const top = spacing.kansoSm + (kicker ? typography.tLabelLineHeight + gap : 0)
  const block = large.box.height + (subtitle ? gap + under.box.height : 0)
  const rowHeight = Math.max(ROW, smallHeight, slot)
  const slotAt = (x: number, width: number) => ({
    height: slot,
    width,
    x: mirror(x, width, WINDOW),
    y: (rowHeight - slot) / 2,
  })

  const texts = {
    copy: copy.lines,
    large: large.lines,
    smallLines: title.lines,
    smallSubtitleLines: subtitle ? smallUnder.lines : undefined,
    subtitleLines: subtitle ? under.lines : undefined,
  }
  const boxes = {
    headline: { ...large.box, x: 0, y: 0 },
    leading: leading ? slotAt(SLOT, TARGET) : undefined,
    lines: { height: block, width: measure, x: INSET, y: top },
    probe: { height: 0, width: 0, x: isMirrored ? WINDOW : 0, y: 0 },
    row: { height: rowHeight, width: WINDOW, x: 0, y: 0 },
    small: {
      height: smallHeight,
      width: room,
      x: mirror(from, room, WINDOW),
      y: (rowHeight - smallHeight) / 2,
    },
    smallSubtitle: subtitle
      ? { ...smallUnder.box, x: 0, y: title.box.height + gap }
      : undefined,
    smallTitle: { ...title.box, x: 0, y: 0 },
    subtitle: subtitle
      ? { ...under.box, x: 0, y: large.box.height + gap }
      : undefined,
    trailing:
      trailing > 0 ? slotAt(WINDOW - SLOT - trailing, trailing) : undefined,
  }

  return {
    boxes,
    ends: {
      ...boxes,
      copy: linesOf(texts.copy),
      large: linesOf(texts.large),
      smallLines: linesOf(texts.smallLines),
      smallSubtitleLines: linesOf(texts.smallSubtitleLines ?? []),
      subtitleLines: linesOf(texts.subtitleLines ?? []),
    },
    given: {
      hasLeading: leading,
      hasSubtitle: subtitle,
      hasTrailing: trailing > 0,
      head: top + block + spacing.kanso2xl,
      isSheer,
      labels: labels ? LABELS : 0,
      tracking: {
        large:
          typography[size === 'lg' ? 'tDisplayTracking' : 'tHeadlineTracking'] *
          text.large,
        small: typography.tSectionTracking * text.small,
      },
    },
    texts,
  }
}

// As many letters that run right to left.
function hebrewOf(text: string): string {
  return text.replaceAll(/[a-z]/giu, 'א')
}

// Lines set in a role, in a room that cuts one that is too wide.
function setIn(
  said: readonly string[],
  role: Role,
  {
    icon,
    isMirrored,
    scale,
    width,
  }: {
    readonly icon: number
    readonly isMirrored: boolean
    readonly scale: number
    readonly width: number
  },
): Words {
  const size = typography[`${role}Size`] * scale
  const height = typography[`${role}LineHeight`] * scale
  const tracking = typography[`${role}Tracking`] * scale
  const baseline = (height - (OVER + UNDER) * size) / 2 + OVER * size
  const lines = said.map((text, index) => {
    const wide = Math.min(
      width,
      text.length * (LETTER * size + tracking) + (index === 0 ? icon : 0),
    )
    return {
      ascender: baseline,
      capHeight: CAP * size,
      descender: height - baseline,
      height,
      text,
      width: wide,
      x: isMirrored ? width - wide : 0,
      xHeight: 0.5 * size,
      y: index * height,
    }
  })
  return { box: { height: height * said.length, width }, lines }
}

export { barOf, CAP, TARGET, UNDER, WINDOW }
export type { Bar, Case }
