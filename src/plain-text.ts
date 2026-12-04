import { isValidElement, type ReactNode } from 'react'

/**
 * The words a node draws, read through the elements that hold them, such as
 * a `Text` or a fragment around a string, as a browser reads an element's
 * text for `aria-labelledby`. `undefined` where a part draws words that are
 * not among its children, such as a component writing its own, since those
 * cannot be read off the node.
 */
function spokenTextOf(node: ReactNode): string | undefined {
  if (node === null || node === undefined || typeof node === 'boolean') {
    return ''
  }
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node)
  }
  if (Array.isArray(node)) {
    const parts = node.map((part: ReactNode) => spokenTextOf(part))

    return parts.every((part) => part !== undefined)
      ? parts.join('')
      : undefined
  }
  if (isValidElement<{ readonly children?: ReactNode }>(node)) {
    const { children } = node.props

    return children === undefined ? undefined : spokenTextOf(children)
  }

  return undefined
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

export { spokenTextOf, textOf }
