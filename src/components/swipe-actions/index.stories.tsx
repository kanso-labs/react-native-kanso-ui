import type { Meta, StoryObj } from '@storybook/react'
import type { ColorValue, ViewStyle } from 'react-native'

import { useMemo } from 'react'
import { View } from 'react-native'

import type { SwipeAction } from '.'

import { SwipeActions } from '.'
import { CheckGlyph, ClockGlyph, CloseGlyph } from '../../glyphs'
import { useIconStyle } from '../../glyphs/icon-style'
import { I18nProvider } from '../../i18n/provider'
import { atWidth, largeText, rightToLeft } from '../../theming/samples'
import { Checkbox } from '../checkbox'
import { IconButton } from '../icon-button'
import { ListItem } from '../list-item'
import { Menu } from '../menu'
import { Separator } from '../separator'

function dotOf(color: ColorValue | undefined, size: number): ViewStyle {
  return {
    backgroundColor: color,
    borderRadius: size / 12,
    height: size / 6,
    width: size / 6,
  }
}

// The ⋮ the row's menu button draws: three dots down the middle, in the
// colour and at the size of the button's icon slot.
function MoreIcon() {
  const { color, size } = useIconStyle()
  const dot = dotOf(color, size)

  return (
    <View style={moreOf(size)}>
      <View style={dot} />
      <View style={dot} />
      <View style={dot} />
    </View>
  )
}

function moreOf(size: number): ViewStyle {
  return {
    alignItems: 'center',
    gap: size / 8,
    height: size,
    justifyContent: 'center',
    width: size,
  }
}

const CHECK = <CheckGlyph />
const CLOCK = <ClockGlyph />
const CLOSE = <CloseGlyph />
const MORE = <MoreIcon />

// The words every row and its menu share, in English and in German, whose
// long compounds a phone's action has to wrap.
const WORDS = {
  de: {
    delete: 'Löschen',
    done: 'Als erledigt markieren',
    later: 'Später erinnern',
    more: 'Weitere Aktionen',
  },
  en: {
    delete: 'Delete',
    done: 'Mark as done',
    later: 'Remind me later',
    more: 'More',
  },
} as const

type Words = (typeof WORDS)[keyof typeof WORDS]

function endOf(words: Words): readonly SwipeAction[] {
  return [
    { icon: CLOCK, label: words.later, onAction: () => undefined },
    {
      icon: CLOSE,
      label: words.delete,
      onAction: () => undefined,
      tone: 'critical',
    },
  ]
}

// A row as a product draws one: a checkbox for its main control, its title
// and supporting line, and a ⋮ menu that offers every action the swipe
// reveals, in the same words.
function Row({
  supporting,
  title,
  words,
}: {
  readonly supporting: string
  readonly title: string
  readonly words: Words
}) {
  const checkbox = useMemo(() => <Checkbox aria-label={title} />, [title])
  const menu = useMemo(
    () => (
      <Menu>
        <IconButton aria-label={`${words.more}: ${title}`}>{MORE}</IconButton>
        <Menu.Content>
          <Menu.Item id="done" leading={CHECK}>
            {words.done}
          </Menu.Item>
          <Menu.Item id="later" leading={CLOCK}>
            {words.later}
          </Menu.Item>
          <Menu.Item id="delete" leading={CLOSE}>
            {words.delete}
          </Menu.Item>
        </Menu.Content>
      </Menu>
    ),
    [title, words],
  )
  return (
    <ListItem leading={checkbox} supporting={supporting} trailing={menu}>
      {title}
    </ListItem>
  )
}

function startOf(words: Words): readonly SwipeAction[] {
  return [{ icon: CHECK, label: words.done, onAction: () => undefined }]
}

const ROWS = {
  de: [
    ['Erster Eintrag', 'Unterstützungszeile'],
    ['Zweiter Eintrag', 'Unterstützungszeile'],
    ['Dritter Eintrag', 'Unterstützungszeile'],
  ],
  en: [
    ['First item', 'Supporting line'],
    ['Second item', 'Supporting line'],
    ['Third item', 'Supporting line'],
  ],
} as const

// Three rows, each swiped toward its start to the end's actions and toward
// its end to the start's, with `open` naming the side the first row opens
// on, as a story shows it after a swipe.
function Rows({
  language = 'en',
  open = null,
}: {
  readonly language?: keyof typeof WORDS
  readonly open?: 'end' | 'start' | null
}) {
  const words = WORDS[language]
  return (
    <View>
      {ROWS[language].map(([title, supporting], index) => (
        <View key={title}>
          {index > 0 ? <Separator /> : null}
          <SwipeActions
            defaultRevealed={index === 0 ? open : null}
            endActions={endOf(words)}
            startActions={startOf(words)}
          >
            <Row supporting={supporting} title={title} words={words} />
          </SwipeActions>
        </View>
      ))}
    </View>
  )
}

const meta = {
  args: {
    open: null,
  },
  component: Rows,
  decorators: [atWidth('phone')],
  title: 'Components/SwipeActions',
} satisfies Meta<typeof Rows>

type Story = StoryObj<typeof meta>

// Every row closed, as a list opens.
const Default: Story = {}

// The first row swiped toward its start, its two actions at the end: one to
// come back to it later, and one that deletes it, in `critical`.
const Open: Story = {
  args: { open: 'end' },
}

// The first row swiped toward its end, its one action at the start.
const OpenAtStart: Story = {
  args: { open: 'start' },
}

const Tablet: Story = {
  args: { open: 'end' },
  decorators: [atWidth('tablet')],
}

// German's long words on a phone: each action grows to fit its word, up to
// its share of the row, and wraps between its words beyond that.
const LongWords: Story = {
  args: { language: 'de', open: 'end' },
  decorators: [
    (Story) => (
      <I18nProvider locale="de-DE">
        <Story />
      </I18nProvider>
    ),
  ],
}

// Right to left: the end's actions come from the left, and the row slides
// to the right to show them.
const RightToLeft: Story = {
  args: { open: 'end' },
  decorators: [
    rightToLeft,
    (Story) => (
      <I18nProvider locale="ar-AE">
        <Story />
      </I18nProvider>
    ),
  ],
}

// Twice the text on a phone: the words wrap between their words, never
// inside one, and the row stands as tall as its actions need.
const LargeText: Story = {
  args: { open: 'end' },
  decorators: [largeText],
}

// Twice the text on a tablet.
const LargeTextTablet: Story = {
  args: { open: 'end' },
  decorators: [atWidth('tablet'), largeText],
}

export default meta
export {
  Default,
  LargeText,
  LargeTextTablet,
  LongWords,
  Open,
  OpenAtStart,
  RightToLeft,
  Tablet,
}
