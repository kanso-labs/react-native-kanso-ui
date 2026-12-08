import { describe, expect, it } from '@jest/globals'

import { runsOf } from './runs'

describe("a title's runs", () => {
  it('splits at breaking whitespace and drops it', () => {
    expect(runsOf('  Headline that\truns\non  ')).toEqual([
      'Headline',
      'that',
      'runs',
      'on',
    ])
  })

  it('keeps a run whole across a no-break space', () => {
    expect(runsOf('10\u00A0km')).toEqual(['10\u00A0km'])
    expect(runsOf('10\u2007km')).toEqual(['10\u2007km'])
    expect(runsOf('10\u202Fkm')).toEqual(['10\u202Fkm'])
  })

  it('splits at a zero-width space', () => {
    expect(runsOf('Head\u200Bline')).toEqual(['Head', 'line'])
  })

  it('splits after a hyphen', () => {
    expect(runsOf('Sign-in to read-only')).toEqual([
      'Sign-',
      'in',
      'to',
      'read-',
      'only',
    ])
    expect(runsOf('Head\u2010line')).toEqual(['Head\u2010', 'line'])
  })

  it('keeps a hyphen with a number after it', () => {
    expect(runsOf('-5 dB')).toEqual(['-5', 'dB'])
    expect(runsOf('1/2 of 3-4')).toEqual(['1/2', 'of', '3-4'])
  })

  it('never splits after a slash', () => {
    expect(runsOf('Read/write')).toEqual(['Read/write'])
  })

  it('splits between Hangul syllables', () => {
    expect(runsOf('표제줄')).toEqual(['표', '제', '줄'])
  })

  it('splits between Han, Hiragana and Katakana characters', () => {
    expect(runsOf('見出しとカナ')).toEqual(['見', '出', 'し', 'と', 'カ', 'ナ'])
  })

  it('keeps a mark that is none of them with the character before it', () => {
    expect(runsOf('カード。')).toEqual(['カード。'])
  })

  it('keeps Latin letters beside Japanese ones in one run', () => {
    expect(runsOf('A見')).toEqual(['A見'])
  })

  describe('in a script written without spaces', () => {
    it('splits at the word boundaries Intl.Segmenter finds', () => {
      // "Headline" and "line", two Thai words with no space between them.
      const runs = runsOf('หัวข้อบรรทัด')

      expect(runs?.join('')).toBe('หัวข้อบรรทัด')
      expect(runs?.length).toBeGreaterThan(1)
    })

    it('has no runs where the engine has no Intl.Segmenter', () => {
      const segmenter = Object.getOwnPropertyDescriptor(Intl, 'Segmenter')
      Reflect.deleteProperty(Intl, 'Segmenter')
      try {
        expect(runsOf('หัวข้อบรรทัด')).toBeUndefined()
        expect(runsOf('Headline')).toEqual(['Headline'])
      } finally {
        if (segmenter !== undefined) {
          Object.defineProperty(Intl, 'Segmenter', segmenter)
        }
      }
    })
  })
})
