import { useLayoutEffect, useState, useSyncExternalStore } from 'react'

// What a group of radios shares with its items so that a choice draws again
// only the items it changes: the group publishes the key of its choice to a
// store of its own, and each item reads from it only whether its own key is
// the chosen one. The store is one object for the group's life, so the
// context holding it does not change with the choice, and an item whose
// answer stays the same is not drawn again.
//
// Space is here too. React Native Web presses an element for Space only
// when it is a button, so a radio takes Enter alone there, and Space scrolls
// the page; an item hands `spaceThen` to its `onKeyDown` on the web build.

/**
 * A group's choice, as its items read it: the key chosen, and the call that
 * chooses through the group's latest state.
 */
type ChoiceStore<T> = {
  readonly choose: (value: T) => void
  readonly publish: (chosen: null | string, choose: (value: T) => void) => void
  readonly read: () => null | string
  readonly subscribe: (listener: () => void) => () => void
}

/** A key pressed on an item under web, as React Native Web hands it on. */
type KeyEvent = {
  readonly defaultPrevented?: boolean
  readonly isDefaultPrevented?: () => boolean
  readonly nativeEvent: { readonly key: string; readonly repeat?: boolean }
  readonly preventDefault: () => void
}

const KEY_SPACE = ' '

// The store, holding the key it last published, and the call it chooses
// through, which the group hands it with each publish.
function choiceStoreOf<T>(first: null | string): ChoiceStore<T> {
  let chosen = first
  let chooseThrough: (value: T) => void = chooseNothing
  const listeners = new Set<() => void>()
  return {
    choose: (value) => {
      chooseThrough(value)
    },
    publish: (next, choose) => {
      chooseThrough = choose
      if (next !== chosen) {
        chosen = next
        for (const listener of listeners) {
          listener()
        }
      }
    },
    read: () => chosen,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

// What a store chooses through before its group has published.
function chooseNothing() {
  // Nothing to choose through yet.
}

/** Whether a handler before this one prevented the key's default. */
function isPrevented(event: KeyEvent) {
  return (
    event.defaultPrevented === true || event.isDefaultPrevented?.() === true
  )
}

/**
 * Space on an item under web: it presses the item through `press`, once
 * however long the key is held, unless `isDisabled`, and the page does not
 * scroll. Other keys are left to the page. Every key reaches `onKeyDown`,
 * the call site's own handler, first, since this one takes its place on the
 * item, and a handler that prevents Space's default keeps the item from
 * being pressed, as the DOM's convention has it and as a native radio does
 * in Chromium, the one browser that was checked. Enter never reaches this:
 * React Native Web's press responder takes it first.
 */
function spaceThen<E extends KeyEvent>(
  press: () => void,
  isDisabled: boolean,
  onKeyDown?: ((event: E) => void) | null,
) {
  return (event: E) => {
    onKeyDown?.(event)
    if (event.nativeEvent.key !== KEY_SPACE || isPrevented(event)) {
      return
    }
    event.preventDefault()
    if (!isDisabled && event.nativeEvent.repeat !== true) {
      press()
    }
  }
}

/**
 * The group's store, which publishes `chosen`, the key of its choice, as the
 * group draws it, and chooses through `choose`, the group's latest call.
 */
function useChoiceStore<T>(
  chosen: null | string,
  choose: (value: T) => void,
): ChoiceStore<T> {
  const [store] = useState(() => choiceStoreOf<T>(chosen))

  useLayoutEffect(() => {
    store.publish(chosen, choose)
  })

  return store
}

/** Whether `key` is the one `store` holds chosen. */
function useIsChosen<T>(store: ChoiceStore<T>, key: string) {
  return useSyncExternalStore(store.subscribe, () => store.read() === key)
}

export { spaceThen, useChoiceStore, useIsChosen }
export type { ChoiceStore }
