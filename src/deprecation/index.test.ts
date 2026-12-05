import { afterEach, describe, expect, it, jest } from '@jest/globals'

import { warnDeprecated, warnIgnored } from '.'

afterEach(() => {
  jest.restoreAllMocks()
})

describe('warnDeprecated', () => {
  it('says once per component and prop that the prop is deprecated', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})

    warnDeprecated('Sample', 'one', 'draws the default. Leave it out')
    warnDeprecated('Sample', 'one', 'draws the default. Leave it out')

    expect(warn).toHaveBeenCalledTimes(1)
    expect(String(warn.mock.calls[0]?.[0])).toBe(
      "react-native-kanso-ui: Sample's one is deprecated and draws the default. Leave it out; it will be removed in a later breaking release.",
    )
  })
})

describe('warnIgnored', () => {
  it("says once per component and prop that kanso-ui's web prop does nothing here", () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})

    warnIgnored('Sample', 'two', 'draws nothing on a phone')
    warnIgnored('Sample', 'two', 'draws nothing on a phone')

    expect(warn).toHaveBeenCalledTimes(1)
    expect(String(warn.mock.calls[0]?.[0])).toBe(
      "react-native-kanso-ui: Sample's two is kanso-ui's for the web and draws nothing on a phone.",
    )
  })

  it('keeps its own count apart from a deprecation of the same name', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})

    warnDeprecated('Sample', 'three', 'draws the default')
    warnIgnored('Sample', 'three', 'draws nothing')

    expect(warn).toHaveBeenCalledTimes(2)
  })
})
