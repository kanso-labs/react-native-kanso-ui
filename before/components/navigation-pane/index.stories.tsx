import type { Meta, StoryObj } from '@storybook/react'
import type { ColorValue, ViewStyle } from 'react-native'

import { useState } from 'react'
import { View } from 'react-native'

import type { NavigationPaneProps } from '.'

import { NavigationPane } from '.'
import { useIconStyle } from '../../glyphs/icon-style'
import { RouterProvider } from '../../router'
import { Avatar } from '../avatar'

// Plain shapes rather than an icon set, so the stories show the pane alone.
// Each is a view in the colour and at the size the row hands it through
// useIconStyle(), its 22dp, as an app's own icon reads them. Each is
// outlined, as an icon at rest is; the filled forms are the current row's
// `currentIcon`.
type Shape = 'circle' | 'diamond' | 'square'

function Icon({
  filled = false,
  shape,
}: {
  readonly filled?: boolean
  readonly shape: Shape
}) {
  const { color, size } = useIconStyle()

  return (
    <View style={boxOf(size)}>
      <View style={shapeOf(shape, filled, color, size)} />
    </View>
  )
}

// Hoisted so each is one stable element per render, which is what
// react-perf's no-jsx-as-prop is after.
const CIRCLE = <Icon shape="circle" />
const CIRCLE_FILLED = <Icon filled shape="circle" />
const SQUARE = <Icon shape="square" />
const SQUARE_FILLED = <Icon filled shape="square" />
const DIAMOND = <Icon shape="diamond" />
const DIAMOND_FILLED = <Icon filled shape="diamond" />
const FIRST_LEAD = <Avatar decorative group name="First project" size="sm" />
const SECOND_LEAD = <Avatar decorative group name="Second project" size="sm" />
// Plain signed figures, as Kanso's page draws a row's: the pane sets them in
// mono and tabular figures, so nothing more is needed to line them up.
const FIRST_FIGURE = '+241.86'
const SECOND_FIGURE = '−18.40'

const DESTINATIONS = (
  <>
    <NavigationPane.Item
      currentIcon={CIRCLE_FILLED}
      href="/first"
      icon={CIRCLE}
    >
      First
    </NavigationPane.Item>
    <NavigationPane.Item
      currentIcon={SQUARE_FILLED}
      href="/second"
      icon={SQUARE}
    >
      Second
    </NavigationPane.Item>
    <NavigationPane.Item
      badge={3}
      badgeLabel="3 new"
      currentIcon={DIAMOND_FILLED}
      href="/third"
      icon={DIAMOND}
    >
      Third
    </NavigationPane.Item>
  </>
)

// The destinations and, under a heading, the places the reader returns to:
// each led by a project's avatar and ending in its signed balance, which the
// row's name carries after its label.
const WITH_SECTION = (
  <>
    {DESTINATIONS}
    <NavigationPane.Section title="Projects">
      <NavigationPane.Item
        href="/first-project"
        icon={FIRST_LEAD}
        trailing={FIRST_FIGURE}
      >
        First project
      </NavigationPane.Item>
      <NavigationPane.Item
        href="/second-project"
        icon={SECOND_LEAD}
        trailing={SECOND_FIGURE}
      >
        Second project
      </NavigationPane.Item>
    </NavigationPane.Section>
  </>
)

// The icon's own box, at the size it is handed.
function boxOf(size: number): ViewStyle {
  return {
    alignItems: 'center',
    height: size,
    justifyContent: 'center',
    width: size,
  }
}

// The router's part, played by every story: the route that is current,
// which pressing a row sets. A device has nothing to open a page's address
// with, so without it a press went to the platform, which warned and
// changed nothing.
function Navigated({ selectedRoute, ...props }: NavigationPaneProps) {
  const [route, setRoute] = useState(selectedRoute)

  return (
    <RouterProvider navigate={setRoute}>
      <NavigationPane {...props} selectedRoute={route} />
    </RouterProvider>
  )
}

function shapeOf(
  shape: Shape,
  filled: boolean,
  color: ColorValue | undefined,
  size: number,
): ViewStyle {
  const side = (size * 2) / 3
  const paint: ViewStyle = filled
    ? { backgroundColor: color }
    : { borderColor: color, borderWidth: 2 }
  const shapes: Readonly<Record<Shape, ViewStyle>> = {
    circle: { borderRadius: side / 2, height: side, width: side },
    diamond: {
      borderRadius: 2,
      height: side * 0.75,
      transform: [{ rotate: '45deg' }],
      width: side * 0.75,
    },
    square: { borderRadius: 2, height: side * 0.875, width: side * 0.875 },
  }

  return { ...shapes[shape], ...paint }
}

const meta = {
  args: {
    'aria-label': 'Main',
    children: DESTINATIONS,
    selectedRoute: '/first',
  },
  component: NavigationPane,
  // Keyed on the route the Controls panel sets, which starts it again from
  // there.
  render: (args) => <Navigated key={String(args.selectedRoute)} {...args} />,
  // A tab of its own for each part beside the pane's in the Overview page's
  // props table, since a pane is written with its destinations.
  subcomponents: {
    'NavigationPane.Item': NavigationPane.Item,
    'NavigationPane.Section': NavigationPane.Section,
  },
  title: 'Navigation/NavigationPane',
} satisfies Meta<typeof NavigationPane>

type Story = StoryObj<typeof meta>

// The destinations, the current one lifted onto the surface with its
// accent selection bar, filled icon and heavier label.
const Default: Story = {}

// A project's avatar draws its initials, which are decorative: the avatar is
// hidden from a screen reader, and the row is named by its label and figure.
// axe's label-content-name-mismatch reads every character drawn on screen,
// hidden or not, so it finds "FP" missing from "First project +241.86". The
// rule is turned off for the two stories that lead rows with avatars, and for
// no other: the row's name still holds every word its label and figure show,
// which src/components/navigation-pane/index.test.tsx pins.
const INITIALS_ARE_DECORATIVE = {
  a11y: {
    config: {
      rules: [{ enabled: false, id: 'label-content-name-mismatch' }],
    },
  },
}

// The destinations with a section of projects under them.
const WithSection: Story = {
  args: {
    children: WITH_SECTION,
  },
  parameters: INITIALS_ARE_DECORATIVE,
}

// A project as the current row: the selection bar, the surface and the
// heavier label, with its avatar and figure as they are.
const CurrentProject: Story = {
  args: {
    children: WITH_SECTION,
    selectedRoute: '/first-project',
  },
  parameters: INITIALS_ARE_DECORATIVE,
}

export { CurrentProject, Default, WithSection }

export default meta
