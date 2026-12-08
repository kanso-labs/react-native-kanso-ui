import type { Meta, StoryObj } from '@storybook/react'

import { StyleSheet, View } from 'react-native'

import { ProgressRing } from '.'
import { I18nProvider } from '../../i18n/provider'
import { ThemeScope } from '../../theme-scope'
import { atWidth, largeText, rightToLeft } from '../../theming/samples'
import { demoProductThemes } from '../../theming/themes'

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 24,
  },
})

const meta = {
  args: {
    caption: 'Ends 3:00 pm',
    kind: 'timer',
    label: 'Practice session',
    maxValue: 50,
    statusLabel: 'Running',
    value: 22,
    valueLabel: '28:00',
    valueText: '28 minutes left',
  },
  component: ProgressRing,
  decorators: [atWidth('tablet')],
  title: 'Components/ProgressRing',
} satisfies Meta<typeof ProgressRing>

type Story = StoryObj<typeof meta>

// A timer running: the arc in the accent with round caps, the accent pill
// and its word, the time left, and when it ends.
const Default: Story = {}

// The three states side by side: running in the accent; paused in ink with
// a pause glyph and its word; done as a whole ring in ink with a check.
const States: Story = {
  render: (args) => (
    <View style={styles.row}>
      <ProgressRing {...args} />
      <ProgressRing
        {...args}
        caption="Since 2:32 pm"
        status="paused"
        statusLabel="Paused"
      />
      <ProgressRing
        {...args}
        caption="Ended 3:00 pm"
        status="done"
        statusLabel="Done"
        valueLabel="50:00"
        valueText="50 minutes done"
      />
    </View>
  ),
}

// An amount toward a goal, read as a progress bar with its value: steps
// for the day.
const Amount: Story = {
  args: {
    caption: 'Goal 10,000',
    kind: 'amount',
    label: 'Steps today',
    maxValue: 10_000,
    statusLabel: 'On track',
    value: 6240,
    valueLabel: '6,240',
    valueText: '6,240 steps',
  },
}

// The wide-window ring, 340dp across with the larger number.
const Large: Story = {
  args: { caption: 'Ends 3:00 pm · 22 of 50 min', size: 'lg' },
}

// At a phone's width.
const OnAPhone: Story = {
  decorators: [atWidth('phone')],
}

// Under the sample product colour, which the running arc and its pill take.
// Inside a `ThemeScope`, so it follows the light and dark schemes as a
// product's screens do.
const ProductColour: Story = {
  render: (args) => (
    <ThemeScope productTheme={demoProductThemes.violet.productTheme}>
      <View style={styles.row}>
        <ProgressRing {...args} />
        <ProgressRing {...args} status="paused" statusLabel="Paused" />
      </View>
    </ThemeScope>
  ),
}

// Every word at twice its size at a phone's width. The ring grows with its
// number up to the phone's width, and the number is held to the ring's own
// width there, so nothing clips.
const LargerText: Story = {
  decorators: [atWidth('phone'), largeText],
}

// A timer past an hour, whose seven characters are set smaller than
// "28:00" so they stay clear of the stroke. Up to six characters, "10,000"
// as in Amount, keep their style's size.
const LongerNumber: Story = {
  args: { maxValue: 120, value: 32, valueLabel: '1:28:00' },
}

// The same at twice the text at a phone's width: the ring is held to the
// width, and the number is set to what fits inside the stroke.
const LongerNumberLargerText: Story = {
  args: { maxValue: 120, value: 32, valueLabel: '1:28:00' },
  decorators: [atWidth('phone'), largeText],
}

// German's long words at a phone's width, wrapping inside the ring.
const LongWords: Story = {
  args: {
    caption: 'Endet um 15:00 Uhr nach der Übungseinheit',
    label: 'Übungseinheit',
    statusLabel: 'Läuft',
    valueText: '28 Minuten übrig',
  },
  decorators: [atWidth('phone')],
  render: (args) => (
    <I18nProvider locale="de-DE">
      <ProgressRing {...args} />
    </I18nProvider>
  ),
}

// Right to left, in Arabic: the arc still runs clockwise from twelve
// o'clock, and the words inside follow the layout's direction.
const RightToLeft: Story = {
  args: {
    caption: 'تنتهي ٣:٠٠ م',
    label: 'جلسة تدريب',
    statusLabel: 'قيد التشغيل',
    valueLabel: '٢٨:٠٠',
    valueText: 'بقيت ٢٨ دقيقة',
  },
  decorators: [atWidth('phone'), rightToLeft],
  render: (args) => (
    <I18nProvider locale="ar-EG">
      <ProgressRing {...args} />
    </I18nProvider>
  ),
}

export {
  Amount,
  Default,
  Large,
  LargerText,
  LongerNumber,
  LongerNumberLargerText,
  LongWords,
  OnAPhone,
  ProductColour,
  RightToLeft,
  States,
}

export default meta
