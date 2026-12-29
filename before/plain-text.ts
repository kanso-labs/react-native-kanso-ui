import { Fragment, isValidElement, type ReactNode } from 'react'
import { Text as NativeText } from 'react-native'

import { Text } from './components/text'

/** What reading a node found: its words, and what could not be read. */
type Reading = {
  /** An element with no children, which may draw words or none. */
  readonly silent: boolean
  readonly text: string
  /** An element whose words may differ from its children. */
  readonly unread: boolean
}

const NOTHING: Reading = { silent: false, text: '', unread: false }

// The elements whose children are the words they draw: a fragment, and the
// text of React Native and of the library. Any other element may draw words
// other than its children, as a translation wrapper given fallback text
// does, so what it holds is not taken for what it says.
const TEXT_TYPES: ReadonlySet<unknown> = new Set([Fragment, NativeText, Text])

function read(node: ReactNode): Reading {
  if (node === null || node === undefined || typeof node === 'boolean') {
    return NOTHING
  }
  if (typeof node === 'string' || typeof node === 'number') {
    return { silent: false, text: String(node), unread: false }
  }
  if (Array.isArray(node)) {
    const parts = node.map((part: ReactNode) => read(part))

    return {
      silent: parts.some((part) => part.silent),
      text: parts.map((part) => part.text).join(''),
      unread: parts.some((part) => part.unread),
    }
  }
  if (isValidElement<{ readonly children?: ReactNode }>(node)) {
    const { children } = node.props

    if (children === undefined) {
      return { silent: true, text: '', unread: false }
    }
    return TEXT_TYPES.has(node.type)
      ? read(children)
      : { silent: false, text: '', unread: true }
  }

  return { silent: false, text: '', unread: true }
}

/**
 * The words a node draws, read through the elements that hold them, a `Text`
 * or a fragment around a string, as a browser reads an element's text for
 * `aria-labelledby`. An element with no children, such as an icon, adds no
 * words. `undefined` where the words cannot be read off the node: a part is
 * an element other than those whose children it may draw differently, such as
 * a translation wrapper given fallback text, or nothing but childless
 * elements is there, which may be a component writing words of its own.
 */
function spokenTextOf(node: ReactNode): string | undefined {
  const reading = read(node)
  const text = reading.text.trim()

  if (reading.unread || (reading.silent && text === '')) {
    return undefined
  }
  return text
}

/**
 * What a node says as plain text: a string or a number, or a list of them
 * joined, and `undefined` where it holds anything else, whose words cannot
 * be read off it.
 */
function textOf(node: ReactNode): string | undefined {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node)
  }
  if (!Array.isArray(node)) {
    return undefined
  }

  const parts = node.map((part: ReactNode) => textOf(part))

  return parts.every((part) => part !== undefined) ? parts.join('') : undefined
}

/**
 * The words of a text as native drew its lines, on one line and without the
 * character that stands for a view, or `undefined` where it drew none.
 */
function wordsOf(
  lines: readonly { readonly text: string }[],
): string | undefined {
  const words = lines
    .map((line) => line.text)
    .join('')
    .replaceAll('\uFFFC', ' ')
    .replaceAll(/\s+/gu, ' ')
    .trim()

  return words === '' ? undefined : words
}

export { spokenTextOf, textOf, wordsOf }
