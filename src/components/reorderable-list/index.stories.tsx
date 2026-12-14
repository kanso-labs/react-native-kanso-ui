import type { Meta, StoryObj } from '@storybook/react'
import type { ComponentRef, ReactNode } from 'react'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Platform, View } from 'react-native'

import type { ReorderableListItem, ReorderableListProps } from '.'

import { ReorderableList } from '.'
import {
  CalendarGlyph,
  ClockGlyph,
  KeyboardGlyph,
  PersonGlyph,
  SearchGlyph,
} from '../../glyphs'
import { I18nProvider } from '../../i18n/provider'
import { ThemeScope } from '../../theme-scope'
import { atWidth, largeText, rightToLeft } from '../../theming/samples'
import { demoProductThemes } from '../../theming/themes'

// Five rows with a glyph each, the order a reader puts them in.
const ROWS: readonly ReorderableListItem[] = [
  { id: 'first', label: 'First item', leading: <CalendarGlyph /> },
  { id: 'second', label: 'Second item', leading: <ClockGlyph /> },
  { id: 'third', label: 'Third item', leading: <SearchGlyph /> },
  { id: 'fourth', label: 'Fourth item', leading: <PersonGlyph /> },
  { id: 'fifth', label: 'Fifth item', leading: <KeyboardGlyph /> },
]

// German's long compound words, as a row's name and the words around it.
const LONG_ROWS: readonly ReorderableListItem[] = [
  { id: 'first', label: 'Benachrichtigungseinstellungen' },
  { id: 'second', label: 'Kalenderfreigabeberechtigungen' },
  { id: 'third', label: 'Datenschutzvoreinstellungen' },
]

// Arabic names, for the right-to-left story.
const ARABIC_ROWS: readonly ReorderableListItem[] = [
  { id: 'first', label: 'العنصر الأول' },
  { id: 'second', label: 'العنصر الثاني' },
  { id: 'third', label: 'العنصر الثالث' },
]

// How long the Lifted story waits for the rows to be laid out before a
// finger picks the second one up.
const LIFT_DELAY = 300

// Where a story's move goes: the list's own order, kept by `Ordered`.
function ignoreMove() {
  // The story keeps the order itself.
}

/**
 * Picks the second row up by its handle and drags it a place down, as a
 * mouse does, so the story shows a lifted row with nothing pressed. In the
 * web build only: React Native Web hands a view's ref its DOM element and
 * reads the mouse through its responder system. On a device the rows draw
 * at rest, and a finger lifts one.
 */
function Lifting({ children }: { readonly children: ReactNode }) {
  const frame = useRef<ComponentRef<typeof View>>(null)
  useEffect(() => {
    if (Platform.OS !== 'web') {
      return undefined
    }
    const timer = setTimeout(() => {
      liftSecondRow(frame.current)
    }, LIFT_DELAY)
    return () => {
      clearTimeout(timer)
    }
  }, [])
  return <View ref={frame}>{children}</View>
}

// A press on the second row's handle, then a move 40px down: past the
// middle of the row below it, so it lands third.
function liftSecondRow(root: unknown) {
  if (!(root instanceof HTMLElement)) {
    return
  }
  const handle = root
    .querySelectorAll('[data-testid="reorderable-list-handle"]')
    .item(1)
  if (!(handle instanceof HTMLElement)) {
    return
  }
  const box = handle.getBoundingClientRect()
  const x = box.left + box.width / 2
  const y = box.top + box.height / 2
  for (const [type, dy] of [
    ['mousedown', 0],
    ['mousemove', 8],
    ['mousemove', 40],
  ] as const) {
    handle.dispatchEvent(
      new MouseEvent(type, {
        bubbles: true,
        button: 0,
        buttons: 1,
        clientX: x,
        clientY: y + dy,
      }),
    )
  }
}

/**
 * The list as a product holds it: its own order, which each move changes.
 * The story's `items` are where it starts.
 */
function Ordered({ onMove: report, ...props }: ReorderableListProps) {
  const [items, setItems] = useState(props.items)
  const onMove = useCallback<ReorderableListProps['onMove']>(
    (move) => {
      setItems((current) => {
        const byId = new Map(current.map((item) => [item.id, item]))
        return move.keys.flatMap((key) => byId.get(key) ?? [])
      })
      report(move)
    },
    [report],
  )
  return <ReorderableList {...props} items={items} onMove={onMove} />
}

const meta = {
  args: {
    'aria-label': 'Order',
    items: ROWS,
    onMove: ignoreMove,
  },
  component: ReorderableList,
  decorators: [atWidth('tablet')],
  render: (args) => <Ordered {...args} />,
  title: 'Content/ReorderableList',
} satisfies Meta<typeof ReorderableList>

type Story = StoryObj<typeof meta>

// Five rows, each with its handle, its glyph, its name and its place, and
// the up and down arrows. The first row's up and the last row's down are
// disabled. Drag a handle, or press an arrow.
const Default: Story = {}

// The second row lifted and moved a place down: on the surface, with its
// outline and shadow, reaching past the list either side, its place reading
// "3 of 5 · moving", and the status line under the list saying where it is.
// The web build lifts it on its own; on a device, drag a handle.
const Lifted: Story = {
  render: (args) => (
    <Lifting>
      <Ordered {...args} />
    </Lifting>
  ),
}

// The same rows at a phone's width.
const OnAPhone: Story = {
  decorators: [atWidth('phone')],
}

// Under the sample product colour, which the lifted row's outline is drawn
// in, lifted as in Lifted. Inside a `ThemeScope`, so it follows the light
// and dark schemes as a product's screens do.
const ProductColour: Story = {
  render: (args) => (
    <ThemeScope productTheme={demoProductThemes.violet.productTheme}>
      <Lifting>
        <Ordered {...args} />
      </Lifting>
    </ThemeScope>
  ),
}

// Twice the text at a phone's width: each row grows to hold its name and
// place, which wrap rather than pushing the arrows out of the row.
const LargerText: Story = {
  decorators: [atWidth('phone'), largeText],
}

// German's long names at a phone's width: a name wider than the row wraps,
// and the buttons keep their size.
const LongWords: Story = {
  args: { 'aria-label': 'Reihenfolge', items: LONG_ROWS },
  decorators: [atWidth('phone')],
  render: (args) => (
    <I18nProvider locale="de-DE">
      <Ordered {...args} />
    </I18nProvider>
  ),
}

// Right to left, in Arabic: the handle at the right, the arrows at the left,
// and the places in Arabic-Indic digits. The arrows point up and down as
// they do in any direction.
const RightToLeft: Story = {
  args: { 'aria-label': 'الترتيب', items: ARABIC_ROWS },
  decorators: [atWidth('phone'), rightToLeft],
  render: (args) => (
    <I18nProvider locale="ar-EG">
      <Ordered {...args} />
    </I18nProvider>
  ),
}

export {
  Default,
  LargerText,
  Lifted,
  LongWords,
  OnAPhone,
  ProductColour,
  RightToLeft,
}

export default meta
