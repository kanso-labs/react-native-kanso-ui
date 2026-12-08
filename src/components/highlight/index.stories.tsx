// A row's slots take nodes, so a Highlight handed to one is the component's
// use rather than a misuse of the slot, and each depends on the row's own
// text, so there is nothing to hoist.
// oxlint-disable react-perf/jsx-no-jsx-as-prop

import type { Meta, StoryObj } from '@storybook/react'

import { Highlight } from '.'
import { I18nProvider } from '../../i18n/provider'
import { ThemeScope } from '../../theme-scope'
import { atWidth, largeText, rightToLeft } from '../../theming/samples'
import { demoProductThemes } from '../../theming/themes'
import { ListItem } from '../list-item'
import { Stack } from '../stack'
import { Text } from '../text'

// The results of one search, each title and its line under it marked where
// the typed term falls. Shared by the stories that show a list.
const RESULTS = [
  ['Reading plan', 'Supporting line of the plan · next'],
  ['Plan the build', 'First item · done'],
  ['Session notes', 'A planned session · next'],
] as const

// German's long compound words, a term marked inside each.
const LONG_WORDS =
  'Dokumentationsverwaltungsbereich und Benutzeroberflächengestaltungsrichtlinien'

const meta = {
  args: {
    children: 'Open the reading plan before the next session',
    query: 'plan',
  },
  component: Highlight,
  render: (args) => (
    <Text variant="bodyLarge">
      <Highlight {...args} />
    </Text>
  ),
  title: 'Components/Highlight',
} satisfies Meta<typeof Highlight>

type Story = StoryObj<typeof meta>

function Result({
  query,
  supporting,
  title,
}: {
  readonly query: string
  readonly supporting: string
  readonly title: string
}) {
  return (
    <ListItem supporting={<Highlight query={query}>{supporting}</Highlight>}>
      <Highlight query={query}>{title}</Highlight>
    </ListItem>
  )
}

function Results({ query }: { readonly query: string }) {
  return (
    <Stack gap="sm">
      {RESULTS.map(([title, supporting]) => (
        <Result
          key={title}
          query={query}
          supporting={supporting}
          title={title}
        />
      ))}
    </Stack>
  )
}

// The term marked in a line of text: the soft accent fill with its text on
// it, underlined, at the weight of the words around it.
const Default: Story = {}

// Case and accents are ignored through the locale: "cafe" marks "Café", and
// every term of the query is marked wherever it falls.
const CaseAndAccents: Story = {
  args: {
    children: 'Café session, then the CAFE plan',
    query: 'cafe plan',
  },
}

// Search results: each row's title and the line under it marked.
const InResults: Story = {
  render: (args) => <Results query={args.query} />,
}

// The same results at a phone's width.
const OnAPhone: Story = {
  decorators: [atWidth('phone')],
  render: (args) => <Results query={args.query} />,
}

// The same results at a tablet's width.
const OnATablet: Story = {
  decorators: [atWidth('tablet')],
  render: (args) => <Results query={args.query} />,
}

// Under the sample product colour, which the mark's soft fill and its text
// follow. Inside a `ThemeScope`, so it follows the light and dark schemes as
// a product's screens do.
const ProductColour: Story = {
  render: (args) => (
    <ThemeScope productTheme={demoProductThemes.violet.productTheme}>
      <Results query={args.query} />
    </ThemeScope>
  ),
}

// German's long compound words at a phone's width: a word that wraps carries
// its mark onto the next line, and nothing runs past the column.
const LongWords: Story = {
  args: { children: LONG_WORDS, query: 'verwaltung gestaltung' },
  decorators: [atWidth('phone')],
  render: (args) => (
    <I18nProvider locale="de-DE">
      <Text variant="bodyLarge">
        <Highlight {...args} />
      </Text>
    </I18nProvider>
  ),
}

// Right to left, in Arabic, with the term marked where its vowel marks
// differ from the query's.
const RightToLeft: Story = {
  args: { children: 'افتح خطة القِراءة قبل الجلسة', query: 'القراءة' },
  decorators: [atWidth('phone'), rightToLeft],
  render: (args) => (
    <I18nProvider locale="ar-EG">
      <Text variant="bodyLarge">
        <Highlight {...args} />
      </Text>
    </I18nProvider>
  ),
}

// Twice the text at a phone's width: the mark grows with the words, and the
// titles wrap with their marks.
const LargeText: Story = {
  decorators: [atWidth('phone'), largeText],
  render: (args) => <Results query={args.query} />,
}

export {
  CaseAndAccents,
  Default,
  InResults,
  LargeText,
  LongWords,
  OnAPhone,
  OnATablet,
  ProductColour,
  RightToLeft,
}

export default meta
