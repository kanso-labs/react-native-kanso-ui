import type { Decorator, Meta, StoryObj } from '@storybook/react'

import { StyleSheet, View } from 'react-native'

import { Slider } from '.'

// Hoisted so each is one stable array per render rather than a fresh one,
// which is what react-perf's no-new-array-as-prop is after.
const RANGE = [20, 60]
const THUMB_LABELS = ['Start', 'End']

const styles = StyleSheet.create({
  // A slider fills its container, so the samples need a width to fill: a
  // phone's.
  phone: {
    maxWidth: '100%',
    width: 360,
  },
})

// A decorator rather than a wrapper in each `render`, so every story takes
// the phone's width.
const OnAPhone: Decorator = (Story) => (
  <View style={styles.phone}>
    <Story />
  </View>
)

const meta = {
  args: {
    defaultValue: 40,
    label: 'Label',
  },
  component: Slider,
  decorators: [OnAPhone],
  title: 'Components/Slider',
} satisfies Meta<typeof Slider>

type Story = StoryObj<typeof meta>

const Default: Story = {}

const Range: Story = {
  args: {
    defaultValue: RANGE,
    thumbLabels: THUMB_LABELS,
  },
}

const Stops: Story = {
  args: {
    label: 'In steps of ten',
    showStops: true,
    step: 10,
  },
}

const Vertical: Story = {
  args: {
    orientation: 'vertical',
  },
}

const Disabled: Story = {
  args: {
    isDisabled: true,
  },
}

export { Default, Disabled, Range, Stops, Vertical }

export default meta
