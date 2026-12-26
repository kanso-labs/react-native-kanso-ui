/// <reference lib="dom" />
import type { ReactElement } from 'react'

import { useEffect, useState } from 'react'
import { AppRegistry, View } from 'react-native'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import { CloseGlyph } from '../glyphs'
import { light } from '../tokens/defaults'
import { Button } from './button'
import { Dialog } from './dialog'
import { IconButton } from './icon-button'
import { Sheet } from './sheet'
import { TextField } from './text-field'

// Dialog's and Sheet's measurements and initial focus, which need layout:
// Kanso's 16dp gaps at rest and the 16dp clip edge while a body scrolls, the
// dialog's width, the handle's bar and the title row under it, the side
// sheet's width, and where keyboard focus lands as each opens, never on a
// destructive action and never below a collapsed sheet's fold. Jest lays
// nothing out and has no DOM to focus, so this is pinned here, in Chromium
// through `npm run test:storybook`, where React Native Web draws the overlays
// and the browser measures them, as src/components/status-layout.browser.test.tsx
// pins the status family. The run asks for reduced motion, so an overlay is
// measured where it rests rather than mid-entrance.

// React Native Web's `runApplication` hands back the React root it rendered
// into, which React Native's types, describing native, leave out.
type MountedApp = {
  readonly container: HTMLElement
  readonly root: undefined | { readonly unmount: () => void }
}

const mountedApps: MountedApp[] = []

// React Native Web's `runApplication`, which takes the element to render into
// where React Native takes a native root's tag, and hands back the root, which
// React Native's types alone describe.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
const runApplication = AppRegistry.runApplication.bind(
  AppRegistry,
) as unknown as (
  appKey: string,
  parameters: { readonly initialProps: object; readonly rootTag: HTMLElement },
) => MountedApp['root']

const CLOSE = <CloseGlyph />

// Forty lines, more than a dialog has room for.
const LONG = Array.from({ length: 40 }, () => 'Supporting line').join('\n')

// Each app is unmounted, not only taken off the page: a surface left mounted
// would go on placing focus as the next test resizes the window.
afterEach(async () => {
  for (const { container, root } of mountedApps.splice(0)) {
    root?.unmount()
    container.remove()
  }
  for (const portal of document.body.querySelectorAll(':scope > div')) {
    portal.remove()
  }
  await page.viewport(414, 896)
})

function boxOf(id: string) {
  return elementOf(id).getBoundingClientRect()
}

// A CSS colour as the browser computes it, which is how it reads an outline's.
function computed(color: string) {
  const probe = document.createElement('div')
  probe.style.color = color
  document.body.append(probe)
  const value = getComputedStyle(probe).color
  probe.remove()
  return value
}

function elementOf(id: string) {
  const found = document.querySelector(`[data-testid="${id}"]`)
  if (!(found instanceof HTMLElement)) {
    throw new TypeError(`expected ${id}`)
  }
  return found
}

function focused() {
  return document.activeElement
}

// Waits `count` animation frames, one after another.
async function frames(count: number): Promise<void> {
  if (count === 0) {
    return
  }
  await new Promise((resolve) => requestAnimationFrame(resolve))
  await frames(count - 1)
}

async function mounted(name: string, element: ReactElement) {
  const container = document.createElement('div')
  document.body.append(container)
  AppRegistry.registerComponent(name, () => () => element)
  const root = runApplication(name, { initialProps: {}, rootTag: container })
  mountedApps.push({ container, root })
  await settled()
}

// Past the second in which a surface places focus again as it settles, so
// whatever focus holds after it is where it stays.
async function pastSettling() {
  await new Promise((resolve) => setTimeout(resolve, 1200))
}

// Frames for React Native Web to show what its `Modal` mounted hidden, for
// the browser to lay it out and for the surface to place focus, and time for
// the scrim's fade.
async function settled() {
  await document.fonts.ready
  await frames(6)
  await new Promise((resolve) => setTimeout(resolve, 300))
}

// The first element drawing `text` itself.
function textBox(text: string) {
  const found = [...document.querySelectorAll('div, span')].find(
    (node) => node.childElementCount === 0 && node.textContent.startsWith(text),
  )
  if (found === undefined) {
    throw new Error(`expected ${text}`)
  }
  return found.getBoundingClientRect()
}

describe('Dialog', () => {
  // The headline's line inside its title box: the box reaches 4dp past it
  // either side, where the header takes the same off its padding.
  const REACH = 4

  it('is 400dp wide at most, with 16dp between its title, body and actions', async () => {
    await page.viewport(800, 800)
    await mounted(
      'dialog-gaps',
      <Dialog.Content defaultOpen role="alertdialog" testID="panel">
        <Dialog.Header>
          <Dialog.Title testID="title">Headline</Dialog.Title>
        </Dialog.Header>
        <Dialog.Body>Supporting line</Dialog.Body>
        <Dialog.Footer testID="footer">
          <Button variant="text">Cancel</Button>
          <Button>Confirm</Button>
        </Dialog.Footer>
      </Dialog.Content>,
    )
    const title = boxOf('title')
    const body = textBox('Supporting line')
    const cancel = textBox('Cancel')
    const footer = boxOf('footer')

    expect(boxOf('panel').width).toBe(400)
    expect(Math.round(body.top - (title.bottom - REACH))).toBe(16)
    expect(Math.round(footer.top + 16 - body.bottom)).toBe(16)
    expect(cancel.top).toBeGreaterThan(footer.top)
  })

  it('clips a body that scrolls 16dp from its title and its actions', async () => {
    await page.viewport(800, 600)
    await mounted(
      'dialog-scroll',
      <Dialog.Content defaultOpen role="alertdialog" testID="panel">
        <Dialog.Header>
          <Dialog.Title testID="title">Headline</Dialog.Title>
        </Dialog.Header>
        <Dialog.Body testID="body">{LONG}</Dialog.Body>
        <Dialog.Footer testID="footer">
          <Button variant="text">Cancel</Button>
        </Dialog.Footer>
      </Dialog.Content>,
    )
    const title = boxOf('title')
    const body = boxOf('body')
    const footer = boxOf('footer')

    expect(Math.round(body.top - (title.bottom - REACH))).toBe(16)
    expect(Math.round(footer.top + 16 - body.bottom)).toBe(16)
  })

  it('rings a body that scrolls in focus-ring, inside its edge, from a key alone', async () => {
    await page.viewport(800, 600)
    await mounted(
      'dialog-body-ring',
      <Dialog.Content defaultOpen role="alertdialog">
        <Dialog.Header>
          <Dialog.Title>Headline</Dialog.Title>
        </Dialog.Header>
        <Dialog.Body testID="body">{LONG}</Dialog.Body>
        <Dialog.Footer>
          <Button testID="cancel" variant="text">
            Cancel
          </Button>
        </Dialog.Footer>
      </Dialog.Content>,
    )
    await expect.poll(focused).toBe(elementOf('cancel'))
    const body = elementOf('body')

    expect(getComputedStyle(body).outlineWidth).toBe('0px')

    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    await expect.poll(focused).toBe(body)
    const ring = getComputedStyle(body)

    expect(ring.outlineStyle).toBe('solid')
    expect(ring.outlineWidth).toBe('2px')
    expect(ring.outlineOffset).toBe('-2px')
    expect(ring.outlineColor).toBe(computed(light['--kui-color-focus-ring']))

    await userEvent.click(elementOf('cancel'))
    await userEvent.click(body)

    expect(focused()).toBe(body)
    expect(getComputedStyle(body).outlineWidth).toBe('0px')
  })

  // The run asks for reduced motion, so the dialog is gone a frame or two after
  // it starts to close: what is set on its content is recorded as it happens.
  it('is inert from the moment it starts to close until it is gone', async () => {
    await mounted(
      'dialog-leaving',
      <Dialog.Content defaultOpen testID="panel">
        <Dialog.Header>
          <Dialog.Title>Headline</Dialog.Title>
        </Dialog.Header>
        <Dialog.Footer>
          <Button slot="close" testID="close">
            Close
          </Button>
        </Dialog.Footer>
      </Dialog.Content>,
    )
    const panel = elementOf('panel')
    const inert: boolean[] = []
    const observer = new MutationObserver((records) => {
      for (const { target } of records) {
        // The layer that panels open in the dialog are drawn in is made inert
        // too, beside the content rather than around it.
        if (target instanceof HTMLElement && target.contains(panel)) {
          inert.push(target.inert)
        }
      }
    })
    observer.observe(document.body, {
      attributeFilter: ['inert'],
      subtree: true,
    })

    expect(panel.closest('[inert]')).toBeNull()

    await userEvent.click(elementOf('close'))
    await expect.poll(() => panel.isConnected).toBe(false)
    observer.disconnect()

    expect(inert).toEqual([true])
  })

  it('focuses Cancel in an alert dialog, never the destructive action', async () => {
    await mounted(
      'dialog-destructive',
      <Dialog.Content defaultOpen role="alertdialog">
        <Dialog.Header>
          <Dialog.Title>Delete this file?</Dialog.Title>
        </Dialog.Header>
        <Dialog.Body>It can’t be undone.</Dialog.Body>
        <Dialog.Footer>
          <Button testID="cancel" variant="text">
            Cancel
          </Button>
          <Button testID="delete" variant="critical">
            Delete
          </Button>
        </Dialog.Footer>
      </Dialog.Content>,
    )

    await expect.poll(focused).toBe(elementOf('cancel'))
  })

  it('passes over a destructive action written first', async () => {
    await mounted(
      'dialog-destructive-first',
      <Dialog.Content defaultOpen role="alertdialog">
        <Dialog.Header>
          <Dialog.Title>Delete this file?</Dialog.Title>
        </Dialog.Header>
        <Dialog.Footer>
          <Button testID="delete" variant="critical">
            Delete
          </Button>
          <Button testID="cancel" variant="text">
            Cancel
          </Button>
        </Dialog.Footer>
      </Dialog.Content>,
    )

    await expect.poll(focused).toBe(elementOf('cancel'))
  })

  it('focuses its own panel when its only action is destructive', async () => {
    await mounted(
      'dialog-destructive-only',
      <Dialog.Content defaultOpen role="alertdialog" testID="panel">
        <Dialog.Header>
          <Dialog.Title>Delete this file?</Dialog.Title>
        </Dialog.Header>
        <Dialog.Footer>
          <Button testID="delete" variant="critical">
            Delete
          </Button>
        </Dialog.Footer>
      </Dialog.Content>,
    )

    await expect.poll(focused).toBe(elementOf('panel'))
  })

  it('focuses the first control in a dialog’s body, past its close button', async () => {
    await page.viewport(800, 800)
    await mounted(
      'dialog-body',
      <Dialog.Content defaultOpen>
        <Dialog.Header>
          <Dialog.Title>Headline</Dialog.Title>
          <IconButton aria-label="Close" slot="close">
            {CLOSE}
          </IconButton>
        </Dialog.Header>
        <Dialog.Body>
          <TextField label="Label" testID="field" />
        </Dialog.Body>
        <Dialog.Footer>
          <Button>Confirm</Button>
        </Dialog.Footer>
      </Dialog.Content>,
    )

    await expect.poll(() => elementOf('field').contains(focused())).toBe(true)
  })

  it('leaves focus on a field given autoFocus', async () => {
    await mounted(
      'dialog-auto-focus',
      <Dialog.Content defaultOpen>
        <Dialog.Header>
          <Dialog.Title>Headline</Dialog.Title>
        </Dialog.Header>
        <Dialog.Body>
          <TextField label="Label" testID="first" />
          <TextField autoFocus label="Label" testID="second" />
        </Dialog.Body>
        <Dialog.Footer>
          <Button variant="text">Cancel</Button>
          <Button>Save</Button>
        </Dialog.Footer>
      </Dialog.Content>,
    )
    await pastSettling()

    expect(elementOf('second').contains(focused())).toBe(true)
  })

  it('focuses without a ring when opened with a pointer, and with one from a key', async () => {
    await mounted(
      'dialog-modality',
      <Dialog>
        <Button testID="open">Open</Button>
        <Dialog.Content role="alertdialog">
          <Dialog.Header>
            <Dialog.Title>Delete this file?</Dialog.Title>
          </Dialog.Header>
          <Dialog.Footer>
            <Button slot="close" testID="cancel" variant="text">
              Cancel
            </Button>
            <Button testID="delete" variant="critical">
              Delete
            </Button>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog>,
    )

    await userEvent.click(elementOf('open'))
    await expect.poll(focused).toBe(elementOf('cancel'))
    expect(elementOf('cancel').matches(':focus-visible')).toBe(false)

    await userEvent.keyboard('{Enter}')
    await expect.poll(focused).toBe(elementOf('open'))
    await userEvent.keyboard('{Enter}')
    await expect.poll(focused).toBe(elementOf('cancel'))
    expect(elementOf('cancel').matches(':focus-visible')).toBe(true)
  })
})

describe('Sheet', () => {
  it('draws its handle 36 by 4dp, 10dp down, with the title row 16dp under it', async () => {
    await page.viewport(412, 800)
    await mounted(
      'sheet-handle',
      <Sheet.Content defaultOpen testID="panel">
        <Sheet.Handle testID="handle" />
        <Sheet.Header testID="header">
          <Sheet.Title>Headline</Sheet.Title>
          <IconButton aria-label="Close" slot="close">
            {CLOSE}
          </IconButton>
        </Sheet.Header>
        <Sheet.Body>Supporting line</Sheet.Body>
        <Sheet.Footer>
          <Button testID="action">Confirm</Button>
        </Sheet.Footer>
      </Sheet.Content>,
    )
    const panel = boxOf('panel')
    const bar = elementOf('handle').firstElementChild?.getBoundingClientRect()
    if (bar === undefined) {
      throw new Error('expected the handle’s bar')
    }

    expect([bar.width, bar.height]).toEqual([36, 4])
    expect(Math.round(bar.top - panel.top)).toBe(10)
    // The title row starts under the bar, with its own 16dp above it.
    expect(Math.round(boxOf('header').top - bar.bottom)).toBe(0)
    expect(getComputedStyle(elementOf('header')).paddingTop).toBe('16px')
    // The one main action spans the row, 20dp in from either side.
    const action = boxOf('action')
    expect(Math.round(action.left - panel.left)).toBe(20)
    expect(Math.round(panel.right - action.right)).toBe(20)
  })

  it('is a 360dp side sheet along the end edge of a wide window', async () => {
    await page.viewport(1280, 800)
    await mounted(
      'sheet-side',
      <Sheet.Content defaultOpen testID="panel">
        <Sheet.Header>
          <Sheet.Title>Headline</Sheet.Title>
        </Sheet.Header>
        <Sheet.Body>Supporting line</Sheet.Body>
      </Sheet.Content>,
    )
    const panel = boxOf('panel')

    expect(panel.width).toBe(360)
    expect(Math.round(panel.right)).toBe(1280)
  })

  it('rings a body that scrolls in focus-ring, inside its edge, from a key alone', async () => {
    await page.viewport(1280, 800)
    await mounted(
      'sheet-body-ring',
      <Sheet.Content defaultOpen>
        <Sheet.Header>
          <Sheet.Title>Headline</Sheet.Title>
        </Sheet.Header>
        <Sheet.Body testID="body">{LONG}</Sheet.Body>
        <Sheet.Footer>
          <TextField label="Label" testID="field" />
        </Sheet.Footer>
      </Sheet.Content>,
    )
    await pastSettling()
    const body = elementOf('body')
    const field = elementOf('field')

    await userEvent.click(field)

    expect(getComputedStyle(body).outlineWidth).toBe('0px')

    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    await expect.poll(focused).toBe(body)
    const ring = getComputedStyle(body)

    expect(ring.outlineStyle).toBe('solid')
    expect(ring.outlineWidth).toBe('2px')
    expect(ring.outlineOffset).toBe('-2px')
    expect(ring.outlineColor).toBe(computed(light['--kui-color-focus-ring']))

    await userEvent.click(field)
    await userEvent.click(body)

    expect(focused()).toBe(body)
    expect(getComputedStyle(body).outlineWidth).toBe('0px')
  })

  it('focuses the handle of a collapsed sheet whose first control is below its fold', async () => {
    await page.viewport(412, 800)
    await mounted(
      'sheet-collapsed',
      <Sheet.Content defaultOpen testID="panel">
        <Sheet.Handle testID="handle" />
        <Sheet.Body>
          <View style={TALL} />
          <TextField label="Label" testID="field" />
        </Sheet.Body>
        <Sheet.Footer>
          <Button>Save</Button>
        </Sheet.Footer>
      </Sheet.Content>,
    )

    // The sheet settles at its resting height once its body is measured,
    // and focus follows it there.
    await expect.poll(focused, { timeout: 1500 }).toBe(elementOf('handle'))
    expect(elementOf('field').contains(focused())).toBe(false)
  })

  it('focuses the first control in its body when it is on screen', async () => {
    await page.viewport(412, 800)
    await mounted(
      'sheet-field',
      <Sheet.Content defaultOpen>
        <Sheet.Handle />
        <Sheet.Header>
          <Sheet.Title>Headline</Sheet.Title>
          <IconButton aria-label="Close" slot="close">
            {CLOSE}
          </IconButton>
        </Sheet.Header>
        <Sheet.Body>
          <TextField label="Label" testID="field" />
        </Sheet.Body>
        <Sheet.Footer>
          <Button>Add</Button>
        </Sheet.Footer>
      </Sheet.Content>,
    )

    await expect.poll(() => elementOf('field').contains(focused())).toBe(true)
  })
})

describe('Sheet, focus that is not its own', () => {
  it('leaves focus on a field given autoFocus in a sheet with two heights', async () => {
    await page.viewport(412, 800)
    await mounted(
      'sheet-auto-focus',
      <Sheet.Content defaultOpen>
        <Sheet.Handle testID="handle" />
        <Sheet.Header>
          <Sheet.Title>Headline</Sheet.Title>
        </Sheet.Header>
        <Sheet.Body>
          <TextField label="Label" testID="first" />
          <TextField autoFocus label="Label" testID="second" />
          <View style={TALL} />
        </Sheet.Body>
      </Sheet.Content>,
    )
    await pastSettling()

    // Two heights, so it settled and its handle mounted while focus was
    // being placed.
    expect(elementOf('handle').getAttribute('role')).toBe('button')
    expect(elementOf('second').contains(focused())).toBe(true)
  })

  it('leaves focus in a dialog opened from inside a sheet as it settles', async () => {
    await page.viewport(412, 800)
    await mounted(
      'sheet-nested',
      <Sheet.Content defaultOpen>
        <Sheet.Handle />
        <Sheet.Header>
          <Sheet.Title>Headline</Sheet.Title>
        </Sheet.Header>
        <Sheet.Body>
          <TextField label="Label" testID="field" />
          <View style={TALL} />
          <OpensOnMount />
        </Sheet.Body>
      </Sheet.Content>,
    )
    await pastSettling()

    expect(focused()).toBe(elementOf('cancel'))
  })

  // An app that lifts the dialog's state to the screen draws it beside the
  // sheet, outside its tree, but shows it above it.
  it('leaves focus in a dialog drawn beside a sheet as it settles', async () => {
    await page.viewport(412, 800)
    await mounted(
      'sheet-sibling',
      <View>
        <Sheet.Content defaultOpen>
          <Sheet.Handle />
          <Sheet.Header>
            <Sheet.Title>Headline</Sheet.Title>
          </Sheet.Header>
          <Sheet.Body>
            <TextField label="Label" testID="field" />
            <View style={TALL} />
          </Sheet.Body>
        </Sheet.Content>
        <OpensOnMount />
      </View>,
    )
    await pastSettling()

    expect(focused()).toBe(elementOf('cancel'))
  })
})

// An alert dialog opened the frame after the sheet around it mounts, while
// the sheet is still settling, as an app's would be. Not in the same render:
// React Native Web stacks its `Modal`s in the order they show, and one
// mounted with the sheet shows first, so it would sit under it.
function OpensOnMount() {
  const [isOpen, setOpen] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setOpen(true)
    })
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <Dialog.Content isOpen={isOpen} onOpenChange={setOpen} role="alertdialog">
      <Dialog.Header>
        <Dialog.Title>Discard this draft?</Dialog.Title>
      </Dialog.Header>
      <Dialog.Footer>
        <Button testID="cancel" variant="text">
          Cancel
        </Button>
        <Button variant="critical">Discard</Button>
      </Dialog.Footer>
    </Dialog.Content>
  )
}

// A spacer taller than the window, which puts what follows it below a
// collapsed sheet's fold.
const TALL = { height: 900 }
