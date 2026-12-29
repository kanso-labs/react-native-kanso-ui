import type { StyleProp, TextStyle } from 'react-native'
import type { TestInstance } from 'test-renderer'

import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { render, screen, waitFor } from '@testing-library/react-native'
import { Platform, StyleSheet } from 'react-native'

import { Breadcrumbs, BreadcrumbsItem } from './breadcrumbs'
import { Tabs } from './tabs'

// The faces the app has registered with expo-font, which a case fills in.
const mockLoaded = new Set<string>()

jest.mock(
  'expo-font',
  () => ({ isLoaded: (family: string) => mockLoaded.has(family) }),
  { virtual: true },
)

// The family the tabs' and the crumbs' roles name first.
const FAMILY = 'Roboto Flex'

afterEach(() => {
  mockLoaded.clear()
  jest.restoreAllMocks()
})

function Bar() {
  return (
    <Tabs>
      <Tabs.List aria-label="Sections">
        <Tabs.Tab id="first">First item</Tabs.Tab>
        <Tabs.Tab id="second">Second item</Tabs.Tab>
      </Tabs.List>
    </Tabs>
  )
}

// The family the text is drawn in: its own, or the one the text around it
// sets, which a link nested in a crumb's text takes.
function familyOf(text: string) {
  let node: null | TestInstance = screen.getByText(text)
  while (node !== null) {
    const { fontFamily } = styleOf(node)
    if (fontFamily !== undefined) {
      return fontFamily
    }
    node = node.parent
  }
  return undefined
}

function styleOf(element: {
  props: { style?: StyleProp<TextStyle> }
}): TextStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

function Trail() {
  return (
    <Breadcrumbs aria-label="Label">
      <BreadcrumbsItem href="/first">First item</BreadcrumbsItem>
      <BreadcrumbsItem>Second item</BreadcrumbsItem>
    </Breadcrumbs>
  )
}

// On iOS and Android a family names one face, which a `fontWeight` beside it
// does not change, so each label has to name the face at the weight it is
// drawn at rather than the one its role is set at: `t-label-strong` is 600
// and `t-body-small` 400, while a resting tab is 500 and the current crumb
// 600.
describe.each(['android', 'ios'] as const)('faces on %s', (os) => {
  it('draws a resting tab in the medium face and the selected one in the semibold', async () => {
    jest.replaceProperty(Platform, 'OS', os)
    mockLoaded.add(FAMILY)
    mockLoaded.add(`${FAMILY} Medium`)
    mockLoaded.add(`${FAMILY} SemiBold`)
    await render(<Bar />)

    await waitFor(() => {
      expect(familyOf('First item')).toBe(`${FAMILY} SemiBold`)
    })
    expect(familyOf('Second item')).toBe(`${FAMILY} Medium`)
  })

  it('draws a crumb link in the medium face and the current item in the semibold', async () => {
    jest.replaceProperty(Platform, 'OS', os)
    mockLoaded.add(FAMILY)
    mockLoaded.add(`${FAMILY} Regular`)
    mockLoaded.add(`${FAMILY} Medium`)
    mockLoaded.add(`${FAMILY} SemiBold`)
    await render(<Trail />)

    await waitFor(() => {
      expect(familyOf('Second item')).toBe(`${FAMILY} SemiBold`)
    })
    expect(familyOf('First item')).toBe(`${FAMILY} Medium`)
  })
})

// Android's own font draws a weight of 500 or 600 as it draws 400, so a
// label at either names its medium face.
describe('faces on Android without registered faces', () => {
  it('draws the crumbs in the system font’s medium face', async () => {
    jest.replaceProperty(Platform, 'OS', 'android')
    await render(<Trail />)

    await waitFor(() => {
      expect(familyOf('First item')).toBe('sans-serif-medium')
    })
    expect(familyOf('Second item')).toBe('sans-serif-medium')
  })
})
