import type { Decorator, Meta, StoryObj } from '@storybook/react'

import { StyleSheet, View } from 'react-native'

import { Badge } from '.'
import { PersonGlyph } from '../../glyphs'
import { useTheme } from '../../theme/scope'
import { Button } from '../button'
import { Card } from '../card'
import { IconButton } from '../icon-button'
import { List } from '../list'
import { Menu } from '../menu'
import { Stack } from '../stack'
import { Text } from '../text'
import { Toolbar } from '../toolbar'

// One of the library's own glyphs rather than an icon set, so the stories show
// the badge alone, at the 24dp the page measures it against. In the on-surface
// role, as an app draws an icon on a surface: a glyph with no colour around it
// draws black, which the dark scheme's surface hides, leaving the badge
// floating by itself.
function Icon() {
  const { colors } = useTheme()

  return <PersonGlyph color={colors.onSurface} />
}

// Hoisted so it is one stable element per render, which is what react-perf's
// no-jsx-as-prop is after.
const ICON = <Icon />
const COUNTED = <Badge count={3}>{ICON}</Badge>

const styles = StyleSheet.create({
  start: {
    alignItems: 'flex-start',
  },
})

const FIRST = ['first']

// A badge in a column stretches across it, as any view does, which moves its
// mark to the column's far edge, so every story holds it at its own width
// from the start edge, which is where a call site placing one puts it.
const AtOwnWidth: Decorator = (Story) => (
  <View style={styles.start}>
    <Story />
  </View>
)

const meta = {
  args: {
    children: ICON,
  },
  component: Badge,
  decorators: [AtOwnWidth],
  title: 'Components/Badge',
} satisfies Meta<typeof Badge>

type Story = StoryObj<typeof meta>

// A count past `max`, which the badge caps with a plus.
const Capped: Story = {
  args: {
    count: 1200,
  },
}

// The large badge, holding a count.
const Count: Story = {
  args: {
    count: 3,
  },
}

const Default: Story = {}

// Its own story because it is the badge's setting that changes, not a prop:
// with nothing to wrap it is the mark alone and stands in the line after a
// label, which is how a tab draws one. The count's `label` is what a screen
// reader hears in its place, since a bare number says nothing of what it
// counts.
const InLine: Story = {
  render: () => (
    <Stack align="center" direction="row" gap="xl">
      <Stack align="center" direction="row" gap="xs">
        <Text variant="titleSmall">Label</Text>
        <Badge />
      </Stack>
      <Stack align="center" direction="row" gap="xs">
        <Text variant="titleSmall">Label</Text>
        <Badge count={3} label="3 new" />
      </Stack>
    </Stack>
  ),
}

// On an icon button, whose name carries what the hidden mark says.
const OnControl: Story = {
  render: () => (
    <IconButton aria-label="Label, 3 new">
      <Badge count={3}>{ICON}</Badge>
    </IconButton>
  ),
}

// A badge on the fills that set its ring: a Card, a filled Card, a selected
// List row and a Toolbar, each ringing the mark in its own fill.
const OnGrounds: Story = {
  render: () => (
    <Stack gap="lg">
      <Card>
        <Badge count={3}>{ICON}</Badge>
      </Card>
      <Card variant="filled">
        <Badge count={3}>{ICON}</Badge>
      </Card>
      <List
        aria-label="Label"
        defaultSelectedKeys={FIRST}
        selectionMode="single"
      >
        <List.Item id="first" leading={COUNTED}>
          First item
        </List.Item>
        <List.Item id="second">Second item</List.Item>
      </List>
      <Toolbar aria-label="Label">
        <IconButton aria-label="Label, 3 new">
          <Badge count={3}>{ICON}</Badge>
        </IconButton>
      </Toolbar>
    </Stack>
  ),
}

// A Menu opened from inside a filled Card: its badge rings in the menu's
// own fill, not the card's.
const InMenuFromCard: Story = {
  render: () => (
    <Card variant="filled">
      <Menu defaultOpen>
        <Button variant="outlined">Open</Button>
        <Menu.Content>
          <Menu.Item id="first" leading={COUNTED}>
            First item
          </Menu.Item>
          <Menu.Item id="second">Second item</Menu.Item>
        </Menu.Content>
      </Menu>
    </Card>
  ),
}

export { Capped, Count, Default, InLine, InMenuFromCard, OnControl, OnGrounds }

export default meta
