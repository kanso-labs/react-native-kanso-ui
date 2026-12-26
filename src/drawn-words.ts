// The words an element of a browser's page draws, for a name a call site's
// own component would otherwise keep to itself.

// The part of a browser's page this reads, so the library's types ask for no
// DOM.
type Page = {
  getComputedStyle?(node: PageNode): { readonly display: string }
  readonly globalThis: unknown
  readonly MutationObserver?: new (report: () => void) => {
    readonly disconnect: () => void
    observe(node: PageNode, options: object): void
  }
}

type PageNode = {
  readonly childNodes: Iterable<PageNode>
  readonly data?: string
  readonly getAttribute?: (name: string) => null | string
}

const ELEMENT = 1

/**
 * Tells `report` the words of the first element in `box`, now and whenever
 * they change, and returns the cleanup. `undefined` is told where it draws
 * none. Where `box` is no element of a browser's page, as on native, it is
 * told nothing.
 */
function followWords(
  box: unknown,
  report: (words: string | undefined) => void,
): (() => void) | undefined {
  const page: Page = globalThis
  if (page.MutationObserver === undefined || !isElement(box)) {
    return undefined
  }
  const tell = () => {
    const first = [...box.childNodes].at(0)
    const words = first === undefined ? '' : tidy(wordsOf(page, first))
    report(words === '' ? undefined : words)
  }
  tell()
  const observer = new page.MutationObserver(tell)
  observer.observe(box, {
    attributeFilter: ['alt', 'aria-hidden', 'aria-label'],
    attributes: true,
    characterData: true,
    childList: true,
    subtree: true,
  })
  return () => {
    observer.disconnect()
  }
}

function isElement(node: unknown): node is PageNode {
  return (
    typeof node === 'object' &&
    node !== null &&
    'nodeType' in node &&
    node.nodeType === ELEMENT
  )
}

/**
 * Words as a screen reader says them, on one line and without the character
 * that stands for a view set among them.
 */
function tidy(words: string): string {
  return words.replaceAll('\uFFFC', ' ').replaceAll(/\s+/gu, ' ').trim()
}

// A node's words as a browser reads them for a name: what is hidden from a
// screen reader is left out, a label stands for what it labels, and a block
// is a word of its own.
function wordsOf(page: Page, node: PageNode): string {
  if (node.data !== undefined) {
    return node.data
  }
  if (node.getAttribute?.('aria-hidden') === 'true') {
    return ''
  }
  const inner =
    node.getAttribute?.('aria-label') ??
    node.getAttribute?.('alt') ??
    [...node.childNodes].map((child) => wordsOf(page, child)).join('')
  const inline = page.getComputedStyle?.(node).display.startsWith('inline')
  return inline === true ? inner : ` ${inner} `
}

export { followWords, tidy }
