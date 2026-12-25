import type { StyleProp, ViewStyle } from 'react-native'

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import { act, render, screen } from '@testing-library/react-native'
import { AccessibilityInfo, StyleSheet, Text } from 'react-native'
import { getAnimatedStyle } from 'react-native-reanimated'

import type { SkeletonBarSize } from '.'

import { Skeleton } from '.'
import { I18nProvider } from '../../i18n/provider'
import { scopeFor } from '../../theme/scope'

// What the next skeleton the device draws is told about reduced motion.
let mockReducedMotion = false

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual<object>('react-native-reanimated'),
  useReducedMotion: () => mockReducedMotion,
}))

const { theme } = scopeFor('light', {})
const { colors, radii, sizing, spacing } = theme

// A circle, hoisted so it is one stable element per render.
const MARK = <Skeleton.Circle />

async function advance(milliseconds: number) {
  await act(() => {
    jest.advanceTimersByTime(milliseconds)
  })
}

function opacity() {
  const value: unknown = getAnimatedStyle(root()).opacity
  if (typeof value !== 'number') {
    throw new TypeError('expected an opacity')
  }
  return value
}

async function renderRows() {
  return render(
    <Skeleton testID="skeleton">
      <Skeleton.Row leading={MARK} lines={2}>
        <Skeleton.Bar size="md" width="60%" />
        <Skeleton.Bar width={120} />
      </Skeleton.Row>
      <Skeleton.Row>
        <Skeleton.Bar size="lg" width="80%" />
      </Skeleton.Row>
    </Skeleton>,
  )
}

// The skeleton's own view, which holds the shapes and fades them.
function root() {
  return screen.getByTestId('skeleton')
}

// The view the shapes are drawn in, hidden from a screen reader.
function shapes() {
  const [inner] = root().children
  if (typeof inner === 'string') {
    throw new TypeError('expected the view the shapes are drawn in')
  }
  return inner
}

function styleOf(element: {
  props: { style?: StyleProp<ViewStyle> }
}): ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  mockReducedMotion = false
  jest.useRealTimers()
})

describe('Skeleton', () => {
  describe('for a screen reader', () => {
    it('is one busy element, named Loading', async () => {
      await renderRows()

      const [only, ...rest] = screen.getAllByRole('progressbar')

      expect(rest).toHaveLength(0)
      expect(only).toBe(root())
      expect(root().props).toMatchObject({
        accessible: true,
        'aria-busy': true,
        'aria-label': 'Loading',
      })
      expect(screen.getByRole('progressbar', { name: 'Loading' })).toBe(root())
    })

    it('hides what it holds, so nothing inside is read past it', async () => {
      await render(
        <Skeleton testID="skeleton">
          <Text>Label</Text>
        </Skeleton>,
      )

      expect(shapes().props).toMatchObject({
        accessibilityElementsHidden: true,
        importantForAccessibility: 'no-hide-descendants',
      })
      expect(screen.queryByText('Label')).toBeNull()
    })

    it("says the library's word for loading in the locale", async () => {
      await render(
        <I18nProvider locale="pt-BR">
          <Skeleton testID="skeleton" />
        </I18nProvider>,
      )

      expect(root().props['aria-label']).toBe('Carregando')
    })

    it('takes a name of the call site', async () => {
      await render(<Skeleton aria-label="Label" testID="skeleton" />)

      expect(screen.getByRole('progressbar', { name: 'Label' })).toBe(root())
    })
  })

  describe('the fade', () => {
    it('fades from full opacity to 60% over 1.5 seconds, and back', async () => {
      await renderRows()
      await advance(0)

      expect(opacity()).toBeCloseTo(1, 2)

      await advance(1500)

      expect(opacity()).toBeCloseTo(0.6, 2)

      await advance(1500)

      expect(opacity()).toBeCloseTo(1, 2)
    })

    it('holds at full opacity under reduced motion', async () => {
      mockReducedMotion = true
      await renderRows()

      await advance(750)
      expect(opacity()).toBe(1)
      await advance(750)
      expect(opacity()).toBe(1)
    })
  })

  describe('the delay', () => {
    it('draws nothing before the delay has passed', async () => {
      await render(
        <Skeleton delay={1000} testID="skeleton">
          <Text>Label</Text>
        </Skeleton>,
      )

      expect(screen.toJSON()).toBeNull()
      await advance(999)
      expect(screen.toJSON()).toBeNull()
      expect(screen.queryByRole('progressbar')).toBeNull()
      expect(screen.queryByTestId('skeleton')).toBeNull()
    })

    it('announces nothing before the delay, or after it', async () => {
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility')
      const announceWith = jest.spyOn(
        AccessibilityInfo,
        'announceForAccessibilityWithOptions',
      )

      await render(<Skeleton delay={1000} testID="skeleton" />)
      await advance(1000)

      // It is heard as the busy progress bar it draws, when a screen reader
      // reaches it, and never as an announcement of its own.
      expect(screen.getByRole('progressbar', { name: 'Loading' })).toBe(root())
      expect(announce).not.toHaveBeenCalled()
      expect(announceWith).not.toHaveBeenCalled()
      announce.mockRestore()
      announceWith.mockRestore()
    })

    it('draws one busy progress bar, named Loading, once it has passed', async () => {
      await render(
        <Skeleton delay={1000} testID="skeleton">
          <Skeleton.Bar width="50%" />
        </Skeleton>,
      )
      await advance(1000)

      const [only, ...rest] = screen.getAllByRole('progressbar')

      expect(rest).toHaveLength(0)
      expect(only).toBe(root())
      expect(root().props).toMatchObject({
        accessible: true,
        'aria-busy': true,
        'aria-label': 'Loading',
      })
      expect(shapes().props).toMatchObject({
        accessibilityElementsHidden: true,
        importantForAccessibility: 'no-hide-descendants',
      })
    })

    it('leaves no timer behind when it unmounts before the delay', async () => {
      const set = jest.spyOn(globalThis, 'setTimeout')
      const clear = jest.spyOn(globalThis, 'clearTimeout')
      const { unmount } = await render(
        <Skeleton delay={1000} testID="skeleton" />,
      )
      const index = set.mock.calls.findIndex(([, ms]) => ms === 1000)
      const timer: unknown = set.mock.results[index]?.value

      expect(timer).toBeDefined()
      expect(clear).not.toHaveBeenCalledWith(timer)
      await unmount()
      expect(clear).toHaveBeenCalledWith(timer)
      set.mockRestore()
      clear.mockRestore()
    })

    it('waits again when it mounts again', async () => {
      const { rerender } = await render(
        <Skeleton delay={1000} key="first" testID="skeleton" />,
      )

      await advance(1000)
      expect(screen.queryByTestId('skeleton')).not.toBeNull()

      await rerender(<Skeleton delay={1000} key="second" testID="skeleton" />)
      expect(screen.queryByTestId('skeleton')).toBeNull()
      await advance(1000)
      expect(screen.queryByTestId('skeleton')).not.toBeNull()
    })

    it.each([0, -1, Number.NaN])(
      'draws in its first render for a delay of %d',
      async (delay) => {
        await render(<Skeleton delay={delay} testID="skeleton" />)

        expect(screen.getByRole('progressbar', { name: 'Loading' })).toBe(
          root(),
        )
      },
    )

    it('draws in its first render when no delay is given', async () => {
      await render(<Skeleton testID="skeleton" />)

      expect(screen.getByRole('progressbar', { name: 'Loading' })).toBe(root())
    })

    it('counts a longer delay, given while it waits, from the mount', async () => {
      const { rerender } = await render(
        <Skeleton delay={500} testID="skeleton" />,
      )

      await advance(300)
      await rerender(<Skeleton delay={1000} testID="skeleton" />)
      await advance(699)
      expect(screen.queryByTestId('skeleton')).toBeNull()
      await advance(1)
      expect(screen.queryByTestId('skeleton')).not.toBeNull()
    })

    it('counts a shorter delay, given while it waits, from the mount', async () => {
      const { rerender } = await render(
        <Skeleton delay={1000} testID="skeleton" />,
      )

      await advance(300)
      await rerender(<Skeleton delay={500} testID="skeleton" />)
      await advance(199)
      expect(screen.queryByTestId('skeleton')).toBeNull()
      await advance(1)
      expect(screen.queryByTestId('skeleton')).not.toBeNull()
    })

    it('draws at once for a shorter delay that has already passed', async () => {
      const { rerender } = await render(
        <Skeleton delay={1000} testID="skeleton" />,
      )

      await advance(600)
      await rerender(<Skeleton delay={500} testID="skeleton" />)
      await advance(0)
      expect(screen.queryByTestId('skeleton')).not.toBeNull()
    })

    it('draws in the same render for a delay changed to 0', async () => {
      const { rerender } = await render(
        <Skeleton delay={1000} testID="skeleton" />,
      )

      await advance(300)
      await rerender(<Skeleton delay={0} testID="skeleton" />)
      expect(screen.queryByTestId('skeleton')).not.toBeNull()
    })

    it('stays drawn when the delay goes to 0 and back before a tick', async () => {
      const { rerender } = await render(
        <Skeleton delay={1000} testID="skeleton" />,
      )

      await advance(300)
      await rerender(<Skeleton delay={0} testID="skeleton" />)
      await rerender(<Skeleton delay={1000} testID="skeleton" />)
      expect(screen.queryByTestId('skeleton')).not.toBeNull()
    })

    it.each([Infinity, 2 ** 32])(
      'draws nothing a day into a delay of %d',
      async (delay) => {
        await render(<Skeleton delay={delay} testID="skeleton" />)
        await advance(24 * 60 * 60 * 1000)
        expect(screen.queryByTestId('skeleton')).toBeNull()
      },
    )

    it('counts the delay on a clock a change of the date does not move', async () => {
      const { rerender } = await render(
        <Skeleton delay={1000} testID="skeleton" />,
      )

      await advance(300)
      jest.setSystemTime(Date.now() + 60 * 60 * 1000)
      await rerender(<Skeleton delay={500} testID="skeleton" />)
      await advance(0)
      expect(screen.queryByTestId('skeleton')).toBeNull()
      await advance(200)
      expect(screen.queryByTestId('skeleton')).not.toBeNull()
    })

    it('stays drawn when the delay grows after it has drawn', async () => {
      const { rerender } = await render(
        <Skeleton delay={500} testID="skeleton" />,
      )

      await advance(500)
      await rerender(<Skeleton delay={5000} testID="skeleton" />)
      await advance(0)
      expect(screen.queryByTestId('skeleton')).not.toBeNull()
      await advance(5000)
      expect(screen.queryByTestId('skeleton')).not.toBeNull()
    })

    it('fades once it has drawn, starting from full opacity', async () => {
      await render(<Skeleton delay={1000} testID="skeleton" />)
      await advance(1000)
      await advance(0)

      expect(opacity()).toBeCloseTo(1, 2)
      await advance(1500)
      expect(opacity()).toBeCloseTo(0.6, 2)
    })

    it('holds at full opacity under reduced motion once it has drawn', async () => {
      mockReducedMotion = true
      await render(<Skeleton delay={1000} testID="skeleton" />)
      await advance(1000)

      expect(opacity()).toBe(1)
      await advance(750)
      expect(opacity()).toBe(1)
      await advance(750)
      expect(opacity()).toBe(1)
    })
  })

  describe('the rows', () => {
    it("stand at the list's 72dp for two lines and 56dp for one", async () => {
      await renderRows()

      const [two, one] = shapes().children.map((row) => {
        if (typeof row === 'string') {
          throw new TypeError('expected a row')
        }
        return styleOf(row)
      })

      expect(two).toMatchObject({
        alignItems: 'center',
        flexDirection: 'row',
        gap: spacing.lg,
        minHeight: sizing.rowMd,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
      })
      expect(one.minHeight).toBe(sizing.rowSm)
    })

    it.each<[SkeletonBarSize, number]>([
      ['sm', 12],
      ['md', 14],
      ['lg', 28],
    ])(
      'draws a %s bar %ddp tall, at the 4dp corner, as wide as it is told',
      async (size, height) => {
        await render(
          <Skeleton testID="skeleton">
            <Skeleton.Bar size={size} width="50%" />
          </Skeleton>,
        )

        const [bar] = shapes().children

        if (typeof bar === 'string') {
          throw new TypeError('expected a bar')
        }
        expect(styleOf(bar)).toMatchObject({
          backgroundColor: colors.surfaceContainerHighest,
          borderRadius: radii.xs,
          height,
          width: '50%',
        })
      },
    )

    it('draws a 40dp circle for a mark', async () => {
      await render(
        <Skeleton testID="skeleton">
          <Skeleton.Circle />
        </Skeleton>,
      )

      const [circle] = shapes().children

      if (typeof circle === 'string') {
        throw new TypeError('expected a circle')
      }
      expect(styleOf(circle)).toMatchObject({
        backgroundColor: colors.surfaceContainerHighest,
        borderRadius: radii.pill,
        height: 40,
        width: 40,
      })
    })
  })
})
