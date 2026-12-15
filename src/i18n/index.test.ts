import { describe, expect, it } from '@jest/globals'

import {
  codeDigitsFor,
  columnSizeFor,
  countOfFor,
  directionOf,
  lateFor,
  limitFor,
  listSeparatorFor,
  messagesFor,
  reorderPositionFor,
  resultsFor,
  slideLabelFor,
  sortedFor,
} from '.'
import { localeOf } from '../number/locale'
import { MESSAGES } from './messages'

describe('the library’s words', () => {
  it.each([
    ['en-US', 'Loading'],
    ['de-DE', 'Wird geladen'],
    ['ja-JP', '読み込み中'],
  ])('names the ring in %s', (locale, word) => {
    expect(messagesFor(locale).loading).toBe(word)
  })

  it('reads a regional locale the table lacks in its language', () => {
    expect(messagesFor('de-AT').loading).toBe('Wird geladen')
    expect(messagesFor('fr-CA').loading).toBe('Chargement')
  })

  it('keeps the region a locale names when the table has it', () => {
    expect(messagesFor('pt-PT').loading).toBe('A carregar')
    expect(messagesFor('pt-BR').loading).toBe('Carregando')
  })

  // A device's locale can say how its numbers are written, which is no reason
  // to read Portugal's words as Brazil's.
  it('sets a Unicode extension aside', () => {
    expect(messagesFor('pt-PT-u-nu-latn').loading).toBe('A carregar')
  })

  it('reads a language the table lacks in English', () => {
    expect(messagesFor('cy-GB').loading).toBe('Loading')
  })

  it('reads the device’s locale when given none', () => {
    expect(messagesFor()).toBe(messagesFor(localeOf(undefined)))
  })

  // A calendar puts the date in full where each of these says, so one that
  // lost its placeholder would name every date the same.
  it.each(Object.entries(MESSAGES))(
    'leaves room for the date in each calendar phrase in %s',
    (_locale, { calendar }) => {
      expect(calendar.dateSelected).toContain('{date}')
      expect(calendar.todayDate).toContain('{date}')
      expect(calendar.todayDateSelected).toContain('{date}')
      expect(calendar.selectedDateDescription).toContain('{date}')
    },
  )

  // A range calendar names a range by its two ends, and says it at each of
  // them, so one losing a placeholder would drop an end, or the range itself.
  it.each(Object.entries(MESSAGES))(
    'leaves room for both ends of a range in %s',
    (_locale, { calendar }) => {
      expect(calendar.dateRange).toContain('{startDate}')
      expect(calendar.dateRange).toContain('{endDate}')
      expect(calendar.selectedRangeDescription).toContain('{dateRange}')
    },
  )

  // A stepper is named around the field's label, and a limit's other form
  // is the one any count may land in, so either losing its placeholder
  // would name every field, or every limit, the same.
  it.each(Object.entries(MESSAGES))(
    'leaves room for the label and the count in %s',
    (_locale, { characterLimit, decrease, increase }) => {
      expect(decrease).toContain('{label}')
      expect(increase).toContain('{label}')
      expect(characterLimit.other).toContain('{count}')
    },
  )

  // A table says which column it sorted by and how wide a column is, so a
  // phrase losing its placeholder would name every column, or every width,
  // the same.
  it.each(Object.entries(MESSAGES))(
    'leaves room for the column and the width in %s',
    (_locale, { table }) => {
      expect(table.ascendingSort).toContain('{columnName}')
      expect(table.descendingSort).toContain('{columnName}')
      expect(table.columnSize).toContain('{value}')
    },
  )
})

describe('a field’s character limit', () => {
  it.each([
    [1, 'en-US', 'Up to 1 character'],
    [20, 'en-US', 'Up to 20 characters'],
    [1200, 'en-US', 'Up to 1,200 characters'],
    [1200, 'de-DE', 'Bis zu 1.200 Zeichen'],
    [3, 'ru-RU', 'Не более 3 символов'],
  ])('says %i in %s', (count, locale, words) => {
    expect(limitFor(count, locale)).toBe(words)
  })

  // Russian's singular form is for any count ending in one but eleven.
  it('takes the form the locale’s plural rules pick', () => {
    expect(limitFor(21, 'ru-RU')).toBe('Не более 21 символа')
    expect(limitFor(25, 'ru-RU')).toBe('Не более 25 символов')
  })

  // German has no singular of its own here, so every count reads `other`.
  it('takes the other form for one the locale’s entry leaves out', () => {
    expect(limitFor(1, 'de-DE')).toBe('Bis zu 1 Zeichen')
  })

  it('writes the count in the locale’s digits', () => {
    expect(limitFor(20, 'ar-EG')).toBe(
      `حتى ${new Intl.NumberFormat('ar-EG').format(20)} حرفًا`,
    )
  })

  it('reads the device’s locale when given none', () => {
    expect(limitFor(20)).toBe(limitFor(20, localeOf(undefined)))
  })

  it('takes the singular for one alone without plural rules', () => {
    const rules = Object.getOwnPropertyDescriptor(Intl, 'PluralRules')
    Object.defineProperty(Intl, 'PluralRules', {
      configurable: true,
      value: undefined,
    })

    try {
      expect(limitFor(1, 'en-US')).toBe('Up to 1 character')
      expect(limitFor(21, 'en-US')).toBe('Up to 21 characters')
    } finally {
      if (rules !== undefined) {
        Object.defineProperty(Intl, 'PluralRules', rules)
      }
    }
  })
})

describe('how many of a segmented meter’s segments are late', () => {
  it.each([
    [1, 'en-US', '1 late'],
    [3, 'en-US', '3 late'],
    [1, 'ar-AE', 'متأخر واحد'],
    [2, 'ar-AE', 'متأخران'],
    [2, 'pl-PL', '2 spóźnione'],
    [5, 'pl-PL', '5 spóźnionych'],
    [1, 'ja-JP', '1件遅れ'],
  ])('says %i in %s', (count, locale, words) => {
    expect(lateFor(count, locale)).toBe(words)
  })

  it('has every locale’s words, as kanso-ui’s table has them', () => {
    for (const [locale, messages] of Object.entries(MESSAGES)) {
      expect([locale, messages.late.other]).toEqual([
        locale,
        expect.stringContaining('{count}'),
      ])
    }
  })
})

describe('a segmented meter’s count', () => {
  // In words in every locale, never the figures a screen reader reads as a
  // fraction or a date, for every count of segments a meter draws.
  it('is words in every locale, for one to eight segments', () => {
    for (const locale of Object.keys(MESSAGES)) {
      for (let whole = 1; whole <= 8; whole++) {
        const count = countOfFor(1, whole, locale)
        expect([locale, count.includes('/')]).toEqual([locale, false])
        expect([locale, count.includes('{')]).toEqual([locale, false])
      }
    }
  })

  it('writes its figures in the locale’s digits and grouping', () => {
    expect(countOfFor(1200, 4000, 'fr-FR')).toMatch(/^1\s200 sur 4\s000$/u)
  })

  // The six locales whose carousel writes "2/6": a meter's count says them
  // in words, a postposition or a counter where the language has one and
  // the case of the whole where it does not.
  it.each([
    ['et-EE', '2 neljast'],
    ['fi-FI', '2 neljästä'],
    ['hu-HU', '4 közül 2'],
    ['ja-JP', '4件中2件'],
    ['ko-KR', '4개 중 2개'],
    ['tr-TR', 'dörtte 2'],
  ])('says a count in words in %s', (locale, expected) => {
    expect(countOfFor(2, 4, locale)).toBe(expected)
    expect(slideLabelFor(2, 4, locale)).toBe('2/4')
  })

  it('falls back to figures past eight where the whole takes a case', () => {
    expect(countOfFor(2, 9, 'fi-FI')).toBe('2/9')
    expect(countOfFor(1, 8, 'fi-FI')).toBe('1 kahdeksasta')
    expect(countOfFor(3, 6, 'tr-TR')).toBe('altıda 3')
  })

  // A count, not a position: "2 of 4", never "the second, of 4".
  it.each([
    ['zh-CN', '4 项中的 2 项'],
    ['zh-TW', '4 項中的 2 項'],
  ])('says a count rather than a position in %s', (locale, expected) => {
    expect(countOfFor(2, 4, locale)).toBe(expected)
  })
})

describe('the comma between a list’s items', () => {
  it.each([
    ['en-US', ', '],
    ['ja-JP', '、'],
    ['ar-AE', ' و'],
  ])('is the locale’s own in %s', (locale, comma) => {
    expect(listSeparatorFor(locale)).toBe(comma)
  })

  // Kept per locale, so a screen of meters builds one formatter. sv-SE is a
  // locale no other test here asks for.
  it('asks Intl.ListFormat once per locale', () => {
    const format = Object.getOwnPropertyDescriptor(Intl, 'ListFormat')
    const made: string[] = []
    class Counted extends Intl.ListFormat {
      constructor(
        locale?: Intl.LocalesArgument,
        options?: Intl.ListFormatOptions,
      ) {
        super(locale, options)
        made.push(String(locale))
      }
    }
    Object.defineProperty(Intl, 'ListFormat', {
      configurable: true,
      value: Counted,
    })

    try {
      listSeparatorFor('sv-SE')
      listSeparatorFor('sv-SE')

      expect(made).toEqual(['sv-SE'])
    } finally {
      if (format !== undefined) {
        Object.defineProperty(Intl, 'ListFormat', format)
      }
    }
  })

  // zh-TW is a locale no other test here asks for, so the comma kept per
  // locale cannot answer from a run that had the formatter.
  it('is a comma without Intl.ListFormat', () => {
    const format = Object.getOwnPropertyDescriptor(Intl, 'ListFormat')
    Object.defineProperty(Intl, 'ListFormat', {
      configurable: true,
      value: undefined,
    })

    try {
      expect(listSeparatorFor('zh-TW')).toBe(', ')
    } finally {
      if (format !== undefined) {
        Object.defineProperty(Intl, 'ListFormat', format)
      }
    }
  })
})

describe('how many rows a search leaves', () => {
  it.each([
    [1, 'en-US', '1 option available.'],
    [3, 'en-US', '3 options available.'],
    [1, 'de-DE', '1 Option verfügbar.'],
    [1200, 'de-DE', '1.200 Optionen verfügbar.'],
    [2, 'ja-JP', '2 個のオプションを利用できます。'],
  ])('says %i in %s', (count, locale, words) => {
    expect(resultsFor(count, locale)).toBe(words)
  })

  // Russian's singular form is for any count ending in one but eleven, not
  // for one alone.
  it('takes the form the locale’s plural rules pick', () => {
    expect(resultsFor(21, 'ru-RU')).toBe('21 параметр доступно.')
    expect(resultsFor(11, 'ru-RU')).toBe('11 параметров доступно.')
  })

  it('says there are none in the empty row’s words', () => {
    expect(resultsFor(0, 'en-US')).toBe('No results')
    expect(resultsFor(0, 'de-DE')).toBe('Keine Ergebnisse')
  })

  // Jest replaces no function-valued property, so the runtime's own is set
  // aside by hand and put back after.
  it('takes the singular for one alone without plural rules', () => {
    const rules = Object.getOwnPropertyDescriptor(Intl, 'PluralRules')
    Object.defineProperty(Intl, 'PluralRules', {
      configurable: true,
      value: undefined,
    })

    try {
      expect(resultsFor(1, 'ru-RU')).toBe('1 параметр доступно.')
      expect(resultsFor(21, 'ru-RU')).toBe('21 параметров доступно.')
    } finally {
      if (rules !== undefined) {
        Object.defineProperty(Intl, 'PluralRules', rules)
      }
    }
  })
})

describe('what a carousel’s item is called', () => {
  it.each([
    [2, 6, 'en-US', '2 of 6'],
    [2, 6, 'de-DE', '2 von 6'],
    [2, 6, 'ja-JP', '2/6'],
    [2, 6, 'zh-CN', '第 2 项，共 6 项'],
  ])('calls item %i of %i in %s', (index, count, locale, words) => {
    expect(slideLabelFor(index, count, locale)).toBe(words)
  })

  // Web writes both numbers in the locale's digits, so Egyptian Arabic's
  // place reads in Arabic-Indic ones.
  it('writes both numbers in the locale’s digits', () => {
    expect(slideLabelFor(2, 6, 'ar-EG')).toBe('٢ من ٦')
    expect(slideLabelFor(1200, 1500, 'en-US')).toBe('1,200 of 1,500')
  })
})

describe('the direction a locale writes in', () => {
  it.each([
    ['en-US', 'ltr'],
    ['ja-JP', 'ltr'],
    ['ar-EG', 'rtl'],
    ['he-IL', 'rtl'],
    ['fa', 'rtl'],
    ['ur-PK', 'rtl'],
    // A script the tag names decides it over the language.
    ['az-Arab-IR', 'rtl'],
    ['pa-Arab', 'rtl'],
    ['ku-Latn', 'ltr'],
    ['zh_Hans_CN', 'ltr'],
  ])('reads %s as %s', (locale, direction) => {
    expect(directionOf(locale)).toBe(direction)
  })
})

describe('what a table says of its columns', () => {
  it.each<['ascending' | 'descending', string, string]>([
    ['ascending', 'en-US', 'sorted by column Label in ascending order'],
    ['descending', 'en-US', 'sorted by column Label in descending order'],
    [
      'ascending',
      'de-DE',
      'sortiert nach Spalte Label in aufsteigender Reihenfolge',
    ],
  ])('says it sorted %s in %s', (direction, locale, words) => {
    expect(sortedFor(direction, 'Label', locale)).toBe(words)
  })

  it('writes a width in the locale’s digits', () => {
    expect(columnSizeFor(120, 'en-US')).toBe('120 pixels')
    expect(columnSizeFor(120, 'de-DE')).toBe('120 Pixel')
    expect(columnSizeFor(120, 'ar-EG')).toBe('١٢٠ بالبكسل')
  })
})

describe('a reorderable row’s place', () => {
  // A place is never the figures a screen reader reads as a fraction or a
  // date, and every placeholder is filled, in every locale.
  it('fills every placeholder in every locale', () => {
    for (const locale of Object.keys(MESSAGES)) {
      const place = reorderPositionFor(3, 5, locale)
      expect([locale, place.includes('{')]).toEqual([locale, false])
      expect([locale, place.includes('/')]).toEqual([locale, false])
    }
  })

  // Where the language says a place rather than a count, the two differ:
  // the third of five, not three of five.
  it.each([
    ['en-US', '3 of 5'],
    ['ar-EG', '٣ من ٥'],
    ['de-DE', '3 von 5'],
    ['fi-FI', '3 viidestä'],
    ['ja-JP', '5件中3番目'],
    ['ko-KR', '5개 중 3번째'],
    ['zh-CN', '第 3 项，共 5 项'],
  ])('says a place in %s', (locale, expected) => {
    expect(reorderPositionFor(3, 5, locale)).toBe(expected)
  })
})

describe('what a one-time code of a given length asks for', () => {
  it('reads in the locale’s plural form', () => {
    expect(codeDigitsFor(6, 'en-US')).toBe('Enter the 6-digit code')
    expect(codeDigitsFor(6, 'ro-RO')).toBe('Introduceți codul de 6 cifre')
  })

  // Hermes has no `Intl.PluralRules`. Arabic, Croatian and Romanian word a
  // short code in a form English has no rule for, so the fallback gives them
  // CLDR's own, and it is checked against the runtime's rules here before
  // those are set aside.
  it.each(['ar-AE', 'hr-HR', 'ro-RO'])(
    'reads right in %s without plural rules',
    (locale) => {
      const expected = Array.from({ length: 121 }, (_, count) =>
        codeDigitsFor(count, locale),
      )
      const rules = Object.getOwnPropertyDescriptor(Intl, 'PluralRules')
      Object.defineProperty(Intl, 'PluralRules', {
        configurable: true,
        value: undefined,
      })

      try {
        expect(
          Array.from({ length: 121 }, (_, count) =>
            codeDigitsFor(count, locale),
          ),
        ).toEqual(expected)
      } finally {
        if (rules !== undefined) {
          Object.defineProperty(Intl, 'PluralRules', rules)
        }
      }
    },
  )

  it('reads the forms a short code takes without plural rules', () => {
    const rules = Object.getOwnPropertyDescriptor(Intl, 'PluralRules')
    Object.defineProperty(Intl, 'PluralRules', {
      configurable: true,
      value: undefined,
    })

    try {
      expect(codeDigitsFor(6, 'ar-AE')).toBe(
        `أدخل الرمز المكوّن من ${new Intl.NumberFormat('ar-AE').format(6)} أرقام`,
      )
      expect(codeDigitsFor(4, 'hr-HR')).toBe('Unesite kôd od 4 znamenke')
      expect(codeDigitsFor(6, 'hr-HR')).toBe('Unesite kôd od 6 znamenki')
      expect(codeDigitsFor(6, 'ro-RO')).toBe('Introduceți codul de 6 cifre')
      expect(codeDigitsFor(20, 'ro-RO')).toBe(
        'Introduceți codul de 20 de cifre',
      )
      expect(codeDigitsFor(6, 'en-US')).toBe('Enter the 6-digit code')
    } finally {
      if (rules !== undefined) {
        Object.defineProperty(Intl, 'PluralRules', rules)
      }
    }
  })
})
