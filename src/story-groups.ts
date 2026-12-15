// The groups the Storybook sidebar files components under, which are the
// groups https://design.kansolabs.org/components sorts the library into, in
// its order, with Layout after them for the components that arrange others.
// The names, the order and every shared component's group are kanso-ui's, in
// its src/story-groups.ts, so the two libraries file a component alike.
// Storybook material rather than library API: nothing under `src/index.ts`
// reaches this module.
//
// A component story's title is `<Group>/<Component>`, with the group at the
// top level of the sidebar, the showcase draws its section under the same
// group, and `STORY_SECTIONS` is the order every top-level entry takes. Both
// Storybooks' `main.ts` hand that order to Storybook as `storySorts`, which
// Node evaluates, so it is read from here rather than restated, and
// `src/story-groups.test.ts` holds the stories and the showcase to this file.

/** The groups a component can belong to, in the sidebar's order. */
const COMPONENT_GROUPS = [
  'Actions',
  'Selection',
  'Inputs',
  'Content',
  'Status',
  'Feedback',
  'Navigation',
  'Layout',
] as const

type ComponentGroup = (typeof COMPONENT_GROUPS)[number]

/**
 * Every top-level entry of the sidebar, in order: the pages that are not about
 * one component around the component groups.
 */
const STORY_SECTIONS = [
  'Foundations',
  ...COMPONENT_GROUPS,
  'Theming',
  'Privacy',
] as const

/**
 * The group of every component, keyed by the name its story title and its
 * showcase section carry, the PascalCase of its directory under
 * `src/components`. A new component takes an entry here, the group kanso-ui
 * gives it when both libraries have it, and its story the title
 * `<Group>/<Component>`.
 */
const COMPONENT_GROUP: Readonly<Partial<Record<string, ComponentGroup>>> = {
  AppBar: 'Navigation',
  Autocomplete: 'Inputs',
  Avatar: 'Content',
  Badge: 'Content',
  BarChart: 'Content',
  Breadcrumbs: 'Navigation',
  Button: 'Actions',
  ButtonGroup: 'Actions',
  Calendar: 'Inputs',
  Card: 'Content',
  Carousel: 'Content',
  Checkbox: 'Selection',
  CheckboxGroup: 'Selection',
  Chip: 'Selection',
  ChipGroup: 'Selection',
  Code: 'Content',
  ColorArea: 'Inputs',
  ColorField: 'Inputs',
  ColorPicker: 'Inputs',
  ColorSlider: 'Inputs',
  ColorSwatch: 'Content',
  ColorSwatchPicker: 'Selection',
  ColorWheel: 'Inputs',
  ComboBox: 'Inputs',
  Container: 'Layout',
  CopyField: 'Inputs',
  Currency: 'Content',
  DateField: 'Inputs',
  DatePicker: 'Inputs',
  DateRangePicker: 'Inputs',
  Dialog: 'Feedback',
  Disclosure: 'Content',
  DisclosureGroup: 'Content',
  Divider: 'Content',
  DropZone: 'Inputs',
  EmptyState: 'Feedback',
  Fab: 'Actions',
  FabMenu: 'Actions',
  Feed: 'Content',
  Form: 'Inputs',
  GlyphPicker: 'Selection',
  Highlight: 'Content',
  IconButton: 'Actions',
  InlineAlert: 'Status',
  Keycap: 'Content',
  KeyValueList: 'Content',
  Link: 'Actions',
  List: 'Content',
  ListBox: 'Selection',
  ListDetail: 'Layout',
  ListItem: 'Content',
  LoadingIndicator: 'Status',
  Menu: 'Navigation',
  Meter: 'Status',
  NavigationBar: 'Navigation',
  NavigationPane: 'Navigation',
  NavigationRail: 'Navigation',
  NavigationTree: 'Navigation',
  NumberField: 'Inputs',
  Popover: 'Feedback',
  ProductIcon: 'Content',
  ProgressIndicator: 'Status',
  ProgressRing: 'Status',
  RadioGroup: 'Selection',
  RangeCalendar: 'Inputs',
  ReorderableList: 'Content',
  SearchField: 'Inputs',
  SearchView: 'Inputs',
  SegmentedControl: 'Selection',
  Select: 'Inputs',
  Sheet: 'Feedback',
  Skeleton: 'Status',
  Slider: 'Selection',
  Snackbar: 'Feedback',
  SplitButton: 'Actions',
  SpotlightCard: 'Content',
  Stack: 'Layout',
  StatusMark: 'Status',
  SupportingPane: 'Layout',
  SwipeActions: 'Actions',
  Switch: 'Selection',
  Table: 'Content',
  Tabs: 'Navigation',
  Tag: 'Content',
  Text: 'Content',
  TextArea: 'Inputs',
  TextField: 'Inputs',
  TimeField: 'Inputs',
  Timeline: 'Content',
  TimePicker: 'Inputs',
  TokenField: 'Inputs',
  Toolbar: 'Actions',
  Tooltip: 'Feedback',
  Tree: 'Content',
}

export type { ComponentGroup }

export { COMPONENT_GROUP, COMPONENT_GROUPS, STORY_SECTIONS }
