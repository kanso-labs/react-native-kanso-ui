import { afterEach, describe, expect, it, jest } from '@jest/globals'

import { warnDeprecated, warnIgnored, warnOnce } from '.'

afterEach(() => {
  jest.restoreAllMocks()
})

function spyOnWarn() {
  return jest.spyOn(console, 'warn').mockImplementation(() => undefined)
}

describe('warnDeprecated', () => {
  it('says once per component and prop that the prop is deprecated', () => {
    const warn = spyOnWarn()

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
    const warn = spyOnWarn()

    warnIgnored('Sample', 'two', 'draws nothing on a phone')
    warnIgnored('Sample', 'two', 'draws nothing on a phone')

    expect(warn).toHaveBeenCalledTimes(1)
    expect(String(warn.mock.calls[0]?.[0])).toBe(
      "react-native-kanso-ui: Sample's two is kanso-ui's for the web and draws nothing on a phone.",
    )
  })

  it('keeps its own count apart from a deprecation of the same name', () => {
    const warn = spyOnWarn()

    warnDeprecated('Sample', 'three', 'draws the default')
    warnIgnored('Sample', 'three', 'draws nothing')

    expect(warn).toHaveBeenCalledTimes(2)
  })
})

describe('warnOnce', () => {
  it('says its message once per key, as written', () => {
    const warn = spyOnWarn()

    warnOnce('Whole', 'Whole is deprecated.')
    warnOnce('Whole', 'Whole is deprecated.')

    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledWith(
      'react-native-kanso-ui: Whole is deprecated.',
    )
  })

  it('keeps its keys apart from a prop’s', () => {
    const warn = spyOnWarn()

    warnDeprecated('Other', 'prop', 'draws nothing')
    warnOnce('Other:prop', 'Other is deprecated.')

    expect(warn).toHaveBeenCalledTimes(2)
  })
})
