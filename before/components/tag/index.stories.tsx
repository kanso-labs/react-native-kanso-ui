import type { Decorator, Meta, StoryObj } from '@storybook/react'

import { StyleSheet, View } from 'react-native'

import type { TagTone } from '.'

import { Tag } from '.'
import { ClockGlyph } from '../../glyphs'
import {
  CloudUploadSample,
  RateReviewSample,
} from '../../theming/sample-glyphs'
import { atWidth, largeText, rightToLeft } from '../../theming/samples'
import { Card } from '../card'
import { Divider } from '../divider'
import { ListItem } from '../list-item'
import { Stack } from '../stack'

const styles = StyleSheet.create({
  // A row fills the column it sits in, so it needs one to have a width,
  // and no wider than the page, so a phone shows it whole.
  list: {
    maxWidth: '100%',
    width: 380,
  },
  start: {
    alignItems: 'flex-start',
  },
})

// The default first, then the product's accent, then the states in the
// order a status moves through them.
const TONES = [
  'neutral',
  'accent',
  'accent-soft',
  'positive',
  'caution',
  'negative',
  'critical',
] as const satisfies readonly TagTone[]

// A different word for each tone, so the words, not the colour, tell them
// apart, as Kanso's Badge page asks.
const WORDS = {
  accent: 'Now',
  'accent-soft': 'Next',
  caution: 'Late',
  critical: 'Not saved',
  negative: 'Over limit',
  neutral: 'Label',
  positive: 'Done',
} as const satisfies Record<(typeof TONES)[number], string>

// Hoisted so each slot is one stable element per render, which is what
// react-perf's no-jsx-as-prop is after.
const CLOCK = <ClockGlyph />
const CLOUD_UPLOAD = <CloudUploadSample />
const RATE_REVIEW = <RateReviewSample />
const FIRST = <Tag>01</Tag>
const SECOND = <Tag>02</Tag>
const THIRD = <Tag tone="positive">03</Tag>
const LATE = (
  <Tag icon={CLOCK} tone="caution">
    Late
  </Tag>
)
const NOT_SENT = (
  <Tag icon={CLOUD_UPLOAD} variant="dashed">
    Not sent yet
  </Tag>
)
const NOT_JOINED = (
  <Tag icon={CLOCK} variant="dashed">
    Not joined yet
  </Tag>
)
const NEEDS_REVIEW = (
  <Tag icon={RATE_REVIEW} tone="caution">
    Needs review
  </Tag>
)

// A tag in a column stretches across it, as any view does, so every story
// holds it at its own width from the start edge, which is where a call site
// placing one on its own puts it.
const AtOwnWidth: Decorator = (Story) => (
  <View style={styles.start}>
    <Story />
  </View>
)

const meta = {
  args: {
    children: 'Label',
  },
  component: Tag,
  decorators: [AtOwnWidth],
  title: 'Content/Tag',
} satisfies Meta<typeof Tag>

type Story = StoryObj<typeof meta>

const Default: Story = {}

// The common home for a tag is a list row's trailing slot, so it is drawn
// there: figures sit on a fixed advance, which keeps a column of them lined up
// rather than wobbling from row to row.
const InListRow: Story = {
  render: () => (
    <View style={styles.list}>
      <Card padding="none" variant="outlined">
        <ListItem supporting="Supporting line" trailing={FIRST}>
          First item
        </ListItem>
        <Divider />
        <ListItem supporting="Supporting line" trailing={SECOND}>
          Second item
        </ListItem>
        <Divider />
        <ListItem supporting="Supporting line" trailing={LATE}>
          Third item
        </ListItem>
        <Divider />
        <ListItem supporting="Supporting line" trailing={THIRD}>
          Fourth item
        </ListItem>
      </Card>
    </View>
  ),
}

function AllTones() {
  return (
    <Stack align="center" direction="row" gap="sm" wrap>
      {TONES.map((tone) => (
        <Tag key={tone} tone={tone}>
          {WORDS[tone]}
        </Tag>
      ))}
    </Stack>
  )
}

// Each tone, Kanso's status pill: the plain container under ink for an
// attribute; the solid accent, which Kanso keeps for "Now" alone; then the
// soft accent, positive, caution, negative and critical containers under
// their own on-colours. The words say the state, so the colour is never the
// only cue. Avatar's `accent` is the soft fill, which is `accent-soft` here.
const Tones: Story = {
  render: () => <AllTones />,
}

// A 16dp icon before the words, tucked 2dp into the padding and hidden from
// a screen reader, since the words already say what it shows.
const WithIcon: Story = {
  args: {
    children: 'Late',
    icon: CLOCK,
    tone: 'caution',
  },
  argTypes: {
    icon: { control: false },
  },
}

// The two deprecated values beside what they draw now: `primary` draws
// `accent-soft`, and `outlined` the filled tag. Each warns once in
// development.
const Deprecated: Story = {
  render: () => (
    <Stack align="center" direction="row" gap="sm" wrap>
      {/* oxlint-disable-next-line typescript/no-deprecated -- the story shows what the deprecated value draws */}
      <Tag tone="primary">Label</Tag>
      <Tag tone="accent-soft">Label</Tag>
      <Tag variant="outlined">Label</Tag>
      <Tag>Label</Tag>
    </Stack>
  ),
}

// What is not settled yet: an outline and no fill, with a glyph saying how, a
// cloud for something not sent and a clock for something not joined. It reads
// by its outline and its glyph, so it takes the neutral tone alone.
const Pending: Story = {
  render: () => (
    <Stack align="center" direction="row" gap="sm" wrap>
      {NOT_SENT}
      {NOT_JOINED}
    </Stack>
  ),
}

// The two quiet warnings side by side: the dashed tag for what has not
// happened yet, and the caution tone for what needs a look. The outline, the
// fill and the glyphs tell them apart, as much as the words do.
const PendingBesideCaution: Story = {
  render: () => (
    <Stack align="center" direction="row" gap="sm" wrap>
      {NOT_SENT}
      {NEEDS_REVIEW}
    </Stack>
  ),
}

// Words longer than a phone's column has room for on one line: the dashed
// tag stays whole, and the words wrap inside the outline.
const PendingLongWords: Story = {
  decorators: [atWidth('phone')],
  render: () => (
    <Tag icon={CLOUD_UPLOAD} variant="dashed">
      Not sent yet, waiting for a connection to come back before it goes
    </Tag>
  ),
}

// Right to left, each glyph before the words at the start edge, which is the
// right.
const PendingRightToLeft: Story = {
  decorators: [rightToLeft],
  render: () => (
    <Stack align="center" direction="row" gap="sm" wrap>
      {NOT_SENT}
      {NEEDS_REVIEW}
    </Stack>
  ),
}

// At a large text size the outline grows with its words, and the row wraps
// rather than squeezing them.
const PendingLargeText: Story = {
  decorators: [atWidth('phone'), largeText],
  render: () => (
    <Stack align="start" gap="sm">
      {NOT_SENT}
      {NOT_JOINED}
      {NEEDS_REVIEW}
    </Stack>
  ),
}

// Every tone in a phone's column and a tablet's, wrapping onto a second line
// where the phone has no room for the row.
const Phone: Story = {
  decorators: [atWidth('phone')],
  render: () => <AllTones />,
}

const Tablet: Story = {
  decorators: [atWidth('tablet')],
  render: () => <AllTones />,
}

// Words longer than a phone's column has room for on one line: the tag stays
// whole, and the words wrap inside the pill rather than being cut off.
const LongWords: Story = {
  args: {
    children:
      'Waiting on the second review of the third revision of the first draft',
    icon: CLOCK,
    tone: 'caution',
  },
  argTypes: {
    icon: { control: false },
  },
  decorators: [atWidth('phone')],
}

// Right to left, the icon before the words at the start edge, which is the
// right.
const RightToLeft: Story = {
  decorators: [rightToLeft],
  render: () => (
    <Stack align="center" direction="row" gap="sm" wrap>
      {LATE}
      <Tag tone="positive">Done</Tag>
      <Tag>01</Tag>
    </Stack>
  ),
}

// At a large text size the pill grows with its words, and the row of tags
// wraps rather than squeezing them.
const LargeText: Story = {
  decorators: [atWidth('phone'), largeText],
  render: () => (
    <Stack align="start" gap="sm">
      <AllTones />
      {LATE}
    </Stack>
  ),
}

export {
  Default,
  Deprecated,
  InListRow,
  LargeText,
  LongWords,
  Pending,
  PendingBesideCaution,
  PendingLargeText,
  PendingLongWords,
  PendingRightToLeft,
  Phone,
  RightToLeft,
  Tablet,
  Tones,
  WithIcon,
}

export default meta
