import { describe, expect, it } from '@jest/globals'

import { runsOf } from './runs'

// Where a line breaks at a soft hyphen, as on iOS and the web, and where it
// does not, as on Android while hyphenation is off.
const IOS = { softHyphens: true }
const ANDROID = { softHyphens: false }

describe("a title's runs", () => {
  it('splits at breaking whitespace and drops it', () => {
    expect(runsOf('  Headline that\truns\non  ', IOS)).toEqual([
      'Headline',
      'that',
      'runs',
      'on',
    ])
  })

  it('keeps a run whole across a no-break space', () => {
    expect(runsOf('10\u00A0km', IOS)).toEqual(['10\u00A0km'])
    expect(runsOf('10\u2007km', IOS)).toEqual(['10\u2007km'])
    expect(runsOf('10\u202Fkm', IOS)).toEqual(['10\u202Fkm'])
  })

  it('splits at a zero-width space', () => {
    expect(runsOf('Head\u200Bline', IOS)).toEqual(['Head', 'line'])
  })

  it('splits after a hyphen', () => {
    expect(runsOf('Sign-in to read-only', IOS)).toEqual([
      'Sign-',
      'in',
      'to',
      'read-',
      'only',
    ])
    expect(runsOf('Head\u2010line', IOS)).toEqual(['Head\u2010', 'line'])
  })

  it('keeps a hyphen with a number after it', () => {
    expect(runsOf('-5 dB', IOS)).toEqual(['-5', 'dB'])
    expect(runsOf('1/2 of 3-4', IOS)).toEqual(['1/2', 'of', '3-4'])
  })

  it('never splits after a slash', () => {
    expect(runsOf('Read/write', IOS)).toEqual(['Read/write'])
  })

  it('splits between Hangul syllables', () => {
    expect(runsOf('표제줄', IOS)).toEqual(['표', '제', '줄'])
  })

  it('splits between Han, Hiragana and Katakana characters', () => {
    expect(runsOf('見出しとカナ', IOS)).toEqual([
      '見',
      '出',
      'し',
      'と',
      'カ',
      'ナ',
    ])
  })

  it('keeps a character a line may not start with on the run before it', () => {
    expect(runsOf('カード。', IOS)).toEqual(['カー', 'ド。'])
    expect(runsOf('見、出', IOS)).toEqual(['見、', '出'])
    expect(runsOf('ちょっと', IOS)).toEqual(['ちょっ', 'と'])
  })

  it('splits after the prolonged sound mark', () => {
    expect(runsOf('カード', IOS)).toEqual(['カー', 'ド'])
  })

  it('starts a run at an opening bracket, keeping it with what follows', () => {
    expect(runsOf('見「出」', IOS)).toEqual(['見', '「出」'])
  })

  it('splits between a Latin letter or a digit and an ideograph', () => {
    expect(runsOf('A見', IOS)).toEqual(['A', '見'])
    expect(runsOf('見A', IOS)).toEqual(['見', 'A'])
    expect(runsOf('第1回', IOS)).toEqual(['第', '1', '回'])
  })

  it('splits after an en dash', () => {
    expect(runsOf('Read\u2013only 1\u20132', IOS)).toEqual([
      'Read\u2013',
      'only',
      '1\u2013',
      '2',
    ])
  })

  it('splits either side of an em dash, but never between two', () => {
    expect(runsOf('Settings\u2014notifications', IOS)).toEqual([
      'Settings',
      '\u2014',
      'notifications',
    ])
    expect(runsOf('Headline\u2014\u2014line', IOS)).toEqual([
      'Headline',
      '\u2014\u2014',
      'line',
    ])
  })

  it('splits at a soft hyphen, the run ending with the hyphen drawn there', () => {
    expect(runsOf('Inter\u00ADnation\u00ADalization', IOS)).toEqual([
      'Inter-',
      'nation-',
      'alization',
    ])
  })

  it('keeps a word with soft hyphens whole where a line breaks at none', () => {
    expect(runsOf('Inter\u00ADnation\u00ADalization', ANDROID)).toEqual([
      'Inter\u00ADnation\u00ADalization',
    ])
  })

  describe('in a script written without spaces', () => {
    it('splits at the word boundaries Intl.Segmenter finds', () => {
      // "Headline" and "line", two Thai words with no space between them.
      const runs = runsOf('หัวข้อบรรทัด', IOS)

      expect(runs?.join('')).toBe('หัวข้อบรรทัด')
      expect(runs?.length).toBeGreaterThan(1)
    })

    it('has no runs where the engine has no Intl.Segmenter', () => {
      const segmenter = Object.getOwnPropertyDescriptor(Intl, 'Segmenter')
      Reflect.deleteProperty(Intl, 'Segmenter')
      try {
        expect(runsOf('หัวข้อบรรทัด', IOS)).toBeUndefined()
        expect(runsOf('Headline', IOS)).toEqual(['Headline'])
      } finally {
        if (segmenter !== undefined) {
          Object.defineProperty(Intl, 'Segmenter', segmenter)
        }
      }
    })
  })
})
