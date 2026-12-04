import type { Decorator, Meta, StoryObj } from '@storybook/react'

import { StyleSheet, View } from 'react-native'

import { ListItem } from '.'
import { ChevronEndGlyph, PersonGlyph } from '../../glyphs'
import { Avatar } from '../avatar'
import { Card } from '../card'
import { Separator } from '../separator'
import { Text } from '../text'

const styles = StyleSheet.create({
  // A row fills the column it sits in, so it needs one to have a width,
  // and no wider than the page, so a phone shows it whole.
  width: {
    maxWidth: '100%',
    width: 380,
  },
})

// Hoisted so each slot is one stable element per render, which is what
// react-perf's no-jsx-as-prop is after.
const ADA = <Avatar decorative name="Ada Lovelace" />
const CHEVRON = <ChevronEndGlyph />
const GRACE = <Avatar decorative name="Grace Hopper" tone="ink" />
const LABEL = (
  <Text tone="muted" variant="labelSmall">
    Label
  </Text>
)
const PERSON = <PersonGlyph />

// Each row's title and the figure at its end, written as text, which the row
// sets in Kanso's mono figure.
const ROWS = [
  { label: 'First item', value: '+01.00' },
  { label: 'Second item', value: '−02.50' },
  { label: 'Third item', value: '+03.75' },
] as const

// A decorator rather than a `render`, which leaves the stories below nothing
// but `args`, and so every prop live in the Controls panel.
const Constrained: Decorator = (Story) => (
  <View style={styles.width}>
    <Story />
  </View>
)

const meta = {
  args: {
    children: 'Headline',
    supporting: 'Supporting line',
  },
  component: ListItem,
  decorators: [Constrained],
  title: 'Components/ListItem',
} satisfies Meta<typeof ListItem>

type Story = StoryObj<typeof meta>

// Kanso's row: a title and the meta line under it.
const Default: Story = {}

// Kanso's 44dp compact row, for one-line rows.
const Compact: Story = {
  args: {
    density: 'compact',
    supporting: undefined,
    trailing: '01',
  },
}

// Interactive, since a disabled row is most often an action that is not
// available yet. A row that only presents is drawn the same way.
const Disabled: Story = {
  args: {
    interactive: true,
    isDisabled: true,
    leading: PERSON,
  },
}

// A `Pressable` announced as a button, with Kanso's layers, the ripple and
// the focus ring inside the row.
const Interactive: Story = {
  args: {
    interactive: true,
    leading: PERSON,
    trailing: CHEVRON,
  },
}

// Rows stacked by hand: an outlined card with no padding, a rule between the
// rows, and a row per entry, each one pressable. A List draws the rules
// itself.
const InAList: Story = {
  render: () => (
    <Card padding="none" variant="outlined">
      {ROWS.map(({ label, value }, index) => (
        <View key={label}>
          {index === 0 ? null : <Separator />}
          <ListItem
            interactive
            leading={PERSON}
            supporting="Supporting line"
            trailing={value}
          >
            {label}
          </ListItem>
        </View>
      ))}
    </Card>
  ),
}

// Nothing truncates: a headline that needs two lines takes them and the row
// grows, and the middle gives way rather than pushing the trailing slot off
// the end.
const LongContent: Story = {
  args: {
    children:
      'A headline long enough that it has nowhere left to go on one line',
    leading: GRACE,
    supporting:
      'Supporting line, long enough that it keeps going onto another line',
    trailing: LABEL,
  },
}

// A row with one line, at Kanso's 60dp.
const OneLine: Story = {
  args: {
    leading: PERSON,
    supporting: undefined,
  },
}

// With an overline above the title, in the meta line's colour. The row
// stays centred, as Kanso's is.
const ThreeLine: Story = {
  args: {
    leading: ADA,
    overline: 'Overline',
    trailing: '01',
  },
}

export {
  Compact,
  Default,
  Disabled,
  InAList,
  Interactive,
  LongContent,
  OneLine,
  ThreeLine,
}

export default meta
