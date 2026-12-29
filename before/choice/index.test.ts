import { describe, expect, it, jest } from '@jest/globals'
import { act, renderHook } from '@testing-library/react-native'

import { spaceThen, useChoiceStore, useIsChosen } from '.'

// src/choice on its own: the store a group publishes its choice to, the
// answer each item reads from it, and Space on an item under web. The
// components using it test what a person sees; this pins the parts.

// A key pressed on an item under web, as React Native Web hands it on.
function keyOf(key: string, repeat = false) {
  return { nativeEvent: { key, repeat }, preventDefault: jest.fn() }
}

// A key whose default a handler can prevent, as React's own event records.
function preventableKey(key: string) {
  const event = {
    defaultPrevented: false,
    nativeEvent: { key, repeat: false },
    preventDefault: () => {
      event.defaultPrevented = true
    },
  }
  return event
}

// A call site's handler that keeps Space from choosing.
function preventSpace(event: {
  nativeEvent: { key: string }
  preventDefault: () => void
}) {
  if (event.nativeEvent.key === ' ') {
    event.preventDefault()
  }
}

describe('useChoiceStore', () => {
  it('reads the key it was first drawn with, before it publishes', async () => {
    const { result } = await renderHook(() =>
      useChoiceStore<string>('a', jest.fn()),
    )

    expect(result.current.read()).toBe('a')
  })

  it('is one store for the group’s life, which publishes each new key', async () => {
    const { rerender, result } = await renderHook(
      ({ chosen }: { readonly chosen: null | string }) =>
        useChoiceStore<string>(chosen, jest.fn()),
      { initialProps: { chosen: 'a' } },
    )
    const first = result.current

    await rerender({ chosen: 'b' })
    expect(result.current).toBe(first)
    expect(first.read()).toBe('b')

    await rerender({ chosen: null })
    expect(first.read()).toBeNull()
  })

  it('chooses through the latest call the group drew with', async () => {
    const earlier = jest.fn()
    const later = jest.fn()
    const { rerender, result } = await renderHook(
      ({ choose }: { readonly choose: (value: string) => void }) =>
        useChoiceStore<string>('a', choose),
      { initialProps: { choose: earlier } },
    )

    await rerender({ choose: later })
    result.current.choose('b')

    expect(earlier).not.toHaveBeenCalled()
    expect(later).toHaveBeenCalledWith('b')
  })

  it('tells its listeners when the key changes, and only then, until they leave', async () => {
    const { rerender, result } = await renderHook(
      ({ chosen }: { readonly chosen: string }) =>
        useChoiceStore<string>(chosen, jest.fn()),
      { initialProps: { chosen: 'a' } },
    )
    const listener = jest.fn()
    const leave = result.current.subscribe(listener)

    await rerender({ chosen: 'a' })
    expect(listener).not.toHaveBeenCalled()

    await rerender({ chosen: 'b' })
    expect(listener).toHaveBeenCalledTimes(1)

    leave()
    await rerender({ chosen: 'c' })
    expect(listener).toHaveBeenCalledTimes(1)
  })
})

describe('useIsChosen', () => {
  it('answers whether its key is the chosen one, and follows the choice', async () => {
    const { rerender, result } = await renderHook(
      ({ chosen }: { readonly chosen: string }) => {
        const store = useChoiceStore<string>(chosen, jest.fn())
        return [useIsChosen(store, 'a'), useIsChosen(store, 'b')]
      },
      { initialProps: { chosen: 'a' } },
    )

    expect(result.current).toEqual([true, false])

    await act(async () => {
      await rerender({ chosen: 'b' })
    })
    expect(result.current).toEqual([false, true])
  })
})

describe('spaceThen', () => {
  it('presses with Space, once however long it is held, and keeps the page still', () => {
    const press = jest.fn()
    const handle = spaceThen(press, false)
    const space = keyOf(' ')

    handle(space)
    handle(keyOf(' ', true))

    expect(space.preventDefault).toHaveBeenCalled()
    expect(press).toHaveBeenCalledTimes(1)
  })

  it('leaves other keys to the page', () => {
    const press = jest.fn()
    const tab = keyOf('Tab')

    spaceThen(press, false)(tab)

    expect(tab.preventDefault).not.toHaveBeenCalled()
    expect(press).not.toHaveBeenCalled()
  })

  it('presses nothing on an item ruled out, and still keeps the page still', () => {
    const press = jest.fn()
    const space = keyOf(' ')

    spaceThen(press, true)(space)

    expect(space.preventDefault).toHaveBeenCalled()
    expect(press).not.toHaveBeenCalled()
  })

  it('hands every key to the call site’s own handler first', () => {
    const order: string[] = []
    const onKeyDown = jest.fn((event: ReturnType<typeof keyOf>) => {
      order.push(event.nativeEvent.key)
    })
    const handle = spaceThen(
      () => {
        order.push('press')
      },
      false,
      onKeyDown,
    )

    handle(keyOf('Tab'))
    handle(keyOf(' '))

    expect(order).toEqual(['Tab', ' ', 'press'])
  })

  it('presses nothing when the call site’s handler prevents Space’s default', () => {
    const press = jest.fn()

    spaceThen(press, false, preventSpace)(preventableKey(' '))

    expect(press).not.toHaveBeenCalled()
  })

  it('reads a prevented default through isDefaultPrevented too', () => {
    const press = jest.fn()
    const space = {
      ...keyOf(' '),
      isDefaultPrevented: () => true,
    }

    spaceThen(press, false)(space)

    expect(press).not.toHaveBeenCalled()
  })
})
