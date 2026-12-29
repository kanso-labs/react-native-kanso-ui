import { Platform } from 'react-native'

// The page's elements, on the web alone. React Native has an HTMLElement of its
// own, and its views are instances of it, which hold no text, attributes or
// styles, so asking whether there is an HTMLElement does not tell the web.

/** `node` as the element it is in the page, or nothing on iOS and Android. */
function domElementOf(node: unknown): HTMLElement | undefined {
  return Platform.OS === 'web' &&
    typeof HTMLElement !== 'undefined' &&
    node instanceof HTMLElement
    ? node
    : undefined
}

export { domElementOf }
