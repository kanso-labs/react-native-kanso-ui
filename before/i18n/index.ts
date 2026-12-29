import type { CountForms, LibraryMessages } from './messages'

import { formatCount } from '../number/count'
import { localeOf } from '../number/locale'
import { MESSAGES } from './messages'

// The words the library writes itself, in the locale a component is given or
// the device's. A component asks through `useMessages` in ./provider.tsx,
// which gives it the `I18nProvider`'s locale, as web reads them through React
// Aria's dictionary in its provider's. This falls back the way that dictionary
// does: the table's entry for the locale, then the first for its language,
// then English, so `fr-CA` reads French and a locale the table lacks reads
// English.

const TABLE = new Map(Object.entries(MESSAGES))

// One set per locale an app renders in, looked up the first time a component
// asks for it.
const cache = new Map<string, LibraryMessages>()

// The scripts and the languages written right to left, as React Aria's
// `isRTL` lists them for an engine whose `Intl.Locale` has no text info.
const RTL_SCRIPTS = new Set([
  'Adlm',
  'Arab',
  'Hebr',
  'Mand',
  'Mend',
  'Nkoo',
  'Rohg',
  'Samr',
  'Syrc',
  'Thaa',
])
// CLDR's plural rules for whole numbers, in the shipped languages whose
// one-time code wording needs more forms than English's two: where Hermes has
// no `Intl.PluralRules`, a six-digit code would otherwise take the form for
// 11 to 99 in Arabic and a wrong case in Croatian and Romanian.
const FALLBACK_PLURALS = new Map<
  string,
  (count: number) => Intl.LDMLPluralRule
>([
  [
    'ar',
    (count) => {
      const hundreds = count % 100

      if (count <= 2) {
        return (['zero', 'one', 'two'] as const)[count]
      }
      if (hundreds >= 3 && hundreds <= 10) {
        return 'few'
      }

      return hundreds >= 11 ? 'many' : 'other'
    },
  ],
  [
    'hr',
    (count) => {
      const tens = count % 10
      const hundreds = count % 100

      if (tens === 1 && hundreds !== 11) {
        return 'one'
      }

      return tens >= 2 && tens <= 4 && (hundreds < 12 || hundreds > 14)
        ? 'few'
        : 'other'
    },
  ],
  [
    'ro',
    (count) => {
      const hundreds = count % 100

      if (count === 1) {
        return 'one'
      }

      return count === 0 || (hundreds >= 1 && hundreds <= 19) ? 'few' : 'other'
    },
  ],
])
const RTL_LANGUAGES = new Set([
  'ae',
  'ar',
  'arc',
  'bcc',
  'bqi',
  'ckb',
  'dv',
  'fa',
  'glk',
  'he',
  'ku',
  'mzn',
  'nqo',
  'pnb',
  'ps',
  'sd',
  'ug',
  'ur',
  'yi',
])

/**
 * What a one-time code of `count` digits says once it has been left short or
 * holding more than digits, "Enter the 6-digit code" in English, in `locale`
 * or the device's: the length in the locale's digits, in the plural form its
 * rules give it.
 */
function codeDigitsFor(count: number, locale?: string): string {
  const resolved = localeOf(locale)
  const forms = messagesFor(resolved).codeDigits
  const form = forms[pluralOf(resolved, count)] ?? forms.other

  return form.replace('{count}', formatCount(count, resolved))
}

/**
 * A column's width as its resize handle reads it, "120 pixels" in English,
 * in `locale` or the device's, with the width in the locale's digits.
 */
function columnSizeFor(value: number, locale?: string): string {
  const resolved = localeOf(locale)

  return messagesFor(resolved).table.columnSize.replace(
    '{value}',
    formatCount(value, resolved),
  )
}

/**
 * The direction `locale` writes in: right to left for a script or, where the
 * locale names none, a language written that way, and left to right
 * otherwise. Text says this for itself through the bidirectional algorithm,
 * but a row of views has none, so a row that holds a locale's words in its
 * order is laid out in this direction rather than the layout's.
 */
function directionOf(locale?: string): 'ltr' | 'rtl' {
  // Read from the tag itself, since Hermes has no `Intl.Locale`: the language
  // first, and a script, where there is one, as the four-letter subtag.
  const [language = '', ...rest] = localeOf(locale).split(/[-_]/u)
  const script = rest.find((subtag) => /^[a-z]{4}$/iu.test(subtag))

  if (script !== undefined) {
    const named = script[0].toUpperCase() + script.slice(1).toLowerCase()

    return RTL_SCRIPTS.has(named) ? 'rtl' : 'ltr'
  }

  return RTL_LANGUAGES.has(language.toLowerCase()) ? 'rtl' : 'ltr'
}

/**
 * How many done rows a timeline's earlier part holds, "5 done", in `locale`
 * or the device's: the count in the locale's digits, in the plural form its
 * rules give it.
 */
function doneCountFor(count: number, locale?: string): string {
  const resolved = localeOf(locale)
  const forms = messagesFor(resolved).doneCount
  const form = forms[pluralOf(resolved, count)] ?? forms.other

  return form.replace('{count}', formatCount(count, resolved))
}

/**
 * How many of a segmented meter's segments are late, "1 late" in English, in
 * `locale` or the device's: the count in the locale's digits, in the plural
 * form its rules give it.
 */
function lateFor(count: number, locale?: string): string {
  const resolved = localeOf(locale)
  const forms = messagesFor(resolved).late
  const form = forms[pluralOf(resolved, count)] ?? forms.other

  return form.replace('{count}', formatCount(count, resolved))
}

/**
 * A field's character limit in words, in `locale` or the device's, for a
 * screen reader: the limit in the locale's digits, in the plural form its
 * rules give it.
 */
function limitFor(count: number, locale?: string): string {
  const resolved = localeOf(locale)
  const forms = messagesFor(resolved).characterLimit
  const form = forms[pluralOf(resolved, count)] ?? forms.other

  return form.replace('{count}', formatCount(count, resolved))
}

// A device's locale can carry a Unicode extension, `pt-PT-u-nu-latn`, which
// says how numbers are written rather than which words; it is set aside, or
// `pt-PT` would match no entry and read the first Portuguese one, Brazil's.
/**
 * Several values written as one list in the locale's words, "First item and
 * Second item" in English, as a field holding several chosen options shows
 * them. Hermes has no `Intl.ListFormat`, and a comma between them is the
 * list there.
 */
function listFor(values: readonly string[], locale?: string): string {
  if (typeof Intl.ListFormat === 'function') {
    return new Intl.ListFormat(localeOf(locale), {
      type: 'conjunction',
    }).format(values)
  }

  return values.join(', ')
}

/**
 * What a timeline's now mark says to a screen reader, "Now, 2:15 pm", in
 * `locale` or the device's, with `time` already written.
 */
function nowFor(time: string, locale?: string): string {
  return messagesFor(localeOf(locale)).now.replace('{time}', time)
}

// A locale's list comma, kept per locale, as `messagesFor` keeps its
// messages, so a screen of meters asks once.
const separators = new Map<string, string>()

/**
 * A segmented meter's count in words, "2 of 4" in English, in `locale` or the
 * device's: its own message rather than the carousel's "2 of 6", which six
 * locales write in figures, "2/6", a form a screen reader reads as a fraction
 * or a date. A locale whose "of four" is a case of the number looks it up by
 * the whole count, and falls back to figures past the eight it names.
 */
function countOfFor(part: number, count: number, locale?: string): string {
  const resolved = localeOf(locale)

  return outOfFor(messagesFor(resolved).countOf, part, count, resolved)
}

/**
 * What a locale writes between the items of a list it has not finished, its
 * comma, or the joining word where it has no comma, as Arabic's "و": the
 * middle literal of a three-item `conjunction` list in the `narrow` style.
 * Neither shorter route does. A two-item list joins with the
 * locale's word for "and" in most locales, "2 of 4 and 1 late", and the
 * `unit` style joins with a bare space in English, "2 of 4 1 late", and with
 * nothing at all in Japanese. Where `Intl.ListFormat` is missing, as it is
 * on Hermes, or a locale's list has no literal between its
 * items, it is a comma and a space.
 */
function listSeparatorFor(locale?: string): string {
  const resolved = localeOf(locale)
  const known = separators.get(resolved)
  if (known !== undefined) {
    return known
  }
  const separator =
    typeof Intl.ListFormat === 'function'
      ? (new Intl.ListFormat(resolved, {
          style: 'narrow',
          type: 'conjunction',
        })
          .formatToParts(['0', '1', '2'])
          .find((part) => part.type === 'literal')?.value ?? ', ')
      : ', '
  separators.set(resolved, separator)

  return separator
}

function lookUp(locale: string): LibraryMessages {
  const tag = locale.split('-u-')[0]
  const language = tag.split('-')[0]

  return (
    TABLE.get(tag) ??
    [...TABLE].find(([key]) => key.startsWith(`${language}-`))?.[1] ??
    MESSAGES['en-US']
  )
}

/** The library's words in `locale`, or in the device's when given none. */
function messagesFor(locale?: string): LibraryMessages {
  const resolved = localeOf(locale)
  const cached = cache.get(resolved)

  if (cached !== undefined) {
    return cached
  }

  const messages = lookUp(resolved)
  cache.set(resolved, messages)
  return messages
}

// A part out of a count in `message`'s words: a pattern of `{part}` and
// `{count}`, or a case of the whole count looked up in `forms`, in figures
// past the eight it names.
function outOfFor(
  message: CountForms | string,
  part: number,
  count: number,
  resolved: string,
): string {
  const written = formatCount(part, resolved)

  if (typeof message === 'string') {
    return message
      .replace('{part}', written)
      .replace('{count}', formatCount(count, resolved))
  }
  const of =
    Number.isInteger(count) && count >= 1 ? message.forms[count - 1] : undefined

  return of === undefined
    ? `${written}/${formatCount(count, resolved)}`
    : message.pattern.replace('{part}', written).replace('{of}', of)
}

// The plural form a count takes in `locale`. Hermes has no
// `Intl.PluralRules`, and where it is missing a count of one takes the
// singular and any other the plural, which is English's rule, except in the
// languages `FALLBACK_PLURALS` gives their own.
function pluralOf(locale: string, count: number) {
  // oxlint-disable-next-line typescript/no-unnecessary-condition -- typed as always there, which a runtime without it is not
  if (Intl.PluralRules === undefined) {
    const rule = FALLBACK_PLURALS.get(
      (locale.split(/[-_]/u)[0] ?? '').toLowerCase(),
    )

    if (rule !== undefined && Number.isInteger(count) && count >= 0) {
      return rule(count)
    }

    return count === 1 ? 'one' : 'other'
  }

  return new Intl.PluralRules(locale).select(count)
}

/**
 * A ReorderableList row's place, "3 of 5" in English, in `locale` or the
 * device's, in the locale's digits: an ordinal where Japanese, Korean and
 * Chinese write one, and the meter's case of the count in Finnish, Estonian
 * and Turkish, in figures past the eight those name.
 */
function reorderPositionFor(
  position: number,
  count: number,
  locale?: string,
): string {
  const resolved = localeOf(locale)

  return outOfFor(
    messagesFor(resolved).reorderPosition,
    position,
    count,
    resolved,
  )
}

/**
 * How many rows a search leaves, in `locale` or the device's, for a screen
 * reader: the count in the locale's plural form, or the empty row's words
 * when it is none.
 */
function resultsFor(count: number, locale?: string): string {
  const resolved = localeOf(locale)
  const messages = messagesFor(resolved)

  if (count === 0) {
    return messages.noResults
  }

  const form =
    pluralOf(resolved, count) === 'one'
      ? messages.results.one
      : messages.results.other

  return form.replace('{count}', new Intl.NumberFormat(resolved).format(count))
}

/**
 * What a carousel's item is called, "2 of 6" in English, in `locale` or the
 * device's: its place and how many items there are, both in the locale's
 * digits, as web's carousel writes them.
 */
function slideLabelFor(index: number, count: number, locale?: string): string {
  const resolved = localeOf(locale)

  return messagesFor(resolved)
    .slideLabel.replace('{index}', formatCount(index, resolved))
    .replace('{count}', formatCount(count, resolved))
}

/**
 * What a table says once its rows are sorted, "sorted by column Label in
 * ascending order" in English, in `locale` or the device's.
 */
function sortedFor(
  direction: 'ascending' | 'descending',
  columnName: string,
  locale?: string,
): string {
  const { table } = messagesFor(locale)
  const message =
    direction === 'ascending' ? table.ascendingSort : table.descendingSort

  return message.replace('{columnName}', columnName)
}

export {
  codeDigitsFor,
  columnSizeFor,
  countOfFor,
  directionOf,
  doneCountFor,
  lateFor,
  limitFor,
  listFor,
  listSeparatorFor,
  messagesFor,
  nowFor,
  reorderPositionFor,
  resultsFor,
  slideLabelFor,
  sortedFor,
}
export type { LibraryMessages }
