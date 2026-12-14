import type { Meta, StoryObj } from '@storybook/react'

import { StyleSheet, View } from 'react-native'

import { KeyValueList } from '.'
import { I18nProvider } from '../../i18n/provider'
import { ThemeScope } from '../../theme-scope'
import { atWidth, largeText, rightToLeft } from '../../theming/samples'
import { demoProductThemes } from '../../theming/themes'
import { Tag } from '../tag'

const styles = StyleSheet.create({
  // A card narrower than the breakpoint.
  narrow: { width: 240 },
})

// An access token's details: what it may do, when it expires, with a Tag
// saying it is soon, and when it was last used.
const TOKEN = [
  { label: 'Access', value: 'Read and change' },
  { label: 'Scopes', value: 'Projects, files' },
  { isFigure: true, label: 'Created', value: '2026-11-14' },
  {
    isFigure: true,
    label: 'Expires',
    tag: <Tag tone="caution">Expires in 9 days</Tag>,
    value: '2026-12-14',
  },
  { label: 'Last used', value: 'Today, 2:05 pm' },
]

// A build's details: figures in the mono face, and an identifier with a Copy
// button at its end.
const BUILD = [
  { isFigure: true, label: 'Version', value: '2.8.1' },
  { isFigure: true, label: 'Build', value: '0142' },
  { label: 'Licence', value: 'MIT' },
  {
    copyValue: 'b7e1c04f9a2d',
    isFigure: true,
    label: 'Commit',
    value: 'b7e1c04f9a2d',
  },
]

const meta = {
  args: {
    'aria-label': 'Token details',
    items: TOKEN,
  },
  component: KeyValueList,
  decorators: [atWidth('tablet')],
  title: 'Content/KeyValueList',
} satisfies Meta<typeof KeyValueList>

type Story = StoryObj<typeof meta>

// A token's details, each label beside its value: the labels in ink-muted
// in a column of their own, the dates in the mono figure style, and a
// caution Tag after the expiry date, the two wrapping together.
const Default: Story = {}

// A build's details: the version, the build and the commit as figures, and
// a Copy button at the commit's end, named "Copy Commit".
const FiguresAndCopy: Story = {
  args: { 'aria-label': 'Build details', items: BUILD },
}

// The same details at a phone's width, where the labels still sit beside
// their values.
const OnAPhone: Story = {
  decorators: [atWidth('phone')],
}

// In a card narrower than the breakpoint: each label above its value, with
// more room between the pairs.
const Narrow: Story = {
  render: (args) => (
    <View style={styles.narrow}>
      <KeyValueList {...args} />
    </View>
  ),
}

// A build's details narrower than the breakpoint: each label above its
// value, and the Copy button at the end of the commit's own line.
const NarrowWithCopy: Story = {
  args: { 'aria-label': 'Build details', items: BUILD },
  render: (args) => (
    <View style={styles.narrow}>
      <KeyValueList {...args} />
    </View>
  ),
}

// Under the sample product colour. The list draws in ink and ink-muted, so
// the colour reaches only the Copy button's text. Inside a `ThemeScope`, so
// it follows the light and dark schemes as a product's screens do.
const ProductColour: Story = {
  args: { 'aria-label': 'Build details', items: BUILD },
  render: (args) => (
    <ThemeScope productTheme={demoProductThemes.violet.productTheme}>
      <KeyValueList {...args} />
    </ThemeScope>
  ),
}

// Twice the text at a phone's width. The list measures its breakpoint in
// its own text, so it stacks each label above its value rather than
// squeezing the values into what the label column leaves.
const LargerText: Story = {
  args: { 'aria-label': 'Build details', items: BUILD },
  decorators: [atWidth('phone'), largeText],
}

// German's long labels at a phone's width. The label column grows to the
// widest of them up to 40% of the list, and a label wider than that wraps
// rather than being cut short.
const LongWords: Story = {
  args: {
    'aria-label': 'Token-Details',
    items: [
      { label: 'Zugriff', value: 'Lesen und ändern' },
      { label: 'Berechtigungsbereiche', value: 'Projekte, Dateien' },
      { isFigure: true, label: 'Läuft ab', value: '14.12.2026' },
      { label: 'Zuletzt verwendet', value: 'Heute, 14:05' },
    ],
  },
  decorators: [atWidth('phone')],
  render: (args) => (
    <I18nProvider locale="de-DE">
      <KeyValueList {...args} />
    </I18nProvider>
  ),
}

// Right to left, in Arabic: the labels at the right, and the Copy button at
// the left end of its value.
const RightToLeft: Story = {
  args: {
    'aria-label': 'تفاصيل الإصدار',
    items: [
      { isFigure: true, label: 'الإصدار', value: '2.8.1' },
      { label: 'الترخيص', value: 'MIT' },
      {
        copyValue: 'b7e1c04f9a2d',
        isFigure: true,
        label: 'الإيداع',
        value: 'b7e1c04f9a2d',
      },
    ],
  },
  decorators: [atWidth('phone'), rightToLeft],
  render: (args) => (
    <I18nProvider locale="ar-EG">
      <KeyValueList {...args} />
    </I18nProvider>
  ),
}

export {
  Default,
  FiguresAndCopy,
  LargerText,
  LongWords,
  Narrow,
  NarrowWithCopy,
  OnAPhone,
  ProductColour,
  RightToLeft,
}

export default meta
