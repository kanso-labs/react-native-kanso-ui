import type { HostInstance } from 'react-native'

import {
  createContext,
  use,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'

// The text in a dialog's or a sheet's body, which a screen reader is sent to
// on iOS and Android when the surface has no headline and no action that is
// not destructive: Kanso puts the question there when there is no headline,
// and a text is an element a screen reader can land on, where the panel is
// not. Internal: nothing here is exported from the package.

type RegisterText = (text: () => HostInstance | null) => () => void

/** Where a text in a surface's body registers itself, and nothing elsewhere. */
const BodyTextContext = createContext<null | RegisterText>(null)

/**
 * The surface's own registry, which its body hands on as `BodyTextContext`,
 * so a text elsewhere in the surface, its headline's or an action's, is not
 * one of the body's.
 */
const SurfaceTextsContext = createContext<null | RegisterText>(null)

/**
 * A ref for a text that registers it with the body it is drawn in, if any,
 * from the moment it mounts until it unmounts. A body's own text, drawn
 * outside the context it hands its children, names the surface's registry.
 * A text drawn inside another, `isNested`, registers nothing: on iOS and
 * Android it is a run of the outer one's string, with no element a screen
 * reader can land on, and the outer one registers in its place.
 */
function useBodyText(own: null | RegisterText = null, isNested = false) {
  const context = use(BodyTextContext)
  const register = isNested ? null : (own ?? context)
  const node = useRef<HostInstance | null>(null)
  useLayoutEffect(() => register?.(() => node.current), [register])

  return node
}

/**
 * The texts a surface's body holds, which `useBodyText` registers in the
 * order their layout effects run, and `first` reads. Those run child first,
 * so a text inside another would come before it, which is why a nested text
 * registers nothing; among texts side by side, the order a body opens with
 * is the order they are drawn in.
 */
function useBodyTexts() {
  const [texts] = useState(() => new Set<() => HostInstance | null>())
  const register = useCallback(
    (text: () => HostInstance | null) => {
      texts.add(text)
      return () => {
        texts.delete(text)
      }
    },
    [texts],
  )
  const first = useCallback(() => {
    for (const text of texts) {
      const node = text()
      if (node !== null) {
        return node
      }
    }
    return null
  }, [texts])

  return { first, register }
}

export { BodyTextContext, SurfaceTextsContext, useBodyText, useBodyTexts }
