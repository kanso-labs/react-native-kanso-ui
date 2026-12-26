/// <reference lib="dom" />
/// <reference types="@vitest/browser-playwright" />
import { cdp } from 'vitest/browser'

// Chromium's own accessibility tree, for a browser test, over the DevTools
// protocol.

// A node of the document the protocol returns, as far as it is read here.
interface DomNode {
  readonly attributes?: string[]
  readonly backendNodeId: number
  readonly children?: DomNode[]
  readonly contentDocument?: DomNode
}

function attributeOf(node: DomNode, name: string) {
  const attributes = node.attributes ?? []
  const index = attributes.findIndex(
    (value, place) => place % 2 === 0 && value === name,
  )
  return index === -1 ? undefined : attributes[index + 1]
}

/**
 * The name Chromium gives the first element with `attribute` in the element
 * whose id is `container`, read from its own accessibility tree rather than
 * worked out again in JavaScript, since how Chromium joins an inline comma, a
 * block and a line break, and what it reads of an element it hides, is what a
 * test pins. The session is the page's and the test runs in its frame, so the
 * document is read with the frames pierced.
 */
async function chromiumNameOf(container: string, attribute: string) {
  const session = cdp()
  const { root } = await session.send('DOM.getDocument', {
    depth: -1,
    pierce: true,
  })
  const found = findNode(
    findNode(root, (node) => attributeOf(node, 'id') === container),
    (node) => attributeOf(node, attribute) !== undefined,
  )
  const { nodes } = await session.send('Accessibility.getPartialAXTree', {
    backendNodeId: found.backendNodeId,
    fetchRelatives: false,
  })
  const name: unknown = nodes[0]?.name?.value
  if (typeof name !== 'string') {
    throw new TypeError(`expected the element with ${attribute} to be named`)
  }
  return name
}

// The first node under `root`, itself included, that `test` accepts, across
// the frames.
function findNode(root: DomNode, test: (node: DomNode) => boolean): DomNode {
  const queue = [root]
  for (let node = queue.shift(); node !== undefined; node = queue.shift()) {
    if (test(node)) {
      return node
    }
    queue.push(
      ...(node.children ?? []),
      ...(node.contentDocument === undefined ? [] : [node.contentDocument]),
    )
  }
  throw new Error('expected the node')
}

export { chromiumNameOf }
