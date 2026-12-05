import type { Decorator, Meta, StoryObj } from '@storybook/react'
import type { ReactNode } from 'react'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { List } from '.'
import { useTheme } from '../../theme/scope'
import { themedStyles } from '../../theme/styles'
import { Avatar } from '../avatar'
import { Button } from '../button'
import { Card } from '../card'

const styles = StyleSheet.create({
  // The button keeps its own width rather than the column's.
  actions: {
    alignItems: 'flex-start',
  },
  // A list that scrolls by itself needs a height it can be taller than,
  // which is what makes it draw only the rows in view.
  scroller: {
    height: 480,
  },
  // A list fills the column it sits in, so it needs one to have a width,
  // and no wider than the page, so a phone shows it whole.
  width: {
    maxWidth: '100%',
    width: 380,
  },
})

const stylesOf = themedStyles(({ colors, spacing }) =>
  StyleSheet.create({
    // The button over the list that `LoadingAppears` loads more rows with.
    column: {
      gap: spacing.kansoMd,
    },
    // The view `InAView` draws its second row inside, with a dashed border so
    // it shows. An app's own draws nothing: it is the view a screen
    // transition library measures.
    wrapper: {
      borderColor: colors.outline,
      borderStyle: 'dashed',
      borderWidth: 1,
    },
  }),
)

// Hoisted so neither the keys nor the slots are new values on every render,
// which is what react-perf's array and JSX rules are after. Each avatar sits
// beside the name it stands for, so it is decorative: a screen reader reads
// the name once.
const ADA = <Avatar decorative name="Ada Lovelace" />
const FIRST_AND_THIRD = ['first', 'third']
const GRACE = <Avatar decorative name="Grace Hopper" tone="ink" />
const SECOND = ['second']

// A list reads its parts straight off its children, so the rows are an
// array of elements rather than a fragment, which it would not look inside.
const ROWS = [
  <List.Item id="first" key="first">
    First item
  </List.Item>,
  <List.Item id="second" key="second">
    Second item
  </List.Item>,
  <List.Item id="third" key="third">
    Third item
  </List.Item>,
]

// Enough rows that drawing every one would show, numbered in sequence,
// which carries no unit.
const MANY = Array.from({ length: 1000 }, (_unused, index) => ({
  id: `row${String(index)}`,
  name: `Item ${String(index + 1).padStart(4, '0')}`,
}))

// An outlined card with no padding, whose corner clips the rows, so each
// sample has an edge and a width. A decorator rather than a `render`, which
// leaves most stories below nothing but `args`, and so every prop live in
// the Controls panel.
const Framed: Decorator = (Story, { parameters }) =>
  parameters.framed === false ? (
    <Story />
  ) : (
    <View style={styles.width}>
      <Card padding="none" variant="outlined">
        <Story />
      </Card>
    </View>
  )

// A row's `render`: the row it is handed, inside a view of the story's own.
function inAView(row: ReactNode) {
  return <Wrapper>{row}</Wrapper>
}

function Wrapper({ children }: { readonly children: ReactNode }) {
  return <View style={stylesOf(useTheme()).wrapper}>{children}</View>
}

const meta = {
  args: {
    'aria-label': 'Label',
    children: ROWS,
    selectionMode: 'multiple',
  },
  component: List,
  decorators: [Framed],
  // The device Storybook draws a story in a scroll view of its own, which a
  // list scrolling by itself must not sit inside, so these opt out of it.
  parameters: { scrolls: true },
  title: 'Components/List',
} satisfies Meta<typeof List<object>>

type Story = StoryObj<typeof meta>

// A list that selects several rows, with a checkbox on every one.
const Default: Story = {}

// Each selected row on `accent-soft` with its title semibold and its box
// checked, so the selection reads without the colour as well as with it.
const Selected: Story = {
  args: { defaultSelectedKeys: FIRST_AND_THIRD },
}

// One row at a time: selecting another moves the selection to it.
const SingleSelection: Story = {
  args: {
    defaultSelectedKeys: SECOND,
    selectionMode: 'single',
  },
}

// The row is ListItem's, so it takes the same leading, supporting and
// trailing content, each a node on the item, which the Controls panel cannot
// reach through `children`. A trail written as text is set in Kanso's mono
// figure. A list that neither selects nor acts presents its rows.
const WithSlots: Story = {
  args: {
    children: [
      <List.Item
        id="first"
        key="first"
        leading={ADA}
        supporting="Supporting line"
        trailing="+12.50"
      >
        Ada Lovelace
      </List.Item>,
      <List.Item
        id="second"
        key="second"
        leading={GRACE}
        supporting="Supporting line"
        trailing="−4.80"
      >
        Grace Hopper
      </List.Item>,
    ],
    selectionMode: 'none',
  },
}

// Rows with an overline, a meta line or both, each as tall as Kanso's row
// and centred, the checkbox with them.
const ThreeLine: Story = {
  args: {
    children: [
      <List.Item
        id="first"
        key="first"
        overline="Overline"
        supporting="Supporting line"
      >
        First item
      </List.Item>,
      <List.Item id="second" key="second" overline="Overline">
        Second item
      </List.Item>,
      <List.Item id="third" key="third" supporting="Supporting line">
        Third item
      </List.Item>,
    ],
  },
}

// Kanso's 44dp compact rows, for one-line rows.
const Compact: Story = {
  args: { density: 'compact' },
}

const Disabled: Story = {
  args: { disabledKeys: SECOND },
}

// A heading per group, which stays at the top of the list while the group's
// rows scroll under it.
const Sections: Story = {
  args: {
    children: [
      <List.Section header="First group" id="first-group" key="first-group">
        <List.Item id="first">First item</List.Item>
        <List.Item id="second">Second item</List.Item>
      </List.Section>,
      <List.Section header="Second group" id="second-group" key="second-group">
        <List.Item id="third">Third item</List.Item>
      </List.Section>,
    ],
  },
}

// The ring in a row of its own after the rows, while the next ones are on
// their way.
const Loading: Story = {
  args: {
    children: [
      <List.Item id="first" key="first">
        First item
      </List.Item>,
      <List.Item id="second" key="second">
        Second item
      </List.Item>,
      <List.LoadMore isLoading key="loader" />,
    ],
  },
}

// How long the story's stand-in for a server takes to send the next rows.
const LOAD_MS = 3000

// The rows the story starts with, and the rows each load adds after them.
const FIRST_ROWS = 2
const ROWS_PER_LOAD = 2

// A list whose loading row is empty until "Load more" is pressed, then holds
// the ring until the next rows arrive.
function LoadOnPressStory() {
  const [count, setCount] = useState(FIRST_ROWS)
  const [isLoading, setLoading] = useState(false)
  const load = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const loadMore = useCallback(() => {
    setLoading(true)
    clearTimeout(load.current)
    load.current = setTimeout(() => {
      setCount((rows) => rows + ROWS_PER_LOAD)
      setLoading(false)
    }, LOAD_MS)
  }, [])

  useEffect(
    () => () => {
      clearTimeout(load.current)
    },
    [],
  )

  // A list reads its parts straight off its children, so the rows and the
  // loading row after them are one array.
  const children = useMemo(
    () => [
      ...Array.from({ length: count }, (_unused, index) => (
        <List.Item id={`row${String(index)}`} key={`row${String(index)}`}>
          {`Item ${String(index + 1)}`}
        </List.Item>
      )),
      <List.LoadMore isLoading={isLoading} key="loader" />,
    ],
    [count, isLoading],
  )

  return (
    <View style={stylesOf(useTheme()).column}>
      <View style={styles.actions}>
        <Button onPress={loadMore} variant="outlined">
          Load more
        </Button>
      </View>
      <View style={styles.width}>
        <Card padding="none" variant="outlined">
          <List aria-label="Label" selectionMode="none">
            {children}
          </List>
        </Card>
      </View>
    </View>
  )
}

// The loading row appearing: "Load more" turns the ring on, and about 3
// seconds later two more rows arrive and it goes. Press it and listen. The
// screen reader should say "Loading more", in the device's language, as the
// ring appears, while its cursor stays on the button.
const LoadingAppears: Story = {
  parameters: { framed: false },
  render: () => <LoadOnPressStory />,
}

// The second row drawn inside a view of the story's own, through the row's
// `render`, which is where an app puts the view a screen transition library
// measures to open a page out of the row that was pressed. The row inside
// ripples and selects as the one above it does.
const InAView: Story = {
  args: {
    children: [
      <List.Item id="first" key="first">
        First item
      </List.Item>,
      <List.Item id="second" key="second" render={inAView}>
        Second item
      </List.Item>,
    ],
  },
}

// A thousand rows in a list a few hundred dp tall, of which only those in
// view and a few screens either side are drawn.
const Long: Story = {
  render: (args) => (
    <View style={styles.scroller}>
      <List {...args} items={MANY}>
        {(row) => (
          <List.Item id={row.id} supporting="Supporting line">
            {row.name}
          </List.Item>
        )}
      </List>
    </View>
  ),
}

export {
  Compact,
  Default,
  Disabled,
  InAView,
  Loading,
  LoadingAppears,
  Long,
  Sections,
  Selected,
  SingleSelection,
  ThreeLine,
  WithSlots,
}

export default meta
