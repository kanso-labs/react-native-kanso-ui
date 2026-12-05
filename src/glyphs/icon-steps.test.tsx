import type { ReactElement } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'
import type { TestInstance } from 'test-renderer'

import { CalendarDate } from '@internationalized/date'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import {
  arrowDropDownPath,
  arrowUpwardPath,
  checkPath,
  chevronDownPath,
  chevronEndPath,
  closePath,
  errorPath,
  plusPath,
  searchPath,
} from '@kanso-labs/kanso-ui-core/glyphs'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { StyleSheet, Text } from 'react-native'

import type { ButtonProps, FabSize, IconButtonProps } from '..'
import type { KuiTheme } from '../tokens/defaults'

import { CheckGlyph } from '.'
import {
  AppBar,
  Breadcrumbs,
  BreadcrumbsItem,
  Button,
  Calendar,
  Chip,
  ChipGroup,
  ComboBox,
  EmptyState,
  Fab,
  FabMenu,
  FabMenuItem,
  IconButton,
  ListBox,
  ListItem,
  Menu,
  NavigationBar,
  NumberField,
  SearchField,
  SegmentedButton,
  Snackbar,
  Switch,
  Table,
  Tabs,
  TextField,
  ThemeScope,
  Toolbar,
  Tree,
} from '..'
import { useIconStyle } from './icon-style'

// Every slot that draws or sizes an icon, read under a scope restating the
// five steps of kanso-ui-core's icon scale, and the Kanso icon steps the
// families on Kanso read, at sizes none of the defaults use.
// Each slot has to land on the restated value of the step its spec page names,
// which pins both which step it reads and that a theme restating that step
// reaches it. A size the page gives that no step holds stays where it is.

const RESTATED: KuiTheme = {
  '--kui-sizing-icon-lg': '17px',
  '--kui-sizing-icon-md': '15px',
  '--kui-sizing-icon-sm': '13px',
  '--kui-sizing-icon-xl': '19px',
  '--kui-sizing-icon-xs': '11px',
  '--kui-sizing-kanso-icon-lg': '23px',
  '--kui-sizing-kanso-icon-md': '21px',
  '--kui-sizing-kanso-icon-sm': '12px',
}

const STEP = { lg: 17, md: 15, sm: 13, xl: 19, xs: 11 }

// Kanso's icon steps, which the families on Kanso read.
const KANSO_STEP = { lg: 23, md: 21, sm: 12 }

// An icon of the app's own, which writes the size its slot hands it.
function IconProbe({ testID = 'icon' }: { readonly testID?: string }) {
  const { size } = useIconStyle()

  return <Text testID={testID}>{String(size)}</Text>
}

// Hoisted so each is one stable element or value per render, which is what
// react-perf's rules are after.
const ICON = <IconProbe />
const ACTION_ICON = <IconProbe testID="action" />
const FIRST = ['first']
const SORTED = { column: 'colName', direction: 'ascending' } as const
const OPTIONS = [
  <ListBox.Item id="first" key="first">
    First item
  </ListBox.Item>,
]

async function advance(milliseconds = 0) {
  await act(() => {
    jest.advanceTimersByTime(milliseconds)
  })
}

// The sides of every glyph drawing `d`, as its svg is sized.
function glyphSides(d: string): unknown[] {
  return (screen.root?.queryAll((node) => node.type === 'RNSVGSvgView') ?? [])
    .filter((svg) => pathsIn(svg).includes(d))
    .map((svg): unknown => svg.props.width)
}

function pathsIn(node: TestInstance): unknown[] {
  const d: unknown = node.props.d
  return [
    ...(node.type === 'RNSVGPath' ? [d] : []),
    ...node.children.flatMap((part) =>
      typeof part === 'string' ? [] : pathsIn(part),
    ),
  ]
}

// The sizes every icon probe was handed, by test ID.
function probed(testID = 'icon'): string[] {
  return screen
    .getAllByTestId(testID, { includeHiddenElements: true })
    .map((probe) => String(probe.props.children))
}

// The parent of the first icon probe, the view the slot holds it in.
function probeSlot(): TestInstance {
  const slot = screen
    .getAllByTestId('icon', { includeHiddenElements: true })
    .at(0)?.parent
  if (slot === null || slot === undefined) {
    throw new TypeError('expected a slot around the probe')
  }
  return slot
}

// How far a 48dp target reaches past a box of `side`, either side.
function reach(side: number) {
  return (48 - side) / 2
}

async function renderRestated(element: ReactElement) {
  return render(<ThemeScope theme={RESTATED}>{element}</ThemeScope>)
}

function styleOf(node: { props: { style?: StyleProp<ViewStyle> } }) {
  return StyleSheet.flatten([node.props.style]) ?? {}
}

// Every view drawn with a style `match` accepts.
function viewsStyled(match: (style: ViewStyle) => boolean): TestInstance[] {
  return (
    screen.root?.queryAll(
      (node) => typeof node.type === 'string' && match(styleOf(node)),
    ) ?? []
  )
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.restoreAllMocks()
})

describe('outside a slot', () => {
  it('draws a glyph and hands an icon the large step', async () => {
    await renderRestated(
      <>
        <CheckGlyph />
        {ICON}
      </>,
    )

    expect(glyphSides(checkPath)).toEqual([STEP.lg])
    expect(probed()).toEqual([String(STEP.lg)])
  })
})

describe('buttons', () => {
  // The deprecated sizes draw `lg`, Kanso's largest.
  it.each<[NonNullable<ButtonProps['size']>, number]>([
    ['xs', KANSO_STEP.md],
    ['md', KANSO_STEP.md],
    ['lg', KANSO_STEP.lg],
    ['xl', KANSO_STEP.lg],
    ['xxl', KANSO_STEP.lg],
  ])('sizes a %s button’s icon at %i', async (size, expected) => {
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    await renderRestated(
      <Button icon={ICON} size={size}>
        Label
      </Button>,
    )

    expect(probed()).toEqual([String(expected)])
  })

  it.each<[NonNullable<IconButtonProps['size']>, number]>([
    ['xs', KANSO_STEP.md],
    ['md', KANSO_STEP.lg],
    ['lg', KANSO_STEP.lg],
    ['xl', KANSO_STEP.lg],
    ['xxl', KANSO_STEP.lg],
  ])('sizes a %s icon button’s icon at %i', async (size, expected) => {
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    await renderRestated(
      <IconButton aria-label="Label" size={size}>
        {ICON}
      </IconButton>,
    )

    expect(probed()).toEqual([String(expected)])
  })
})

describe('the FAB', () => {
  // Kanso's FAB has one size, which the deprecated ones draw too.
  it.each<[FabSize, number]>([
    ['md', KANSO_STEP.lg],
    ['lg', KANSO_STEP.lg],
    ['xl', KANSO_STEP.lg],
  ])('sizes a %s FAB’s icon at %i', async (size, expected) => {
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    await renderRestated(
      <Fab aria-label="Label" size={size}>
        {ICON}
      </Fab>,
    )

    expect(probed()).toEqual([String(expected)])
  })

  it('draws the menu’s close mark at Kanso’s medium step and its actions at the large', async () => {
    await renderRestated(
      <FabMenu aria-label="Label" icon={ICON} testID="fab">
        <FabMenuItem icon={ACTION_ICON} id="first">
          First item
        </FabMenuItem>
      </FabMenu>,
    )

    expect(probed()).toEqual([String(KANSO_STEP.lg)])

    await fireEvent.press(screen.getByTestId('fab'))
    await advance()

    expect(glyphSides(closePath)).toEqual([KANSO_STEP.md])
    expect(probed('action')).toEqual([String(KANSO_STEP.lg)])
  })
})

describe('chips and segments', () => {
  it('sizes a chip’s icon at the small step', async () => {
    await renderRestated(<Chip icon={ICON}>Label</Chip>)

    expect(probed()).toEqual([String(STEP.sm)])
  })

  it('draws a chip group’s close glyph at the small step', async () => {
    await renderRestated(
      <ChipGroup label="Label" onRemove={jest.fn()} selectionMode="multiple">
        <ChipGroup.Chip id="first">First item</ChipGroup.Chip>
      </ChipGroup>,
    )

    expect(glyphSides(closePath)).toEqual([STEP.sm])
  })

  it('sizes a segment’s icon at the small step', async () => {
    await renderRestated(
      <SegmentedButton aria-label="Label">
        <SegmentedButton.Segment icon={ICON} id="first">
          First item
        </SegmentedButton.Segment>
      </SegmentedButton>,
    )

    expect(probed()).toEqual([String(STEP.sm)])
  })
})

describe('controls', () => {
  it('draws a switch’s handle icon at the extra-small step', async () => {
    await renderRestated(
      <Switch defaultSelected icon>
        Label
      </Switch>,
    )

    expect(glyphSides(checkPath)).toEqual([STEP.xs])
  })
})

// Kanso's field draws every icon at its 20dp step, and the message's error
// icon at its 16dp one.
describe('fields', () => {
  it('sizes a text field’s leading and trailing icons at Kanso’s medium step', async () => {
    await renderRestated(
      <TextField label="Label" leadingIcon={ICON} trailingIcon={ICON} />,
    )

    expect(probed()).toEqual([String(KANSO_STEP.md), String(KANSO_STEP.md)])
  })

  it('draws a field’s error icon at Kanso’s small step', async () => {
    await renderRestated(<TextField error="Supporting line" label="Label" />)

    expect(glyphSides(errorPath)).toEqual([KANSO_STEP.sm])
  })

  it('draws a search field’s icon at Kanso’s medium step', async () => {
    await renderRestated(<SearchField label="Label" />)

    expect(glyphSides(searchPath)).toEqual([KANSO_STEP.md])
  })

  it('draws a number field’s stepper glyphs at Kanso’s medium step', async () => {
    await renderRestated(<NumberField label="Label" locale="en-US" />)

    expect(glyphSides(plusPath)).toEqual([KANSO_STEP.md])
  })

  it('draws a combo box’s chevron at Kanso’s medium step', async () => {
    await renderRestated(<ComboBox label="Label" options={OPTIONS} />)

    expect(glyphSides(chevronDownPath)).toEqual([KANSO_STEP.md])
  })
})

describe('rows', () => {
  it('sizes a list item’s icons at the large step', async () => {
    await renderRestated(
      <ListItem leading={ICON} trailing={ICON}>
        Headline
      </ListItem>,
    )

    expect(probed()).toEqual([String(STEP.lg), String(STEP.lg)])
  })

  it('draws a tree row’s chevron at the large step', async () => {
    await renderRestated(
      <Tree aria-label="Label">
        <Tree.Item headline="First item" id="first">
          <Tree.Item headline="Second item" id="second" />
        </Tree.Item>
      </Tree>,
    )

    expect(glyphSides(chevronEndPath)).toEqual([STEP.lg])
  })

  it('draws a menu item’s check at the large step and its submenu chevron at the medium', async () => {
    await renderRestated(
      <Menu defaultOpen>
        <Button>Open</Button>
        <Menu.Content defaultSelectedKeys={FIRST} selectionMode="single">
          <Menu.Item id="first">First item</Menu.Item>
          <Menu.Submenu>
            <Menu.Item id="second">Second item</Menu.Item>
            <Menu.Content>
              <Menu.Item id="third">Third item</Menu.Item>
            </Menu.Content>
          </Menu.Submenu>
        </Menu.Content>
      </Menu>,
    )
    await advance()

    expect(glyphSides(checkPath)).toEqual([STEP.lg])
    expect(glyphSides(chevronEndPath)).toEqual([STEP.md])
  })

  it('sizes a table cell’s icon at the large step and its sort arrow at Kanso’s small', async () => {
    await renderRestated(
      <Table aria-label="Label" sortDescriptor={SORTED}>
        <Table.Header>
          <Table.Column allowsSorting id="colName">
            Label
          </Table.Column>
        </Table.Header>
        <Table.Body>
          <Table.Row id="first">
            <Table.Cell>{ICON}</Table.Cell>
          </Table.Row>
        </Table.Body>
      </Table>,
    )

    expect(probed()).toEqual([String(STEP.lg)])
    expect(glyphSides(arrowUpwardPath)).toEqual([KANSO_STEP.sm])
  })
})

describe('navigation', () => {
  it('sizes a navigation bar’s icons at the large step', async () => {
    await renderRestated(
      <NavigationBar selectedRoute="/first">
        <NavigationBar.Item href="/first" icon={ICON}>
          First item
        </NavigationBar.Item>
      </NavigationBar>,
    )

    // The bar draws each destination twice, once to measure it.
    expect(new Set(probed())).toEqual(new Set([String(STEP.lg)]))
  })

  it('sizes a tab’s icon at Kanso’s medium step', async () => {
    await renderRestated(
      <Tabs>
        <Tabs.List aria-label="Label">
          <Tabs.Tab icon={ICON} id="first">
            First item
          </Tabs.Tab>
        </Tabs.List>
      </Tabs>,
    )

    expect(probed()).toEqual([String(KANSO_STEP.md)])
  })

  it('draws a breadcrumb’s chevron at the small step', async () => {
    await renderRestated(
      <Breadcrumbs aria-label="Label">
        <BreadcrumbsItem href="/first" id="first">
          First item
        </BreadcrumbsItem>
        <BreadcrumbsItem id="second">Second item</BreadcrumbsItem>
      </Breadcrumbs>,
    )

    expect(glyphSides(chevronEndPath)).toEqual([STEP.sm])
  })

  it('sizes the app bar’s icons at Kanso’s large step, and the toolbar’s at the large step', async () => {
    await renderRestated(
      <>
        <AppBar headline="Headline" leading={ICON} />
        <Toolbar aria-label="Label">{ICON}</Toolbar>
      </>,
    )

    expect(probed()).toEqual([String(KANSO_STEP.lg), String(STEP.lg)])
  })
})

describe('feedback', () => {
  it('draws a snackbar’s failure glyph and its close at the medium step', async () => {
    const queue = new Snackbar.Queue()
    await renderRestated(<Snackbar queue={queue} />)

    await act(() => {
      queue.add('Label', { showCloseButton: true, tone: 'failure' })
    })

    expect(glyphSides(errorPath)).toEqual([STEP.md])
    expect(glyphSides(closePath)).toEqual([STEP.md])
  })

  it('sizes an inline empty state’s icon at the medium step', async () => {
    await renderRestated(
      <EmptyState description="Supporting line" icon={ICON} size="inline" />,
    )

    expect(probed()).toEqual([String(STEP.md)])
  })

  // The column layouts draw the four status marks in place of an icon.
  it('draws no icon on a first empty state at default size', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    await renderRestated(
      <EmptyState description="Supporting line" icon={ICON} kind="first" />,
    )

    expect(
      screen.queryAllByTestId('icon', { includeHiddenElements: true }),
    ).toEqual([])
  })

  it('draws a done empty state’s check at the large step', async () => {
    await renderRestated(
      <EmptyState description="Supporting line" kind="done" />,
    )

    expect(glyphSides(checkPath)).toEqual([STEP.lg])
  })
})

describe('the calendar', () => {
  it('draws the month and year menus’ arrows at the small step', async () => {
    await renderRestated(
      <Calendar
        aria-label="Label"
        defaultValue={new CalendarDate(2026, 9, 15)}
        locale="en-US"
        showMonthYearMenus
      />,
    )

    const sides = glyphSides(arrowDropDownPath)

    expect(sides.length).toBeGreaterThan(0)
    expect(new Set(sides)).toEqual(new Set([STEP.sm]))
  })
})

// What is laid out around an icon follows its step too: the box a slot holds
// it in, and the paddings and targets measured from it.
describe('the geometry around an icon', () => {
  // The library's own spacing, which RESTATED leaves alone.
  const LG = 16
  // Kanso's 4dp, the gap a sorted column's name keeps from its arrow.
  const KANSO_XS = 4

  it('holds a chip’s icon in a box of the small step', async () => {
    await renderRestated(<Chip icon={ICON}>Label</Chip>)

    expect(styleOf(probeSlot())).toMatchObject({
      height: STEP.sm,
      width: STEP.sm,
    })
  })

  it('holds a segment’s icon in a box of the small step', async () => {
    await renderRestated(
      <SegmentedButton aria-label="Label">
        <SegmentedButton.Segment icon={ICON} id="first">
          First item
        </SegmentedButton.Segment>
      </SegmentedButton>,
    )

    expect(styleOf(probeSlot())).toMatchObject({
      height: STEP.sm,
      width: STEP.sm,
    })
  })

  it('holds a tab’s icon in a box of Kanso’s medium step', async () => {
    await renderRestated(
      <Tabs>
        <Tabs.List aria-label="Label">
          <Tabs.Tab icon={ICON} id="first">
            First item
          </Tabs.Tab>
        </Tabs.List>
      </Tabs>,
    )

    expect(styleOf(probeSlot())).toMatchObject({
      height: KANSO_STEP.md,
      width: KANSO_STEP.md,
    })
  })

  it('gives a tree’s chevron, and the space a leaf keeps for one, the large step', async () => {
    await renderRestated(
      <Tree aria-label="Label" defaultExpandedKeys={FIRST}>
        <Tree.Item headline="First item" id="first">
          <Tree.Item headline="Second item" id="second" />
        </Tree.Item>
      </Tree>,
    )

    const chevron = viewsStyled(
      (style) => style.width === STEP.lg && style.height === STEP.lg,
    ).filter(
      (view) =>
        view.props.hitSlop !== undefined &&
        pathsIn(view).includes(chevronEndPath),
    )
    const space = viewsStyled(
      (style) => style.width === STEP.lg && style.height === STEP.lg,
    ).filter((view) => view.children.length === 0)

    expect(chevron).toHaveLength(1)
    expect(chevron[0]?.props.hitSlop).toEqual({
      bottom: reach(STEP.lg),
      left: reach(STEP.lg),
      right: reach(STEP.lg),
      top: reach(STEP.lg),
    })
    expect(space).toHaveLength(1)
  })

  it('sizes a combo box’s toggle, and its reach to the target, by Kanso’s medium step', async () => {
    await renderRestated(<ComboBox label="Label" options={OPTIONS} />)

    const toggle = viewsStyled(
      (style) =>
        style.width === KANSO_STEP.md && style.height === KANSO_STEP.md,
    ).filter((view) => pathsIn(view).includes(chevronDownPath))

    expect(toggle.map((view): unknown => view.props.hitSlop)).toEqual([
      {
        bottom: reach(KANSO_STEP.md),
        left: reach(KANSO_STEP.md),
        right: reach(KANSO_STEP.md),
        top: reach(KANSO_STEP.md),
      },
    ])
  })

  // Kanso's remove button is a 24dp circle whatever the steps say, and the
  // close glyph inside it takes the small step.
  it("draws a removable chip's close glyph at the small step", async () => {
    await renderRestated(
      <ChipGroup label="Label" onRemove={jest.fn()} selectionMode="multiple">
        <ChipGroup.Chip id="first">First item</ChipGroup.Chip>
      </ChipGroup>,
    )

    expect(glyphSides(closePath)).toEqual([STEP.sm])
  })

  // Kanso's 16dp inset is the same figure as the large spacing step.
  it('pads the app bar’s edge by where a glyph of Kanso’s large step sits in its target', async () => {
    await renderRestated(<AppBar headline="Headline" leading={ICON} />)

    expect(
      viewsStyled((style) => style.paddingStart === LG - reach(KANSO_STEP.lg)),
    ).not.toEqual([])
  })

  it('pads a sorted column for its arrow at Kanso’s small step', async () => {
    await renderRestated(
      <Table aria-label="Label" sortDescriptor={SORTED}>
        <Table.Header>
          <Table.Column allowsSorting id="colName">
            Label
          </Table.Column>
        </Table.Header>
        <Table.Body>
          <Table.Row id="first">
            <Table.Cell>First item</Table.Cell>
          </Table.Row>
        </Table.Body>
      </Table>,
    )

    expect(
      viewsStyled((style) => style.paddingEnd === KANSO_XS + KANSO_STEP.sm),
    ).not.toEqual([])
  })
})
