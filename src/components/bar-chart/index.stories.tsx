import type { Meta, StoryObj } from '@storybook/react'

import { BarChart } from '.'
import { I18nProvider } from '../../i18n/provider'
import { ThemeScope } from '../../theme-scope'
import { atWidth, largeText, rightToLeft } from '../../theming/samples'
import { demoProductThemes } from '../../theming/themes'

// A week of minutes read, the last day the current one.
const WEEK = [
  { label: 'Su', value: 0 },
  { label: 'Mo', value: 100 },
  { label: 'Tu', value: 125 },
  { label: 'We', value: 75 },
  { label: 'Th', value: 100 },
  { label: 'Fr', value: 50 },
  { isCurrent: true, label: 'Today', value: 72 },
]

const GOAL = { label: '100 min goal', metLabel: 'Goal met', value: 100 }

function minutes(value: number) {
  return `${String(value)} min`
}

const meta = {
  args: {
    goal: GOAL,
    items: WEEK,
    label: 'Minutes read, last 7 days',
  },
  component: BarChart,
  decorators: [atWidth('tablet')],
  title: 'Components/BarChart',
} satisfies Meta<typeof BarChart>

type Story = StoryObj<typeof meta>

// A week as columns: every bar in ink and the current one in the accent,
// its label bold; a check over each bar that reached the dashed goal rule,
// and a 2dp stub for the day with nothing. The legend names the rule and the
// check.
const Default: Story = {
  args: { formatValue: minutes },
}

// The values in the locale's plain numbers, which is what the chart writes
// when given no format, and no goal: no rule, no checks and no legend.
const WithoutAGoal: Story = {
  args: { goal: undefined },
}

// The same week at a phone's width, where seven columns still hold their
// words.
const OnAPhone: Story = {
  decorators: [atWidth('phone')],
}

// Under the sample product colour, which the current bar takes. Inside a
// `ThemeScope`, so it follows the light and dark schemes as a product's
// screens do.
const ProductColour: Story = {
  args: { formatValue: minutes },
  render: (args) => (
    <ThemeScope productTheme={demoProductThemes.violet.productTheme}>
      <BarChart {...args} />
    </ThemeScope>
  ),
}

// Twice the text at a phone's width. The same week as OnAPhone, whose seven
// columns hold their three-digit values at the size they are written at; at
// twice it they no longer do, so the chart turns into rows: each label at
// its start, the bar along the row with its check past it, and the value at
// its end, the goal a dashed rule down them.
const LargerText: Story = {
  decorators: [atWidth('phone'), largeText],
}

// German's long words for the days at a phone's width. A label wider than
// its column turns the chart into rows rather than cutting the word short.
const LongWords: Story = {
  args: {
    goal: { label: 'Ziel: 100 Minuten', metLabel: 'Ziel erreicht', value: 100 },
    items: [
      { label: 'Sonntag', value: 0 },
      { label: 'Montag', value: 100 },
      { label: 'Dienstag', value: 125 },
      { label: 'Mittwoch', value: 75 },
      { label: 'Donnerstag', value: 100 },
      { label: 'Freitag', value: 50 },
      { isCurrent: true, label: 'Heute', value: 72 },
    ],
    label: 'Gelesene Minuten, letzte 7 Tage',
  },
  decorators: [atWidth('phone')],
  render: (args) => (
    <I18nProvider locale="de-DE">
      <BarChart {...args} />
    </I18nProvider>
  ),
}

// Right to left, in Arabic: the first day at the right, and the values in
// the locale's own digits, which the chart writes when given no format.
const RightToLeft: Story = {
  args: {
    goal: { label: 'الهدف ١٠٠ دقيقة', metLabel: 'تحقق الهدف', value: 100 },
    items: [
      { label: 'أحد', value: 0 },
      { label: 'إثنين', value: 100 },
      { label: 'ثلاثاء', value: 125 },
      { label: 'أربعاء', value: 75 },
      { label: 'خميس', value: 100 },
      { label: 'جمعة', value: 50 },
      { isCurrent: true, label: 'اليوم', value: 72 },
    ],
    label: 'دقائق القراءة، آخر ٧ أيام',
  },
  decorators: [atWidth('phone'), rightToLeft],
  render: (args) => (
    <I18nProvider locale="ar-EG">
      <BarChart {...args} />
    </I18nProvider>
  ),
}

export {
  Default,
  LargerText,
  LongWords,
  OnAPhone,
  ProductColour,
  RightToLeft,
  WithoutAGoal,
}

export default meta
