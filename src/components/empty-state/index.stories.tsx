import type { Meta, StoryObj } from '@storybook/react'

import { StyleSheet } from 'react-native'

import type { KuiTheme } from '../../tokens/defaults'

import { EmptyState } from '.'
import { PersonGlyph } from '../../glyphs'
import { ThemeScope } from '../../theme-scope'
import { Card } from '../card'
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
  title: 'Components/EmptyState',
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

export { Default, Done, InAScope, Inline, Status }

export default meta
