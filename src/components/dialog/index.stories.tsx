import type { Meta, StoryObj } from '@storybook/react'

import { Dialog } from '.'
import { CloseGlyph } from '../../glyphs'
import { Button } from '../button'
import { IconButton } from '../icon-button'
import { Text } from '../text'
import { TextField } from '../text-field'

// The library's own close glyph, hoisted so it is one stable element per
// render, which is what react-perf's no-jsx-as-prop is after.
const CLOSE = <CloseGlyph />

// Forty lines of body: more than the dialog has room for at any width, so
// the story shows what the body does when it runs out. A string, so the body
// draws it in its own `t-body` on `ink-muted`.
const LONG_BODY = Array.from({ length: 40 }, () => 'Supporting line').join('\n')

// Each story opens its dialog as it renders, so on the Overview page it is
// drawn in a frame of its own, sized to hold it, rather than over the page.
const FRAMED = { docs: { story: { height: '600px', inline: false } } }

// A phone held upright, where a dialog of the default role fills the window.
const COMPACT = { viewport: { isRotated: false, value: 'mobile1' } }

const meta = {
  component: Dialog,
  parameters: FRAMED,
  title: 'Components/Dialog',
} satisfies Meta<typeof Dialog>

type Story = StoryObj<typeof meta>

// Kanso's question: Cancel first as a text button, and the confirming action
// last as the ink one.
const Default: Story = {
  render: () => (
    <Dialog defaultOpen>
      <Button variant="outlined">Open dialog</Button>
      <Dialog.Content>
        <Dialog.Header>
          <Dialog.Title>Headline</Dialog.Title>
          <IconButton aria-label="Close" slot="close">
            {CLOSE}
          </IconButton>
        </Dialog.Header>
        <Dialog.Body>
          Supporting text explains what the dialog is asking, in as many lines
          as it needs.
        </Dialog.Body>
        <Dialog.Footer>
          <Button slot="close" variant="text">
            Cancel
          </Button>
          <Button slot="close">Confirm</Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  ),
}

// The default dialog in a compact window, where it fills the window as the
// full-screen dialog Kanso keeps from Material Design: square corners and a
// 56dp header over a `divider` hairline, leading with the close button and
// ending in the confirming action, with no action bar below the body. The
// close button is written after the headline, where it trails in the basic
// dialog, and the action in the footer, where the basic dialog draws it; the
// footer holds that one action, since the close button is the dismissive
// one.
const FullScreen: Story = {
  globals: COMPACT,
  render: () => (
    <Dialog defaultOpen>
      <Button variant="outlined">Open dialog</Button>
      <Dialog.Content>
        <Dialog.Header>
          <Dialog.Title>Headline</Dialog.Title>
          <IconButton aria-label="Close" slot="close">
            {CLOSE}
          </IconButton>
        </Dialog.Header>
        <Dialog.Body>
          Supporting text explains what the dialog is asking, in as many lines
          as it needs.
        </Dialog.Body>
        <Dialog.Footer>
          <Button slot="close" variant="text">
            Confirm
          </Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  ),
}

// A body longer than the room is the one part that scrolls: the header and
// the actions stay on screen, and the rest of the text is a scroll away
// rather than clipped past the container's edge.
const LongBody: Story = {
  render: () => (
    <Dialog defaultOpen>
      <Button variant="outlined">Open dialog</Button>
      <Dialog.Content>
        <Dialog.Header>
          <Dialog.Title>Headline</Dialog.Title>
          <IconButton aria-label="Close" slot="close">
            {CLOSE}
          </IconButton>
        </Dialog.Header>
        <Dialog.Body>{LONG_BODY}</Dialog.Body>
        <Dialog.Footer>
          <Button slot="close" variant="text">
            Cancel
          </Button>
          <Button slot="close">Confirm</Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  ),
}

// Kanso's confirm dialog: the title is the question, with its verb, the body
// says what will happen, and the action names its outcome. Cancel, Escape,
// the back gesture and the scrim all cancel it, as Kanso's page asks.
const AlertDialog: Story = {
  render: () => (
    <Dialog defaultOpen>
      <Button variant="outlined">Open alert</Button>
      <Dialog.Content role="alertdialog">
        <Dialog.Header>
          <Dialog.Title>Skip this item?</Dialog.Title>
        </Dialog.Header>
        <Dialog.Body>
          It moves to the end of the list for you and Ada.
        </Dialog.Body>
        <Dialog.Footer>
          <Button slot="close" variant="text">
            Cancel
          </Button>
          <Button slot="close">Skip item</Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  ),
}

// Kanso's destructive dialog: the action is `critical` and says what it does
// in words, so it never rests on its colour alone, and the dialog never opens
// with focus on it.
const Destructive: Story = {
  render: () => (
    <Dialog defaultOpen>
      <Button variant="outlined">Open alert</Button>
      <Dialog.Content role="alertdialog">
        <Dialog.Header>
          <Dialog.Title>Delete this file?</Dialog.Title>
        </Dialog.Header>
        <Dialog.Body>It can’t be undone.</Dialog.Body>
        <Dialog.Footer>
          <Button slot="close" variant="text">
            Cancel
          </Button>
          <Button slot="close" variant="critical">
            Delete
          </Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  ),
}

// A dialog with no title has no name, which is what the development build
// warns of and what axe's aria-dialog-name fails on the web. The three stories
// below are untitled on purpose, to show where a screen reader starts in
// such a dialog, so the rule is turned off for them and for no other.
const UNTITLED_ON_PURPOSE = {
  a11y: {
    config: {
      rules: [{ enabled: false, id: 'aria-dialog-name' }],
    },
  },
}

// A destructive dialog with no title and Delete its only action. With no
// title to start on, the screen reader should start on the body, "It can’t be
// undone.", and never on Delete.
const UntitledDestructive: Story = {
  parameters: UNTITLED_ON_PURPOSE,
  render: () => (
    <Dialog defaultOpen>
      <Button variant="outlined">Open alert</Button>
      <Dialog.Content role="alertdialog">
        <Dialog.Body>It can’t be undone.</Dialog.Body>
        <Dialog.Footer>
          <Button slot="close" variant="critical">
            Delete
          </Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  ),
}

// The same dialog with Cancel before Delete. A screen reader on iOS and
// Android should still start on the body, "It can’t be undone.", since one
// that lands on Cancel reads "Cancel" alone and never what it cancels. On the
// web keyboard focus goes to Cancel, as the alert dialog pattern asks.
const UntitledWithCancel: Story = {
  parameters: UNTITLED_ON_PURPOSE,
  render: () => (
    <Dialog defaultOpen>
      <Button variant="outlined">Open alert</Button>
      <Dialog.Content role="alertdialog">
        <Dialog.Body>It can’t be undone.</Dialog.Body>
        <Dialog.Footer>
          <Button slot="close" variant="text">
            Cancel
          </Button>
          <Button slot="close" variant="critical">
            Delete
          </Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  ),
}

// The first untitled dialog, its body a sentence with one word set apart in a run of
// its own. The screen reader should start on the whole sentence and read it
// as one line, "It can’t be undone.", never stopping on "undone" alone.
const UntitledWithEmphasis: Story = {
  parameters: UNTITLED_ON_PURPOSE,
  render: () => (
    <Dialog defaultOpen>
      <Button variant="outlined">Open alert</Button>
      <Dialog.Content role="alertdialog">
        <Dialog.Body>
          <Text tone="muted" variant="tBody">
            It can’t be{' '}
            <Text tone="inherit" variant="tBodyStrong">
              undone
            </Text>
            .
          </Text>
        </Dialog.Body>
        <Dialog.Footer>
          <Button slot="close" variant="critical">
            Delete
          </Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  ),
}

// The destructive dialog on a phone, where an alert dialog stays centred.
const DestructiveCompact: Story = {
  globals: COMPACT,
  render: Destructive.render,
}

// The same alert dialog in a compact window, where a dialog of the default
// role fills the window. An alert dialog stays centred there: rounded,
// centred over the scrim, and only as tall as its question.
const AlertDialogCompact: Story = {
  globals: COMPACT,
  render: AlertDialog.render,
}

// Three answers on a phone are more than one row holds, so the actions wrap
// onto a second row at the trailing edge rather than running the first of
// them past the container's start edge.
const ThreeActions: Story = {
  globals: COMPACT,
  render: () => (
    <Dialog defaultOpen>
      <Button variant="outlined">Open alert</Button>
      <Dialog.Content role="alertdialog">
        <Dialog.Header>
          <Dialog.Title>Headline</Dialog.Title>
        </Dialog.Header>
        <Dialog.Body>
          Supporting text explains what each answer does.
        </Dialog.Body>
        <Dialog.Footer>
          <Button slot="close" variant="text">
            First action
          </Button>
          <Button slot="close" variant="text">
            Second action
          </Button>
          <Button slot="close" variant="text">
            Third action
          </Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  ),
}

// A dialog whose field takes focus as it opens, through its own `autoFocus`.
// The keyboard is up on the field, and a screen reader should start there
// too, on "Label", not on the headline.
const WithField: Story = {
  render: () => (
    <Dialog defaultOpen>
      <Button variant="outlined">Open dialog</Button>
      <Dialog.Content>
        <Dialog.Header>
          <Dialog.Title>Headline</Dialog.Title>
        </Dialog.Header>
        <Dialog.Body>
          <TextField autoFocus label="Label" />
        </Dialog.Body>
        <Dialog.Footer>
          <Button slot="close" variant="text">
            Cancel
          </Button>
          <Button slot="close" variant="text">
            Save
          </Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  ),
}

export default meta
export {
  AlertDialog,
  AlertDialogCompact,
  Default,
  Destructive,
  DestructiveCompact,
  FullScreen,
  LongBody,
  ThreeActions,
  UntitledDestructive,
  UntitledWithCancel,
  UntitledWithEmphasis,
  WithField,
}
