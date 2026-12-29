import type { ReactNode } from 'react'
import type { StyleProp, TextStyle, ViewStyle } from 'react-native'
import type { Key, Selection, SortDescriptor } from 'react-stately'
import type { ColumnSize } from 'react-stately/useTableState'
import type { TestInstance, TestNode } from 'test-renderer'

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import {
  arrowDownwardPath,
  arrowUpwardPath,
} from '@kanso-labs/kanso-ui-core/glyphs'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { createRef, StrictMode } from 'react'
import {
  AccessibilityInfo,
  DeviceEventEmitter,
  Dimensions,
  FlatList,
  I18nManager,
  Platform,
  StyleSheet,
  Text,
} from 'react-native'
import { State } from 'react-native-gesture-handler'
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils'
import { getAnimatedStyle } from 'react-native-reanimated'

import { Table } from '.'
import { useIconStyle } from '../../glyphs/icon-style'
import { I18nProvider } from '../../i18n/provider'
import { RouterProvider } from '../../router'
import { scopeFor } from '../../theme/scope'
import { Tag } from '../tag'

// What the UI thread has handed the JavaScript thread and is held back, as a
// busy JavaScript thread holds it, while a test sets this to a list.
let mockHeld: (() => void)[] | undefined

jest.mock('react-native-worklets', () => {
  const actual = jest.requireActual<{
    scheduleOnRN: (
      run: (...args: unknown[]) => void,
      ...args: unknown[]
    ) => void
  }>('react-native-worklets/src/mock')
  return {
    __esModule: true,
    ...actual,
    scheduleOnRN: (run: (...args: unknown[]) => void, ...args: unknown[]) => {
      if (mockHeld === undefined) {
        actual.scheduleOnRN(run, ...args)
      } else {
        mockHeld.push(() => {
          run(...args)
        })
      }
    },
  }
})

const { theme } = scopeFor('light', {})
const { colors, sizing, spacing, stateLayerOpacity, typography } = theme

// A press with no point on the page, on a row that measures nothing, so the
// ripple waits and the press is all a case sees.
const PRESS = {
  currentTarget: { measure: () => undefined },
  nativeEvent: {},
}

// What a screen reader sends for an accessibility action.
function action(actionName: string) {
  return { nativeEvent: { actionName } }
}

// The table laid out 600dp wide, which three columns divide evenly.
const WIDTH = 600
const LAYOUT = {
  nativeEvent: { layout: { height: 400, width: WIDTH, x: 0, y: 0 } },
}

// Hoisted so each is one stable value per render, which is what react-perf's
// rules are after.
const CALL_SITE = { marginTop: 4 }
// The height a table's rows are given to scroll in.
const ROOM = {
  nativeEvent: { layout: { height: 200, width: WIDTH, x: 0, y: 0 } },
}
const SECOND = ['second']
const EVERY_ROW = ['first', 'second', 'third', 'fourth']
const GONE: SortDescriptor = { column: 'gone', direction: 'ascending' }
const SORTED: SortDescriptor = { column: 'colName', direction: 'ascending' }
const SORTED_DOWN: SortDescriptor = {
  column: 'colName',
  direction: 'descending',
}
const ITEMS = [
  { id: 'first', name: 'First item', value: '01' },
  { id: 'second', name: 'Second item', value: '02' },
] as const
const COLUMNS = [
  { id: 'colName', name: 'Label' },
  { id: 'colValue', name: 'Value' },
] as const
const REVERSED = [COLUMNS[1], COLUMNS[0]]

const ROWS = [
  <Table.Row id="first" key="first">
    <Table.Cell>First item</Table.Cell>
    <Table.Cell>01</Table.Cell>
  </Table.Row>,
  <Table.Row id="second" key="second">
    <Table.Cell>Second item</Table.Cell>
    <Table.Cell>02</Table.Cell>
  </Table.Row>,
  <Table.Row id="third" key="third">
    <Table.Cell>Third item</Table.Cell>
    <Table.Cell>03</Table.Cell>
  </Table.Row>,
]

const SELECTING_ROWS = [
  <Table.Row id="first" key="first">
    <Table.Cell selection />
    <Table.Cell>First item</Table.Cell>
  </Table.Row>,
  <Table.Row id="second" key="second">
    <Table.Cell selection />
    <Table.Cell>Second item</Table.Cell>
  </Table.Row>,
  <Table.Row id="third" key="third">
    <Table.Cell selection />
    <Table.Cell>Third item</Table.Cell>
  </Table.Row>,
]

function Basic(props: Partial<Parameters<typeof Table>[0]>) {
  return (
    <Table aria-label="Label" style={CALL_SITE} testID="table" {...props}>
      <Table.Header>
        <Table.Column id="colName" isRowHeader>
          Label
        </Table.Column>
        <Table.Column id="colValue">Value</Table.Column>
      </Table.Header>
      <Table.Body>{ROWS}</Table.Body>
    </Table>
  )
}

// The checkbox's 18dp box, as a cell draws it.
function boxIn(element: TestInstance) {
  return element.queryAll((node) => {
    const style = styleOf(node)
    return style.width === 20 && style.borderWidth === 2
  })
}

// The cell a string is drawn in.
function cellOf(text: string) {
  return instance(screen.getByText(text).parent)
}

function checksIn(element: TestInstance) {
  return element.queryAll(
    (node) => node.type === 'RNSVGPath' && typeof node.props.d === 'string',
  )
}

// A table built from `columns` and `items`. React Stately caches a dynamic
// collection's nodes by item, so a rerender handed the same objects asks
// each cached node whether it has to be built again.
function Dynamic({
  columns = COLUMNS,
  ...props
}: Partial<Parameters<typeof Table>[0]> & {
  readonly columns?: readonly (typeof COLUMNS)[number][]
}) {
  return (
    <Table aria-label="Label" {...props}>
      <Table.Header columns={columns}>
        {(column: (typeof COLUMNS)[number]) => (
          <Table.Column id={column.id}>{column.name}</Table.Column>
        )}
      </Table.Header>
      <Table.Body items={ITEMS}>
        {(item: (typeof ITEMS)[number]) => (
          <Table.Row id={item.id}>
            {(columnKey: Key) => (
              <Table.Cell>
                {columnKey === 'colName' ? item.name : item.value}
              </Table.Cell>
            )}
          </Table.Row>
        )}
      </Table.Body>
    </Table>
  )
}

// A table with no rows, drawing what `nothingToShow` returns in their
// place, with a LoadMore in the body once `loading` says whether it loads.
function Empty(props: { readonly loading?: boolean }) {
  return (
    <Table aria-label="Label">
      <Table.Header>
        <Table.Column id="colName">Label</Table.Column>
      </Table.Header>
      <Table.Body renderEmptyState={nothingToShow}>
        {props.loading === undefined ? null : (
          <Table.LoadMore isLoading={props.loading} />
        )}
      </Table.Body>
    </Table>
  )
}

// The edges of the table a fade is laid over, start first: the views at an
// edge that hold a gradient.
function fadedEdges() {
  return (
    screen.root?.queryAll((each) => {
      const style = styleOf(each)
      return (
        typeof each.type === 'string' &&
        ('start' in style || 'end' in style) &&
        each.queryAll((inner) => inner.type === 'RNSVGLinearGradient').at(0) !==
          undefined
      )
    }) ?? []
  ).map((each) => ('start' in styleOf(each) ? 'start' : 'end'))
}

// A table with two footer rows, the first spanning two columns.
function Footed() {
  return (
    <Table aria-label="Label" style={CALL_SITE}>
      <Table.Header>
        <Table.Column id="colName">Label</Table.Column>
        <Table.Column id="colStatus">Status</Table.Column>
        <Table.Column id="colValue">Value</Table.Column>
      </Table.Header>
      <Table.Body>
        <Table.Row id="first">
          <Table.Cell>First item</Table.Cell>
          <Table.Cell>Ready</Table.Cell>
          <Table.Cell>01</Table.Cell>
        </Table.Row>
      </Table.Body>
      <Table.Footer style={CALL_SITE} testID="footer">
        <Table.Row id="total" style={CALL_SITE} testID="total">
          <Table.Cell colSpan={2} style={CALL_SITE} testID="cell">
            Total
          </Table.Cell>
          <Table.Cell>
            <Text testID="sum">06</Text>
          </Table.Cell>
        </Table.Row>
        <Table.Row id="average">
          <Table.Cell>Average</Table.Cell>
          <Table.Cell>-</Table.Cell>
          <Table.Cell>02</Table.Cell>
        </Table.Row>
        {null}
        Stray text
      </Table.Footer>
    </Table>
  )
}

// The table laid out at `WIDTH`, through the box `style` lands on.
// What the UI thread hands the JavaScript thread, and the frame after it.
async function frame() {
  await act(() => {
    jest.advanceTimersByTime(16)
  })
}

// Runs what the busy JavaScript thread held, and holds what that hands over
// in turn, as a thread still busy would.
async function free() {
  const waiting = mockHeld ?? []
  mockHeld = []
  await act(() => {
    for (const run of waiting) {
      run()
    }
  })
  await frame()
}

// Every resize handle the table draws, in order.
function handles() {
  return screen.getAllByRole('slider')
}

// A column's header, by its name.
function headerOf(name: string) {
  return instance(instance(screen.getByText(name).parent).parent)
}

// The header row, which holds every column's header.
function headerRow() {
  return instance(headerOf('Label').parent)
}

// A drag on the first column's resize handle, held part of the way, which a
// test can look at before it ends: it goes down at 200dp across the window
// and is taken at `at`.
async function heldResize(at: number) {
  const { handlerTag } = getByGestureTestId('table-resize-colName')
  const send = async (name: string, event: object) => {
    await act(() => {
      DeviceEventEmitter.emit(name, { handlerTag, ...event })
    })
    await frame()
  }
  await send('onGestureHandlerStateChange', {
    absoluteX: 200,
    oldState: State.UNDETERMINED,
    state: State.BEGAN,
  })
  await send('onGestureHandlerStateChange', {
    absoluteX: at,
    oldState: State.BEGAN,
    state: State.ACTIVE,
  })

  return {
    end: async (absoluteX: number) => {
      await send('onGestureHandlerStateChange', {
        absoluteX,
        oldState: State.ACTIVE,
        state: State.END,
      })
    },
    move: async (absoluteX: number) => {
      await send('onGestureHandlerEvent', { absoluteX, state: State.ACTIVE })
    },
  }
}

// Shows the icon style a cell hands what it holds.
function IconProbe() {
  const { color, size } = useIconStyle()
  return <Text testID="probe">{`${String(color)} ${String(size)}`}</Text>
}

// A node of the tree that is an element rather than text.
function instance(node: null | TestNode | undefined): TestInstance {
  if (node === null || node === undefined || typeof node === 'string') {
    throw new TypeError('expected an element')
  }
  return node
}

// The keys the latest change reported, in order.
function keysOf(onSelectionChange: jest.Mock<(keys: Selection) => void>) {
  const keys = onSelectionChange.mock.calls.at(-1)?.[0]

  if (keys === undefined) {
    throw new TypeError('expected a change')
  }
  return keys === 'all' ? 'all' : [...keys].map(String).toSorted()
}

async function layOut() {
  await fireEvent(instance(screen.root), 'layout', LAYOUT)
}

function list() {
  return screen.getByLabelText('Label')
}

// A table whose body ends in a LoadMore given these props.
function Loading(props: {
  readonly isLoading?: boolean
  readonly onLoadMore?: () => void
  readonly scrollOffset?: number
}) {
  return (
    <Table aria-label="Label">
      <Table.Header>
        <Table.Column id="colName">Label</Table.Column>
        <Table.Column id="colValue">Value</Table.Column>
      </Table.Header>
      <Table.Body>
        {ROWS}
        <Table.LoadMore label="Fetching" testID="loader" {...props} />
      </Table.Body>
    </Table>
  )
}

// Lays out the column the table measures at `index`, among those it
// measures, at `width`, as its widest word and its padding.
async function measureColumn(index: number, width: number) {
  await fireEvent(instance(measurer().children.at(index)), 'layout', {
    nativeEvent: { layout: { height: 100, width, x: 0, y: 0 } },
  })
}

// What the table measures its columns' words with, off screen: a view for
// each column that sets text, holding its words.
function measurer() {
  return instance(instance(screen.root).children.at(-1))
}

// An element an empty table draws in place of rows.
function nothing(): ReactNode {
  return <Text testID="nothing">Nothing to show</Text>
}

// What an empty table draws in place of rows.
function nothingToShow() {
  return 'Nothing to show'
}

// How far a resize handle is drawn from its column's start, as the UI thread
// last drew it.
function offsetOf(handle: TestNode | undefined) {
  const { transform }: { transform?: unknown } = getAnimatedStyle(
    instance(handle),
  )
  const moves: unknown[] = Array.isArray(transform) ? transform : []
  const found: unknown = moves.find(
    (move) => typeof move === 'object' && move !== null && 'translateX' in move,
  )
  const value: unknown =
    typeof found === 'object' && found !== null
      ? Reflect.get(found, 'translateX')
      : undefined
  return typeof value === 'number' ? value : Number.NaN
}

// A table of two 400dp columns laid out 600dp wide, whose scroll view has
// reported both, so 200dp of it lies past the end.
async function renderWide() {
  await render(
    <Table aria-label="Label" style={CALL_SITE}>
      <Table.Header>
        <Table.Column defaultWidth={400} id="colName">
          Label
        </Table.Column>
        <Table.Column defaultWidth={400} id="colValue">
          Value
        </Table.Column>
      </Table.Header>
      <Table.Body />
    </Table>,
  )
  await layOut()
  await fireEvent(scroller(), 'layout', LAYOUT)
  await fireEvent(scroller(), 'contentSizeChange', 2 * 400, 400)
}

function Resizable(props: Partial<Parameters<typeof Table>[0]>) {
  return (
    <Table
      aria-label="Label"
      resizable
      style={CALL_SITE}
      testID="table"
      {...props}
    >
      <Table.Header>
        <Table.Column id="colName" resizable>
          Label
        </Table.Column>
        <Table.Column id="colStatus">Status</Table.Column>
        <Table.Column id="colValue" resizable>
          Value
        </Table.Column>
      </Table.Header>
      <Table.Body>
        <Table.Row id="first">
          <Table.Cell>First item</Table.Cell>
          <Table.Cell>Ready</Table.Cell>
          <Table.Cell>01</Table.Cell>
        </Table.Row>
      </Table.Body>
    </Table>
  )
}

// A row, by the text of one of its cells.
function rowOf(text: string) {
  return screen.getByRole('button', { name: new RegExp(text) })
}

// The rule a resize handle draws, its only child.
function ruleOf(handle: TestInstance) {
  return instance(handle.children.at(0))
}

// The horizontal scroll view the table is drawn in.
function scroller() {
  return instance(
    screen.root?.queryAll((node) => node.type === 'RCTScrollView').at(0),
  )
}

async function scrollSideways(x: number) {
  await fireEvent.scroll(scroller(), {
    nativeEvent: { contentOffset: { x, y: 0 } },
  })
}

// The select-all checkbox, the first checkbox the table draws.
function selectAll() {
  return screen.getAllByRole('checkbox').at(0)
}

function Selecting(props: Partial<Parameters<typeof Table>[0]>) {
  return (
    <Table
      aria-label="Label"
      selectionMode="multiple"
      testID="table"
      {...props}
    >
      <Table.Header>
        <Table.Column id="colSelect" selection />
        <Table.Column id="colName">Label</Table.Column>
      </Table.Header>
      <Table.Body>{SELECTING_ROWS}</Table.Body>
    </Table>
  )
}

function Sortable(props: Partial<Parameters<typeof Table>[0]>) {
  return (
    <Table aria-label="Label" testID="table" {...props}>
      <Table.Header>
        <Table.Column allowsSorting id="colName">
          Label
        </Table.Column>
        <Table.Column id="colValue">Value</Table.Column>
      </Table.Header>
      <Table.Body>{ROWS}</Table.Body>
    </Table>
  )
}

// Two columns at a 600dp table, the first taking 560dp, which leaves the
// second less than any minimum.
function Squeezed({ minWidth }: { readonly minWidth?: number }) {
  return (
    <Table aria-label="Label" style={CALL_SITE}>
      <Table.Header>
        <Table.Column defaultWidth={560} id="colName">
          Label
        </Table.Column>
        <Table.Column id="colStatus" minWidth={minWidth}>
          Status
        </Table.Column>
      </Table.Header>
      <Table.Body>
        <Table.Row id="first">
          <Table.Cell>First item</Table.Cell>
          <Table.Cell>Waiting</Table.Cell>
        </Table.Row>
      </Table.Body>
    </Table>
  )
}

function styleOf(element: {
  props: { style?: StyleProp<TextStyle | ViewStyle> }
}): TextStyle & ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

// The widths each column's header is drawn at, in order.
function widthsOf(...names: string[]) {
  return names.map((name) => styleOf(headerOf(name)).width)
}

// The words the column the table measures at `index` sets, in order.
function wordsIn(index: number) {
  return wordsOf(instance(measurer().children.at(index)))
}

// The words a measured column sets, each the text of its own Text.
function wordsOf(column: TestInstance) {
  return column.children.map((word) =>
    instance(word)
      .children.map((part) => (typeof part === 'string' ? part : ''))
      .join(''),
  )
}

// Each case's spies and replaced properties, the platform and the layout
// direction among them, go back as they were.
afterEach(() => {
  jest.restoreAllMocks()
})

describe('Table', () => {
  describe('the parts', () => {
    it('throws without a header or a body', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => undefined)

      await expect(
        render(
          <Table aria-label="Label">
            <Table.Body>{ROWS}</Table.Body>
          </Table>,
        ),
      ).rejects.toThrow('A Table holds a Table.Header and a Table.Body.')
      await expect(
        render(
          <Table aria-label="Label">
            <Table.Header>
              <Table.Column id="colName">Label</Table.Column>
            </Table.Header>
          </Table>,
        ),
      ).rejects.toThrow('A Table holds a Table.Header and a Table.Body.')
    })

    it('throws when a row’s cells do not fill its columns', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => undefined)

      await expect(
        render(
          <Table aria-label="Label">
            <Table.Header>
              <Table.Column id="colName">Label</Table.Column>
              <Table.Column id="colValue">Value</Table.Column>
            </Table.Header>
            <Table.Body>
              <Table.Row id="first">
                <Table.Cell>First item</Table.Cell>
              </Table.Row>
            </Table.Body>
          </Table>,
        ),
      ).rejects.toThrow(
        'Cell count must match column count. Found 1 cells and 2 columns.',
      )
    })

    it('draws nothing from a part on its own', async () => {
      await render(
        <>
          <Table.Header />
          <Table.Column />
          <Table.Body />
          <Table.Row />
          <Table.Cell>First item</Table.Cell>
          <Table.LoadMore isLoading />
          <Table.Footer />
        </>,
      )

      expect(screen.toJSON()).toBeNull()
    })

    it('draws columns from `columns` and rows from `items`, each through a function', async () => {
      await render(<Dynamic />)

      expect(screen.getByText('Label')).toBeTruthy()
      expect(screen.getByText('Value')).toBeTruthy()
      expect(screen.getByText('First item')).toBeTruthy()
      expect(screen.getByText('02')).toBeTruthy()
    })

    it('keeps the rows it built when rerendered with the same columns and items', async () => {
      await render(<Dynamic />)

      await screen.rerender(<Dynamic testID="table" />)

      expect(screen.getByText('First item')).toBeTruthy()
      expect(screen.getByText('02')).toBeTruthy()
    })

    it('rebuilds a cached row once its columns change order', async () => {
      await render(<Dynamic />)

      await screen.rerender(<Dynamic columns={REVERSED} />)

      expect(
        screen
          .getAllByText(/^(?:First item|01|Label|Value)$/u)
          .flatMap((text) =>
            text.children.filter((child) => typeof child === 'string'),
          ),
      ).toEqual(['Value', 'Label', '01', 'First item'])
    })

    it('builds its columns once under StrictMode', async () => {
      await render(
        <StrictMode>
          <Basic />
        </StrictMode>,
      )

      expect(screen.getAllByText('Label')).toHaveLength(1)
      expect(screen.getByText('First item')).toBeTruthy()
    })

    it('rebuilds the rows against new columns', async () => {
      await render(<Basic />)

      await screen.rerender(
        <Table aria-label="Label">
          <Table.Header>
            <Table.Column id="colValue">Value</Table.Column>
          </Table.Header>
          <Table.Body>
            <Table.Row id="first">
              {(columnKey: Key) => <Table.Cell>{String(columnKey)}</Table.Cell>}
            </Table.Row>
          </Table.Body>
        </Table>,
      )

      expect(screen.queryByText('Label')).toBeNull()
      expect(screen.getByText('colValue')).toBeTruthy()
    })
  })

  describe('the header', () => {
    it('names each column in t-label, in ink-muted', async () => {
      await render(<Basic />)

      expect(styleOf(screen.getByText('Label'))).toMatchObject({
        color: colors.inkMuted,
        fontSize: typography.tLabelSize,
      })
      expect(styleOf(instance(screen.getByText('Label').parent))).toMatchObject(
        {
          alignItems: 'center',
          flexDirection: 'row',
          gap: spacing.kansoXs,
        },
      )
    })

    it("is Kanso's 40dp tall with a divider rule under it", async () => {
      await render(<Basic />)

      expect(styleOf(headerRow())).toMatchObject({
        borderBottomColor: colors.divider,
        borderBottomWidth: 1,
        minHeight: 40,
      })
    })

    it('draws a column’s name as given when it is not text', async () => {
      await render(
        <Table aria-label="Label">
          <Table.Header>
            <Table.Column id="colName" textValue="Label">
              <Text testID="name">Label</Text>
            </Table.Column>
          </Table.Header>
          <Table.Body />
        </Table>,
      )

      expect(styleOf(screen.getByTestId('name')).color).toBeUndefined()
    })

    it('takes the style and testID a column is given', async () => {
      await render(
        <Table aria-label="Label">
          <Table.Header style={CALL_SITE} testID="header">
            <Table.Column id="colName" style={CALL_SITE} testID="column">
              Label
            </Table.Column>
          </Table.Header>
          <Table.Body />
        </Table>,
      )

      expect(styleOf(screen.getByTestId('header')).marginTop).toBe(4)
      expect(styleOf(screen.getByTestId('column')).marginTop).toBe(4)
    })
  })

  describe('the widths', () => {
    it('shares the window’s width among the columns until it is laid out', async () => {
      await render(<Basic />)

      const half = Dimensions.get('window').width / 2
      expect(widthsOf('Label', 'Value')).toEqual([half, half])
    })

    it('shares its own width among the columns once laid out', async () => {
      await render(<Basic />)
      await layOut()

      expect(widthsOf('Label', 'Value')).toEqual([300, 300])
      expect(styleOf(cellOf('First item')).width).toBe(300)
      expect(scroller().props.scrollEnabled).toBe(false)
      expect(scroller().props.focusable).toBe(false)
    })

    it('takes each column’s default width, minimum and maximum', async () => {
      await render(
        <Table aria-label="Label" style={CALL_SITE}>
          <Table.Header>
            <Table.Column defaultWidth="2fr" id="colName">
              Label
            </Table.Column>
            <Table.Column defaultWidth={100} id="colStatus">
              Status
            </Table.Column>
            <Table.Column id="colValue" maxWidth={80}>
              Value
            </Table.Column>
          </Table.Header>
          <Table.Body />
        </Table>,
      )
      await layOut()

      expect(widthsOf('Label', 'Status', 'Value')).toEqual([420, 100, 80])
    })

    it('gives the checkbox column its box and padding, and the rest to the others', async () => {
      await render(<Selecting style={CALL_SITE} />)
      await layOut()

      const box = 2 * spacing.kansoLg + 40
      expect(styleOf(headerOf('Label')).width).toBe(WIDTH - box)
      expect(styleOf(instance(headerRow().children.at(0)))).toMatchObject({
        alignItems: 'center',
        width: box,
      })
    })

    it('scrolls sideways once its columns are wider than it is', async () => {
      await render(
        <Table aria-label="Label" style={CALL_SITE}>
          <Table.Header>
            <Table.Column defaultWidth={400} id="colName">
              Label
            </Table.Column>
            <Table.Column defaultWidth={400} id="colValue">
              Value
            </Table.Column>
          </Table.Header>
          <Table.Body />
        </Table>,
      )
      await layOut()

      expect(scroller().props.scrollEnabled).toBe(true)
      expect(scroller().props.focusable).toBe(true)
      expect(scroller().props.horizontal).toBe(true)
    })

    // A column past the edge of a table scrolled sideways was simply not
    // there until the reader happened to scroll. The edge with columns past
    // it fades, as a scrollable tab bar's does, and only that one.
    describe('the edges of a table scrolled sideways', () => {
      it('fades the trailing edge while columns lie past it, and not once scrolled to the end', async () => {
        await renderWide()

        expect(fadedEdges()).toEqual(['end'])

        await scrollSideways(100)
        expect(fadedEdges()).toEqual(['start', 'end'])

        await scrollSideways(2 * 400 - WIDTH)
        expect(fadedEdges()).toEqual(['start'])
      })

      it('fades from surface, the colour a table is drawn on', async () => {
        await renderWide()

        const gradient = screen.root
          ?.queryAll((each) => each.type === 'RNSVGLinearGradient')
          .at(0)
        const packed: unknown = gradient?.props.gradient
        const stop = Array.isArray(packed) ? Number(packed[1]) >>> 0 : 0
        expect(`#${(stop & 0xff_ff_ff).toString(16).padStart(6, '0')}`).toBe(
          colors.paper.toLowerCase(),
        )
      })

      it('fades neither edge of a table whose columns fit', async () => {
        await render(<Basic />)
        await layOut()
        await fireEvent(scroller(), 'layout', LAYOUT)
        await fireEvent(scroller(), 'contentSizeChange', WIDTH, 400)

        expect(fadedEdges()).toEqual([])
      })

      it('leaves the fade to the scroll view’s own fading edge on Android', async () => {
        jest.replaceProperty(Platform, 'OS', 'android')
        await renderWide()

        expect(fadedEdges()).toEqual([])
        expect(scroller().props.fadingEdgeLength).toBe(spacing.xxl)
      })

      // Android draws its fading edge from the content's measured width, which
      // the border leaves a pixel or two past the room of a table that fits,
      // so the edge is only handed over while the table scrolls.
      it('hands Android no fading edge for a table whose columns fit', async () => {
        jest.replaceProperty(Platform, 'OS', 'android')
        await render(<Basic />)
        await layOut()
        await fireEvent(scroller(), 'layout', LAYOUT)
        await fireEvent(scroller(), 'contentSizeChange', WIDTH + 2, 400)

        expect(scroller().props.scrollEnabled).toBe(false)
        expect(scroller().props.fadingEdgeLength).toBeUndefined()
      })
    })

    it('draws a cell across the columns it spans', async () => {
      await render(
        <Table aria-label="Label" style={CALL_SITE}>
          <Table.Header>
            <Table.Column id="colName">Label</Table.Column>
            <Table.Column id="colStatus">Status</Table.Column>
            <Table.Column id="colValue">Value</Table.Column>
          </Table.Header>
          <Table.Body>
            <Table.Row id="first">
              <Table.Cell colSpan={2}>First item</Table.Cell>
              <Table.Cell>01</Table.Cell>
            </Table.Row>
          </Table.Body>
        </Table>,
      )
      await layOut()

      expect(styleOf(cellOf('First item')).width).toBe(400)
      expect(styleOf(cellOf('01')).width).toBe(200)
    })
  })

  describe('the narrowest a column goes', () => {
    it('measures each column’s words off screen, hidden from a screen reader', async () => {
      await render(<Basic />)

      expect(measurer().props['aria-hidden']).toBe(true)
      expect(styleOf(measurer())).toMatchObject({
        opacity: 0,
        pointerEvents: 'none',
        position: 'absolute',
      })
      expect(screen.getAllByText('Label')).toHaveLength(1)
      expect(wordsIn(0)).toEqual(['Label', 'Second', 'First', 'Third', 'item'])
      expect(wordsIn(1)).toEqual(['Value', '01', '02', '03'])
    })

    it('sets each word as the table does, inside the cells’ padding', async () => {
      await render(<Basic />)

      const column = instance(measurer().children.at(0))
      const [name, word] = [column.children.at(0), column.children.at(1)]
      const drawnName = styleOf(screen.getByText('Label'))
      const drawnWord = styleOf(screen.getByText('Second item'))
      expect(styleOf(column).paddingHorizontal).toBe(spacing.kansoLg)
      expect(instance(name).props.numberOfLines).toBe(1)
      expect(styleOf(instance(name))).toMatchObject({
        fontFamily: drawnName.fontFamily,
        fontSize: drawnName.fontSize,
        fontWeight: drawnName.fontWeight,
        letterSpacing: drawnName.letterSpacing,
      })
      expect(styleOf(instance(word))).toMatchObject({
        fontFamily: drawnWord.fontFamily,
        fontSize: drawnWord.fontSize,
        fontWeight: drawnWord.fontWeight,
        letterSpacing: drawnWord.letterSpacing,
      })
    })

    it('makes room for the arrow beside a sorted column’s name', async () => {
      await render(<Sortable sortDescriptor={SORTED} />)

      const sorted = instance(
        instance(measurer().children.at(0)).children.at(0),
      )
      const other = instance(instance(measurer().children.at(1)).children.at(0))
      expect(styleOf(sorted).paddingEnd).toBe(
        spacing.kansoXs + sizing.kansoIconSm,
      )
      expect(styleOf(other).paddingEnd).toBeUndefined()
    })

    it('keeps a column at least as wide as its widest word, scrolling past it', async () => {
      await render(<Squeezed />)
      await layOut()

      expect(widthsOf('Label', 'Status')).toEqual([560, 75])

      await measureColumn(1, 90.4)

      expect(widthsOf('Label', 'Status')).toEqual([560, 91])
      expect(styleOf(cellOf('Waiting')).width).toBe(91)
      expect(scroller().props.scrollEnabled).toBe(true)
    })

    it('keeps React Stately’s 75dp for a column of short words', async () => {
      await render(<Squeezed />)
      await layOut()
      await measureColumn(1, 50)

      expect(widthsOf('Label', 'Status')).toEqual([560, 75])
    })

    it('keeps a column’s own minimum', async () => {
      await render(<Squeezed minWidth={60} />)
      await layOut()

      expect(widthsOf('Label', 'Status')).toEqual([560, 60])

      await measureColumn(1, 90)

      expect(widthsOf('Label', 'Status')).toEqual([560, 60])
    })

    it('stops a resize handle at the widest word', async () => {
      await render(<Resizable />)
      await layOut()
      await measureColumn(0, 195)

      expect(handles().at(0)).toHaveAccessibilityValue({ min: 195 })

      await fireEvent(
        instance(handles().at(0)),
        'accessibilityAction',
        action('decrement'),
      )

      expect(widthsOf('Label')).toEqual([195])
    })

    it('measures the footer, and leaves out a checkbox, a cell across columns and an element', async () => {
      await render(
        <Table aria-label="Label" selectionMode="multiple">
          <Table.Header>
            <Table.Column id="colSelect" selection />
            <Table.Column id="colName">Label</Table.Column>
            <Table.Column id="colStatus">
              <Text>Status</Text>
            </Table.Column>
            <Table.Column id="colValue">Value</Table.Column>
          </Table.Header>
          <Table.Body>
            <Table.Row id="first">
              <Table.Cell selection />
              <Table.Cell colSpan={2}>Across two columns</Table.Cell>
              <Table.Cell>01</Table.Cell>
            </Table.Row>
            <Table.Row id="second">
              <Table.Cell selection />
              <Table.Cell>Second item</Table.Cell>
              <Table.Cell>
                <Text>Waiting</Text>
              </Table.Cell>
              <Table.Cell>02</Table.Cell>
            </Table.Row>
          </Table.Body>
          <Table.Footer>
            <Table.Row id="total">
              <Table.Cell colSpan={3}>Supporting line</Table.Cell>
              <Table.Cell>Footnote</Table.Cell>
            </Table.Row>
          </Table.Footer>
        </Table>,
      )

      expect(measurer().children).toHaveLength(2)
      expect(wordsIn(0)).toEqual(['Label', 'Second', 'item'])
      expect(wordsIn(1)).toEqual(['Value', '01', '02', 'Footnote'])
    })

    it('measures the eight longest of a column’s words', async () => {
      const words = [
        'First',
        'Second',
        'Third',
        'Fourth',
        'Fifth',
        'Sixth',
        'Seventh',
        'Eighth',
        'Ninth',
        'Tenth',
      ]
      await render(
        <Table aria-label="Label">
          <Table.Header>
            <Table.Column id="colName">Label</Table.Column>
          </Table.Header>
          <Table.Body>
            {words.map((word) => (
              <Table.Row id={word} key={word}>
                <Table.Cell>{word}</Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>,
      )

      expect(wordsIn(0)).toEqual([
        'Label',
        'Seventh',
        'Second',
        'Fourth',
        'Eighth',
        'First',
        'Third',
        'Fifth',
        'Sixth',
      ])
    })
  })

  describe('the rows', () => {
    it('is found by its label, with a row for each one', async () => {
      await render(<Basic />)

      expect(list()).toBeInstanceOf(Object)
      expect(screen.getByText('First item')).toBeTruthy()
      expect(screen.getByText('Third item')).toBeTruthy()
    })

    // 8dp above and below keeps text that wraps clear of the rules, and a
    // line of t-body-small and that padding stay inside the 44dp row.
    it('sets a cell’s text in t-body-small, padded 16dp each side and 8dp above and below', async () => {
      await render(<Basic />)

      expect(styleOf(screen.getByText('First item'))).toMatchObject({
        color: colors.ink,
        fontSize: typography.tBodySmallSize,
      })
      expect(styleOf(cellOf('First item'))).toMatchObject({
        justifyContent: 'center',
        paddingHorizontal: spacing.kansoLg,
        paddingVertical: spacing.kansoSm,
      })
      expect(
        typography.tBodySmallLineHeight + 2 * spacing.kansoSm,
      ).toBeLessThanOrEqual(44)
    })

    // Stretched, a Tag in a Status column was drawn as a bar across it.
    it('lets what a cell holds keep its own width rather than the column’s', async () => {
      await render(<Basic />)

      expect(styleOf(cellOf('First item')).alignItems).toBe('flex-start')
    })

    // Faded through its colour alone, a disabled row left a Tag in a cell at
    // full strength beside its faded text.
    it('fades what a disabled row’s cells hold with their text', async () => {
      await render(
        <Table aria-label="Label" disabledKeys={SECOND}>
          <Table.Header>
            <Table.Column id="colName" isRowHeader>
              Label
            </Table.Column>
            <Table.Column id="colTag">Tag</Table.Column>
          </Table.Header>
          <Table.Body>
            <Table.Row id="first">
              <Table.Cell>First item</Table.Cell>
              <Table.Cell testID="enabled">
                <Tag>Label</Tag>
              </Table.Cell>
            </Table.Row>
            <Table.Row id="second">
              <Table.Cell>Second item</Table.Cell>
              <Table.Cell testID="disabled">
                <Tag>Label</Tag>
              </Table.Cell>
            </Table.Row>
          </Table.Body>
        </Table>,
      )
      const faded = stateLayerOpacity.kansoDisabledContent

      expect(styleOf(screen.getByTestId('disabled')).opacity).toBe(faded)
      expect(styleOf(cellOf('Second item')).opacity).toBe(faded)
      expect(styleOf(screen.getByText('Second item')).color).toBe(colors.ink)
      expect(styleOf(screen.getByTestId('enabled')).opacity).toBeUndefined()
      expect(styleOf(cellOf('First item')).opacity).toBeUndefined()
    })

    it('draws nothing in a cell with nothing in it', async () => {
      await render(
        <Table aria-label="Label">
          <Table.Header>
            <Table.Column id="colName">Label</Table.Column>
          </Table.Header>
          <Table.Body>
            <Table.Row id="first" textValue="First item">
              <Table.Cell testID="cell" />
            </Table.Row>
          </Table.Body>
        </Table>,
      )

      expect(screen.getByTestId('cell').children).toHaveLength(0)
    })

    it('draws a cell’s elements as given, with an icon in the row’s colour', async () => {
      await render(
        <Table aria-label="Label">
          <Table.Header>
            <Table.Column id="colName">Label</Table.Column>
          </Table.Header>
          <Table.Body>
            <Table.Row id="first" textValue="First item">
              <Table.Cell style={CALL_SITE} testID="cell">
                <IconProbe />
              </Table.Cell>
            </Table.Row>
          </Table.Body>
        </Table>,
      )

      expect(screen.getByTestId('probe')).toHaveTextContent(`${colors.ink} 24`)
      expect(styleOf(screen.getByTestId('cell')).marginTop).toBe(4)
    })

    it('draws each row 44dp tall, with a rule above all but the first', async () => {
      await render(<Basic />)

      const first = instance(cellOf('First item').parent)
      const second = instance(cellOf('Second item').parent)
      expect(styleOf(first)).toMatchObject({ minHeight: 44 })
      expect(styleOf(first).borderTopWidth).toBeUndefined()
      expect(styleOf(second)).toMatchObject({
        borderTopColor: colors.divider,
        borderTopWidth: 1,
        minHeight: 44,
      })
    })

    it('presents a row with nothing to do on a press, with no role', async () => {
      await render(<Basic />)

      const row = instance(cellOf('First item').parent)
      expect(row.props.role).toBeUndefined()
      expect(row.props.onPress).toBeUndefined()
      expect(screen.queryAllByRole('button')).toHaveLength(0)
    })

    it('marks a disabled row that only presents as one', async () => {
      await render(<Basic disabledKeys={SECOND} />)

      expect(
        instance(cellOf('Second item').parent).props['aria-disabled'],
      ).toBe(true)
      expect(
        instance(cellOf('First item').parent).props['aria-disabled'],
      ).toBeUndefined()
    })

    it('takes the style, ref and testID a row is given', async () => {
      const ref = createRef<never>()
      await render(
        <Table aria-label="Label">
          <Table.Header>
            <Table.Column id="colName">Label</Table.Column>
          </Table.Header>
          <Table.Body>
            <Table.Row id="first" ref={ref} style={CALL_SITE} testID="row">
              <Table.Cell>First item</Table.Cell>
            </Table.Row>
          </Table.Body>
        </Table>,
      )

      expect(styleOf(screen.getByTestId('row')).marginTop).toBe(4)
      expect(ref.current).not.toBeNull()
    })

    it('runs onRowAction with the row’s key on a press', async () => {
      const onRowAction = jest.fn<(key: Key) => void>()
      await render(<Basic onRowAction={onRowAction} />)

      await fireEvent.press(rowOf('Second item'), PRESS)

      expect(onRowAction).toHaveBeenCalledWith('second')
      expect(rowOf('Second item').props.role).toBe('button')
    })

    it('runs a row’s own onAction in place of the table’s, and the call site’s onPress beside it', async () => {
      const onAction = jest.fn()
      const onPress = jest.fn()
      const onRowAction = jest.fn()
      await render(
        <Table aria-label="Label" onRowAction={onRowAction}>
          <Table.Header>
            <Table.Column id="colName">Label</Table.Column>
          </Table.Header>
          <Table.Body>
            <Table.Row id="first" onAction={onAction} onPress={onPress}>
              <Table.Cell>First item</Table.Cell>
            </Table.Row>
          </Table.Body>
        </Table>,
      )

      await fireEvent.press(rowOf('First item'), PRESS)

      expect(onAction).toHaveBeenCalledTimes(1)
      expect(onPress).toHaveBeenCalledTimes(1)
      expect(onRowAction).not.toHaveBeenCalled()
    })

    it('presses a row with only an onPress, as a button', async () => {
      const onPress = jest.fn()
      await render(
        <Table aria-label="Label">
          <Table.Header>
            <Table.Column id="colName">Label</Table.Column>
          </Table.Header>
          <Table.Body>
            <Table.Row id="first" onPress={onPress}>
              <Table.Cell>First item</Table.Cell>
            </Table.Row>
          </Table.Body>
        </Table>,
      )

      await fireEvent.press(rowOf('First item'), PRESS)

      expect(onPress).toHaveBeenCalledTimes(1)
    })

    it('opens a row’s href through the RouterProvider, as a link', async () => {
      const navigate = jest.fn()
      await render(
        <RouterProvider navigate={navigate}>
          <Table aria-label="Label">
            <Table.Header>
              <Table.Column id="colName">Label</Table.Column>
            </Table.Header>
            <Table.Body>
              <Table.Row href="/first" id="first">
                <Table.Cell>First item</Table.Cell>
              </Table.Row>
            </Table.Body>
          </Table>
        </RouterProvider>,
      )

      const row = screen.getByRole('link', { name: /First item/ })
      await fireEvent.press(row, PRESS)

      expect(navigate).toHaveBeenCalledWith('/first')
    })
  })

  describe('selection', () => {
    it('selects a row on a press, and says it is selected', async () => {
      const onSelectionChange = jest.fn<(keys: Selection) => void>()
      await render(<Selecting onSelectionChange={onSelectionChange} />)

      await fireEvent.press(rowOf('Second item'), PRESS)

      expect(keysOf(onSelectionChange)).toEqual(['second'])
      expect(
        screen.getByRole('button', { name: /Second item/, selected: true }),
      ).toBeTruthy()
      expect(
        screen.getByRole('button', { name: /First item/, selected: false }),
      ).toBeTruthy()
    })

    it('draws a selected row on accent-soft, its text and checkbox on on-accent-soft', async () => {
      await render(<Selecting defaultSelectedKeys={SECOND} />)

      const selected = rowOf('Second item')
      expect(styleOf(selected).backgroundColor).toBe(colors.accentSoft)
      expect(styleOf(rowOf('First item')).backgroundColor).toBeUndefined()
      expect(styleOf(screen.getByText('Second item')).color).toBe(
        colors.onAccentSoft,
      )
      expect(boxIn(selected)).toHaveLength(1)
      expect(checksIn(selected)).toHaveLength(1)
      expect(checksIn(rowOf('First item'))).toHaveLength(0)
    })

    it('names the select action by selectLabel, and in the device language otherwise', async () => {
      const { rerender } = await render(<Selecting />)

      expect(rowOf('First item').props.accessibilityActions).toEqual([
        { label: 'Select', name: 'select' },
      ])

      await rerender(<Selecting selectLabel="Pick" />)

      expect(rowOf('First item').props.accessibilityActions).toEqual([
        { label: 'Pick', name: 'select' },
      ])

      await rerender(
        <I18nProvider locale="de-DE">
          <Selecting />
        </I18nProvider>,
      )

      expect(rowOf('First item').props.accessibilityActions).toEqual([
        { label: 'Auswählen', name: 'select' },
      ])
    })

    it('selects a row from the select action, and ignores any other', async () => {
      const onSelectionChange = jest.fn<(keys: Selection) => void>()
      await render(<Selecting onSelectionChange={onSelectionChange} />)

      await fireEvent(
        rowOf('Third item'),
        'accessibilityAction',
        action('expand'),
      )
      expect(onSelectionChange).not.toHaveBeenCalled()

      await fireEvent(
        rowOf('Third item'),
        'accessibilityAction',
        action('select'),
      )
      expect(keysOf(onSelectionChange)).toEqual(['third'])
    })

    it('runs the action while nothing is selected, and selects once something is', async () => {
      const onLongPress = jest.fn()
      const onRowAction = jest.fn()
      const onSelectionChange = jest.fn<(keys: Selection) => void>()
      await render(
        <Selecting
          onRowAction={onRowAction}
          onSelectionChange={onSelectionChange}
        />,
      )

      await fireEvent.press(rowOf('First item'), PRESS)
      expect(onRowAction).toHaveBeenCalledWith('first')
      expect(onSelectionChange).not.toHaveBeenCalled()

      await fireEvent(rowOf('First item'), 'longPress', PRESS)
      expect(keysOf(onSelectionChange)).toEqual(['first'])

      await fireEvent.press(rowOf('Second item'), PRESS)
      expect(keysOf(onSelectionChange)).toEqual(['first', 'second'])
      expect(onRowAction).toHaveBeenCalledTimes(1)
      expect(onLongPress).not.toHaveBeenCalled()
    })

    it('runs the call site’s onLongPress on a row that only selects', async () => {
      const onLongPress = jest.fn()
      const onSelectionChange = jest.fn<(keys: Selection) => void>()
      await render(
        <Table
          aria-label="Label"
          onSelectionChange={onSelectionChange}
          selectionMode="multiple"
        >
          <Table.Header>
            <Table.Column id="colName">Label</Table.Column>
          </Table.Header>
          <Table.Body>
            <Table.Row id="first" onLongPress={onLongPress}>
              <Table.Cell>First item</Table.Cell>
            </Table.Row>
          </Table.Body>
        </Table>,
      )

      await fireEvent(rowOf('First item'), 'longPress', PRESS)

      expect(onLongPress).toHaveBeenCalledTimes(1)
      expect(onSelectionChange).not.toHaveBeenCalled()
    })

    it('selects through the checkbox on a row whose press acts', async () => {
      const onRowAction = jest.fn()
      const onSelectionChange = jest.fn<(keys: Selection) => void>()
      await render(
        <Selecting
          onRowAction={onRowAction}
          onSelectionChange={onSelectionChange}
        />,
      )

      const box = rowOf('Second item')
        .queryAll(
          (node) =>
            node.props.accessible === false &&
            typeof node.props.onClick === 'function',
        )
        .at(0)
      await fireEvent.press(instance(box), PRESS)

      expect(keysOf(onSelectionChange)).toEqual(['second'])
      expect(onRowAction).not.toHaveBeenCalled()
    })

    it('draws the checkbox for the eye on a row whose press selects', async () => {
      await render(<Selecting />)

      expect(
        rowOf('Second item').queryAll(
          (node) =>
            node.props.accessible === false &&
            typeof node.props.onClick === 'function',
        ),
      ).toHaveLength(0)
    })

    it.each(['Second item', 'Fourth item'])(
      'takes no press, offers no selection and draws faded on a disabled row, selected or not: %s',
      async (text) => {
        const onSelectionChange = jest.fn<(keys: Selection) => void>()
        const onRowAction = jest.fn()
        await render(
          <Table
            aria-label="Label"
            defaultSelectedKeys={EVERY_ROW}
            disabledKeys={SECOND}
            onRowAction={onRowAction}
            onSelectionChange={onSelectionChange}
            selectionMode="multiple"
          >
            <Table.Header>
              <Table.Column id="colSelect" selection />
              <Table.Column id="colName">Label</Table.Column>
            </Table.Header>
            <Table.Body>
              {SELECTING_ROWS}
              <Table.Row id="fourth" isDisabled>
                <Table.Cell selection />
                <Table.Cell>Fourth item</Table.Cell>
              </Table.Row>
            </Table.Body>
          </Table>,
        )

        const row = screen.getByRole('button', {
          disabled: true,
          name: new RegExp(text),
        })
        await fireEvent.press(row, PRESS)

        expect(row.props.accessibilityActions).toBeUndefined()
        expect(styleOf(row).backgroundColor).toBeUndefined()
        expect(styleOf(screen.getByText(text)).color).toBe(colors.ink)
        // The label's cell fades and the checkbox's does not, since the
        // checkbox draws its own disabled state.
        expect(
          row.queryAll(
            (node) =>
              styleOf(node).opacity === stateLayerOpacity.kansoDisabledContent,
          ),
        ).toEqual([cellOf(text)])
        expect(onRowAction).not.toHaveBeenCalled()
        expect(onSelectionChange).not.toHaveBeenCalled()
      },
    )

    it('leaves a disabled row its action under disabledBehavior selection', async () => {
      const onRowAction = jest.fn()
      await render(
        <Selecting
          disabledBehavior="selection"
          disabledKeys={SECOND}
          onRowAction={onRowAction}
        />,
      )

      const row = rowOf('Second item')
      await fireEvent.press(row, PRESS)

      expect(onRowAction).toHaveBeenCalledWith('second')
      expect(row.props.accessibilityActions).toBeUndefined()
    })
  })

  describe('select all', () => {
    it('is a checkbox named Select All in multiple mode, and Select in single mode', async () => {
      const { rerender } = await render(<Selecting />)

      expect(
        screen.getByRole('checkbox', { name: 'Select All' }),
      ).not.toBeDisabled()

      await rerender(<Selecting selectionMode="single" />)

      expect(screen.getByRole('checkbox', { name: 'Select' })).toBeDisabled()

      await rerender(<Selecting selectAllLabel="Every row" />)

      expect(screen.getByRole('checkbox', { name: 'Every row' })).toBeTruthy()
    })

    it('is unchecked, mixed or checked as the rows are', async () => {
      const { rerender } = await render(<Selecting />)
      expect(selectAll()).not.toBeChecked()
      expect(selectAll()).not.toBePartiallyChecked()

      await rerender(<Selecting selectedKeys={SECOND} />)
      expect(selectAll()).toBePartiallyChecked()

      await rerender(<Selecting selectedKeys="all" />)
      expect(selectAll()).toBeChecked()
    })

    it('selects every row, then none', async () => {
      const onSelectionChange = jest.fn<(keys: Selection) => void>()
      await render(<Selecting onSelectionChange={onSelectionChange} />)

      await fireEvent.press(instance(selectAll()))
      expect(keysOf(onSelectionChange)).toBe('all')

      await fireEvent.press(instance(selectAll()))
      expect(keysOf(onSelectionChange)).toEqual([])
    })

    it('is disabled with no rows to select', async () => {
      await render(
        <Table aria-label="Label" selectionMode="multiple">
          <Table.Header>
            <Table.Column id="colSelect" selection />
            <Table.Column id="colName">Label</Table.Column>
          </Table.Header>
          <Table.Body />
        </Table>,
      )

      expect(selectAll()).toBeDisabled()
    })
  })

  describe('sorting', () => {
    it('makes a sortable column’s header a button saying it sorts', async () => {
      await render(<Sortable />)

      expect(
        screen.getByRole('button', { name: 'Label, sortable column' }),
      ).toBeTruthy()
      expect(screen.queryByRole('button', { name: /Value/ })).toBeNull()
    })

    it('says and draws the direction of the column it sorts by', async () => {
      const { rerender } = await render(<Sortable sortDescriptor={SORTED} />)

      const up = screen.getByRole('button', {
        name: 'Label, sortable column, ascending',
      })
      expect(
        up.queryAll((node) => node.props.d === arrowUpwardPath),
      ).toHaveLength(1)
      expect(
        up.queryAll((node) => node.props.d === arrowDownwardPath),
      ).toHaveLength(0)
      expect(
        styleOf(
          instance(up.queryAll((node) => node.type === 'RNSVGSvgView').at(0)),
        ),
      ).toMatchObject({ height: sizing.kansoIconSm, width: sizing.kansoIconSm })

      await rerender(<Sortable sortDescriptor={SORTED_DOWN} />)

      const down = screen.getByRole('button', {
        name: 'Label, sortable column, descending',
      })
      expect(
        down.queryAll((node) => node.props.d === arrowDownwardPath),
      ).toHaveLength(1)
    })

    it('draws no arrow on a sortable column it is not sorted by', async () => {
      await render(<Sortable />)

      expect(
        rowOf('Label').queryAll((node) => node.type === 'RNSVGPath'),
      ).toHaveLength(0)
    })

    it('asks to sort ascending, then the other way round', async () => {
      const onSortChange = jest.fn<(descriptor: SortDescriptor) => void>()
      const { rerender } = await render(
        <Sortable onSortChange={onSortChange} />,
      )

      await fireEvent.press(rowOf('Label'), PRESS)
      expect(onSortChange).toHaveBeenLastCalledWith(SORTED)

      await rerender(
        <Sortable onSortChange={onSortChange} sortDescriptor={SORTED} />,
      )
      await fireEvent.press(rowOf('Label'), PRESS)
      expect(onSortChange).toHaveBeenLastCalledWith(SORTED_DOWN)
    })

    it('says how the rows are sorted once they are, on the web in a live region', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      const { rerender } = await render(<Sortable />)

      expect(screen.queryByText(/sorted by/)).toBeNull()

      await rerender(<Sortable sortDescriptor={SORTED} />)

      const status = screen.getByText(
        'sorted by column Label in ascending order',
      )
      expect(instance(status.parent).props['aria-live']).toBe('polite')
    })

    it('announces the sort on iOS once it changes', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios')
      const announce = jest
        .spyOn(AccessibilityInfo, 'announceForAccessibility')
        .mockImplementation(() => undefined)
      // The preset's own mock, which keeps what earlier cases announced.
      announce.mockClear()
      const { rerender } = await render(<Sortable sortDescriptor={SORTED} />)

      expect(announce).not.toHaveBeenCalled()

      await rerender(<Sortable sortDescriptor={SORTED_DOWN} />)

      expect(announce).toHaveBeenCalledWith(
        'sorted by column Label in descending order',
      )
    })

    it('names a sorted column by its key when no column has it', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await render(<Sortable sortDescriptor={GONE} />)

      expect(
        screen.getByText('sorted by column gone in ascending order'),
      ).toBeTruthy()
    })
  })

  describe('resizing', () => {
    // A handle's drag runs on the UI thread and hands what it asks for to
    // the JavaScript thread after it, and its place follows a shared value
    // on the next frame, so these cases run the frames by hand.
    beforeEach(() => {
      jest.useFakeTimers()
    })

    afterEach(() => {
      mockHeld = undefined
      jest.useRealTimers()
    })

    it('draws a handle at the end of each resizable column, as a slider', async () => {
      await render(<Resizable />)
      await layOut()
      await frame()

      const [name, value] = handles()
      expect(handles()).toHaveLength(2)
      expect(name.props['aria-label']).toBe('Resizer Label')
      expect(value.props['aria-label']).toBe('Resizer Value')
      expect(name).toHaveAccessibilityValue({
        max: Number.MAX_SAFE_INTEGER,
        min: 75,
        now: 200,
        text: '200 pixels',
      })
      // Each is drawn from its column's start, less half its width, and
      // translated by the column's width to its end.
      expect(styleOf(instance(name))).toMatchObject({ start: -12, width: 24 })
      expect(offsetOf(name)).toBe(200)
      // The last column's handle keeps the half inside the table.
      expect(styleOf(instance(value))).toMatchObject({ start: 388, width: 12 })
      expect(offsetOf(value)).toBe(200)
      expect(styleOf(ruleOf(instance(name)))).toMatchObject({
        backgroundColor: colors.outline,
        end: 12,
        width: 1,
      })
      expect(styleOf(ruleOf(instance(value))).end).toBe(0)
    })

    it('names a handle by resizeLabel', async () => {
      await render(<Resizable resizeLabel="Width of" />)

      expect(handles().at(0)?.props['aria-label']).toBe('Width of Label')
    })

    it('draws no handles on a table that does not resize', async () => {
      await render(<Resizable resizable={false} />)

      expect(screen.queryAllByRole('slider')).toHaveLength(0)
    })

    // A handle is drawn as a 24dp strip, and a drag begun 18dp beside the
    // edge left the column as it was.
    it('reaches a handle’s drag 48dp across the header, centred on the edge', async () => {
      await render(<Resizable />)
      await layOut()
      await frame()

      expect(getByGestureTestId('table-resize-colName').config.hitSlop).toEqual(
        { left: 12, right: 12 },
      )
    })

    it('widens a column as its handle is dragged, and reports the widths', async () => {
      const onResize = jest.fn<(widths: Map<Key, ColumnSize>) => void>()
      const onResizeEnd = jest.fn<(widths: Map<Key, ColumnSize>) => void>()
      await render(<Resizable onResize={onResize} onResizeEnd={onResizeEnd} />)
      await layOut()
      await frame()

      await act(() => {
        fireGestureHandler(getByGestureTestId('table-resize-colName'), [
          // Gesture Handler counts translation from where the drag is
          // taken, 20dp along here, and the edge follows the finger from
          // where it went down all the same.
          { absoluteX: 200, state: State.BEGAN, translationX: 0 },
          { absoluteX: 220, state: State.ACTIVE, translationX: 0 },
          { absoluteX: 250, state: State.ACTIVE, translationX: 30 },
          { absoluteX: 250, state: State.END, translationX: 30 },
        ])
      })
      await frame()

      const widths = new Map<Key, ColumnSize>([
        ['colName', 250],
        ['colStatus', '1fr'],
        ['colValue', '1fr'],
      ])
      expect(onResize).toHaveBeenLastCalledWith(widths)
      expect(onResizeEnd).toHaveBeenCalledTimes(1)
      expect(onResizeEnd).toHaveBeenCalledWith(widths)
      expect(widthsOf('Label', 'Status', 'Value')).toEqual([250, 175, 175])
    })

    it('reads a drag from the right under a right-to-left layout', async () => {
      jest.replaceProperty(I18nManager, 'isRTL', true)
      await render(<Resizable />)
      await layOut()
      await frame()

      await act(() => {
        fireGestureHandler(getByGestureTestId('table-resize-colName'), [
          { absoluteX: 400, state: State.BEGAN, translationX: 0 },
          { absoluteX: 450, state: State.ACTIVE, translationX: 0 },
          { absoluteX: 450, state: State.END, translationX: 0 },
        ])
      })
      await frame()

      expect(widthsOf('Label')).toEqual([150])
    })

    it('holds a column at its minimum', async () => {
      await render(<Resizable />)
      await layOut()
      await frame()

      await act(() => {
        fireGestureHandler(getByGestureTestId('table-resize-colName'), [
          { absoluteX: 600, state: State.BEGAN, translationX: 0 },
          { absoluteX: 100, state: State.ACTIVE, translationX: 0 },
          { absoluteX: 100, state: State.END, translationX: 0 },
        ])
      })
      await frame()

      expect(widthsOf('Label')).toEqual([75])
    })

    it('thickens the rule in ink while its column is dragged', async () => {
      await render(<Resizable />)
      await layOut()
      await frame()
      const { handlerTag } = getByGestureTestId('table-resize-colName')
      const send = async (name: string, event: object) => {
        await act(() => {
          DeviceEventEmitter.emit(name, { handlerTag, ...event })
        })
        await frame()
      }

      await send('onGestureHandlerStateChange', {
        absoluteX: 200,
        oldState: State.UNDETERMINED,
        state: State.BEGAN,
        translationX: 0,
      })
      await send('onGestureHandlerStateChange', {
        absoluteX: 210,
        oldState: State.BEGAN,
        state: State.ACTIVE,
        translationX: 0,
      })

      expect(styleOf(ruleOf(instance(handles().at(0))))).toMatchObject({
        backgroundColor: colors.ink,
        width: 2,
      })
      expect(styleOf(ruleOf(instance(handles().at(1))))).toMatchObject({
        backgroundColor: colors.outline,
        width: 1,
      })

      await send('onGestureHandlerStateChange', {
        absoluteX: 210,
        oldState: State.ACTIVE,
        state: State.END,
        translationX: 0,
      })

      expect(styleOf(ruleOf(instance(handles().at(0)))).width).toBe(1)
    })

    it('ends a drag that never started without reporting anything', async () => {
      const onResizeEnd = jest.fn()
      await render(<Resizable onResizeEnd={onResizeEnd} />)
      const { handlerTag } = getByGestureTestId('table-resize-colName')

      await act(() => {
        DeviceEventEmitter.emit('onGestureHandlerStateChange', {
          handlerTag,
          oldState: State.UNDETERMINED,
          state: State.FAILED,
        })
      })

      expect(onResizeEnd).not.toHaveBeenCalled()
    })

    it('steps a column by 10dp from a screen reader, reporting each step once', async () => {
      const onResize = jest.fn<(widths: Map<Key, ColumnSize>) => void>()
      const onResizeEnd = jest.fn<(widths: Map<Key, ColumnSize>) => void>()
      await render(<Resizable onResize={onResize} onResizeEnd={onResizeEnd} />)
      await layOut()
      await frame()

      await fireEvent(
        instance(handles().at(0)),
        'accessibilityAction',
        action('increment'),
      )

      expect(widthsOf('Label')).toEqual([210])
      expect(onResize).toHaveBeenCalledTimes(1)
      expect(onResizeEnd).toHaveBeenCalledTimes(1)
      expect(onResizeEnd.mock.calls.at(0)?.[0].get('colName')).toBe(210)

      await fireEvent(
        instance(handles().at(0)),
        'accessibilityAction',
        action('decrement'),
      )
      await fireEvent(
        instance(handles().at(0)),
        'accessibilityAction',
        action('decrement'),
      )

      expect(widthsOf('Label')).toEqual([190])
      expect(handles().at(0)).toHaveAccessibilityValue({ now: 190 })

      await fireEvent(
        instance(handles().at(0)),
        'accessibilityAction',
        action('activate'),
      )

      expect(onResizeEnd).toHaveBeenCalledTimes(3)
    })

    it('follows the finger while the JavaScript thread is busy', async () => {
      const onResize = jest.fn<(widths: Map<Key, ColumnSize>) => void>()
      await render(<Resizable onResize={onResize} />)
      await layOut()
      await frame()
      const { handlerTag } = getByGestureTestId('table-resize-colName')
      const send = async (name: string, event: object) => {
        await act(() => {
          DeviceEventEmitter.emit(name, { handlerTag, ...event })
        })
        await frame()
      }

      mockHeld = []
      await send('onGestureHandlerStateChange', {
        absoluteX: 200,
        oldState: State.UNDETERMINED,
        state: State.BEGAN,
      })
      await send('onGestureHandlerStateChange', {
        absoluteX: 220,
        oldState: State.BEGAN,
        state: State.ACTIVE,
      })
      await send('onGestureHandlerEvent', {
        absoluteX: 260.6,
        state: State.ACTIVE,
      })

      // The handle is at the finger, to the whole dp, and the columns wait.
      expect(offsetOf(handles().at(0))).toBe(260)
      expect(widthsOf('Label')).toEqual([200])
      expect(onResize).not.toHaveBeenCalled()

      // Let go before the JavaScript thread is free: the handle stays where
      // the finger left it rather than going back to the old width.
      await send('onGestureHandlerStateChange', {
        absoluteX: 260.6,
        oldState: State.ACTIVE,
        state: State.END,
      })
      expect(offsetOf(handles().at(0))).toBe(260)

      const waiting = mockHeld
      mockHeld = undefined
      await act(() => {
        for (const run of waiting) {
          run()
        }
      })
      await frame()

      expect(widthsOf('Label')).toEqual([260])
      expect(onResize.mock.calls.at(-1)?.[0].get('colName')).toBe(260)
      expect(offsetOf(handles().at(0))).toBe(260)
      expect(styleOf(instance(handles().at(0))).start).toBe(-12)
    })

    it('hands the JavaScript thread a move only when the width changes', async () => {
      await render(<Resizable />)
      await layOut()
      await frame()
      const { handlerTag } = getByGestureTestId('table-resize-colName')
      const send = async (name: string, event: object) => {
        await act(() => {
          DeviceEventEmitter.emit(name, { handlerTag, ...event })
        })
        await frame()
      }

      mockHeld = []
      await send('onGestureHandlerStateChange', {
        absoluteX: 200,
        oldState: State.UNDETERMINED,
        state: State.BEGAN,
      })
      await send('onGestureHandlerStateChange', {
        absoluteX: 220,
        oldState: State.BEGAN,
        state: State.ACTIVE,
      })
      // A fraction of a dp further, still 220.
      await send('onGestureHandlerEvent', {
        absoluteX: 220.4,
        state: State.ACTIVE,
      })
      await send('onGestureHandlerEvent', {
        absoluteX: 220.8,
        state: State.ACTIVE,
      })
      // Past the column's least width, then further past it: both 75.
      await send('onGestureHandlerEvent', {
        absoluteX: 40,
        state: State.ACTIVE,
      })
      await send('onGestureHandlerEvent', {
        absoluteX: 20,
        state: State.ACTIVE,
      })

      // The start of the resize at 220, then one move to 75.
      expect(mockHeld).toHaveLength(2)
      expect(offsetOf(handles().at(0))).toBe(75)
    })

    it('keeps one move in flight, and the columns follow the latest width as each runs', async () => {
      const onResize = jest.fn<(widths: Map<Key, ColumnSize>) => void>()
      await render(<Resizable onResize={onResize} />)
      await layOut()
      await frame()

      mockHeld = []
      const held = await heldResize(220)
      await held.move(240)
      await held.move(260)
      await held.move(280)

      // The start of the resize and the first move: the widths after it wait
      // on the UI thread rather than in the JavaScript thread's queue.
      expect(mockHeld).toHaveLength(2)
      expect(offsetOf(handles().at(0))).toBe(280)

      // The columns take the move in flight while the drag goes on, and the
      // UI thread then hands over the latest width alone.
      await free()
      expect(widthsOf('Label')).toEqual([240])
      expect(mockHeld).toHaveLength(1)
      await free()
      expect(widthsOf('Label')).toEqual([280])
      expect(mockHeld).toHaveLength(0)
      expect(
        onResize.mock.calls.map(([widths]) => widths.get('colName')),
      ).toEqual([220, 240, 280])

      // The next move is handed over at once, as nothing is in flight.
      await held.move(300)
      expect(mockHeld).toHaveLength(1)
      await held.end(300)
    })

    it('ends the resize at the width the finger left, while a move is in flight', async () => {
      const onResizeEnd = jest.fn<(widths: Map<Key, ColumnSize>) => void>()
      await render(<Resizable onResizeEnd={onResizeEnd} />)
      await layOut()
      await frame()

      mockHeld = []
      const held = await heldResize(220)
      await held.move(240)
      await held.move(280)
      await held.end(280)

      await free()
      await free()
      mockHeld = undefined

      expect(onResizeEnd).toHaveBeenCalledTimes(1)
      expect(onResizeEnd.mock.calls[0]?.[0].get('colName')).toBe(280)
      expect(widthsOf('Label')).toEqual([280])
      expect(offsetOf(handles().at(0))).toBe(280)
    })

    it('runs its drag on the UI thread', async () => {
      await render(<Resizable />)

      expect(
        getByGestureTestId('table-resize-colName').config.runOnJS,
      ).not.toBe(true)
    })

    it('moves a handle for a width set any other way', async () => {
      await render(<Resizable />)
      await layOut()
      await frame()

      await fireEvent(
        instance(handles().at(0)),
        'accessibilityAction',
        action('increment'),
      )
      await frame()

      expect(offsetOf(handles().at(0))).toBe(210)
      // The next resizable column's handle is drawn from its start, which
      // the wider column before it moves.
      expect(styleOf(instance(handles().at(1))).start).toBe(210 + 195 - 12)
    })

    it('holds the sideways scroll inside a root for gestures', async () => {
      await render(<Resizable />)

      expect(styleOf(instance(screen.root)).marginTop).toBe(4)
      expect(getByGestureTestId('table-resize-colValue')).toBeTruthy()
    })

    it('takes the place its rows give it without a style, where a gesture root would fill its parent', async () => {
      await render(<Resizable style={undefined} />)

      const root = instance(screen.root)
      expect(screen.getAllByRole('slider')).toHaveLength(2)
      expect(styleOf(root)).not.toHaveProperty('flex')
      expect(styleOf(root)).not.toHaveProperty('flexGrow')
    })
  })

  describe('the header’s place', () => {
    it('draws the header as the list’s first cell, so it scrolls with the rows', async () => {
      await render(<Basic />)

      const header = headerRow()
      expect(list().queryAll((node) => node === header)).toHaveLength(1)
    })

    it('draws a sticky header above the rows, outside the list', async () => {
      await render(<Basic stickyHeader />)

      const header = headerRow()
      expect(list().queryAll((node) => node === header)).toHaveLength(0)
      expect(screen.getByText('First item')).toBeTruthy()
    })
  })

  describe('the empty state', () => {
    it('draws renderEmptyState’s text muted, padded and centred', async () => {
      await render(<Empty />)

      const text = screen.getByText('Nothing to show')
      expect(styleOf(text)).toMatchObject({
        color: colors.inkMuted,
        fontSize: typography.tBodySize,
        textAlign: 'center',
      })
      expect(styleOf(instance(text.parent))).toMatchObject({
        alignItems: 'center',
        paddingHorizontal: spacing.kansoLg,
        paddingVertical: spacing.kanso2xl,
      })
    })

    it('draws an element renderEmptyState returns as it is', async () => {
      await render(
        <Table aria-label="Label">
          <Table.Header>
            <Table.Column id="colName">Label</Table.Column>
          </Table.Header>
          <Table.Body renderEmptyState={nothing} />
        </Table>,
      )

      expect(styleOf(screen.getByTestId('nothing')).color).toBeUndefined()
    })

    it('shows nothing in place of rows while the first are loading', async () => {
      await render(<Empty loading />)

      expect(screen.queryByText('Nothing to show')).toBeNull()

      await screen.rerender(<Empty loading={false} />)

      expect(screen.getByText('Nothing to show')).toBeTruthy()
    })

    it('draws nothing in place of rows without renderEmptyState', async () => {
      await render(
        <Table aria-label="Label">
          <Table.Header>
            <Table.Column id="colName">Label</Table.Column>
          </Table.Header>
          <Table.Body />
        </Table>,
      )

      expect(list().props.ListEmptyComponent).toBeUndefined()
    })
  })

  describe('loading more', () => {
    it('draws the ring after the rows while loading, a row tall, in a live region', async () => {
      await render(<Loading isLoading />)

      const loader = screen.getByTestId('loader')
      expect(loader.props['aria-live']).toBe('polite')
      expect(styleOf(loader).minHeight).toBe(sizing.kansoRowCompact)
      expect(screen.getByRole('progressbar', { name: 'Fetching' })).toBeTruthy()
    })

    it('keeps the live region, empty, while idle', async () => {
      await render(<Loading />)

      const loader = screen.getByTestId('loader')
      expect(loader.children).toHaveLength(0)
      expect(styleOf(loader).minHeight).toBeUndefined()
    })

    it('asks for more once the end of the table is in view, and not while a load is under way', async () => {
      const onLoadMore = jest.fn()
      const { rerender } = await render(<Loading onLoadMore={onLoadMore} />)

      await fireEvent(list(), 'layout', LAYOUT)
      await fireEvent(list(), 'contentSizeChange', 320, 200)

      expect(onLoadMore).toHaveBeenCalledTimes(1)
      expect(list().props.onEndReachedThreshold).toBe(1)

      await rerender(
        <Loading isLoading onLoadMore={onLoadMore} scrollOffset={2} />,
      )
      expect(list().props.onEndReachedThreshold).toBe(2)
    })

    it('asks for nothing without a LoadMore', async () => {
      await render(<Basic />)

      expect(list().props.onEndReached).toBeUndefined()
    })
  })

  describe('the footer', () => {
    it('draws its rows under the body, ruled off, in t-label and ink-muted', async () => {
      await render(<Footed />)
      await layOut()

      expect(styleOf(screen.getByTestId('footer'))).toMatchObject({
        borderTopColor: colors.divider,
        borderTopWidth: 1,
        marginTop: 4,
      })
      expect(styleOf(screen.getByText('Total'))).toMatchObject({
        color: colors.inkMuted,
        fontSize: typography.tLabelSize,
      })
      expect(styleOf(screen.getByTestId('total'))).toMatchObject({
        marginTop: 4,
        minHeight: 44,
      })
      expect(
        styleOf(screen.getByTestId('total')).borderTopWidth,
      ).toBeUndefined()
      expect(styleOf(instance(cellOf('Average').parent)).borderTopWidth).toBe(1)
      expect(screen.queryByText('Stray text')).toBeNull()
    })

    it('draws a cell across the columns it spans, and an element as given', async () => {
      await render(<Footed />)
      await layOut()

      expect(styleOf(screen.getByTestId('cell'))).toMatchObject({
        marginTop: 4,
        width: 400,
      })
      expect(styleOf(instance(screen.getByTestId('sum').parent)).width).toBe(
        200,
      )
      expect(styleOf(screen.getByTestId('sum')).color).toBeUndefined()
    })

    it('starts each cell after the columns the cells before it span', async () => {
      await render(
        <Table aria-label="Label">
          <Table.Header>
            <Table.Column defaultWidth={100} id="colName">
              Label
            </Table.Column>
            <Table.Column defaultWidth={200} id="colStatus">
              Status
            </Table.Column>
            <Table.Column id="colValue">Value</Table.Column>
          </Table.Header>
          <Table.Body />
          <Table.Footer>
            <Table.Row id="total">
              <Table.Cell>Total</Table.Cell>
              <Table.Cell colSpan={2}>06</Table.Cell>
            </Table.Row>
            <Table.Row id="average">
              <Table.Cell colSpan={2}>Average</Table.Cell>
              <Table.Cell>02</Table.Cell>
            </Table.Row>
          </Table.Footer>
        </Table>,
      )
      await layOut()

      expect(styleOf(cellOf('Total')).width).toBe(100)
      expect(styleOf(cellOf('06')).width).toBe(500)
      expect(styleOf(cellOf('Average')).width).toBe(300)
      expect(styleOf(cellOf('02')).width).toBe(300)
    })

    it('keeps its rows out of the selection and takes no press', async () => {
      await render(
        <Table aria-label="Label" selectionMode="multiple">
          <Table.Header>
            <Table.Column id="colName">Label</Table.Column>
          </Table.Header>
          <Table.Body>
            <Table.Row id="first">
              <Table.Cell>First item</Table.Cell>
            </Table.Row>
          </Table.Body>
          <Table.Footer>
            <Table.Row id="total">
              <Table.Cell>Total</Table.Cell>
            </Table.Row>
          </Table.Footer>
        </Table>,
      )

      expect(screen.queryByRole('button', { name: /Total/ })).toBeNull()
      expect(instance(cellOf('Total').parent).props.onPress).toBeUndefined()
    })
  })

  describe('the table', () => {
    it('puts its style on the box it is drawn in, and its ref and testID on the list', async () => {
      const ref = createRef<FlatList>()
      await render(<Basic ref={ref} />)

      expect(ref.current).toBeInstanceOf(FlatList)
      expect(screen.getByTestId('table')).toBe(list())
      expect(styleOf(list()).marginTop).toBeUndefined()
    })

    // From the first render, so a page checked before the table is laid out
    // finds a region it can scroll and reach.
    it('takes focus as a region named by the table, from the first render', async () => {
      const onContentSizeChange = jest.fn()
      const onLayout = jest.fn()
      await render(
        <Basic onContentSizeChange={onContentSizeChange} onLayout={onLayout} />,
      )

      expect(list().props).toMatchObject({
        'aria-label': 'Label',
        focusable: true,
        role: 'region',
      })

      await fireEvent(list(), 'layout', ROOM)
      await fireEvent(list(), 'contentSizeChange', WIDTH, 300)

      expect(onLayout).toHaveBeenCalledWith(ROOM)
      expect(onContentSizeChange).toHaveBeenCalledWith(WIDTH, 300)
    })

    it('takes no focus while it does not scroll', async () => {
      await render(<Basic scrollEnabled={false} />)

      expect(list().props.focusable).toBe(false)
    })

    it('is no region while it has no name', async () => {
      await render(
        <Table>
          <Table.Header>
            <Table.Column id="colName" isRowHeader>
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
        screen.root?.queryAll((node) => node.props.role === 'region') ?? [],
      ).toHaveLength(0)
    })

    it('keeps a call site’s own focusable', async () => {
      await render(<Basic focusable={false} />)

      expect(list().props.focusable).toBe(false)
    })

    it('hands the scroll props to the list', async () => {
      await render(<Basic scrollEnabled={false} />)

      expect(list().props.scrollEnabled).toBe(false)
    })
  })

  describe('a column of figures', () => {
    it('sets its cells in mono at weight 500 with tabular digits, at the end', async () => {
      await render(
        <Table aria-label="Label">
          <Table.Header>
            <Table.Column id="colName" isRowHeader>
              Label
            </Table.Column>
            <Table.Column align="end" id="colValue">
              Value
            </Table.Column>
          </Table.Header>
          <Table.Body>
            <Table.Row id="first">
              <Table.Cell>First item</Table.Cell>
              <Table.Cell align="end">01</Table.Cell>
            </Table.Row>
          </Table.Body>
        </Table>,
      )

      expect(styleOf(screen.getByText('01'))).toMatchObject({
        fontVariant: ['tabular-nums'],
        fontWeight: '500',
        textAlign: 'right',
      })
      expect(styleOf(cellOf('01')).alignItems).toBe('flex-end')
      expect(styleOf(cellOf('First item')).alignItems).toBe('flex-start')
      expect(
        styleOf(screen.getByText('First item')).fontVariant,
      ).toBeUndefined()
    })
  })

  describe('the caption', () => {
    it("draws Kanso's t-section in ink over the table, in a view taking the style", async () => {
      await render(
        <Table caption="Headline" style={CALL_SITE}>
          <Table.Header>
            <Table.Column id="colName" isRowHeader>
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
      const caption = screen.getByText('Headline')

      expect(styleOf(caption)).toMatchObject({
        color: colors.ink,
        fontSize: typography.tSectionSize,
        lineHeight: typography.tSectionLineHeight,
        paddingHorizontal: spacing.kansoLg,
      })
      expect(styleOf(instance(caption.parent))).toMatchObject(CALL_SITE)
    })

    it('draws no caption, and no view around the table, without one', async () => {
      await render(<Basic />)

      expect(screen.queryByText('Headline')).toBeNull()
    })
  })
})
