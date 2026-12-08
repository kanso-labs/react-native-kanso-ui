import type { Decorator, Meta, StoryObj } from '@storybook/react'

import { useCallback, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { SpotlightCard } from '.'
import { CheckCircleGlyph, ClockGlyph } from '../../glyphs'
import { atWidth, largeText, rightToLeft } from '../../theming/samples'
import { Text } from '../text'

const styles = StyleSheet.create({
  // Kanso's page draws the card at most 400dp wide, at the top of a screen.
  width: {
    maxWidth: 400,
    width: '100%',
  },
})

// A check in a circle, the item's icon in the lead disc.
const ITEM = <CheckCircleGlyph />

// A clock, before the words that say how late the item is.
const CLOCK = <ClockGlyph />

const Constrained: Decorator = (Story) => (
  <View style={styles.width}>
    <Story />
  </View>
)

const THREE = (
  <>
    <SpotlightCard.Action>First action</SpotlightCard.Action>
    <SpotlightCard.Action variant="tonal">Second action</SpotlightCard.Action>
    <SpotlightCard.Action variant="outlined">Third action</SpotlightCard.Action>
  </>
)

const meta = {
  args: {
    children: THREE,
    eyebrow: '1 of 3',
    icon: ITEM,
    meta: 'Supporting line',
    status: 'Late',
    statusIcon: CLOCK,
    title: 'Headline',
  },
  argTypes: {
    children: { control: false },
    eyebrow: { control: 'text' },
    icon: { control: false },
    meta: { control: 'text' },
    status: { control: 'text' },
    statusIcon: { control: false },
    title: { control: 'text' },
  },
  component: SpotlightCard,
  subcomponents: { 'SpotlightCard.Action': SpotlightCard.Action },
  title: 'Components/SpotlightCard',
} satisfies Meta<typeof SpotlightCard>

type Story = StoryObj<typeof meta>

const Default: Story = {
  decorators: [Constrained],
}

// An item on time leaves the status out.
const OnTime: Story = {
  args: {
    eyebrow: '1 of 1',
    status: undefined,
    statusIcon: undefined,
  },
  decorators: [Constrained],
}

// One of the two-up actions alone takes the whole row.
const TwoActions: Story = {
  args: {
    children: (
      <>
        <SpotlightCard.Action>First action</SpotlightCard.Action>
        <SpotlightCard.Action variant="tonal">
          Second action
        </SpotlightCard.Action>
      </>
    ),
  },
  decorators: [Constrained],
}

const QUEUE = [
  { meta: 'Supporting line', status: 'Late', title: 'First item' },
  { meta: 'Supporting line', status: '32 min late', title: 'Second item' },
  { meta: 'Supporting line', status: undefined, title: 'Third item' },
]

// The queue behind the card. Each action resolves the item, and the next one
// takes the card: its text fades in, its eyebrow counting what is left, while
// the card and its actions stay, so the action pressed keeps focus and the
// next press resolves the next item. Once the queue is empty, the card goes
// away.
function Queue() {
  const [done, setDone] = useState(0)
  const next = useCallback(() => {
    setDone((count) => count + 1)
  }, [])
  const item = QUEUE.at(done)
  if (item === undefined) {
    return <Text>Supporting line</Text>
  }
  return (
    <SpotlightCard
      eyebrow={`1 of ${String(QUEUE.length - done)}`}
      icon={ITEM}
      itemKey={item.title}
      meta={item.meta}
      status={item.status}
      statusIcon={item.status === undefined ? undefined : CLOCK}
      title={item.title}
    >
      <SpotlightCard.Action onPress={next}>First action</SpotlightCard.Action>
      <SpotlightCard.Action onPress={next} variant="tonal">
        Second action
      </SpotlightCard.Action>
      <SpotlightCard.Action onPress={next} variant="outlined">
        Skip
      </SpotlightCard.Action>
    </SpotlightCard>
  )
}

const InAQueue: Story = {
  decorators: [Constrained],
  render: () => <Queue />,
}

// Across a phone's column and a tablet's, without the 400dp the other
// stories hold it to: the card fills the column it is given, and the two-up
// actions share the row at either width.
const Phone: Story = {
  decorators: [atWidth('phone')],
}

const Tablet: Story = {
  decorators: [atWidth('tablet')],
}

// Words longer than a phone has room for: the eyebrow and the status share
// their row until it is full, then the status drops below; the title and the
// meta line wrap; and labels too long for half the row stack the two-up
// actions, each across the card.
const LongWords: Story = {
  args: {
    children: (
      <>
        <SpotlightCard.Action>
          Resolve the first item in the queue
        </SpotlightCard.Action>
        <SpotlightCard.Action variant="tonal">
          Come back to it later today
        </SpotlightCard.Action>
        <SpotlightCard.Action variant="outlined">
          Skip this one
        </SpotlightCard.Action>
      </>
    ),
    eyebrow: '1 of 3 in the first queue of the week',
    meta: 'Supporting line that runs on past a single line of the card',
    status: 'Waiting on the second review',
    title: 'Headline that runs onto a second line',
  },
  decorators: [atWidth('phone')],
}

// A title of one word longer than the room beside the disc on a phone, at
// the normal text size: the title takes the whole row, with the disc below
// it, and the word, wider than the row too, breaks inside itself.
const LongWord: Story = {
  args: {
    title: 'Internationalization',
  },
  decorators: [atWidth('phone')],
}

// A title in Japanese, wider than the room beside the disc on a phone: it
// wraps between its characters, as both platforms break it, so it stays
// beside the disc.
const Japanese: Story = {
  args: {
    eyebrow: '3件中1件目',
    meta: '補足の行',
    status: '遅延',
    title: '二行目まで続く長い見出し',
  },
  decorators: [atWidth('phone')],
}

// Right to left: the disc at the start edge, which is the right, the eyebrow
// before the status, and the tonal action before the outlined one.
const RightToLeft: Story = {
  decorators: [Constrained, rightToLeft],
}

// At a large text size on a phone the status drops under the eyebrow and the
// two-up actions stack rather than breaking their labels word by word.
const LargeText: Story = {
  decorators: [atWidth('phone'), largeText],
}

export {
  Default,
  InAQueue,
  Japanese,
  LargeText,
  LongWord,
  LongWords,
  OnTime,
  Phone,
  RightToLeft,
  Tablet,
  TwoActions,
}

export default meta
