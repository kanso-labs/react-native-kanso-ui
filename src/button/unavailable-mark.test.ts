import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { renderHook } from '@testing-library/react-native'
import { Platform } from 'react-native'

import { useUnavailableMark } from './unavailable'

// The ref that writes an unavailable button's `aria-disabled` onto its
// element under React Native Web, against an element that keeps its
// attributes, since Jest's host nodes are no DOM elements. The real element,
// and its place in the tab order, are read in Chromium in
// ./unavailable.browser.test.tsx.

afterEach(() => {
  jest.restoreAllMocks()
})

// An element that keeps the attributes written onto it.
function element() {
  const attributes = new Map<string, string>()

  return {
    attributes,
    removeAttribute: (name: string) => {
      attributes.delete(name)
    },
    setAttribute: (name: string, value: string) => {
      attributes.set(name, value)
    },
  }
}

describe('useUnavailableMark', () => {
  it('writes aria-disabled onto the element on the web while unavailable', async () => {
    jest.replaceProperty(Platform, 'OS', 'web')
    const node = element()
    const { result } = await renderHook(() => useUnavailableMark(true))

    result.current(node)

    expect(node.attributes.get('aria-disabled')).toBe('true')
  })

  it('takes it off again when the element leaves or the button is available again', async () => {
    jest.replaceProperty(Platform, 'OS', 'web')
    const node = element()
    const { rerender, result } = await renderHook(
      ({ unavailable }: { readonly unavailable: boolean }) =>
        useUnavailableMark(unavailable),
      { initialProps: { unavailable: true } },
    )

    result.current(node)
    result.current(null)

    expect(node.attributes.has('aria-disabled')).toBe(false)

    result.current(node)
    const leaving = result.current
    await rerender({ unavailable: false })
    leaving(null)
    result.current(node)

    expect(node.attributes.has('aria-disabled')).toBe(false)
  })

  // A disabled button's own `aria-disabled` is React's, which it leaves.
  it('leaves an attribute it did not write', async () => {
    jest.replaceProperty(Platform, 'OS', 'web')
    const node = element()
    node.setAttribute('aria-disabled', 'true')
    const { result } = await renderHook(() => useUnavailableMark(false))

    result.current(node)
    result.current(null)

    expect(node.attributes.get('aria-disabled')).toBe('true')
  })

  it.each(['ios', 'android'] as const)(
    'writes nothing on %s, which takes the state from the props',
    async (os) => {
      jest.replaceProperty(Platform, 'OS', os)
      const node = element()
      const { result } = await renderHook(() => useUnavailableMark(true))

      result.current(node)

      expect(node.attributes.size).toBe(0)
    },
  )
})
