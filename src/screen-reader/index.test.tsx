import type { HostInstance } from 'react-native'

import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { render } from '@testing-library/react-native'
import { createRef } from 'react'
import { AccessibilityInfo, View } from 'react-native'

import { sendScreenReaderTo } from '.'

describe('sendScreenReaderTo', () => {
  afterEach(() => {
    // The preset's AccessibilityInfo is a mock already, which a spy hands
    // back as it is, so its calls are cleared rather than restored.
    jest.clearAllMocks()
    jest.restoreAllMocks()
  })

  it('sends the screen reader to an element on the screen', async () => {
    const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
    const ref = createRef<HostInstance>()
    await render(<View ref={ref} />)
    const target = ref.current
    if (target === null) {
      throw new Error('The view did not mount.')
    }
    Object.defineProperty(target, 'isConnected', { value: true })

    sendScreenReaderTo(target)

    expect(send).toHaveBeenCalledTimes(1)
    expect(send.mock.calls[0][0] === target).toBe(true)
    expect(send.mock.calls[0][1]).toBe('focus')
  })

  // React Native's renderer logs "isn't a native component" for one, and
  // moves nothing.
  it('sends nothing to an element that has left the screen', async () => {
    const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
    const ref = createRef<HostInstance>()
    await render(<View ref={ref} />)
    const target = ref.current
    if (target === null) {
      throw new Error('The view did not mount.')
    }
    Object.defineProperty(target, 'isConnected', { value: false })

    sendScreenReaderTo(target)

    expect(send).not.toHaveBeenCalled()
  })
})
