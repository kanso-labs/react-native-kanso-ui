import type { ComponentRef, ReactElement, Ref } from 'react'
import type { TextProps as NativeTextProps } from 'react-native'

import { Text as NativeText, StyleSheet } from 'react-native'

import { useLocaleOf } from '../../i18n/provider'
import { useTheme } from '../../theme/scope'
import { themedStyles } from '../../theme/styles'

// kanso-ui's Highlight: the term a person searched for, marked wherever it
// occurs in a result's text. Kanso's search results draw it, and no Material
// Design page carries one: the nearest is a search view's list, whose text
// this sits inside, so the part draws only the mark and takes every other
// property of its type from the text around it.
//
// It is a part of its own rather than a `query` prop on Text and ListItem,
// as on web: both take nodes rather than strings, and one part reaches every
// place a result's text lands, a ListItem's headline and supporting line, a
// table cell, a link.
//
// **Matching is the locale's**, through `Intl.Collator` in the
// I18nProvider's locale, at `sensitivity: 'base'`, so case and accents are
// ignored and a locale that keeps two letters apart keeps them apart: "cafe"
// marks "Café". The text is compared as it stands, window by window, so what
// is marked is the text as written. A window is counted in whole characters
// as a person reads them, so a decomposed "Café" is four, as the composed one
// is, and an emoji with a skin tone, a joined family, a flag, a keycap or a
// decomposed Hangul syllable is one, never split by a mark; one a character
// longer and one shorter are tried too, which takes in a soft hyphen or
// another character the collator ignores, and "ß" against "ss". The query is
// split at white space. A term is marked wherever it occurs, its own
// overlapping repeats at the first, so "ana" marks "ana" once in "banana",
// and terms that meet or overlap each other are drawn as one mark. It needs
// nothing Hermes lacks: `Intl.Collator`, and a RegExp's `u` flag with the
// `\p{M}` property escape.
//
// **Each mark is a nested Text run**, the accent's soft fill with its text in
// on-accent-soft, underlined, at the weight of the text around it. The
// underline is the cue that rests on neither colour nor the font: a marked run
// is told apart where its fill cannot be seen, in grey or on a ground near the
// fill. React Native sets no thickness or offset for the line, so it is the
// platform's own. The fill is not held to 3:1 against the page, as on web: it
// is the soft accent by design, and the text on it is held to 4.5:1.
//
// **Its corners are web's alone.** iOS and Android draw a nested run's fill
// but take no corner radius or padding on it, so the mark is square there;
// React Native Web draws a span, which takes web's 4dp `kanso-xs` corners
// and 1dp of room either side.
//
// **Nothing is read around the mark.** The runs are part of one string, so a
// screen reader reads the text once, as it would without the part. There are
// no forced colours outside the web.

// What carries on from a character in the same cluster: a combining mark,
// which takes in the variation selectors and a keycap's enclosing mark; a
// skin-tone modifier; a tag character, of a subdivision flag; a conjoining
// Hangul vowel or final, so decomposed Hangul matches composed; and a
// zero-width joiner with the character it joins. kanso-ui's own pattern.
const CONTINUES = String.raw`(?:\p{M}|[\u{1F3FB}-\u{1F3FF}\u{E0020}-\u{E007F}\u1160-\u11FF\uD7B0-\uD7FF]|\u200D\P{M})`

// One character as a person reads it, kept whole without Intl.Segmenter,
// which Hermes lacks: a pair of regional indicators, which is a flag, a
// character, or marks with nothing before them, each with what carries on
// from it.
const CLUSTER = new RegExp(
  String.raw`[\u{1F1E6}-\u{1F1FF}]{2}${CONTINUES}*|\P{M}${CONTINUES}*|\p{M}${CONTINUES}*`,
  'gu',
)

const WHITE_SPACE = /\s+/u

const collators = new Map<string, Intl.Collator>()

const stylesOf = themedStyles(({ colors, radii }) =>
  StyleSheet.create({
    mark: {
      backgroundColor: colors.accentSoft,
      borderRadius: radii.kansoXs,
      color: colors.onAccentSoft,
      paddingHorizontal: 1,
      textDecorationLine: 'underline',
    },
  }),
)

type HighlightProps = Omit<NativeTextProps, 'children'> & {
  /**
   * The text to draw. A string, so the matches can be found and marked
   * inside it.
   */
  readonly children: string
  /**
   * What the person typed. Split at white space into terms, each marked
   * wherever it occurs, ignoring case and accents in the I18nProvider's
   * locale. An empty query draws the text alone.
   */
  readonly query: string
  readonly ref?: Ref<ComponentRef<typeof NativeText>>
}

/** The offsets each cluster of `text` starts and ends at. */
function clustersOf(text: string) {
  return [...text.matchAll(CLUSTER)].map((match) => ({
    end: match.index + match[0].length,
    start: match.index,
  }))
}

/** The collator for `locale`, built once and kept. */
function collatorOf(locale: string) {
  const known = collators.get(locale)
  if (known !== undefined) {
    return known
  }
  const collator = new Intl.Collator(locale, {
    sensitivity: 'base',
    usage: 'search',
  })
  collators.set(locale, collator)
  return collator
}

/**
 * Draws a result's text with the searched-for term marked inside it.
 *
 * ```tsx
 * <ListItem supporting={<Highlight query={query}>{note}</Highlight>}>
 *   <Highlight query={query}>{title}</Highlight>
 * </ListItem>
 * ```
 *
 * It takes its type from the text around it and draws only the mark: the
 * accent's soft fill, underlined. Matching ignores case and accents
 * through the locale, so "cafe" marks "Café", and a screen reader reads the
 * text alone, with nothing added around the term.
 *
 * Place it inside a text: the library's Text, a row's headline or line, or
 * React Native's own. `style`, `ref` and `testID` land on React Native's own
 * Text, which holds the text and its marks and sets no type of its own.
 *
 * It scans the whole text on each render, so it is meant for short text: a
 * result's title and its line, not a document.
 */
function Highlight({ children, query, ...props }: HighlightProps) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const locale = useLocaleOf(undefined)
  const ranges = matchesOf(children, query, collatorOf(locale))
  const parts: (ReactElement | string)[] = []
  let at = 0
  for (const [start, end] of ranges) {
    if (start > at) {
      parts.push(children.slice(at, start))
    }
    parts.push(
      <NativeText key={start} style={own.mark}>
        {children.slice(start, end)}
      </NativeText>,
    )
    at = end
  }
  if (at < children.length) {
    parts.push(children.slice(at))
  }

  return (
    <NativeText {...props}>{ranges.length === 0 ? children : parts}</NativeText>
  )
}

/**
 * Where any of the query's terms occurs in `text`, as sorted, separate
 * `[start, end)` offsets, with terms that meet or overlap joined into one.
 */
function matchesOf(text: string, query: string, collator: Intl.Collator) {
  const terms = query.split(WHITE_SPACE).filter((term) => term !== '')
  if (terms.length === 0 || text === '') {
    return []
  }
  const clusters = clustersOf(text)
  const found: [number, number][] = []
  for (const term of terms) {
    const size = clustersOf(term).length
    // The term's own length first, then one longer and one shorter.
    const sizes = [size, size + 1, size - 1].filter((length) => length > 0)
    let index = 0
    while (index < clusters.length) {
      const length = sizes.find((candidate) => {
        const first = clusters.at(index)
        const last = clusters.at(index + candidate - 1)
        return (
          first !== undefined &&
          last !== undefined &&
          index + candidate <= clusters.length &&
          collator.compare(text.slice(first.start, last.end), term) === 0
        )
      })
      const first = clusters.at(index)
      const last = clusters.at(index + (length ?? 1) - 1)
      if (length === undefined || first === undefined || last === undefined) {
        index += 1
      } else {
        found.push([first.start, last.end])
        index += length
      }
    }
  }
  const sorted = [...found].sort((one, two) => one[0] - two[0])
  const joined: [number, number][] = []
  for (const [start, end] of sorted) {
    const last = joined.at(-1)
    if (last !== undefined && start <= last[1]) {
      last[1] = Math.max(last[1], end)
    } else {
      joined.push([start, end])
    }
  }
  return joined
}

export type { HighlightProps }

export { Highlight }
