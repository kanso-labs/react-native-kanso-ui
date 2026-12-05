import type { Meta, StoryObj } from '@storybook/react'

import { Sheet } from '.'
import { CloseGlyph } from '../../glyphs'
import { Button } from '../button'
import { IconButton } from '../icon-button'
import { TextField } from '../text-field'

// The library's own close glyph, hoisted so it is one stable element per
// render, which is what react-perf's no-jsx-as-prop is after.
const CLOSE = <CloseGlyph />

// Forty lines of body: more than the bottom sheet has room for, so the story
// shows what the body does when it runs out. A string, so the body draws it
// in its own `t-body` on `ink-muted`.
const LONG_BODY = Array.from({ length: 40 }, () => 'Supporting line').join('\n')

// More fields than a collapsed bottom sheet shows above its fold.
const FIELDS = Array.from({ length: 8 }, (_, index) => (
  <TextField key={index} label={`Label ${index + 1}`} />
))

// Each story opens its sheet as it renders, so on the Overview page it is
// drawn in a frame of its own, sized to hold it, rather than over the page.
const FRAMED = { docs: { story: { height: '600px', inline: false } } }

// A phone held upright, where the sheet is a bottom sheet.
const COMPACT = { viewport: { isRotated: false, value: 'mobile1' } }

const meta = {
  component: Sheet,
  parameters: FRAMED,
  title: 'Components/Sheet',
} satisfies Meta<typeof Sheet>

type Story = StoryObj<typeof meta>

// Kanso's task sheet, which two of the stories draw; only the window around
// it differs. The title says the task, the body holds a field, and the one
// main action spans the row in ink.
function PanelContents() {
  return (
    <>
      <Sheet.Handle />
      <Sheet.Header>
        <Sheet.Title>Add an entry</Sheet.Title>
        <IconButton aria-label="Close" slot="close">
          {CLOSE}
        </IconButton>
      </Sheet.Header>
      <Sheet.Body>
        <TextField label="Title" />
      </Sheet.Body>
      <Sheet.Footer>
        <Button slot="close">Add</Button>
      </Sheet.Footer>
    </>
  )
}

// A side sheet, along the end edge of a medium window or wider, rounded on
// the corners facing the screen it covers.
const Default: Story = {
  render: () => (
    <Sheet defaultOpen>
      <Button variant="outlined">Open sheet</Button>
      <Sheet.Content>
        <PanelContents />
      </Sheet.Content>
    </Sheet>
  ),
}

// The same sheet in a compact window, where it is a bottom sheet: the
// window's width, only as tall as its content, rounded along the top, with
// the handle it is dragged by.
const BottomSheet: Story = {
  globals: COMPACT,
  render: Default.render,
}

// A bottom sheet taller than half the window opens at half its height, with
// its actions below the fold, and is dragged, or raised from its handle, to
// the whole of it, where the body scrolls.
const LongBody: Story = {
  globals: COMPACT,
  render: () => (
    <Sheet defaultOpen>
      <Button variant="outlined">Open sheet</Button>
      <Sheet.Content>
        <Sheet.Handle />
        <Sheet.Header>
          <Sheet.Title>Headline</Sheet.Title>
          <IconButton aria-label="Close" slot="close">
            {CLOSE}
          </IconButton>
        </Sheet.Header>
        <Sheet.Body>{LONG_BODY}</Sheet.Body>
        <Sheet.Footer>
          <Button slot="close">Confirm</Button>
        </Sheet.Footer>
      </Sheet.Content>
    </Sheet>
  ),
}

// A headline of one word longer than a phone-width header holds, and two
// actions too long to share a row. The headline breaks inside the word and the
// close button keeps its place; the actions stack, each spanning the row.
const LongHeadlineAndActions: Story = {
  globals: COMPACT,
  render: () => (
    <Sheet defaultOpen>
      <Button variant="outlined">Open sheet</Button>
      <Sheet.Content>
        <Sheet.Handle />
        <Sheet.Header>
          <Sheet.Title>{'Headline'.repeat(4)}</Sheet.Title>
          <IconButton aria-label="Close" slot="close">
            {CLOSE}
          </IconButton>
        </Sheet.Header>
        <Sheet.Body>
          Supporting line describing what the sheet is for.
        </Sheet.Body>
        <Sheet.Footer>
          <Button slot="close">First long action label</Button>
          <Button slot="close" variant="outlined">
            Second long action label
          </Button>
        </Sheet.Footer>
      </Sheet.Content>
    </Sheet>
  ),
}

// A form taller than half the window, opened at its whole height with
// `initialHeight="whole"`, so the action it is opened for is in view at once.
// The handle and a drag still take it down to half.
const WholeHeight: Story = {
  globals: COMPACT,
  render: () => (
    <Sheet defaultOpen>
      <Button variant="outlined">Open sheet</Button>
      <Sheet.Content initialHeight="whole">
        <Sheet.Handle />
        <Sheet.Header>
          <Sheet.Title>Headline</Sheet.Title>
          <IconButton aria-label="Close" slot="close">
            {CLOSE}
          </IconButton>
        </Sheet.Header>
        <Sheet.Body>
          <TextField label="First label" />
          <TextField label="Second label" />
          <TextField label="Third label" />
          <TextField label="Fourth label" />
        </Sheet.Body>
        <Sheet.Footer>
          <Button slot="close">Save</Button>
        </Sheet.Footer>
      </Sheet.Content>
    </Sheet>
  ),
}

// A form taller than half the window, opened at half its height, with most
// of its fields below the fold. Its first field is on screen and takes
// initial focus on the web; one below the fold never would.
const CollapsedForm: Story = {
  globals: COMPACT,
  render: () => (
    <Sheet defaultOpen>
      <Button variant="outlined">Open sheet</Button>
      <Sheet.Content>
        <Sheet.Handle />
        <Sheet.Header>
          <Sheet.Title>Add an entry</Sheet.Title>
        </Sheet.Header>
        <Sheet.Body>{FIELDS}</Sheet.Body>
        <Sheet.Footer>
          <Button slot="close">Save</Button>
        </Sheet.Footer>
      </Sheet.Content>
    </Sheet>
  ),
}

export default meta
export {
  BottomSheet,
  CollapsedForm,
  Default,
  LongBody,
  LongHeadlineAndActions,
  WholeHeight,
}
