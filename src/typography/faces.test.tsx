import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { act, renderHook } from '@testing-library/react-native'
import { Platform } from 'react-native'

import { useFontFamily } from './fonts'

// The families a case registers with expo-font.
const mockLoaded = new Set<string>()

jest.mock(
  'expo-font',
  () => ({ isLoaded: (family: string) => mockLoaded.has(family) }),
  { virtual: true },
)

const MONO = ['Roboto Mono', 'ui-monospace', 'SF Mono', 'Menlo', 'monospace']
const SERIF = ['Roboto Serif', 'Iowan Old Style', 'Georgia', 'serif']

// The import of expo-font has to have settled before the family is final.
async function settled(families: readonly string[], weight?: number) {
  const { result } = await renderHook(() => useFontFamily(families, weight))
  await act(async () => {
    await new Promise((resolve) => {
      setImmediate(resolve)
    })
  })
  return result.current
}

afterEach(() => {
  mockLoaded.clear()
  jest.restoreAllMocks()
})

// This file registers families with expo-font, as an app gating its first
// screen on `useFonts()` has.
describe('useFontFamily with registered faces', () => {
  // Native picks the file by weight, so a family registered as one file
  // would draw the 300 roles in its regular face.
  it.each(['ios', 'android'] as const)(
    'draws the face registered for the weight before the family on %s',
    async (os) => {
      jest.replaceProperty(Platform, 'OS', os)
      mockLoaded.add('Roboto Serif')
      mockLoaded.add('Roboto Serif Light')

      expect(await settled(SERIF, 300)).toBe('Roboto Serif Light')
    },
  )

  it('draws the family when no face is registered for the weight', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios')
    mockLoaded.add('Roboto Serif')

    expect(await settled(SERIF, 300)).toBe('Roboto Serif')
  })

  it('draws the family for a list handed no weight', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios')
    mockLoaded.add('Roboto Mono')
    mockLoaded.add('Roboto Mono Regular')

    expect(await settled(MONO)).toBe('Roboto Mono')
  })

  it('falls back when neither the face nor the family is registered', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios')
    mockLoaded.add('Roboto Serif Regular')

    expect(await settled(SERIF, 300)).toBe('ui-serif')
  })

  it('hands React Native Web the whole list, whatever is registered', async () => {
    jest.replaceProperty(Platform, 'OS', 'web')
    mockLoaded.add('Roboto Serif Light')

    expect(await settled(SERIF, 300)).toBe(
      "'Roboto Serif', 'Iowan Old Style', Georgia, serif",
    )
  })
})
