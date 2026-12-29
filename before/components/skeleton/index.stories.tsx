import type { Meta, StoryObj } from '@storybook/react'

import { StyleSheet, View } from 'react-native'

import { Skeleton } from '.'
import { useTheme } from '../../theme/scope'
import { themedStyles } from '../../theme/styles'
import { Card } from '../card'
import { Text } from '../text'

const styles = StyleSheet.create({
  // A row fills the column it sits in, so it needs one to have a width, and
  // no wider than the page, so a phone shows it whole.
  width: {
    maxWidth: '100%',
    width: 380,
  },
})

const stylesOf = themedStyles(({ spacing }) =>
  StyleSheet.create({
    // The heading over the card `Delayed` draws its skeleton in, as wide as
    // the other stories' cards.
    column: {
      gap: spacing.kansoMd,
      maxWidth: '100%',
      width: 380,
    },
  }),
)

// Hoisted so each slot is one stable element per render, which is what
// react-perf's no-jsx-as-prop is after.
const MARK = <Skeleton.Circle />
const FIGURE = <Skeleton.Bar size="md" width={48} />

const meta = {
  component: Skeleton,
  title: 'Status/Skeleton',
} satisfies Meta<typeof Skeleton>

type Story = StoryObj<typeof meta>

// Rows at both of the list's heights, in an outlined card as a list of rows
// is drawn: one line with a mark, two lines with a mark and a figure, and
// two lines alone.
const Default: Story = {
  render: () => (
    <Card padding="none" style={styles.width} variant="outlined">
      <Skeleton>
        <Skeleton.Row leading={MARK}>
          <Skeleton.Bar size="md" width="50%" />
        </Skeleton.Row>
        <Skeleton.Row leading={MARK} lines={2} trailing={FIGURE}>
          <Skeleton.Bar size="md" width="60%" />
          <Skeleton.Bar width="40%" />
        </Skeleton.Row>
        <Skeleton.Row lines={2}>
          <Skeleton.Bar width="30%" />
          <Skeleton.Bar size="md" width="70%" />
        </Skeleton.Row>
      </Skeleton>
    </Card>
  ),
}

// A headline over rows, as a screen's first read draws its shape: the 28dp
// bar where the headline will be.
const WithHeadline: Story = {
  render: () => (
    <Card padding="none" style={styles.width} variant="outlined">
      <Skeleton>
        <Skeleton.Row>
          <Skeleton.Bar size="lg" width="70%" />
        </Skeleton.Row>
        <Skeleton.Row leading={MARK} lines={2}>
          <Skeleton.Bar size="md" width="60%" />
          <Skeleton.Bar width="40%" />
        </Skeleton.Row>
      </Skeleton>
    </Card>
  ),
}

// The skeleton `Delayed` draws, a second after it mounts.
function DelayedRows() {
  const own = stylesOf(useTheme())

  return (
    <View style={own.column}>
      <Text role="heading" variant="titleMedium">
        Headline
      </Text>
      <Card padding="none" variant="outlined">
        <Skeleton delay={1000}>
          <Skeleton.Row leading={MARK} lines={2} trailing={FIGURE}>
            <Skeleton.Bar size="md" width="60%" />
            <Skeleton.Bar width="40%" />
          </Skeleton.Row>
          <Skeleton.Row leading={MARK} lines={2} trailing={FIGURE}>
            <Skeleton.Bar size="md" width="50%" />
            <Skeleton.Bar width="30%" />
          </Skeleton.Row>
        </Skeleton>
      </Card>
    </View>
  )
}

// A skeleton that waits a second before it draws, under a heading the screen
// already knows, which is real text outside it. For that second the card is
// empty and a screen reader hears only the heading; then the rows draw and
// are heard as one "Loading". Reload the story to see the wait again.
// Chromatic waits past the second before it takes its snapshot, so the
// snapshot is the drawn skeleton rather than the empty card.
const Delayed: Story = {
  parameters: {
    chromatic: { delay: 1500 },
  },
  render: () => <DelayedRows />,
}

export { Default, Delayed, WithHeadline }

export default meta
