import type { Meta, StoryObj } from '@storybook/react'

import { GlyphPicker } from '.'
import {
  CalendarGlyph,
  CheckGlyph,
  ClockGlyph,
  InfoGlyph,
  PersonGlyph,
  PlusGlyph,
  SearchGlyph,
  WarningGlyph,
} from '../../glyphs'
import { ThemeScope } from '../../theme-scope'
import { atWidth, largeText, rightToLeft } from '../../theming/samples'
import { demoProductThemes } from '../../theming/themes'
import { Stack } from '../stack'
import { Text } from '../text'

// The glyphs the stories choose between, the library's own, each with the
// name a person would give it.
const GLYPHS = [
  ['person', 'Person', PersonGlyph],
  ['calendar', 'Calendar', CalendarGlyph],
  ['clock', 'Clock', ClockGlyph],
  ['search', 'Search', SearchGlyph],
  ['info', 'Info', InfoGlyph],
  ['warning', 'Warning', WarningGlyph],
  ['check', 'Check', CheckGlyph],
  ['plus', 'Plus', PlusGlyph],
] as const

// The glyphs the Disabled story rules out.
const RULED_OUT = new Set<string>(['check', 'search'])

function Items({ disabled = false }: { readonly disabled?: boolean }) {
  return GLYPHS.map(([value, label, Glyph]) => (
    <GlyphPicker.Item
      isDisabled={disabled && RULED_OUT.has(value)}
      key={value}
      label={label}
      value={value}
    >
      <Glyph />
    </GlyphPicker.Item>
  ))
}

const meta = {
  args: {
    'aria-label': 'Glyph',
    defaultValue: 'person',
  },
  component: GlyphPicker,
  render: (args) => (
    <GlyphPicker {...args}>
      <Items />
    </GlyphPicker>
  ),
  title: 'Components/GlyphPicker',
} satisfies Meta<typeof GlyphPicker>

type Story = StoryObj<typeof meta>

// Eight glyphs with the first chosen: the ring inside its edge is the
// choice, and nothing else about the cell changes.
const Default: Story = {}

// Two cells that cannot be chosen, faded.
const Disabled: Story = {
  render: (args) => (
    <GlyphPicker {...args}>
      <Items disabled />
    </GlyphPicker>
  ),
}

// The same glyphs at a phone's width, where they wrap into rows.
const OnAPhone: Story = {
  decorators: [atWidth('phone')],
}

// The same glyphs at a tablet's width, all on one row.
const OnATablet: Story = {
  decorators: [atWidth('tablet')],
}

// Under the sample product colour, which reaches the focus ring alone: the
// glyphs and the choice ring are ink. Inside a `ThemeScope`, so it follows
// the light and dark schemes as a product's screens do.
const ProductColour: Story = {
  render: (args) => (
    <ThemeScope productTheme={demoProductThemes.violet.productTheme}>
      <GlyphPicker {...args}>
        <Items />
      </GlyphPicker>
    </ThemeScope>
  ),
}

// The picker draws no words of its own, so a long German heading names it
// here, through `aria-labelledby`, at a phone's width: the heading wraps and
// the cells keep their size.
const LongWords: Story = {
  args: {
    'aria-label': undefined,
    'aria-labelledby': 'long-words-heading',
  },
  decorators: [atWidth('phone')],
  render: (args) => (
    <Stack gap="sm">
      <Text nativeID="long-words-heading" variant="titleMedium">
        Kennzeichnungssymbolauswahl für Benachrichtigungseinstellungen
      </Text>
      <GlyphPicker {...args}>
        <Items />
      </GlyphPicker>
    </Stack>
  ),
}

// Right to left: the rows run from the right.
const RightToLeft: Story = {
  args: { 'aria-label': 'رمز' },
  decorators: [atWidth('phone'), rightToLeft],
}

// Twice the text at a phone's width: the heading above grows, and the cells
// keep their 48dp.
const LargeText: Story = {
  args: {
    'aria-label': undefined,
    'aria-labelledby': 'large-text-heading',
  },
  decorators: [atWidth('phone'), largeText],
  render: (args) => (
    <Stack gap="sm">
      <Text nativeID="large-text-heading" variant="titleMedium">
        Glyph
      </Text>
      <GlyphPicker {...args}>
        <Items />
      </GlyphPicker>
    </Stack>
  ),
}

export {
  Default,
  Disabled,
  LargeText,
  LongWords,
  OnAPhone,
  OnATablet,
  ProductColour,
  RightToLeft,
}

export default meta
