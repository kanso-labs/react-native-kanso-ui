import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { Platform } from 'react-native'

import { domElementOf } from './dom-element'

// React Native's runtime declares an HTMLElement on a device, and its views are
// instances of it, as the page's elements are on the web.
const NODE = { isView: true }
const STAND_IN = {
  [Symbol.hasInstance]: (value: unknown) => value === NODE,
}

function declare(os: typeof Platform.OS) {
  jest.replaceProperty(Platform, 'OS', os)
  Object.assign(globalThis, { HTMLElement: STAND_IN })
}

afterEach(() => {
  jest.restoreAllMocks()
  Reflect.deleteProperty(globalThis, 'HTMLElement')
})

describe('domElementOf', () => {
  it.each(['android', 'ios'] as const)(
    'takes no view of React Native’s for the page’s on %s',
    (os) => {
      declare(os)

      expect(NODE instanceof HTMLElement).toBe(true)
      expect(domElementOf(NODE)).toBeUndefined()
    },
  )

  it('is the element on the web, and nothing for anything else', () => {
    declare('web')

    expect(domElementOf(NODE)).toBe(NODE)
    expect(domElementOf(null)).toBeUndefined()
    expect(domElementOf({})).toBeUndefined()
  })

  it('is nothing on a server, which has no page', () => {
    jest.replaceProperty(Platform, 'OS', 'web')

    expect(domElementOf(NODE)).toBeUndefined()
  })
})
