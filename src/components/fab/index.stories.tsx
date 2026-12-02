import type { Decorator, Meta, StoryObj } from '@storybook/react'

import { StyleSheet, View } from 'react-native'

import { Fab } from '.'
import { PlusGlyph } from '../../glyphs'
import { Stack } from '../stack'

// Kanso's two tones: its ink FAB, and the product's accent for a screen
// whose one highlighted action it is.
const TONES = ['ink', 'accent'] as const

const styles = StyleSheet.create({
  // Holds each story's FABs at their own size rather than stretched across
  // the canvas, as a FAB floating over a screen is.
  hug: {
    alignItems: 'flex-start',
  },
})

// The library's own plus, which reads the colour and size the FAB hands it
// through useIconStyle(), as an app's own icon does. Hoisted so it is one
// stable element per render, which is what react-perf's no-jsx-as-prop is
// after.
const PLUS = <PlusGlyph />

const Hugged: Decorator = (Story) => (
  <View style={styles.hug}>
    <Story />
  </View>
)

const meta = {
  args: {
    'aria-label': 'Label',
    children: PLUS,
  },
  component: Fab,
  decorators: [Hugged],
  title: 'Components/Fab',
} satisfies Meta<typeof Fab>

type Story = StoryObj<typeof meta>

const Default: Story = {}

// The FAB with a label after its icon.
const Extended: Story = {
  args: {
    'aria-label': undefined,
    label: 'Label',
  },
}

// Kanso's one size, 56dp, alone and extended. The deprecated `lg` and `xl`
// draw it too, with a warning in development.
const Sizes: Story = {
  render: () => (
    <Stack align="center" direction="row" gap="md" wrap>
      <Fab aria-label="Label">{PLUS}</Fab>
      <Fab label="Label">{PLUS}</Fab>
    </Stack>
  ),
}

// Each tone filled, Kanso's FAB, then on its quieter pair.
const Tones: Story = {
  render: () => (
    <Stack gap="lg">
      <Stack direction="row" gap="md" wrap>
        {TONES.map((tone) => (
          <Fab aria-label="Label" key={tone} tone={tone}>
            {PLUS}
          </Fab>
        ))}
      </Stack>
      <Stack direction="row" gap="md" wrap>
        {TONES.map((tone) => (
          <Fab aria-label="Label" key={tone} tone={tone} variant="tonal">
            {PLUS}
          </Fab>
        ))}
      </Stack>
    </Stack>
  ),
}

// The look every disabled Kanso button takes, with no shadow.
const Disabled: Story = {
  args: { isDisabled: true },
}

export { Default, Disabled, Extended, Sizes, Tones }

export default meta
