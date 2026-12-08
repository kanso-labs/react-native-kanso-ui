import type { Meta, StoryObj } from '@storybook/react'

import { Timeline } from '.'
import { PlusGlyph } from '../../glyphs'
import { I18nProvider } from '../../i18n/provider'
import { atWidth, largeText, rightToLeft } from '../../theming/samples'
import { IconButton } from '../icon-button'

// A day fixed in local time, so every snapshot draws the same rows and the
// same mark whatever the clock says.
const at = (hours: number, minutes = 0) => new Date(2026, 0, 5, hours, minutes)
const NOW = at(14, 15)

const ACTION = (
  <IconButton aria-label="Label" variant="outlined">
    <PlusGlyph />
  </IconButton>
)

// A day: two done rows before now, which fold away; a late row and one under
// way before now, which stay above the mark; and what is still to come.
// Shared by every story, so each shows the same day another way.
const DAY = [
  <Timeline.Item
    key="first"
    state="done"
    supporting="Step · done"
    time={at(8, 4)}
  >
    First item
  </Timeline.Item>,
  <Timeline.Item
    key="second"
    shape="pill"
    state="done"
    supporting="Session · done"
    time={at(9, 10)}
  >
    Second item
  </Timeline.Item>,
  <Timeline.Item
    key="third"
    shape="diamond"
    state="late"
    supporting="Build · late"
    time={at(11, 20)}
  >
    Third item
  </Timeline.Item>,
  <Timeline.Item
    action={ACTION}
    key="fourth"
    shape="pill"
    state="now"
    supporting="Session · under way"
    time={at(14, 10)}
  >
    Fourth item
  </Timeline.Item>,
  <Timeline.Item
    key="fifth"
    shape="square"
    supporting="Review · next"
    time={at(15, 0)}
  >
    Fifth item
  </Timeline.Item>,
  <Timeline.Item key="sixth" supporting="Step · next" time={at(17, 30)}>
    Sixth item
  </Timeline.Item>,
]

// The same day with every word long, for a phone's column.
const LONG_DAY = [
  <Timeline.Item
    key="first"
    state="done"
    supporting="Unterstützungszeile · erledigt"
    time={at(8, 4)}
  >
    Überschriftenzeile mit Zusammensetzungen
  </Timeline.Item>,
  <Timeline.Item
    key="second"
    shape="diamond"
    state="late"
    supporting="Unterstützungszeile · verspätet"
    time={at(11, 20)}
  >
    Überschriftenzeile mit Zusammensetzungen
  </Timeline.Item>,
  <Timeline.Item
    key="third"
    shape="square"
    supporting="Unterstützungszeile · als Nächstes"
    time={at(15, 0)}
  >
    Überschriftenzeile mit Zusammensetzungen
  </Timeline.Item>,
]

const meta = {
  args: {
    children: DAY,
    now: NOW,
  },
  component: Timeline,
  decorators: [atWidth('tablet')],
  title: 'Components/Timeline',
} satisfies Meta<typeof Timeline>

type Story = StoryObj<typeof meta>

// The earlier part folded, as a day opens.
const Default: Story = {}

// The earlier part open, its done rows on the same columns.
const EarlierOpen: Story = {
  args: {
    defaultEarlierExpanded: true,
  },
}

// Nothing done before now, so no disclosure, and the mark at the top.
const AllAhead: Story = {
  args: {
    children: DAY.slice(4),
  },
}

// The product's own words: a time column's word for a row, the mark's name
// and the disclosure's title and count.
const OwnWords: Story = {
  args: {
    children: [
      ...DAY.slice(0, 5),
      <Timeline.Item
        key="sixth"
        supporting="Step · next"
        time={at(21, 0)}
        timeLabel="Tonight"
      >
        Sixth item
      </Timeline.Item>,
    ],
    earlierCount: (count) => `${String(count)} finished`,
    earlierLabel: 'This morning',
    nowLabel: 'Current time, 2:15 pm',
  },
}

// Rows before now that were missed, skipped or need attention stay above the
// mark beside the late one, since only the done rows fold away. Each says its
// state in words, since done, now and caution differ by colour alone.
const MissedAndSkipped: Story = {
  args: {
    children: [
      <Timeline.Item
        key="first"
        state="done"
        supporting="Step · done"
        time={at(8, 4)}
      >
        First item
      </Timeline.Item>,
      <Timeline.Item
        key="second"
        shape="square"
        state="missed"
        supporting="Review · missed"
        time={at(9, 30)}
      >
        Second item
      </Timeline.Item>,
      <Timeline.Item
        key="third"
        shape="pill"
        state="skipped"
        supporting="Session · skipped"
        time={at(10, 15)}
      >
        Third item
      </Timeline.Item>,
      <Timeline.Item
        key="fourth"
        shape="diamond"
        state="late"
        supporting="Build · late"
        time={at(11, 20)}
      >
        Fourth item
      </Timeline.Item>,
      <Timeline.Item
        key="fifth"
        shape="diamond"
        state="caution"
        supporting="Build · needs attention"
        time={at(13, 0)}
      >
        Fifth item
      </Timeline.Item>,
      <Timeline.Item
        key="sixth"
        state="now"
        supporting="Step · under way"
        time={at(14, 10)}
      >
        Sixth item
      </Timeline.Item>,
      <Timeline.Item
        key="seventh"
        shape="square"
        supporting="Review · next"
        time={at(15, 0)}
      >
        Seventh item
      </Timeline.Item>,
    ],
  },
}

// A 24-hour clock, as the format asks for it.
const TwentyFourHour: Story = {
  args: {
    formatOptions: { hour: '2-digit', hourCycle: 'h23', minute: '2-digit' },
  },
}

const Phone: Story = {
  decorators: [atWidth('phone')],
}

const Tablet: Story = {
  args: {
    defaultEarlierExpanded: true,
  },
  decorators: [atWidth('tablet')],
}

// Right to left: the columns mirror, the times at their column's end, the
// line running from the start edge and the chevron turned the other way.
const RightToLeft: Story = {
  args: {
    defaultEarlierExpanded: true,
  },
  decorators: [
    atWidth('tablet'),
    rightToLeft,
    (Story) => (
      <I18nProvider locale="ar-AE">
        <Story />
      </I18nProvider>
    ),
  ],
}

// German's long words on a phone: the titles and lines wrap inside the row,
// and the times stay in their column.
const LongWords: Story = {
  args: {
    children: LONG_DAY,
    defaultEarlierExpanded: true,
  },
  decorators: [
    atWidth('phone'),
    (Story) => (
      <I18nProvider locale="de-DE">
        <Story />
      </I18nProvider>
    ),
  ],
}

// Twice the text on a phone: the time column would take more than a quarter
// of the width, so the timeline stacks, each time above its title and the
// now mark's pill on its line at the start of the titles.
const LargeText: Story = {
  args: {
    defaultEarlierExpanded: true,
  },
  decorators: [atWidth('phone'), largeText],
}

// Twice the text on a tablet, where the grown time column still takes less
// than a quarter of the width, so the rows stay side by side.
const LargeTextTablet: Story = {
  args: {
    defaultEarlierExpanded: true,
  },
  decorators: [atWidth('tablet'), largeText],
}

// The stacked timeline right to left: the times and the pill at the start of
// the titles, on the right, and the line running leftward from the dot.
const LargeTextRightToLeft: Story = {
  args: {
    defaultEarlierExpanded: true,
  },
  decorators: [
    atWidth('phone'),
    largeText,
    rightToLeft,
    (Story) => (
      <I18nProvider locale="ar-AE">
        <Story />
      </I18nProvider>
    ),
  ],
}

export default meta

export {
  AllAhead,
  Default,
  EarlierOpen,
  LargeText,
  LargeTextRightToLeft,
  LargeTextTablet,
  LongWords,
  MissedAndSkipped,
  OwnWords,
  Phone,
  RightToLeft,
  Tablet,
  TwentyFourHour,
}
