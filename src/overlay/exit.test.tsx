import type {
  HostInstance,
  StyleProp,
  ViewProps,
  ViewStyle,
} from 'react-native'
import type { TestInstance } from 'test-renderer'

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { AccessibilityInfo, Dimensions, StyleSheet, View } from 'react-native'
import { getAnimatedStyle } from 'react-native-reanimated'

import { Button } from '../components/button'
import { DatePicker } from '../components/date-picker'
import { Dialog } from '../components/dialog'
import { FabMenu } from '../components/fab-menu'
import { ListBox } from '../components/list-box'
import { Menu } from '../components/menu'
import { Popover } from '../components/popover'
import { SearchView } from '../components/search-view'
import { Select } from '../components/select'
import { ThemeScope } from '../theme-scope'
import { scopeFor } from '../theme/scope'

// Every panel drawn in the overlay host leaves quicker than it arrived, and
// takes no touch from the moment it starts to leave, as kanso-ui's
// src/styles/overlay-exit.test.tsx pins on web. A surface in a window of its
// own is held to the same by src/modal, which Dialog's and Sheet's tests pin.

// What React Native's Jest preset draws a View as: a class component holding
// its props, with the native methods on its prototype.
type MockedView = Pick<HostInstance, 'measureInWindow'> & {
  readonly props: ViewProps
}

const { motion } = scopeFor('light', {}).theme

const INITIAL = {
  screen: Dimensions.get('screen'),
  window: Dimensions.get('window'),
}

const OPTIONS = <ListBox.Item id="first">First item</ListBox.Item>

const CASES = [
  {
    element: (
      <Popover defaultOpen>
        <Button>Open</Button>
        <Popover.Content>
          <Popover.Title>First item</Popover.Title>
        </Popover.Content>
      </Popover>
    ),
    name: 'Popover',
  },
  {
    element: (
      <Menu defaultOpen>
        <Button>Open</Button>
        <Menu.Content>
          <Menu.Item id="first">First item</Menu.Item>
        </Menu.Content>
      </Menu>
    ),
    name: 'Menu',
  },
  {
    element: <Select defaultOpen label="Label" options={OPTIONS} />,
    name: 'Select',
  },
  {
    element: <DatePicker defaultOpen label="Label" />,
    name: 'DatePicker',
  },
  {
    element: (
      <FabMenu aria-label="Label" defaultOpen icon={null}>
        <FabMenu.Item id="first">First item</FabMenu.Item>
      </FabMenu>
    ),
    name: 'FabMenu',
  },
]

async function advance(milliseconds: number) {
  await act(() => {
    jest.advanceTimersByTime(milliseconds)
  })
}

// The panel, placed and arrived.
async function arrived() {
  await fireEvent(present(), 'layout', {
    nativeEvent: { layout: { height: 168, width: 320, x: 0, y: 0 } },
  })
  await advance(motion.durationShort3)
}

function isMockedView(value: unknown): value is MockedView {
  return (
    typeof value === 'object' && value !== null && 'measureInWindow' in value
  )
}

// The panel, the one view here that closes on VoiceOver's escape gesture, or
// nothing once it has gone.
function panel(): TestInstance | undefined {
  return screen.root
    ?.queryAll((node) => 'onAccessibilityEscape' in node.props)
    .at(0)
}

function present() {
  const found = panel()

  if (found === undefined) {
    throw new TypeError('expected the panel')
  }
  return found
}

function searchView(isOpen: boolean) {
  return (
    <SearchView isOpen={isOpen}>
      <Button>Open</Button>
      <SearchView.Content label="Label" />
    </SearchView>
  )
}

function styleOf(element: {
  readonly props: { readonly style?: StyleProp<ViewStyle> }
}): ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

// The surfaces a call site can open again while they leave, each opened by
// `isOpen`, and drawn by the panel, or by a window of its own.
const REOPENED = [
  {
    draw: (isOpen: boolean) => (
      <Popover isOpen={isOpen}>
        <Button>Open</Button>
        <Popover.Content>
          <Popover.Title>First item</Popover.Title>
        </Popover.Content>
      </Popover>
    ),
    name: 'Popover',
  },
  {
    draw: (isOpen: boolean) => (
      <Menu isOpen={isOpen}>
        <Button>Open</Button>
        <Menu.Content>
          <Menu.Item id="first">First item</Menu.Item>
        </Menu.Content>
      </Menu>
    ),
    name: 'Menu',
  },
  {
    draw: (isOpen: boolean) => (
      <Dialog.Content isOpen={isOpen}>
        <Dialog.Header>
          <Dialog.Title>Headline</Dialog.Title>
        </Dialog.Header>
      </Dialog.Content>
    ),
    name: 'Dialog',
  },
  {
    draw: searchView,
    name: 'SearchView',
  },
]

beforeEach(() => {
  jest.useFakeTimers()
  // Wide enough for a picker to hang under its field.
  const metrics = { fontScale: 1, height: 1000, scale: 1, width: 800 }
  Dimensions.set({ screen: metrics, window: metrics })
  const prototype: unknown = View.prototype
  if (!isMockedView(prototype)) {
    throw new TypeError('expected the View the Jest preset mocks')
  }
  jest.spyOn(prototype, 'measureInWindow').mockImplementation((callback) => {
    callback(0, 0, 320, 56)
  })
})

afterEach(() => {
  Dimensions.set(INITIAL)
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('a panel as it closes', () => {
  it.each(CASES)('$name takes no touch once it starts to', async (item) => {
    await render(<ThemeScope>{item.element}</ThemeScope>)
    await arrived()

    expect(styleOf(present()).pointerEvents).not.toBe('none')

    await fireEvent(present(), 'accessibilityEscape')

    expect(styleOf(present()).pointerEvents).toBe('none')
  })

  // A double tap from a screen reader presses an element whatever its
  // `pointerEvents` says.
  it.each(CASES)('$name is hidden from a screen reader', async (item) => {
    await render(<ThemeScope>{item.element}</ThemeScope>)
    await arrived()

    expect(present().props['aria-hidden']).not.toBe(true)

    await fireEvent(present(), 'accessibilityEscape')

    expect(present().props['aria-hidden']).toBe(true)
  })

  it.each(CASES)('$name leaves over short2', async (item) => {
    await render(<ThemeScope>{item.element}</ThemeScope>)
    await arrived()

    expect(getAnimatedStyle(present()).opacity).toBe(1)

    await fireEvent(present(), 'accessibilityEscape')
    await advance(motion.durationShort2 - 1)

    expect(panel()).toBeDefined()

    await advance(1)

    expect(panel()).toBeUndefined()
  })
})

describe('a surface opened again while it leaves', () => {
  it.each(REOPENED)('$name takes the screen reader again', async ({ draw }) => {
    const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
    await render(<ThemeScope>{draw(true)}</ThemeScope>)
    await arrived()
    send.mockClear()

    await screen.rerender(<ThemeScope>{draw(false)}</ThemeScope>)
    await advance(motion.durationShort2 / 2)

    expect(panel()).toBeDefined()
    expect(send).not.toHaveBeenCalled()

    await screen.rerender(<ThemeScope>{draw(true)}</ThemeScope>)
    await advance(motion.durationShort3)

    expect(send).toHaveBeenCalledTimes(1)
    expect(panel()).toBeDefined()
  })

  it('SearchView takes it again full screen', async () => {
    const metrics = { fontScale: 1, height: 800, scale: 1, width: 400 }
    Dimensions.set({ screen: metrics, window: metrics })
    const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
    await render(<ThemeScope>{searchView(true)}</ThemeScope>)
    await advance(motion.durationShort3)
    send.mockClear()

    await screen.rerender(<ThemeScope>{searchView(false)}</ThemeScope>)
    await advance(motion.durationShort2 / 2)

    expect(send).not.toHaveBeenCalled()

    await screen.rerender(<ThemeScope>{searchView(true)}</ThemeScope>)

    expect(send).toHaveBeenCalledTimes(1)
  })
})
