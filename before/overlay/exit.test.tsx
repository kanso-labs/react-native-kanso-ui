import type { ReactNode } from 'react'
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
import {
  AccessibilityInfo,
  BackHandler,
  Dimensions,
  Platform,
  StyleSheet,
  View,
} from 'react-native'
import { getAnimatedStyle } from 'react-native-reanimated'

import { Button } from '../components/button'
import { ComboBox } from '../components/combo-box'
import { DatePicker } from '../components/date-picker'
import { Dialog } from '../components/dialog'
import { FabMenu } from '../components/fab-menu'
import { ListBox } from '../components/list-box'
import { Menu } from '../components/menu'
import { Popover } from '../components/popover'
import { SearchView } from '../components/search-view'
import { Select } from '../components/select'
import { TimePicker } from '../components/time-picker'
import { ThemeScope } from '../theme-scope'
import { scopeFor } from '../theme/scope'
import { OverlayHost } from './host'

// Every panel drawn in the overlay host leaves quicker than it arrived, and
// nothing in it takes a touch from the moment it starts to leave, as
// kanso-ui's src/styles/overlay-exit.test.tsx pins on web. A surface in a
// window of its own is held to the same by src/modal, which the pickers that
// open in one share with Dialog and Sheet.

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

// What React Native hands a press, which the list reads.
const PRESS = {
  currentTarget: { measure: () => undefined },
  nativeEvent: {},
}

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
    element: <ComboBox label="Label" options={OPTIONS} />,
    name: 'ComboBox',
    // Opened from its chevron, since it takes no open state of its own.
    trigger: 'Show suggestions Label',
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

// The surfaces drawn in a window of their own.
const WINDOWS = [
  {
    element: (
      <Dialog.Content defaultOpen>
        <Dialog.Header>
          <Dialog.Title>Headline</Dialog.Title>
        </Dialog.Header>
      </Dialog.Content>
    ),
    name: 'Dialog',
  },
  {
    element: <DatePicker defaultOpen label="Label" />,
    name: 'DatePicker',
  },
  {
    element: <TimePicker defaultOpen label="Label" />,
    name: 'TimePicker',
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

// The view a window keeps its surface in, the nearest one around the panel
// that tells TalkBack anything.
function content() {
  let node = present().parent

  while (node !== null && node.props.importantForAccessibility === undefined) {
    node = node.parent
  }
  if (node === null) {
    throw new TypeError('expected the view holding the surface')
  }
  return node
}

async function drawn({
  element,
  trigger,
}: {
  readonly element: ReactNode
  readonly trigger?: string
}) {
  await render(<ThemeScope>{element}</ThemeScope>)
  if (trigger !== undefined) {
    await fireEvent.press(screen.getByRole('button', { name: trigger }))
  }
  await arrived()
}

function fabMenu(isOpen: boolean) {
  return (
    <FabMenu aria-label="Label" icon={null} isOpen={isOpen}>
      <FabMenu.Item id="first">First item</FabMenu.Item>
    </FabMenu>
  )
}

function isMockedView(value: unknown): value is MockedView {
  return (
    typeof value === 'object' && value !== null && 'measureInWindow' in value
  )
}

// The panel, the topmost view here that closes on VoiceOver's escape gesture,
// or nothing once it has gone.
function panel(): TestInstance | undefined {
  return screen.root
    ?.queryAll((node) => 'onAccessibilityEscape' in node.props)
    .at(-1)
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
    draw: fabMenu,
    name: 'FabMenu',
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
  // The panel takes the touch and nothing in it does, so the second tap of a
  // double tap never reaches what is under it.
  it.each(CASES)(
    '$name takes a touch itself once it starts to',
    async (item) => {
      await drawn(item)

      expect(styleOf(present()).pointerEvents).toBeUndefined()

      await fireEvent(present(), 'accessibilityEscape')

      expect(styleOf(present()).pointerEvents).toBe('box-only')
    },
  )

  it('lets a press through to what is under it on the web, as web does', async () => {
    await render(<ThemeScope>{fabMenu(true)}</ThemeScope>)
    await arrived()

    jest.replaceProperty(Platform, 'OS', 'web')
    await screen.rerender(<ThemeScope>{fabMenu(false)}</ThemeScope>)

    expect(styleOf(present()).pointerEvents).toBe('none')
  })

  it('runs an action once however often it is pressed', async () => {
    const onAction = jest.fn()
    await render(
      <ThemeScope>
        <Menu defaultOpen>
          <Button>Open</Button>
          <Menu.Content onAction={onAction}>
            <Menu.Item id="first">First item</Menu.Item>
          </Menu.Content>
        </Menu>
      </ThemeScope>,
    )
    await arrived()
    const item = screen.getByRole('menuitem', { name: 'First item' })

    await fireEvent.press(item)
    await fireEvent.press(item)

    expect(onAction).toHaveBeenCalledTimes(1)
    expect(panel()).toBeDefined()
  })

  // A double tap from a screen reader presses an element whatever its
  // `pointerEvents` says.
  it.each(CASES)('$name is hidden from a screen reader', async (item) => {
    await drawn(item)

    expect(present().props['aria-hidden']).not.toBe(true)

    await fireEvent(present(), 'accessibilityEscape')

    expect(present().props['aria-hidden']).toBe(true)
  })

  it.each(CASES)('$name leaves over short2', async (item) => {
    await drawn(item)

    expect(getAnimatedStyle(present()).opacity).toBe(1)

    await fireEvent(present(), 'accessibilityEscape')
    await advance(motion.durationShort2 - 1)

    expect(panel()).toBeDefined()

    await advance(1)

    expect(panel()).toBeUndefined()
  })
})

describe('FabMenu as it closes', () => {
  it('listens to the back gesture no longer, and draws no layer to press', async () => {
    const remove = jest.fn()
    const listen = jest
      .spyOn(BackHandler, 'addEventListener')
      .mockReturnValue({ remove })
    await render(<ThemeScope>{fabMenu(true)}</ThemeScope>)
    await arrived()

    expect(listen).toHaveBeenCalledTimes(1)
    expect(remove).not.toHaveBeenCalled()
    expect(present().parent?.children).toHaveLength(2)

    await screen.rerender(<ThemeScope>{fabMenu(false)}</ThemeScope>)

    expect(listen).toHaveBeenCalledTimes(1)
    expect(remove).toHaveBeenCalledTimes(1)
    expect(present().parent?.children).toHaveLength(1)
  })

  it('sends the screen reader back to the FAB once its actions have gone', async () => {
    const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
    await render(<ThemeScope>{fabMenu(true)}</ThemeScope>)
    await arrived()
    send.mockClear()

    await screen.rerender(<ThemeScope>{fabMenu(false)}</ThemeScope>)
    await advance(motion.durationShort2 - 1)

    expect(send).not.toHaveBeenCalled()

    await advance(1)

    expect(send).toHaveBeenCalledTimes(1)
  })
})

describe('a surface in a window of its own as it closes', () => {
  // iOS reads `aria-hidden` and TalkBack `importantForAccessibility`, so each
  // is held to on its own.
  it.each(WINDOWS)('$name takes nothing once it starts to', async (item) => {
    const metrics = { fontScale: 1, height: 800, scale: 1, width: 400 }
    Dimensions.set({ screen: metrics, window: metrics })
    await render(<ThemeScope>{item.element}</ThemeScope>)
    await advance(motion.durationMedium2)

    expect(content().props['aria-hidden']).toBeUndefined()
    expect(content().props.importantForAccessibility).toBe('auto')
    expect(styleOf(content()).pointerEvents).not.toBe('none')

    await fireEvent(present(), 'accessibilityEscape')

    expect(content().props['aria-hidden']).toBe(true)
    expect(content().props.importantForAccessibility).toBe(
      'no-hide-descendants',
    )
    expect(styleOf(content()).pointerEvents).toBe('none')
  })
})

describe('a panel open in a surface its owner closes', () => {
  it('leaves with the menu a submenu opened from', async () => {
    const onAction = jest.fn()
    const menu = (isOpen: boolean) => (
      <ThemeScope>
        <Menu isOpen={isOpen}>
          <Button>Open</Button>
          <Menu.Content>
            <Menu.Submenu>
              <Menu.Item id="first">First item</Menu.Item>
              <Menu.Content onAction={onAction} testID="submenu">
                <Menu.Item id="second">Second item</Menu.Item>
              </Menu.Content>
            </Menu.Submenu>
          </Menu.Content>
        </Menu>
      </ThemeScope>
    )
    await render(menu(true))
    await arrived()
    await fireEvent.press(screen.getByRole('menuitem', { name: 'First item' }))
    await arrived()
    const item = screen.getByRole('menuitem', { name: 'Second item' })

    await screen.rerender(menu(false))
    await fireEvent.press(item)

    expect(onAction).not.toHaveBeenCalled()
    expect(screen.queryByTestId('submenu')).toBe(null)
    expect(
      screen.queryByTestId('submenu', { includeHiddenElements: true }),
    ).not.toBe(null)
  })

  it('takes nothing while the dialog around its field leaves', async () => {
    const onChange = jest.fn()
    const dialog = (isOpen: boolean) => (
      <ThemeScope>
        <Dialog.Content isOpen={isOpen}>
          <Dialog.Header>
            <Dialog.Title>Headline</Dialog.Title>
          </Dialog.Header>
          <Dialog.Body>
            <Select
              defaultOpen
              label="Label"
              onChange={onChange}
              options={OPTIONS}
            />
          </Dialog.Body>
        </Dialog.Content>
      </ThemeScope>
    )
    await render(dialog(true))
    await arrived()
    const option = screen.getByRole('button', { name: /First item/ })

    await screen.rerender(dialog(false))
    await fireEvent.press(option, PRESS)

    expect(onChange).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /First item/ })).toBe(null)

    await screen.rerender(dialog(true))
    await fireEvent.press(option, PRESS)

    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('is inert on the web while the surface hosting it leaves', async () => {
    jest.replaceProperty(Platform, 'OS', 'web')
    // A stand-in that takes any node, so this pins the effects and leaves the
    // element itself to a browser.
    const nodes = new Set<{ inert?: boolean }>()
    Object.defineProperty(globalThis, 'HTMLElement', {
      configurable: true,
      value: {
        [Symbol.hasInstance](node: unknown) {
          if (typeof node !== 'object' || node === null) {
            return false
          }
          nodes.add(node)
          return true
        },
      },
    })
    const inert = () => [...nodes].filter((node) => node.inert === true)
    try {
      await render(<OverlayHost />)

      expect(inert()).toHaveLength(0)

      await screen.rerender(<OverlayHost isLeaving />)

      // The layer that panels open in the surface are drawn in.
      expect(inert()).toHaveLength(1)

      await screen.rerender(<OverlayHost />)

      expect(inert()).toHaveLength(0)
    } finally {
      Reflect.deleteProperty(globalThis, 'HTMLElement')
    }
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
