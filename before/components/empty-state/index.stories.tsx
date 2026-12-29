import type { Meta, StoryObj } from '@storybook/react'

import { StyleSheet } from 'react-native'

import type { KuiTheme } from '../../tokens/defaults'

import { EmptyState } from '.'
import { PersonGlyph } from '../../glyphs'
import { ThemeScope } from '../../theme-scope'
import { atWidth, largeText, rightToLeft } from '../../theming/samples'
import { Card } from '../card'
import { Link } from '../link'
import { Stack } from '../stack'

const styles = StyleSheet.create({
  // A phone's width, no wider than the page, so a phone shows it whole.
  width: {
    maxWidth: '100%',
    width: 380,
  },
})

// Hoisted so each is one stable value per render, which is what react-perf's
// JSX rules are after. The handlers do nothing, since what a story shows is
// the empty state rather than what its button would do.
const noop = () => {}
const ADD = { label: 'Label', onPress: noop }
const PERSON = <PersonGlyph />

// A second line that leads somewhere: words, then a link to what comes next.
const LINKED_DETAIL = (
  <>
    Next: <Link href="#next">Label</Link>
  </>
)

// A part of an app with colours of its own, as a module's scope hands them:
// the accent pair pointed at the positive one and the container at the
// soft accent, so it reads in either scheme.
const OWN_SCOPE: KuiTheme = {
  '--kui-color-accent': 'var(--kui-color-positive)',
  '--kui-color-container': 'var(--kui-color-accent-soft)',
  '--kui-color-on-accent': 'var(--kui-color-on-positive)',
}

const meta = {
  args: {
    action: ADD,
    description: 'Supporting line',
    title: 'Headline',
  },
  component: EmptyState,
  title: 'Feedback/EmptyState',
} satisfies Meta<typeof EmptyState>

type Story = StoryObj<typeof meta>

// A screen with nothing in it yet.
const Default: Story = {}

// A section with nothing in it yet, inside an outlined card as a list's
// section is drawn.
const Inline: Story = {
  render: () => (
    <Card padding="none" style={styles.width} variant="outlined">
      <EmptyState description="Supporting line" icon={PERSON} size="inline" />
    </Card>
  ),
}

// A list some things were in and none are left.
const Done: Story = {
  render: () => (
    <Card padding="none" style={styles.width} variant="outlined">
      <EmptyState description="Supporting line" kind="done" />
    </Card>
  ),
}

// A list emptied, with a second line under the sentence: once as plain
// words, once holding a link to what comes next. The row grows to its
// two-line height either way.
const DoneWithDetail: Story = {
  render: () => (
    <Stack gap="md" style={styles.width}>
      <Card padding="none" variant="outlined">
        <EmptyState
          description="Nothing left here"
          detail="The last one was done just now."
          kind="done"
        />
      </Card>
      <Card padding="none" variant="outlined">
        <EmptyState
          description="Nothing left here"
          detail={LINKED_DETAIL}
          kind="done"
        />
      </Card>
    </Stack>
  ),
}

// The two lines with long words, at a phone's width, wrapping rather than
// cut off.
const DoneWithDetailLongWords: Story = {
  decorators: [atWidth('phone')],
  render: () => (
    <Card padding="none" variant="outlined">
      <EmptyState
        description="Everything in this list has been taken care of"
        detail={
          <>
            Internationalisation, accessibility and documentation are next:{' '}
            <Link href="#next">Open the next list</Link>
          </>
        }
        kind="done"
      />
    </Card>
  ),
}

// The two lines right to left: the check at the right, the lines beside it.
const DoneWithDetailRightToLeft: Story = {
  decorators: [rightToLeft],
  render: () => (
    <Card padding="none" style={styles.width} variant="outlined">
      <EmptyState
        description="Nothing left here"
        detail={LINKED_DETAIL}
        kind="done"
      />
    </Card>
  ),
}

// The two lines at a large text size, the row growing past 72dp to hold
// them.
const DoneWithDetailLargeText: Story = {
  decorators: [largeText],
  render: () => (
    <Card padding="none" style={styles.width} variant="outlined">
      <EmptyState
        description="Nothing left here"
        detail={LINKED_DETAIL}
        kind="done"
      />
    </Card>
  ),
}

// A screen that cannot show what it was opened for.
const Status: Story = {
  args: {
    action: ADD,
    kind: 'status',
  },
}

// Every kind inside a scope with colours of its own, which the parts follow.
const InAScope: Story = {
  render: () => (
    <ThemeScope theme={OWN_SCOPE}>
      <Stack gap="lg" style={styles.width}>
        <EmptyState
          action={ADD}
          description="Supporting line"
          title="Headline"
        />
        <EmptyState description="Supporting line" icon={PERSON} size="inline" />
        <EmptyState description="Supporting line" kind="done" />
        <EmptyState
          action={ADD}
          description="Supporting line"
          kind="status"
          title="Headline"
        />
      </Stack>
    </ThemeScope>
  ),
}

export {
  Default,
  Done,
  DoneWithDetail,
  DoneWithDetailLargeText,
  DoneWithDetailLongWords,
  DoneWithDetailRightToLeft,
  InAScope,
  Inline,
  Status,
}

export default meta
