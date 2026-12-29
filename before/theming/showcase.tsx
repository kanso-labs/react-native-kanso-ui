import type { ReactElement, ReactNode } from 'react'
import type { ColorValue, ViewStyle } from 'react-native'

import { CalendarDate, Time } from '@internationalized/date'
import {
  Children,
  createContext,
  isValidElement,
  startTransition,
  use,
  useEffect,
  useState,
} from 'react'
import { Platform, StyleSheet, View } from 'react-native'
import { TokenFieldValue } from 'react-stately'

import type { SwipeAction } from '../components/swipe-actions'
import type { ComponentGroup } from '../story-groups'
import type { DemoThemeName } from './themes'

import { AppBar } from '../components/app-bar'
import { Autocomplete } from '../components/autocomplete'
import { Avatar } from '../components/avatar'
import { Badge } from '../components/badge'
import { BarChart } from '../components/bar-chart'
import { Breadcrumbs } from '../components/breadcrumbs'
import { Button } from '../components/button'
import { ButtonGroup } from '../components/button-group'
import { Calendar } from '../components/calendar'
import { Card } from '../components/card'
import { Carousel } from '../components/carousel'
import { Checkbox } from '../components/checkbox'
import { CheckboxGroup } from '../components/checkbox-group'
import { Chip } from '../components/chip'
import { ChipGroup } from '../components/chip-group'
import { Code } from '../components/code'
import { ColorArea } from '../components/color-area'
import { ColorField } from '../components/color-field'
import { ColorPicker } from '../components/color-picker'
import { ColorSlider } from '../components/color-slider'
import { ColorSwatch } from '../components/color-swatch'
import { ColorSwatchPicker } from '../components/color-swatch-picker'
import { ColorWheel } from '../components/color-wheel'
import { ComboBox } from '../components/combo-box'
import { Container } from '../components/container'
import { CopyField } from '../components/copy-field'
import { Currency } from '../components/currency'
import { DateField } from '../components/date-field'
import { DatePicker } from '../components/date-picker'
import { DateRangePicker } from '../components/date-range-picker'
import { Dialog } from '../components/dialog'
import { Disclosure } from '../components/disclosure'
import { DisclosureGroup } from '../components/disclosure-group'
import { Divider } from '../components/divider'
import { DropZone, FileTrigger } from '../components/drop-zone'
import { EmptyState } from '../components/empty-state'
import { Fab } from '../components/fab'
import { FabMenu } from '../components/fab-menu'
import { Feed } from '../components/feed'
import { Form } from '../components/form'
import { GlyphPicker } from '../components/glyph-picker'
import { Highlight } from '../components/highlight'
import { IconButton } from '../components/icon-button'
import { InlineAlert } from '../components/inline-alert'
import { KeyValueList } from '../components/key-value-list'
import { Keycap } from '../components/keycap'
import { Link } from '../components/link'
import { List } from '../components/list'
import { ListBox } from '../components/list-box'
import { ListDetail } from '../components/list-detail'
import { ListItem } from '../components/list-item'
import { LoadingIndicator } from '../components/loading-indicator'
import { Menu } from '../components/menu'
import { Meter } from '../components/meter'
import { NavigationBar } from '../components/navigation-bar'
import { NavigationPane } from '../components/navigation-pane'
import { NavigationRail } from '../components/navigation-rail'
import { NavigationTree } from '../components/navigation-tree'
import { NumberField } from '../components/number-field'
import { Popover } from '../components/popover'
import { ProductIcon } from '../components/product-icon'
import { ProgressIndicator } from '../components/progress-indicator'
import { ProgressRing } from '../components/progress-ring'
import { Radio, RadioGroup } from '../components/radio-group'
import { RangeCalendar } from '../components/range-calendar'
import { ReorderableList } from '../components/reorderable-list'
import { SearchField } from '../components/search-field'
import { SearchView } from '../components/search-view'
import { SegmentedControl } from '../components/segmented-control'
import { Select } from '../components/select'
import { Sheet } from '../components/sheet'
import { Skeleton } from '../components/skeleton'
import { Slider } from '../components/slider'
import { Snackbar } from '../components/snackbar'
import { SplitButton } from '../components/split-button'
import { SpotlightCard } from '../components/spotlight-card'
import { Stack } from '../components/stack'
import { StatusMark } from '../components/status-mark'
import { SupportingPane } from '../components/supporting-pane'
import { SwipeActions } from '../components/swipe-actions'
import { Switch } from '../components/switch'
import { Table } from '../components/table'
import { Tabs } from '../components/tabs'
import { Tag } from '../components/tag'
import { Text } from '../components/text'
import { TextArea } from '../components/text-area'
import { TextField } from '../components/text-field'
import { TimeField } from '../components/time-field'
import { TimePicker } from '../components/time-picker'
import { Timeline } from '../components/timeline'
import { TokenField } from '../components/token-field'
import { Toolbar } from '../components/toolbar'
import { Tooltip } from '../components/tooltip'
import { Tree } from '../components/tree'
import {
  ArrowBackGlyph,
  CalendarGlyph,
  ClockGlyph,
  CloseGlyph,
  PersonGlyph,
  PlusGlyph,
  SearchGlyph,
} from '../glyphs'
import { useIconStyle } from '../glyphs/icon-style'
import { useTheme } from '../theme/scope'
import { themedStyles } from '../theme/styles'
import { CloudUploadSample } from './sample-glyphs'
import { demoThemes } from './themes'

// The page every story under Theming renders, as on web. Those files hold a
// scheme and nothing else, so anything that differs between two of them on
// screen can only be a token one of the schemes moved, and a value written as
// a literal rather than read from the theme is the one thing that stays put.
//
// One section per component, named after the component, under the design
// system's groups in the order the Storybook sidebar gives them, the groups in
// src/story-groups.ts, and by name within a group, so a component sits under
// the same heading here as in the sidebar and on web's showcase. A section is
// written as `Section`, which draws the rule above it along with its headline,
// and a new component is a new `Section` in its alphabetical place under its
// group's `GroupHeading`, with the sentence web's showcase gives it.
//
// **A device mounts the sections' content a few at a time.** Every section's
// rule and headline is drawn at once, and the content of the first few with
// them, so the first screen arrives as a story does. The rest mounts one
// section at a time, a pause after each commit, in a transition, so the
// device answers a press or a scroll between two of them: mounted at once,
// the page held a phone for up to 43 seconds before it drew anything. The web
// mounts the whole page at once, where it costs a moment and where the
// accessibility checks read it as soon as it renders.

type GroupHeadingProps = {
  /** The group the sections after it belong to, which is all it says. */
  readonly title: ComponentGroup
}

type PlaceholderProps = {
  readonly children: string
}

type SectionProps = {
  readonly children?: ReactNode
  readonly description: string
  readonly title: string
}

type ShowcaseProps = {
  /**
   * The scheme the page names in its header: a demo scheme, the library's
   * dark, or the sample product colour over either of the library's schemes.
   */
  readonly name: 'dark' | 'violet-dark' | 'violet-light' | DemoThemeName
}

const AVATAR_TONES = ['neutral', 'ink', 'accent'] as const

const PRODUCT_ICON_TONES = [
  'primary',
  'secondary',
  'tertiary',
  'positive',
  'negative',
] as const

// The calendar's month, fixed so every scheme's page reads the same whenever
// it is opened, and before today, so no outline moves into it.
const CALENDAR_DATE = new CalendarDate(2026, 9, 15)

// Two kinds of mark on the calendar, told apart by shape: dashes in the
// caution role, and a dot in the calendar's quieter text role, one of them
// on the chosen day.
const CALENDAR_MARKER_KINDS = {
  late: { label: 'Was due', shape: 'dashes', tone: 'caution' },
  session: { label: 'Session', shape: 'dot' },
} as const
const CALENDAR_MARKERS = [
  { date: new CalendarDate(2026, 9, 3), kind: 'late' },
  { date: CALENDAR_DATE, kind: 'session' },
  { date: new CalendarDate(2026, 9, 22), kind: 'session' },
]

// The range calendar's and the range picker's range, the week up to the
// calendar's date.
const CALENDAR_RANGE = {
  end: CALENDAR_DATE,
  start: new CalendarDate(2026, 9, 8),
}

// The button group's selection, the first of its two buttons.
const BUTTON_GROUP_SELECTION = ['first']

const CARD_VARIANTS = ['elevated', 'outlined'] as const

// The checkbox group's selection, the second of its three checkboxes.
const CHECKBOX_SELECTION = ['second']

// The chip group's selection, the second of its three chips.
const CHIP_SELECTION = ['second']

// The disclosure group's open section, the first of its two.
const DISCLOSURE_GROUP_SELECTION = ['first']

const TABS = ['First item', 'Second item', 'Third item'] as const
// Each tone, in the order a status moves through them, after the default and
// the product's accent.
const TAG_TONES = [
  'neutral',
  'accent',
  'accent-soft',
  'positive',
  'caution',
  'negative',
  'critical',
] as const

// A different word for each tone, so the words, not the colour, tell them
// apart, as Kanso's Badge page asks.
const TAG_WORDS = {
  accent: 'Now',
  'accent-soft': 'Next',
  caution: 'Late',
  critical: 'Not saved',
  negative: 'Over limit',
  neutral: 'Label',
  positive: 'Done',
} as const satisfies Record<(typeof TAG_TONES)[number], string>

// The time field's value, fixed so every scheme's page reads the same.
const TIME = new Time(9, 30)
// A timeline's now and its rows, fixed so every scheme draws the same day.
const TIMELINE_NOW = new Date(2026, 8, 8, 14, 15)
const TIMELINE_EARLIER = new Date(2026, 8, 8, 9, 10)
const TIMELINE_LATE = new Date(2026, 8, 8, 11, 20)
const TIMELINE_NEXT = new Date(2026, 8, 8, 15, 0)

// Two tokens with text between them, as web's section holds.
const TOKENS = new TokenFieldValue([
  { text: 'First item', type: 'token' },
  { text: ' and ', type: 'text' },
  { text: 'Second item', type: 'token' },
])

// What the page says about the library's own themes, which are no demo
// schemes and so have no entry beside them.
const LIBRARY_THEMES = {
  dark: {
    description:
      "The library's own dark theme: the default tokens' dark half, with nothing overridden.",
    label: 'Dark',
  },
  'violet-dark': {
    description:
      "A sample product colour over the library's dark scheme: a violet, built with defineProductTheme, takes the accent and every role that follows it, with nothing overridden.",
    label: 'Violet dark',
  },
  'violet-light': {
    description:
      "A sample product colour over the library's light scheme: a violet, built with defineProductTheme, takes the accent and every role that follows it, with nothing overridden.",
    label: 'Violet light',
  },
}

// The badges' icon buttons' icons, the library's own person glyph under the
// small dot and under a count.
const BADGED = (
  <Badge>
    <PersonGlyph />
  </Badge>
)

const BADGED_COUNT = (
  <Badge count={3}>
    <PersonGlyph />
  </Badge>
)

// The empty state's row icon and its one button, one stable value per render.
// The bar chart's series and goal: plain sequence numbers, the last item the
// current one, and three that met the goal.
const SHOWCASE_SERIES = [
  { label: '01', value: 0 },
  { label: '02', value: 4 },
  { label: '03', value: 5 },
  { label: '04', value: 3 },
  { label: '05', value: 4 },
  { label: '06', value: 2 },
  { isCurrent: true, label: '07', value: 3 },
]

const SHOWCASE_GOAL = { label: 'Goal', metLabel: 'Goal met', value: 4 }

const EMPTY_ICON = <PlusGlyph />
// A done list's second line, holding a link to what comes next.
const EMPTY_DETAIL = (
  <>
    Supporting line <Link href="#next">Label</Link>
  </>
)

const EMPTY_ACTION = { label: 'Label', onPress: () => {} }

// The reorderable list's rows.
const SHOWCASE_ROWS = [
  { id: 'first', label: 'First item' },
  { id: 'second', label: 'Second item' },
  { id: 'third', label: 'Third item' },
]

// The reorderable list's move, which the page shows rather than makes.
const IGNORE_MOVE = () => undefined

// The key-value list's pairs: one in each role, one with a Tag and one with
// a Copy button.
const SHOWCASE_PAIRS = [
  { label: 'First item', value: 'Supporting line' },
  { isFigure: true, label: 'Second item', value: '01' },
  {
    label: 'Third item',
    tag: <Tag tone="caution">Label</Tag>,
    value: 'Supporting line',
  },
  { copyValue: '01', isFigure: true, label: 'Fourth item', value: '01' },
]

// The inline alert's action, which the page shows rather than runs.
const SHOWCASE_RETRY = { label: 'Try again' }

// The dialog's close button's icon, the library's own close glyph.
const CLOSE = <CloseGlyph />

// The actions a swiped row shows: one neutral, one that deletes.
const SWIPE_ACTIONS: readonly SwipeAction[] = [
  { icon: <ClockGlyph />, label: 'Remind me later', onAction: () => {} },
  { icon: CLOSE, label: 'Delete', onAction: () => {}, tone: 'critical' },
]

// The mark a skeleton row holds, one stable element per render.
const SKELETON_MARK = <Skeleton.Circle />

// The icon the chips hold: web's circle half the slot across, drawn as a view
// in the colour and at the size the slot hands it.
const DOT = <Dot />

// A result's line under its title, the searched-for term marked.
const HIGHLIGHTED_LINE = (
  <Highlight query="plan">Supporting line of the plan</Highlight>
)

// The icon the icon buttons hold, the library's own plus, which reads its
// colour and size from the button around it.
const PLUS = <PlusGlyph />

// The dashed tag's glyph for not sent, a cloud an app would bring itself.
const CLOUD_UPLOAD = <CloudUploadSample />

// The text field's leading icon, the library's own search, which reads its
// colour and size from the slot it sits in.
const SEARCH = <SearchGlyph />

// The bar at the top of the page, its leading and trailing icon buttons
// hoisted for the same reason.
const BAR_LEADING = (
  <IconButton aria-label="Back">
    <ArrowBackGlyph />
  </IconButton>
)
const BAR_TRAILING = (
  <IconButton aria-label="Search">
    <SearchGlyph />
  </IconButton>
)

// A swatch's colour is its content rather than a role, so these are literal.
const SWATCH = '#6750A4'
const SWATCHES = ['#6750A4', '#625B71', '#7D5260', '#386A20']
const TRANSPARENT_SWATCH = 'hsla(200, 100%, 50%, 0.4)'

// The colour field's swatch, at the leading icon's 24dp, and hoisted for the
// same reason as the icons above.
const FIELD_SWATCH_SIZE = { height: 24, width: 24 }
const FIELD_SWATCH = <ColorSwatch color={SWATCH} style={FIELD_SWATCH_SIZE} />

// Hoisted so the keys are not a new array on every render, which is what
// react-perf's no-new-array-as-prop is after.
const LIST_SELECTION = ['second']
const SEGMENT_SELECTION = ['second']
const SLIDER_RANGE = [20, 60]
const SLIDER_RANGE_LABELS = ['Start', 'End']

// The ComboBox, SearchView and Select sections' options, an array since each
// reads its options straight off it, and hoisted for the same reason.
const SELECT_OPTIONS = [
  <ListBox.Item id="first" key="first">
    First item
  </ListBox.Item>,
  <ListBox.Item id="second" key="second">
    Second item
  </ListBox.Item>,
  <ListBox.Item id="third" key="third">
    Third item
  </ListBox.Item>,
]

// The ListItem section's rows, web's three people with an amount each, their
// slots hoisted so no prop is a new element on every render.
const LIST_ROWS = [
  {
    leading: <Avatar decorative name="Ada Lovelace" tone="ink" />,
    name: 'Ada Lovelace',
    trailing: <Currency locale="en-US" value={1240.5} />,
  },
  {
    leading: <Avatar decorative name="Grace Hopper" tone="neutral" />,
    name: 'Grace Hopper',
    trailing: <Currency locale="en-US" value={-86.2} />,
  },
  {
    leading: <Avatar decorative name="Alan Turing" tone="neutral" />,
    name: 'Alan Turing',
    trailing: <Currency locale="en-US" value={0} />,
  },
] as const

// The table keys its rows by name rather than by position, so its selected
// row is named rather than taken from the list the other collections use.
const TABLE_SELECTION = [LIST_ROWS[1].name]

// The ListDetail section's two panes, hoisted for the same reason.
const LIST_DETAIL_DETAIL = <Placeholder>Detail</Placeholder>
const LIST_DETAIL_LIST = (
  <Card padding="none" variant="outlined">
    <List aria-label="Label" scrollEnabled={false}>
      <List.Item id="first">First item</List.Item>
      <List.Item id="second">Second item</List.Item>
      <List.Item id="third">Third item</List.Item>
    </List>
  </Card>
)

// The SupportingPane section's two panes, hoisted for the same reason.
const SUPPORTING_PANE_MAIN = <Placeholder>Main</Placeholder>
const SUPPORTING_PANE_SUPPORTING = <Placeholder>Supporting</Placeholder>

// The carousel's items, each a block of a container pair standing in for an
// image, in turn so neighbouring items read apart.
const CAROUSEL_ITEMS = [
  'First item',
  'Second item',
  'Third item',
  'Fourth item',
  'Fifth item',
] as const

const CAROUSEL_TONES = [
  { label: 'onPrimaryContainer', tile: 'primaryContainer' },
  { label: 'onSecondaryContainer', tile: 'secondaryContainer' },
  { label: 'onTertiaryContainer', tile: 'tertiaryContainer' },
] as const

// The queue the page's snackbar shows, which its button adds to.
const SHOWCASE_MESSAGES = new Snackbar.Queue()

const stylesOf = themedStyles(({ colors, radii, spacing }) =>
  StyleSheet.create({
    // The bar reaches the canvas's edges, past the gutter the canvas draws
    // around the page, as it reaches the screen's in an app, and its content
    // inset lines it up with the page beneath.
    bar: {
      marginHorizontal: -spacing.lg,
      marginTop: -spacing.lg,
    },
    intro: {
      gap: spacing.xxs,
    },
    // A row of an outlined card with no padding of its own, so the divider
    // section shows rules between real rows.
    item: {
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
    },
    onPrimaryContainer: {
      color: colors.onPrimaryContainer,
    },
    onSecondaryContainer: {
      color: colors.onSecondaryContainer,
    },
    onTertiaryContainer: {
      color: colors.onTertiaryContainer,
    },
    page: {
      gap: spacing.xl,
      paddingBottom: spacing.xxxl,
    },
    panel: {
      paddingTop: spacing.md,
    },
    // A dashed box for the layouts, which paint nothing of their own, so
    // what a scheme reaches in them shows as the space between boxes.
    placeholder: {
      borderColor: colors.outlineVariant,
      borderRadius: radii.md,
      borderStyle: 'dashed',
      borderWidth: 1,
      padding: spacing.md,
    },
    // The colour area's plane, at web's width.
    plane: {
      width: 200,
    },
    primaryContainer: {
      backgroundColor: colors.primaryContainer,
    },
    // The two rails side by side, as they would sit at a screen's edge.
    rails: {
      flexDirection: 'row',
      gap: spacing.lg,
    },
    row: {
      alignItems: 'center',
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    secondaryContainer: {
      backgroundColor: colors.secondaryContainer,
    },
    section: {
      gap: spacing.lg,
    },
    // The spotlight card at web's showcase width, the most Kanso's page
    // draws it.
    spotlight: {
      maxWidth: 400,
    },
    tertiaryContainer: {
      backgroundColor: colors.tertiaryContainer,
    },
    // A carousel's item, at web's showcase height.
    tile: {
      height: 160,
      justifyContent: 'flex-end',
      padding: spacing.lg,
    },
    // A dashed box around the row of the List section drawn inside a view of
    // the page's own, which would otherwise draw nothing.
    wrapper: {
      borderColor: colors.outline,
      borderStyle: 'dashed',
      borderWidth: 1,
    },
  }),
)

function CarouselTile({ index }: { readonly index: number }) {
  const styles = stylesOf(useTheme())
  const tone =
    CAROUSEL_TONES[index % CAROUSEL_TONES.length] ?? CAROUSEL_TONES[0]

  return (
    <View style={StyleSheet.compose(styles.tile, styles[tone.tile])}>
      <Text numberOfLines={1} style={styles[tone.label]} variant="titleMedium">
        {CAROUSEL_ITEMS[index]}
      </Text>
    </View>
  )
}

function Dot() {
  const { color, size } = useIconStyle()

  return <View style={dotOf(color, size)} />
}

function dotOf(color: ColorValue | undefined, size: number): ViewStyle {
  return {
    backgroundColor: color,
    borderRadius: size / 4,
    height: size / 2,
    width: size / 2,
  }
}

// The `render` of the List section's wrapped row: the row it is handed,
// inside a view of the page's own.
function inAView(row: ReactNode) {
  return <Wrapper>{row}</Wrapper>
}

function Item({ children }: PlaceholderProps) {
  const styles = stylesOf(useTheme())

  return (
    <View style={styles.item}>
      <Text variant="bodyLarge">{children}</Text>
    </View>
  )
}

function Placeholder({ children }: PlaceholderProps) {
  const styles = stylesOf(useTheme())

  return (
    <View style={styles.placeholder}>
      <Text tone="muted" variant="bodyMedium">
        {children}
      </Text>
    </View>
  )
}

// How many sections a device mounts the content of with the page, enough to
// fill its first screen.
const FIRST_SECTIONS = 3

// How long a device waits after a section's content mounts before it mounts
// the next. Mounted back to back, each as the last one committed, the
// sections kept an Android emulator from answering a scroll until the whole
// page was in; with this pause it scrolls at once while the rest arrive.
const SECTION_PAUSE = 250

// Whether a section's content is mounted yet. Outside `Page` it always is.
const MountedContext = createContext(true)

// The heading a group's sections follow. A plain heading rather than a
// wrapper around them, so the page stays the flat list of sections it was
// and a section is still one element.
function GroupHeading({ title }: GroupHeadingProps) {
  return (
    <Text role="heading" variant="headlineSmall">
      {title}
    </Text>
  )
}

// Whether a child of the page is one of its sections.
function isSection(
  part: ReturnType<typeof Children.toArray>[number],
): part is ReactElement<SectionProps> {
  return isValidElement(part) && part.type === Section
}

// The page's root, its sections' content each mounted in its turn: on a
// device the first few at once and then one a pause after each commit, in a
// transition, and on the web all of them at once. What is not a section, such
// as a group's heading, is drawn as it is and takes no turn.
function Page({ children }: { readonly children: ReactNode }) {
  const styles = stylesOf(useTheme())
  const parts = Children.toArray(children)
  const total = parts.filter(isSection).length
  const [count, setCount] = useState(
    Platform.OS === 'web' ? total : FIRST_SECTIONS,
  )

  useEffect(() => {
    if (count >= total) {
      return undefined
    }
    const timer = setTimeout(() => {
      startTransition(() => {
        setCount(count + 1)
      })
    }, SECTION_PAUSE)
    return () => {
      clearTimeout(timer)
    }
  }, [count, total])

  // A section's turn is how many sections stand before it, counted past the
  // headings between them.
  const turns = parts.map(
    (_, position) => parts.slice(0, position).filter(isSection).length,
  )

  return (
    <View style={styles.page}>
      {parts.map((part, position): ReactNode =>
        isSection(part) ? (
          <MountedContext key={part.key} value={turns[position] < count}>
            {part}
          </MountedContext>
        ) : (
          part
        ),
      )}
    </View>
  )
}

// The chip group's close targets show what a scheme does to them, and the
// page has nothing to remove a chip from.
function removeNothing() {}

// One component's entry. The rule is drawn here rather than between two
// sections at the call site, so a section is one element and the page is the
// list of them.
function Section({ children, description, title }: SectionProps) {
  const styles = stylesOf(useTheme())
  const mounted = use(MountedContext)

  return (
    <View style={styles.section} testID="showcase-section">
      <Divider />
      <View style={styles.intro}>
        <Text role="heading" variant="titleLarge">
          {title}
        </Text>
        <Text tone="muted" variant="bodyMedium">
          {description}
        </Text>
      </View>
      {mounted ? children : null}
    </View>
  )
}

/**
 * One page, rendered identically by every story under Theming. Only the theme
 * around it changes, so anything that differs between two of them is
 * something a token moved.
 */
function Showcase({ name }: ShowcaseProps) {
  const styles = stylesOf(useTheme())
  const { description, label } =
    name === 'dark' || name === 'violet-dark' || name === 'violet-light'
      ? LIBRARY_THEMES[name]
      : demoThemes[name]

  return (
    <Page>
      <View style={styles.bar}>
        <AppBar
          headline="Headline"
          leading={BAR_LEADING}
          size="md"
          subtitle="Supporting line"
          trailing={BAR_TRAILING}
        />
      </View>

      <View style={styles.intro}>
        <Text role="heading" variant="headlineSmall">
          {label}
        </Text>
        <Text tone="muted" variant="bodyLarge">
          {description}
        </Text>
      </View>

      <GroupHeading title="Actions" />

      <Section
        description="Every variant reads its container off one of Kanso's roles, ink for the filled button and the accent for the accent and text ones, so a scheme that sets those moves all of them at once, and an unavailable one draws its dashed edge in the outline role and its label and reason in ink-muted. The pill, a square button's corner and a selected toggle's traded shape are Kanso's radius steps, and the lifted surface Kanso's shadow, which a scheme reaches through the --kui-radius-kanso-* and --kui-shadow-kanso-* properties rather than the Material Design scales."
        title="Button"
      >
        <View style={styles.row}>
          <Button>Label</Button>
          <Button variant="tonal">Label</Button>
          <Button variant="elevated">Label</Button>
          <Button variant="outlined">Label</Button>
          <Button variant="text">Label</Button>
          <Button variant="accent">Label</Button>
          <Button variant="critical">Label</Button>
          <Button shape="square" variant="tonal">
            Label
          </Button>
          <Button defaultSelected variant="filled">
            Label
          </Button>
          <Button defaultSelected variant="tonal">
            Label
          </Button>
          <Button defaultSelected variant="outlined">
            Label
          </Button>
          <Button isDisabled>Label</Button>
          <Button isPending>Label</Button>
          <Button unavailableReason="Supporting line">Label</Button>
        </View>
      </Section>

      <Section
        description="A group draws nothing of its own: what a scheme reaches is the space between its buttons off Kanso's spacing steps, and the buttons' containers and corners, Kanso's radius steps, which a connected group tightens where its buttons meet."
        title="ButtonGroup"
      >
        <View style={styles.row}>
          <ButtonGroup aria-label="Label">
            <Button variant="tonal">First item</Button>
            <Button variant="tonal">Second item</Button>
          </ButtonGroup>
          <ButtonGroup
            aria-label="Label"
            defaultSelectedKeys={BUTTON_GROUP_SELECTION}
            selectionMode="single"
            variant="connected"
          >
            <Button id="first" variant="outlined">
              First item
            </Button>
            <Button id="second" variant="outlined">
              Second item
            </Button>
          </ButtonGroup>
        </View>
      </Section>

      <Section
        description="Each tone reads its container off one of Kanso's roles, ink or the product's accent, and its corner, its lift and the extended form's label off Kanso's radius, shadow and type steps, the --kui-radius-kanso-*, --kui-shadow-kanso-* and t-* properties."
        title="Fab"
      >
        <View style={styles.row}>
          <Fab aria-label="Label">{PLUS}</Fab>
          <Fab aria-label="Label" tone="accent">
            {PLUS}
          </Fab>
          <Fab label="Label" variant="tonal">
            {PLUS}
          </Fab>
        </View>
      </Section>

      <Section
        description="Closed, the menu is a FAB in the tone a scheme sets; open, its close button keeps the tone and its actions float on the surface, or on the accent's soft fill."
        title="FabMenu"
      >
        <View style={styles.row}>
          <FabMenu aria-label="Label" icon={PLUS}>
            <FabMenu.Item id="first">First item</FabMenu.Item>
            <FabMenu.Item id="second">Second item</FabMenu.Item>
          </FabMenu>
          <FabMenu aria-label="Label" icon={PLUS} tone="accent">
            <FabMenu.Item id="first">First item</FabMenu.Item>
            <FabMenu.Item id="second">Second item</FabMenu.Item>
          </FabMenu>
        </View>
      </Section>

      <Section
        description="The button's variants again at the icon's own size, then toggles off and on, then unavailable inside a dashed ring in the outline role. A toggle that is on keeps its variant: it fills ink, turns its ring ink, lifts to the surface inside an ink edge, or turns its muted icon ink, and rests at a corner off Kanso's radius steps."
        title="IconButton"
      >
        <View style={styles.row}>
          <IconButton aria-label="Add">{PLUS}</IconButton>
          <IconButton aria-label="Add" variant="outlined">
            {PLUS}
          </IconButton>
          <IconButton aria-label="Add" variant="tonal">
            {PLUS}
          </IconButton>
          <IconButton aria-label="Add" variant="filled">
            {PLUS}
          </IconButton>
          <IconButton aria-label="Add" defaultSelected={false}>
            {PLUS}
          </IconButton>
          <IconButton aria-label="Add" defaultSelected variant="tonal">
            {PLUS}
          </IconButton>
          <IconButton aria-label="Add" defaultSelected variant="filled">
            {PLUS}
          </IconButton>
          <IconButton aria-label="Add" defaultSelected>
            {PLUS}
          </IconButton>
          <IconButton aria-label="Add" unavailableReason="Supporting line">
            {PLUS}
          </IconButton>
        </View>
      </Section>

      <Section
        description="The accent role in running text, underlined in its own colour, so a scheme that moves the product's colour moves every link on the page with it."
        title="Link"
      >
        <Text variant="bodyLarge">
          <Link href="/first">Label</Link>
        </Text>
      </Section>

      <Section
        description="Both halves read their containers off the variant's Kanso roles, and the tight corner where they meet off Kanso's radius steps."
        title="SplitButton"
      >
        <View style={styles.row}>
          <SplitButton>
            <SplitButton.Action>Label</SplitButton.Action>
            <SplitButton.Menu aria-label="More options">
              <Menu.Item id="first">First item</Menu.Item>
            </SplitButton.Menu>
          </SplitButton>
          <SplitButton variant="tonal">
            <SplitButton.Action>Label</SplitButton.Action>
            <SplitButton.Menu aria-label="More options">
              <Menu.Item id="first">First item</Menu.Item>
            </SplitButton.Menu>
          </SplitButton>
        </View>
      </Section>

      <Section
        description="A row slid open over its actions, a shortcut to the same actions its menu holds: a neutral one in ink on container and one that deletes in on-critical on critical, the row on its own ground with a divider line at the edge it moved by."
        title="SwipeActions"
      >
        <SwipeActions defaultRevealed="end" endActions={SWIPE_ACTIONS}>
          <ListItem supporting="Supporting line">Headline</ListItem>
        </SwipeActions>
      </Section>

      <Section
        description="A row of icon buttons on a surface of its own, with a rule between the ones that belong apart."
        title="Toolbar"
      >
        <View style={styles.row}>
          <Toolbar aria-label="Label">
            <IconButton aria-label="Add">{PLUS}</IconButton>
            <IconButton aria-label="Add">{PLUS}</IconButton>
            <Divider />
            <IconButton aria-label="Close">{CLOSE}</IconButton>
          </Toolbar>
        </View>
      </Section>

      <GroupHeading title="Selection" />

      <Section
        description="The box draws an outline edge on Kanso's surface while empty and fills with ink once marked, with an on-ink tick or dash, so a product's accent never reaches it."
        title="Checkbox"
      >
        <View style={styles.row}>
          <Checkbox>Label</Checkbox>
          <Checkbox defaultSelected>Label</Checkbox>
          <Checkbox isIndeterminate>Label</Checkbox>
          <Checkbox isDisabled>Label</Checkbox>
        </View>
      </Section>

      <Section
        description="A field label and its supporting text above a column of checkboxes, which is where a scheme's field chrome shows on a control with no box of its own."
        title="CheckboxGroup"
      >
        <CheckboxGroup defaultValue={CHECKBOX_SELECTION} label="Label">
          <Checkbox value="first">First item</Checkbox>
          <Checkbox value="second">Second item</Checkbox>
          <Checkbox isIndeterminate value="third">
            Third item
          </Checkbox>
        </CheckboxGroup>
      </Section>

      <Section
        description="An outlined pill in ink, filled with ink and carrying a check once selected, at the width it has unselected. Its icon takes the chip's own colour, so a product's accent never reaches it."
        title="Chip"
      >
        <View style={styles.row}>
          <Chip icon={DOT}>First item</Chip>
          <Chip defaultSelected icon={DOT}>
            Second item
          </Chip>
          <Chip>Third item</Chip>
          <Chip icon={DOT} variant="assist">
            Fourth item
          </Chip>
        </View>
      </Section>

      <Section
        description="The same chip under Kanso's legend, selectable and removable, with the remove button taking the chip's own colour."
        title="ChipGroup"
      >
        <ChipGroup
          defaultSelectedKeys={CHIP_SELECTION}
          label="Label"
          onRemove={removeNothing}
          selectionMode="multiple"
        >
          <ChipGroup.Chip id="first">First item</ChipGroup.Chip>
          <ChipGroup.Chip id="second">Second item</ChipGroup.Chip>
          <ChipGroup.Chip id="third">Third item</ChipGroup.Chip>
        </ChipGroup>
      </Section>

      <Section
        description="The chosen swatch takes its ring from the primary role, which is the one part of the picker a scheme moves."
        title="ColorSwatchPicker"
      >
        <ColorSwatchPicker aria-label="Label" defaultValue={SWATCH}>
          {SWATCHES.map((color) => (
            <ColorSwatchPicker.Item color={color} key={color} />
          ))}
        </ColorSwatchPicker>
      </Section>

      <Section
        description="Glyphs to choose one from, in rows of 48dp cells: the chosen one carries an ink ring inside its edge, a disabled one fades, and a focused one takes the focus ring outside it."
        title="GlyphPicker"
      >
        <GlyphPicker aria-label="Glyph" defaultValue="person">
          <GlyphPicker.Item label="Person" value="person">
            <PersonGlyph />
          </GlyphPicker.Item>
          <GlyphPicker.Item label="Plus" value="plus">
            <PlusGlyph />
          </GlyphPicker.Item>
          <GlyphPicker.Item label="Calendar" value="calendar">
            <CalendarGlyph />
          </GlyphPicker.Item>
          <GlyphPicker.Item isDisabled label="Clock" value="clock">
            <ClockGlyph />
          </GlyphPicker.Item>
        </GlyphPicker>
      </Section>

      <Section
        description="The same row again with the selected one on primary container, which is the layer every selectable collection here draws from."
        title="ListBox"
      >
        <Card padding="none" variant="outlined">
          <ListBox
            aria-label="Label"
            defaultSelectedKeys={LIST_SELECTION}
            scrollEnabled={false}
            selectionMode="single"
          >
            <ListBox.Item id="first" supporting="Supporting line">
              First item
            </ListBox.Item>
            <ListBox.Item id="second" supporting="Supporting line">
              Second item
            </ListBox.Item>
            <ListBox.Item id="third" supporting="Supporting line">
              Third item
            </ListBox.Item>
          </ListBox>
        </Card>
      </Section>

      <Section
        description="The ring is the outline role while empty and ink with an ink dot once chosen, as the checkbox's box is. A disabled option, or a disabled group with its choice, fades to ink at 38%."
        title="RadioGroup"
      >
        <View style={styles.row}>
          <RadioGroup defaultValue="second" label="Label">
            <Radio value="first">First item</Radio>
            <Radio value="second">Second item</Radio>
            <Radio isDisabled value="third">
              Third item
            </Radio>
          </RadioGroup>
          <RadioGroup defaultValue="second" isDisabled label="Label">
            <Radio value="first">First item</Radio>
            <Radio value="second">Second item</Radio>
            <Radio value="third">Third item</Radio>
          </RadioGroup>
        </View>
      </Section>

      <Section
        description="A sunken track for the whole set, with the chosen segment lifted onto Kanso's surface inside an outline edge and its label turned ink and heavier."
        title="SegmentedControl"
      >
        <SegmentedControl
          aria-label="Label"
          defaultSelectedKeys={SEGMENT_SELECTION}
        >
          <SegmentedControl.Segment id="first">
            First item
          </SegmentedControl.Segment>
          <SegmentedControl.Segment id="second">
            Second item
          </SegmentedControl.Segment>
          <SegmentedControl.Segment id="third">
            Third item
          </SegmentedControl.Segment>
        </SegmentedControl>
      </Section>

      <Section
        description="The one place in the selection family a product's accent shows: the filled part of the track, with the rest on the container role. The thumb is ink in a surface ring and the value is ink in the mono face."
        title="Slider"
      >
        <Stack gap="lg">
          <Slider defaultValue={40} label="Label" showStops step={10} />
          <Slider
            defaultValue={SLIDER_RANGE}
            label="Label"
            thumbLabels={SLIDER_RANGE_LABELS}
          />
        </Stack>
      </Section>

      <Section
        description="The track is sunken inside an outline edge while off and fills with ink once on, with the thumb growing from the outline role to on-ink. Disabled, the track empties and the thumb keeps its size and place, so the switch still reads as on."
        title="Switch"
      >
        <View style={styles.row}>
          <Switch>Label</Switch>
          <Switch defaultSelected icon>
            Label
          </Switch>
          <Switch defaultSelected icon isDisabled>
            Label
          </Switch>
        </View>
      </Section>

      <GroupHeading title="Inputs" />

      <Section
        description="A search field wired to a list, so the filtering is the component and the pill and the rows are all it draws. The card is the page's, giving the rows an edge the wrapper itself never sets."
        title="Autocomplete"
      >
        <Stack gap="sm">
          <Autocomplete>
            <SearchField label="Label" placeholder="Search" />
            <Card padding="none" variant="outlined">
              <List
                aria-label="Label"
                scrollEnabled={false}
                selectionMode="single"
              >
                <List.Item id="first">First item</List.Item>
                <List.Item id="second">Second item</List.Item>
                <List.Item id="third">Third item</List.Item>
              </List>
            </Card>
          </Autocomplete>
        </Stack>
      </Section>

      <Section
        description="The dates and the weekday row take body large from the type scale and the month in the header label large, and the chosen day sits on the primary role. A marked day's dashes take the caution role and its dot on surface variant, and the legend body small."
        title="Calendar"
      >
        <Calendar
          aria-label="Label"
          defaultValue={CALENDAR_DATE}
          locale="en-US"
          markerKinds={CALENDAR_MARKER_KINDS}
          markers={CALENDAR_MARKERS}
          showMarkerLegend
        />
      </Section>

      <Section
        description="The plane's colour is its value rather than a role, so what a scheme reaches is the corner it is cut to and the ring around its thumb."
        title="ColorArea"
      >
        <ColorArea
          aria-label="Label"
          defaultValue={TRANSPARENT_SWATCH}
          style={styles.plane}
          xChannel="saturation"
          yChannel="lightness"
        />
      </Section>

      <Section
        description="Kanso's field holding a colour, so what a scheme reaches is the field chrome — the swatch beside it is the value rather than a role."
        title="ColorField"
      >
        <ColorField
          defaultValue={SWATCH}
          label="Label"
          leadingIcon={FIELD_SWATCH}
        />
      </Section>

      <Section
        description="The trigger is the one part a scheme reaches: its container and its label take the surface roles, while everything on the surface it opens carries a colour rather than a role."
        title="ColorPicker"
      >
        <ColorPicker defaultValue={SWATCH} label="Label" />
      </Section>

      <Section
        description="A hue track and an alpha track. The gradient is the value; the track's corner, and the chequer behind the alpha one, are the scheme's."
        title="ColorSlider"
      >
        <ColorSlider
          channel="hue"
          colorSpace="hsl"
          defaultValue={SWATCH}
          label="Label"
        />
        <ColorSlider
          channel="alpha"
          defaultValue={TRANSPARENT_SWATCH}
          label="Label"
        />
      </Section>

      <Section
        description="The hue ring's colour is its value rather than a role, so what a scheme reaches is the ring's own thickness and the ring around its thumb."
        title="ColorWheel"
      >
        <ColorWheel defaultValue={TRANSPARENT_SWATCH} outerRadius={60} />
      </Section>

      <Section
        description="A text field that filters a list box, in Select's look, so it draws Kanso's field and the menu surface at once."
        title="ComboBox"
      >
        <ComboBox label="Label" options={SELECT_OPTIONS} />
      </Section>

      <Section
        description="A read-only field with the value it copies, so it draws the field's own surface and the button that sits in its trailing slot."
        title="CopyField"
      >
        <CopyField value="--kui-color-primary" />
      </Section>

      <Section
        description="Segments edited one at a time inside Kanso's field, so the field's own chrome is what a scheme reaches."
        title="DateField"
      >
        <DateField defaultValue={CALENDAR_DATE} label="Label" locale="en-US" />
      </Section>

      <Section
        description="The same segments with a calendar behind a trigger, so the field chrome and the popover surface are drawn together."
        title="DatePicker"
      >
        <DatePicker defaultValue={CALENDAR_DATE} label="Label" locale="en-US" />
      </Section>

      <Section
        description="Two sets of segments in one box, with a range calendar on the surface the trigger opens."
        title="DateRangePicker"
      >
        <DateRangePicker
          defaultValue={CALENDAR_RANGE}
          label="Label"
          locale="en-US"
        />
      </Section>

      <Section
        description="The outlined card's rule again, dashed, so a scheme that moves the card's rule moves the drop target with it."
        title="DropZone"
      >
        <DropZone label="Drop a file here">
          <FileTrigger>
            <Button variant="outlined">Label</Button>
          </FileTrigger>
        </DropZone>
      </Section>

      <Section
        description="A form draws nothing and lays nothing out: it hands the fields inside it their validation behaviour, and a message it reports lands in the field's own supporting text."
        title="Form"
      >
        <Form>
          <Stack gap="md">
            <TextField defaultValue="Label" label="Label" />
            <TextField
              defaultValue="Label"
              error="Supporting line"
              label="Label"
            />
          </Stack>
        </Form>
      </Section>

      <Section
        description="Kanso's field around a value the field formats itself, in the tabular figures the type scale carries. The stacked steppers sit inside the box's end, under its corner radius; the side-by-side ones share the value's line, which a scheme's own line heights and padding move. A value at its bound disables the stepper that would pass it."
        title="NumberField"
      >
        <NumberField defaultValue={1234.5} label="Label" />
        <NumberField
          defaultValue={1234.5}
          label="Label"
          steppers="horizontal"
        />
        <NumberField
          defaultValue={10}
          label="Label"
          maxValue={10}
          steppers="horizontal"
        />
      </Section>

      <Section
        description="The days between the two ends sit on secondary container, with the ends themselves on primary."
        title="RangeCalendar"
      >
        <RangeCalendar
          aria-label="Label"
          defaultValue={CALENDAR_RANGE}
          locale="en-US"
        />
      </Section>

      <Section
        description="Kanso's search pill on the sunken surface, its icon and placeholder in the muted ink that marks it as a field, and a 2dp critical border once there is a message."
        title="SearchField"
      >
        <Stack gap="md">
          <SearchField label="Label" placeholder="Supporting text" />
          <SearchField
            error="Supporting line"
            label="Label"
            placeholder="Supporting text"
          />
        </Stack>
      </Section>

      <Section
        description="Opens on the search bar's surface container high, its header over a divider in the outline role and its back and clear icons in the on-surface pair the bar's own take."
        title="SearchView"
      >
        <SearchView>
          <Button variant="outlined">Open search</Button>
          <SearchView.Content label="Label" placeholder="Supporting text">
            <ListBox aria-label="Label">{SELECT_OPTIONS}</ListBox>
          </SearchView.Content>
        </SearchView>
      </Section>

      <Section
        description="Kanso's field with a chevron at its end, its options on the menu surface, so a scheme reaches the field's border and the menu's shadow at once."
        title="Select"
      >
        <Select defaultValue="second" label="Label" options={SELECT_OPTIONS} />
      </Section>

      <Section
        description="Kanso's field grown to several lines, at least 96dp tall, with the label above it as every field's is."
        title="TextArea"
      >
        <TextArea
          defaultValue={'First line.\nSecond line.\nThird line.'}
          label="Label"
        />
      </Section>

      <Section
        description="Kanso's field: a label above a bordered box on the raised surface, the border in the outline role at 3:1, turning ink and ringed in the focus colour while focused, or 2dp of critical once there is a message, which carries its own icon. A read-only field sinks into the sunken surface. A password field's show toggle is a standard icon button in the trailing slot, its icon in the muted ink until it is pressed."
        title="TextField"
      >
        <Stack gap="md">
          <TextField defaultValue="" label="Label" />
          <TextField defaultValue="Label" label="Label" />
          <TextField
            defaultValue="01"
            description="Supporting line"
            label="Label"
            numeric
          />
          <TextField
            defaultValue="Label"
            error="Supporting line"
            label="Label"
          />
          <TextField
            characterCount
            defaultValue="Label"
            description="Supporting line"
            label="Label"
            leadingIcon={SEARCH}
            maxLength={20}
            suffix="Suffix"
          />
          <TextField defaultValue="Label" label="Label" passwordToggle />
          <TextField defaultValue="Label" isReadOnly label="Label" />
        </Stack>
      </Section>

      <Section
        description="The date field's segments again on a clock, inside the same box and the same chrome."
        title="TimeField"
      >
        <TimeField defaultValue={TIME} label="Label" locale="en-US" />
      </Section>

      <Section
        description="The time field's segments with a clock button in the box, behind which the dial sits on the container a scheme fills."
        title="TimePicker"
      >
        <TimePicker defaultValue={TIME} label="Label" locale="en-US" />
      </Section>

      <Section
        description="Tokens sit on a container pair inside the field's own box, so a scheme moves the two independently."
        title="TokenField"
      >
        <TokenField defaultValue={TOKENS} label="Label" />
      </Section>

      <GroupHeading title="Content" />

      <Section
        description="A circle for a person, with initials in the voice face, in its three tones — container under ink, ink under on-ink, and accent-soft under on-accent-soft — at its three sizes, the square a team takes, and the anonymous person a blank name draws."
        title="Avatar"
      >
        <View style={styles.row}>
          {AVATAR_TONES.map((tone) => (
            <Avatar
              key={tone}
              name={tone === 'accent' ? 'Label' : 'Ada Lovelace'}
              tone={tone}
            />
          ))}
          <Avatar name="Grace Hopper" size="sm" />
          <Avatar name="Grace Hopper" size="lg" />
          <Avatar group name="Label" />
          <Avatar name="" />
        </View>
      </Section>

      <Section
        description="Ink under on-ink, ringed in paper, on the corner of an icon: the dot, and the count. Each sits on an icon button whose name carries what the mark says."
        title="Badge"
      >
        <View style={styles.row}>
          <IconButton aria-label="Label, new">{BADGED}</IconButton>
          <IconButton aria-label="Label, 3 new">{BADGED_COUNT}</IconButton>
        </View>
      </Section>

      <Section
        description="A week of values in ink with the current one in the accent and its label bold in ink, a check in ink over each bar that met the dashed goal rule in the outline role, and the values and labels in ink and ink-muted, so a scheme that moves ink, accent or outline moves the chart."
        title="BarChart"
      >
        <BarChart goal={SHOWCASE_GOAL} items={SHOWCASE_SERIES} label="Label" />
      </Section>

      <Section
        description="The surface role under ink, with the default card lifted by shadow-1 and the flat one drawing a divider hairline instead. A disabled card fills at 12% of ink and fades what it holds to 38%."
        title="Card"
      >
        <Stack gap="md">
          {CARD_VARIANTS.map((variant) => (
            <Card key={variant} variant={variant}>
              <Stack gap="sm">
                <Text variant="titleMedium">Headline</Text>
                <Text tone="muted" variant="bodySmall">
                  Supporting line
                </Text>
              </Stack>
            </Card>
          ))}
          <Card interactive isDisabled variant="outlined">
            <Stack gap="sm">
              <Text variant="titleMedium">Headline</Text>
              <Text tone="muted" variant="bodySmall">
                Supporting line
              </Text>
            </Stack>
          </Card>
        </Stack>
      </Section>

      <Section
        description="Every item is cut to the extra-large corner, the spacing scale sets the gaps between items and the padding at either end, and previous and next are standard icon buttons, in ink."
        title="Carousel"
      >
        <Carousel itemSize={200} label="Label">
          {CAROUSEL_ITEMS.map((item, index) => (
            <Carousel.Item key={item}>
              <CarouselTile index={index} />
            </Carousel.Item>
          ))}
        </Carousel>
      </Section>

      <Section
        description="An inline span in the mono face the scheme's type carries, taking its colour and its size from the text around it."
        title="Code"
      >
        <View style={styles.intro}>
          <Text variant="bodyLarge">
            A line naming <Code>--kui-radius-md</Code>
          </Text>
          <Text tone="muted" variant="bodyLarge">
            A muted line naming <Code>--kui-radius-md</Code>
          </Text>
        </View>
      </Section>

      <Section
        description="A swatch's colour is its content, so these stay literal on purpose; the chequer behind the transparent one is what follows the theme."
        title="ColorSwatch"
      >
        <View style={styles.row}>
          <ColorSwatch color={SWATCH} />
          <ColorSwatch color={TRANSPARENT_SWATCH} />
        </View>
      </Section>

      <Section
        description="An amount takes the positive or negative role from its sign, and tabular figures from the type scale, so a column of them lines up."
        title="Currency"
      >
        <View style={styles.row}>
          <Text variant="bodyLarge">
            <Currency locale="en-US" value={1240.5} />
          </Text>
          <Text variant="bodyLarge">
            <Currency currency="EUR" locale="en-US" value={-42} />
          </Text>
          <Text variant="bodyLarge">
            <Currency locale="en-US" value={0} />
          </Text>
        </View>
      </Section>

      <Section
        description="The header draws the shared row with a caret that turns, and the panel takes the surface under it."
        title="Disclosure"
      >
        <Card padding="none" variant="outlined">
          <Disclosure defaultExpanded>
            <Disclosure.Header supporting="Supporting line">
              First item
            </Disclosure.Header>
            <Disclosure.Panel>
              <Text tone="muted" variant="bodyMedium">
                Supporting line
              </Text>
            </Disclosure.Panel>
          </Disclosure>
        </Card>
      </Section>

      <Section
        description="Several of those under one container, with a rule between each pair drawn from the same role the borders around them take."
        title="DisclosureGroup"
      >
        <Card padding="none" variant="outlined">
          <DisclosureGroup defaultExpandedKeys={DISCLOSURE_GROUP_SELECTION}>
            <Disclosure id="first">
              <Disclosure.Header supporting="Supporting line">
                First item
              </Disclosure.Header>
              <Disclosure.Panel>
                <Text tone="muted" variant="bodyMedium">
                  Supporting line
                </Text>
              </Disclosure.Panel>
            </Disclosure>
            <Disclosure id="second">
              <Disclosure.Header supporting="Supporting line">
                Second item
              </Disclosure.Header>
              <Disclosure.Panel>
                <Text tone="muted" variant="bodyMedium">
                  Supporting line
                </Text>
              </Disclosure.Panel>
            </Disclosure>
          </DisclosureGroup>
        </Card>
      </Section>

      <Section
        description="A hairline in the divider role: full width, inset at the leading end, and inset at both; and the now line, its label in on-accent on an accent pill beside an accent rule."
        title="Divider"
      >
        <Card padding="none" variant="outlined">
          <Item>First item</Item>
          <Divider />
          <Item>Second item</Item>
          <Divider inset="start" />
          <Item>Third item</Item>
          <Divider inset="both" />
          <Item>Fourth item</Item>
          <Divider label="Now · 14:32" />
          <Item>Fifth item</Item>
        </Card>
      </Section>
      <Section
        description="A grid described by its cell rather than by its columns, which is what lets it reflow with the pane it sits in. It paints nothing, so what a scheme reaches is the gap between the cells."
        title="Feed"
      >
        <Feed minItemWidth={220}>
          <Placeholder>First item</Placeholder>
          <Placeholder>Second item</Placeholder>
          <Placeholder>Third item</Placeholder>
        </Feed>
      </Section>

      <Section
        description="A searched-for term marked inside a result's title and its line under it, on the soft accent fill with its text on it and a thin underline, at the weight of the text around it."
        title="Highlight"
      >
        <ListItem supporting={HIGHLIGHTED_LINE}>
          <Highlight query="plan">Reading plan</Highlight>
        </ListItem>
      </Section>

      <Section
        description="A key drawn with a border and a rule under it, sized from the text around it rather than from a step of the scale."
        title="Keycap"
      >
        <View style={styles.row}>
          <Keycap>Esc</Keycap>
        </View>
      </Section>

      <Section
        description="Labels in ink-muted beside values in ink, a figure in the mono face, a caution tag after a value, and a Copy button in the accent, so a scheme that moves ink, ink-muted, the caution pair or the product's colour moves the list."
        title="KeyValueList"
      >
        <KeyValueList items={SHOWCASE_PAIRS} />
      </Section>

      <Section
        description="Kanso's row under selection: accent-soft under on-accent-soft and a semibold title, with a checkbox drawn on every row while the list toggles and a divider hairline between rows. The second list draws a row inside a view of the page's own, and the dashed box around that row is the view."
        title="List"
      >
        <Card padding="none" variant="outlined">
          <List
            aria-label="Label"
            defaultSelectedKeys={LIST_SELECTION}
            scrollEnabled={false}
            selectionMode="multiple"
          >
            <List.Item id="first" supporting="Supporting line">
              First item
            </List.Item>
            <List.Item id="second" supporting="Supporting line">
              Second item
            </List.Item>
            <List.Item id="third" supporting="Supporting line">
              Third item
            </List.Item>
          </List>
        </Card>
        <Card padding="none" variant="outlined">
          <List
            aria-label="Label"
            defaultSelectedKeys={LIST_SELECTION}
            scrollEnabled={false}
            selectionMode="multiple"
          >
            <List.Item id="first">First item</List.Item>
            <List.Item id="second" render={inAView}>
              Second item
            </List.Item>
          </List>
        </Card>
      </Section>

      <Section
        description="Kanso's row, flat in ink, with its meta line in ink-muted and its trail in mono, the three avatar tones leading. An outlined card with no padding of its own is the bordered container, so the rows keep their inset and the rules between them start where a row's own content does, under the avatar, rather than running edge to edge."
        title="ListItem"
      >
        <Card padding="none" variant="outlined">
          {LIST_ROWS.map(({ leading, name: person, trailing }, index) => (
            <View key={person}>
              {index === 0 ? null : <Divider inset="start" />}
              <ListItem
                interactive
                leading={leading}
                supporting="Supporting line"
                trailing={trailing}
              >
                {person}
              </ListItem>
            </View>
          ))}
        </Card>
      </Section>

      <Section
        description="A rounded square for a thing, tinted from the same container/on-container pairs the avatar takes."
        title="ProductIcon"
      >
        <View style={styles.row}>
          {PRODUCT_ICON_TONES.map((tone) => (
            <ProductIcon key={tone} name="Label" tone={tone} />
          ))}
          <ProductIcon name="Label" size="lg" />
        </View>
      </Section>

      <Section
        description="The handles and arrows are standard icon buttons in ink, the names in ink and the places in muted ink, with a divider between rows; the first row's up and the last row's down fade to ink at 38%. A lifted row lies on the surface inside a 2px accent outline."
        title="ReorderableList"
      >
        <ReorderableList
          aria-label="Label"
          items={SHOWCASE_ROWS}
          onMove={IGNORE_MOVE}
        />
      </Section>

      <Section
        description="The spotlight fill under on-spotlight, with the eyebrow and meta in on-spotlight-muted, the lead disc in spotlight-button and the late status in caution-soft. The main action fills spotlight-button, the tonal one spotlight-tonal, and the outlined one draws a spotlight-line edge, each ringed in on-spotlight when focused."
        title="SpotlightCard"
      >
        <SpotlightCard
          eyebrow="1 of 3"
          icon={DOT}
          meta="Supporting line"
          status="Late"
          style={styles.spotlight}
          // Not "Headline", which names the Table's region further down: two
          // regions under one name are one landmark too many to tell apart.
          title="Title"
        >
          <SpotlightCard.Action>First action</SpotlightCard.Action>
          <SpotlightCard.Action variant="tonal">
            Second action
          </SpotlightCard.Action>
          <SpotlightCard.Action variant="outlined">
            Third action
          </SpotlightCard.Action>
        </SpotlightCard>
      </Section>

      <Section
        description="Kanso's compact table, named by its caption in the voice face: a header in ink-muted over a divider hairline, rows in ink, and a selected row in the same accent-soft a selected list row takes, so the two cannot come apart under a scheme. Its value column is aligned to the end, which sets it in mono, and is a plain sequence rather than a Currency: an amount's own colour role over a selected row's container is one colour family on top of another, and the pair is not guaranteed to be readable — it fails AA outright on Terminal and on Poster. Its first column takes a resize handle, which is the divider's own rule rather than a treatment of its own."
        title="Table"
      >
        <Card padding="none" variant="outlined">
          <Table
            caption="Headline"
            defaultSelectedKeys={TABLE_SELECTION}
            resizable
            scrollEnabled={false}
            selectionMode="multiple"
          >
            <Table.Header>
              <Table.Column id="colSelect" selection />
              <Table.Column id="colName" isRowHeader resizable>
                Label
              </Table.Column>
              <Table.Column align="end" id="colValue">
                Value
              </Table.Column>
            </Table.Header>
            <Table.Body>
              {LIST_ROWS.map(({ name: person }, index) => (
                <Table.Row id={person} key={person}>
                  <Table.Cell selection />
                  <Table.Cell>{person}</Table.Cell>
                  <Table.Cell align="end">
                    {String(index + 1).padStart(2, '0')}
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        </Card>
      </Section>

      <Section
        description="Kanso's status pill at each tone: the plain container under ink, the solid accent kept for “Now”, then the soft accent, positive, caution, negative and critical containers under their own on-colours, so a scheme that sets the accent moves the two accent tags and nothing else. Last, the dashed tag for what is not settled yet, whose border is the scheme's outline role."
        title="Tag"
      >
        <View style={styles.row}>
          {TAG_TONES.map((tone) => (
            <Tag key={tone} tone={tone}>
              {TAG_WORDS[tone]}
            </Tag>
          ))}
          <Tag icon={CLOUD_UPLOAD} variant="dashed">
            Not sent yet
          </Tag>
        </View>
      </Section>

      <Section
        description="The scale and the tones, which is where a scheme's typeface and its semantic colour roles are read straight off."
        title="Text"
      >
        <Stack gap="sm">
          <Text variant="displaySmall">Headline</Text>
          <Text variant="headlineSmall">Headline</Text>
          <Text variant="titleLarge">Headline</Text>
          <Text variant="bodyLarge">Supporting line</Text>
          <Text variant="labelSmall">Label</Text>
        </Stack>
        <View style={styles.row}>
          <Text tone="primary">Primary</Text>
          <Text tone="muted">Muted</Text>
          <Text tone="positive">Positive</Text>
          <Text tone="negative">Negative</Text>
          <Text tone="error">Error</Text>
        </View>
      </Section>

      <Section
        description="Rows on Kanso's list row with their times in ink-muted mono and a status mark each; the done row before now folds behind a disclosure, and now is the one place the accent goes, a pill and a line across the day."
        title="Timeline"
      >
        <Timeline defaultEarlierExpanded now={TIMELINE_NOW}>
          <Timeline.Item
            state="done"
            supporting="Supporting line"
            time={TIMELINE_EARLIER}
          >
            First item
          </Timeline.Item>
          <Timeline.Item
            shape="square"
            state="late"
            supporting="Supporting line"
            time={TIMELINE_LATE}
          >
            Second item
          </Timeline.Item>
          <Timeline.Item
            shape="pill"
            supporting="Supporting line"
            time={TIMELINE_NEXT}
          >
            Third item
          </Timeline.Item>
        </Timeline>
      </Section>

      <Section
        description="The shared row again at two depths, with a caret on the row that opens and the caret's own width of indent under it."
        title="Tree"
      >
        <Card padding="none" variant="outlined">
          <Tree
            aria-label="Label"
            defaultExpandedKeys={LIST_SELECTION}
            defaultSelectedKeys={LIST_SELECTION}
            scrollEnabled={false}
            selectionMode="multiple"
          >
            <Tree.Item headline="First item" id="first" />
            <Tree.Item headline="Second item" id="second">
              <Tree.Item headline="Third item" id="third" />
            </Tree.Item>
          </Tree>
        </Card>
      </Section>

      <GroupHeading title="Status" />

      <Section
        description="Each tone is its soft fill under its on-soft text, with an icon that names it: caution's warning and critical's error in their bright colours, positive's check and info's mark in the text colour. The action is the ink button at its small size."
        title="InlineAlert"
      >
        <InlineAlert title="Late" tone="caution">
          · First item is past its due time.
        </InlineAlert>
        <InlineAlert title="Done" tone="positive">
          · Every item is complete.
        </InlineAlert>
        <InlineAlert title="Worth knowing" tone="info">
          · Second item moved to the next page.
        </InlineAlert>
        <InlineAlert
          action={SHOWCASE_RETRY}
          title="Couldn't save the file."
          tone="critical"
        >
          Check the connection and try again.
        </InlineAlert>
      </Section>

      <Section
        description="The morphing shape in accent on its own, at Kanso's 40 and 24, and on a container circle when contained."
        title="LoadingIndicator"
      >
        <View style={styles.row}>
          <LoadingIndicator aria-label="Label" />
          <LoadingIndicator aria-label="Label" size="sm" />
          <LoadingIndicator aria-label="Label" contained />
        </View>
      </Section>

      <Section
        description="The fill takes accent, ink, positive or negative on a container track, and each ranked tone says so in a word and a glyph as well. A segmented meter counts in figures, hatches a late item in caution and names it in a caution caption of its own, and the thick one marks its target."
        title="Meter"
      >
        <Meter label="Label" value={60} />
        <Meter caption="Supporting line" label="Label" tone="ink" value={60} />
        <Meter
          caption="Within range"
          label="Label"
          tone="positive"
          value={40}
        />
        <Meter
          caption="Over the limit"
          label="Label"
          tone="negative"
          value={94}
        />
        <Meter label="Label" late={1} maxValue={4} segments={4} value={2} />
        <Meter
          caption="Target 50%"
          label="Label"
          size="lg"
          target={50}
          tone="ink"
          value={64}
        />
      </Section>

      <Section
        description="The bar and the arc take accent and the track container, linear and circular, flat and wavy alike; the indeterminate line slides a bar across its track."
        title="ProgressIndicator"
      >
        <ProgressIndicator label="Label" showValue value={60} />
        <ProgressIndicator aria-label="Label" isIndeterminate />
        <ProgressIndicator aria-label="Label" shape="wavy" value={60} />
        <View style={styles.row}>
          <ProgressIndicator aria-label="Label" value={60} variant="circular" />
          <ProgressIndicator
            aria-label="Label"
            isIndeterminate
            variant="circular"
          />
          <ProgressIndicator
            aria-label="Label"
            shape="wavy"
            value={60}
            variant="circular"
          />
        </View>
      </Section>
      <Section
        description="The three states of a large ring: active, its arc in the accent over a container track with the accent pill; paused, its arc in ink with a pause glyph; done, the whole ring in ink with a check. The number is ink in the mono face and the words around it ink-muted, so a scheme that moves accent, ink, ink-muted or container moves the ring."
        title="ProgressRing"
      >
        <View style={styles.row}>
          <ProgressRing
            caption="Supporting line"
            label="Label"
            statusLabel="Active"
            value={44}
            valueLabel="01:00"
          />
          <ProgressRing
            caption="Supporting line"
            label="Label"
            status="paused"
            statusLabel="Paused"
            value={44}
            valueLabel="01:00"
          />
          <ProgressRing
            caption="Supporting line"
            label="Label"
            status="done"
            statusLabel="Done"
            valueLabel="02:00"
          />
        </View>
      </Section>

      <Section
        description="Bars and circles in surface-container-highest, the most emphasised container, in rows at the list's own heights, so the page's shape is drawn before what fills it."
        title="Skeleton"
      >
        <Skeleton>
          <Skeleton.Row leading={SKELETON_MARK} lines={2}>
            <Skeleton.Bar size="md" width="60%" />
            <Skeleton.Bar width="40%" />
          </Skeleton.Row>
        </Skeleton>
      </Section>

      <Section
        description="The four shapes, and the states: filled ink for done, outlined for next, accent for now, the one thing happening now, a caution hatch for late, a slash for missed, an ink-muted bar for skipped and a caution fill for something that needs attention, each said again in the label in ink-muted. The large marks hold a glyph in the colour their fill or outline sets."
        title="StatusMark"
      >
        <View style={styles.row}>
          <StatusMark shape="circle">First item · done</StatusMark>
          <StatusMark shape="pill" state="next">
            Second item · next
          </StatusMark>
          <StatusMark shape="diamond" state="late">
            Third item · late
          </StatusMark>
          <StatusMark shape="square" state="now">
            Fourth item · now
          </StatusMark>
          <StatusMark shape="square" state="missed">
            Fifth item · missed
          </StatusMark>
          <StatusMark shape="pill" state="skipped">
            Sixth item · skipped
          </StatusMark>
          <StatusMark shape="diamond" state="caution">
            Seventh item · needs attention
          </StatusMark>
          <StatusMark shape="circle" size="lg">
            Eighth item · done
          </StatusMark>
        </View>
        <View style={styles.row}>
          <StatusMark size="xl">First item · done</StatusMark>
          <StatusMark shape="pill" size="xl" state="now">
            Second item · now
          </StatusMark>
          <StatusMark shape="diamond" size="xl" state="late">
            Third item · late
          </StatusMark>
          <StatusMark shape="square" size="xl" state="missed">
            Fourth item · missed
          </StatusMark>
          <StatusMark shape="pill" size="xl" state="skipped">
            Fifth item · skipped
          </StatusMark>
          <StatusMark shape="diamond" size="xl" state="caution">
            Sixth item · needs attention
          </StatusMark>
        </View>
      </Section>

      <GroupHeading title="Feedback" />

      <Section
        description="One question over the screen, answered before going on. What the page pins is the trigger; the surface, the 28dp corner, the shadow, the scrim and the ink action are the scheme's."
        title="Dialog"
      >
        <View style={styles.row}>
          <Dialog>
            <Button variant="outlined">Open dialog</Button>
            <Dialog.Content role="alertdialog">
              <Dialog.Header>
                <Dialog.Title>Skip this item?</Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                It shows as skipped. You can add it later.
              </Dialog.Body>
              <Dialog.Footer>
                <Button slot="close" variant="text">
                  Cancel
                </Button>
                <Button slot="close" variant="filled">
                  Skip item
                </Button>
              </Dialog.Footer>
            </Dialog.Content>
          </Dialog>
        </View>
      </Section>

      <Section
        description="The four status marks and the title read Kanso's ink, the line its ink-muted and the t-section and t-body type steps, a done list's detail line ink-muted at t-body-small, and the button the accent, or the container for a status, that a scheme sets."
        title="EmptyState"
      >
        <Stack gap="lg">
          <EmptyState
            action={EMPTY_ACTION}
            description="Supporting line"
            title="Headline"
          />
          <EmptyState
            description="Supporting line"
            icon={EMPTY_ICON}
            size="inline"
          />
          <EmptyState description="Supporting line" kind="done" />
          <EmptyState
            description="Supporting line"
            detail={EMPTY_DETAIL}
            kind="done"
          />
          <EmptyState
            action={EMPTY_ACTION}
            description="Supporting line"
            kind="status"
            title="Headline"
          />
        </Stack>
      </Section>

      <Section
        description="The panel is anchored to the control that opened it, and takes its surface, corner and elevation from the same tokens the page does. A hovered popover holds what a tooltip cannot: its own buttons and links stay reachable while the pointer is inside it. The pressed one points at its trigger with an arrow drawn in the panel's own fill."
        title="Popover"
      >
        <View style={styles.row}>
          <Popover trigger="hover">
            <Button variant="outlined">Hover for a popover</Button>
            <Popover.Content>
              <Popover.Title>Headline</Popover.Title>
              <Popover.Description>
                A hovered popover holds what a tooltip cannot: its own buttons
                and links stay reachable while the pointer is inside it.
              </Popover.Description>
            </Popover.Content>
          </Popover>
          <Popover>
            <Button variant="outlined">Open popover</Button>
            <Popover.Content arrow>
              <Popover.Title>Headline</Popover.Title>
              <Popover.Description>
                The panel is anchored to the control that opened it, and takes
                its surface, corner and elevation from the same tokens the page
                does.
              </Popover.Description>
              <Stack direction="row" gap="sm" justify="end">
                <Button slot="close" variant="text">
                  Dismiss
                </Button>
              </Stack>
            </Popover.Content>
          </Popover>
        </View>
      </Section>

      <Section
        description="A short task over the screen, from the bottom on a phone and the side on a wide window. What the page pins is the trigger; the surface, the corner, the handle, the scrim and the ink action are the scheme's."
        title="Sheet"
      >
        <View style={styles.row}>
          <Sheet>
            <Button variant="outlined">Open sheet</Button>
            <Sheet.Content>
              <Sheet.Handle />
              <Sheet.Header>
                <Sheet.Title>Add an item</Sheet.Title>
                <IconButton aria-label="Close" slot="close">
                  {CLOSE}
                </IconButton>
              </Sheet.Header>
              <Sheet.Body>
                <TextField label="Label" />
              </Sheet.Body>
              <Sheet.Footer>
                <Button slot="close" variant="filled">
                  Add item
                </Button>
              </Sheet.Footer>
            </Sheet.Content>
          </Sheet>
        </View>
      </Section>

      <Section
        description="A message on Kanso's ink, its text in on-ink and its action and focus ring in accent-on-ink, with its corner and lift off the --kui-radius-kanso-* and --kui-shadow-kanso-* steps. It has no trigger of its own, so the page carries a button that shows one."
        title="Snackbar"
      >
        <View style={styles.row}>
          <Button onPress={showSnackbar} variant="tonal">
            Show a snackbar
          </Button>
          <Snackbar queue={SHOWCASE_MESSAGES} />
        </View>
      </Section>

      <Section
        description="Kanso's ink again, at the caption size, under the icon-only control it names."
        title="Tooltip"
      >
        <View style={styles.row}>
          <Tooltip label="Add">
            <IconButton aria-label="Add">{PLUS}</IconButton>
          </Tooltip>
        </View>
      </Section>

      <GroupHeading title="Navigation" />

      <Section
        description="The bar above is this component, at its medium size: a leading and a trailing icon button in ink at either end of the top bar, and Kanso's page head under them, the headline in the voice face over a muted subtitle, all on paper, so a scheme reaches it through paper, ink, ink-muted and the voice face. It is drawn there rather than here because it belongs at the top of the page."
        title="AppBar"
      />

      <Section
        description="The trail is ink-muted with its links underlined in the outline role, and the page you are on is ink at weight 600, so a scheme that moves ink, ink-muted or outline moves the trail."
        title="Breadcrumbs"
      >
        <Breadcrumbs aria-label="Label">
          <Breadcrumbs.Item href="/first">First item</Breadcrumbs.Item>
          <Breadcrumbs.Item href="/second">Second item</Breadcrumbs.Item>
          <Breadcrumbs.Item>Third item</Breadcrumbs.Item>
        </Breadcrumbs>
      </Section>

      <Section
        description="Items in ink on the Kanso surface with its 12px corner and shadow, icons in ink-muted, a divider hairline between the ones that belong apart, and a critical item last. The trigger is a button placed directly inside it."
        title="Menu"
      >
        <View style={styles.row}>
          <Menu>
            <Button variant="outlined">Open a menu</Button>
            <Menu.Content>
              <Menu.Item id="first">First item</Menu.Item>
              <Menu.Item id="second">Second item</Menu.Item>
              <Menu.Divider />
              <Menu.Item id="third" isCritical>
                Third item
              </Menu.Item>
            </Menu.Content>
          </Menu>
        </View>
      </Section>

      <Section
        description="Kanso's bar on the surface a scheme sets, a divider hairline along its top: the current destination's pill is ink with its icon in on-ink and its label ink at 700, every other in ink-muted, and a badge's ring is the bar's own surface."
        title="NavigationBar"
      >
        <NavigationBar selectedRoute="/first">
          <NavigationBar.Item href="/first" icon={DOT}>
            First item
          </NavigationBar.Item>
          <NavigationBar.Item
            badge={3}
            badgeLabel="3 new"
            href="/second"
            icon={SEARCH}
          >
            Second item
          </NavigationBar.Item>
          <NavigationBar.Item href="/third" icon={PLUS}>
            Third item
          </NavigationBar.Item>
        </NavigationBar>
      </Section>

      <Section
        description="Kanso's pane on the paper a scheme sets: the current row lifted onto the surface with its shadow and the accent selection bar, its label ink at 600, every other row in ink-muted, and a section headed in ink-muted."
        title="NavigationPane"
      >
        <NavigationPane aria-label="Fourth label" selectedRoute="/first">
          <NavigationPane.Item href="/first" icon={DOT}>
            First item
          </NavigationPane.Item>
          <NavigationPane.Item
            badge={3}
            badgeLabel="3 new"
            href="/second"
            icon={SEARCH}
          >
            Second item
          </NavigationPane.Item>
          <NavigationPane.Section title="Headline">
            <NavigationPane.Item href="/third" icon={PLUS} trailing="+01">
              Third item
            </NavigationPane.Item>
          </NavigationPane.Section>
        </NavigationPane>
      </Section>

      {/* oxlint-disable typescript/no-deprecated -- deprecated, and shown under each scheme for as long as it ships */}

      <Section
        description="The same destinations down the leading edge, collapsed and expanded, on the surface role a scheme sets."
        title="NavigationRail"
      >
        <View style={styles.rails}>
          <NavigationRail aria-label="Second label" selectedRoute="/first">
            <NavigationRail.Item href="/first" icon={DOT}>
              First item
            </NavigationRail.Item>
            <NavigationRail.Item href="/second" icon={SEARCH}>
              Second item
            </NavigationRail.Item>
          </NavigationRail>
          <NavigationRail
            aria-label="Third label"
            isExpanded
            selectedRoute="/first"
          >
            <NavigationRail.Item href="/first" icon={DOT}>
              First item
            </NavigationRail.Item>
            <NavigationRail.Item href="/second" icon={SEARCH}>
              Second item
            </NavigationRail.Item>
          </NavigationRail>
        </View>
      </Section>

      <Section
        description="The route you are on sits on a container of its own, and each depth indents by the caret's own width."
        title="NavigationTree"
      >
        <Card padding="none" variant="outlined">
          <NavigationTree
            aria-label="Label"
            scrollEnabled={false}
            selectedRoute="/second"
          >
            <NavigationTree.Item href="/first" id="first" label="First item">
              <NavigationTree.Item
                href="/second"
                id="second"
                label="Second item"
              />
            </NavigationTree.Item>
            <NavigationTree.Item href="/third" id="third" label="Third item" />
          </NavigationTree>
        </Card>
      </Section>
      {/* oxlint-enable typescript/no-deprecated */}

      <Section
        description="The selected tab's label and the 3dp indicator under it are ink, the other labels ink-muted, over a divider hairline, so a scheme reaches the bar through ink, ink-muted and divider and never through the accent. Each icon takes its tab's own colour."
        title="Tabs"
      >
        <Tabs defaultSelectedKey="First item">
          <Tabs.List aria-label="Sections">
            {TABS.map((tab) => (
              <Tabs.Tab id={tab} key={tab}>
                {tab}
              </Tabs.Tab>
            ))}
          </Tabs.List>
          {TABS.map((tab) => (
            <Tabs.Panel id={tab} key={tab} style={styles.panel}>
              <Text tone="muted" variant="bodyMedium">
                Supporting line
              </Text>
            </Tabs.Panel>
          ))}
        </Tabs>
        <Tabs defaultSelectedKey="First item">
          <Tabs.List aria-label="Sections">
            {TABS.map((tab) => (
              <Tabs.Tab icon={DOT} id={tab} key={tab}>
                {tab}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs>
      </Section>

      <GroupHeading title="Layout" />

      <Section
        description="It lays down a measure and a gutter and paints nothing, so what a scheme reaches here is the spacing."
        title="Container"
      >
        <Container maxInlineSize={360}>
          <Placeholder>
            The container centres its content on the measure it is given, and
            pads it by the margin the window&apos;s size asks for.
          </Placeholder>
        </Container>
      </Section>

      <Section
        description="A list pane beside a detail pane, laid down and painted by neither, so what a scheme reaches is the space between them. Below the expanded window size the list shows alone. The dashed outline is the page's own."
        title="ListDetail"
      >
        <ListDetail detail={LIST_DETAIL_DETAIL} list={LIST_DETAIL_LIST} />
      </Section>

      <Section
        description="One direction, one gap off the spacing scale, and nothing painted, so what a scheme reaches is the step between the boxes. The dashed outlines are the page's own."
        title="Stack"
      >
        <Stack direction="row" gap="md" wrap>
          <Placeholder>First item</Placeholder>
          <Placeholder>Second item</Placeholder>
          <Placeholder>Third item</Placeholder>
        </Stack>
      </Section>

      <Section
        description="The main pane takes what the supporting pane leaves from the expanded window size up, and the whole of the width below that. It paints nothing; the dashed outlines are the page's own."
        title="SupportingPane"
      >
        <SupportingPane
          main={SUPPORTING_PANE_MAIN}
          supporting={SUPPORTING_PANE_SUPPORTING}
        />
      </Section>
    </Page>
  )
}

// The page shows what a snackbar looks like rather than what its action does,
// so the action does nothing.
function showSnackbar() {
  SHOWCASE_MESSAGES.add('First item saved', {
    action: { label: 'Undo', onPress: removeNothing },
  })
}

function Wrapper({ children }: { readonly children: ReactNode }) {
  const styles = stylesOf(useTheme())

  return <View style={styles.wrapper}>{children}</View>
}

export type { ShowcaseProps }

export default Showcase
