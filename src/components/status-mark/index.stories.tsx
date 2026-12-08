import type { Meta, StoryObj } from '@storybook/react'

import { StyleSheet, View } from 'react-native'

import type { StatusMarkShape, StatusMarkSize, StatusMarkState } from '.'

import { StatusMark } from '.'
import { ClockGlyph, WarningGlyph } from '../../glyphs'
import { useTheme } from '../../theme/scope'
import { themedStyles } from '../../theme/styles'
import { largeText, rightToLeft } from '../../theming/samples'

const stylesOf = themedStyles(({ spacing }) =>
  StyleSheet.create({
    column: {
      alignItems: 'flex-start',
      gap: spacing.kansoMd,
    },
    grid: {
      alignItems: 'flex-start',
      gap: spacing.kansoLg,
    },
    row: {
      alignItems: 'center',
      flexDirection: 'row',
      gap: spacing.kansoMd,
    },
    size: {
      gap: spacing.kansoSm,
    },
  }),
)

const SHAPES = [
  'circle',
  'pill',
  'diamond',
  'square',
] as const satisfies readonly StatusMarkShape[]

const SIZES = ['md', 'lg', 'xl'] as const satisfies readonly StatusMarkSize[]

const STATES = [
  'done',
  'next',
  'now',
  'late',
  'missed',
  'skipped',
  'caution',
] as const satisfies readonly StatusMarkState[]

// A product's own glyphs, which read the slot's colour and size.
const CLOCK = <ClockGlyph />
const WARNING = <WarningGlyph />

const meta = {
  args: {
    children: 'First item · done',
  },
  component: StatusMark,
  title: 'Components/StatusMark',
} satisfies Meta<typeof StatusMark>

type Story = StoryObj<typeof meta>

const Default: Story = {}

// The shape is the type: a product maps its own four types to these and
// keeps the mapping everywhere.
const Shapes: Story = {
  render: function Render() {
    return (
      <View style={stylesOf(useTheme()).column}>
        <StatusMark shape="circle">First item</StatusMark>
        <StatusMark shape="pill">Second item</StatusMark>
        <StatusMark shape="diamond">Third item</StatusMark>
        <StatusMark shape="square">Fourth item</StatusMark>
      </View>
    )
  },
}

// The drawing is the state, and the label says it in words, since done, now
// and caution differ in colour alone.
const States: Story = {
  render: function Render() {
    return (
      <View style={stylesOf(useTheme()).column}>
        <StatusMark state="done">First item · done</StatusMark>
        <StatusMark state="next">Second item · next</StatusMark>
        <StatusMark state="now">Third item · now</StatusMark>
        <StatusMark state="late">Fourth item · late</StatusMark>
        <StatusMark state="missed">Fifth item · missed</StatusMark>
        <StatusMark state="skipped">Sixth item · skipped</StatusMark>
        <StatusMark state="caution">Seventh item · needs attention</StatusMark>
      </View>
    )
  },
}

// The large marks, for a legend, a key or an empty state.
const Large: Story = {
  render: function Render() {
    return (
      <View style={stylesOf(useTheme()).column}>
        <StatusMark shape="circle" size="lg" state="now">
          First item · now
        </StatusMark>
        <StatusMark shape="pill" size="lg" state="next">
          Second item · next
        </StatusMark>
        <StatusMark shape="diamond" size="lg" state="late">
          Third item · late
        </StatusMark>
        <StatusMark shape="square" size="lg">
          Fourth item · done
        </StatusMark>
      </View>
    )
  },
}

// The 24dp marks that hold a glyph, each state's own: a check for done, a
// cross for missed and a minus for skipped. Late's hatch holds none.
const ExtraLarge: Story = {
  render: function Render() {
    return (
      <View style={stylesOf(useTheme()).column}>
        <StatusMark size="xl" state="done">
          First item · done
        </StatusMark>
        <StatusMark size="xl" state="next">
          Second item · next
        </StatusMark>
        <StatusMark shape="pill" size="xl" state="now">
          Third item · now
        </StatusMark>
        <StatusMark shape="diamond" size="xl" state="late">
          Fourth item · late
        </StatusMark>
        <StatusMark shape="square" size="xl" state="missed">
          Fifth item · missed
        </StatusMark>
        <StatusMark shape="pill" size="xl" state="skipped">
          Sixth item · skipped
        </StatusMark>
        <StatusMark shape="diamond" size="xl" state="caution">
          Seventh item · needs attention
        </StatusMark>
      </View>
    )
  },
}

// A product's own glyph in place of the state's, drawn in the slot's colour
// and size, and `null` for a mark with none.
const OwnGlyph: Story = {
  render: function Render() {
    return (
      <View style={stylesOf(useTheme()).column}>
        <StatusMark glyph={CLOCK} size="xl" state="now">
          First item · now
        </StatusMark>
        <StatusMark glyph={CLOCK} shape="pill" size="xl" state="next">
          Second item · next
        </StatusMark>
        <StatusMark glyph={WARNING} shape="diamond" size="xl" state="caution">
          Third item · needs attention
        </StatusMark>
        <StatusMark glyph={null} shape="square" size="xl">
          Fourth item · done
        </StatusMark>
      </View>
    )
  },
}

// Every shape in every state at the three sizes, a row a state, each row's
// last mark labelled with its state's word. Shape and state are independent,
// so any pairing a product makes is here.
function Grid() {
  const styles = stylesOf(useTheme())

  return (
    <View style={styles.grid}>
      {SIZES.map((size) => (
        <View key={size} style={styles.size}>
          {STATES.map((state) => (
            <View key={state} style={styles.row}>
              {SHAPES.map((shape) => (
                <StatusMark key={shape} shape={shape} size={size} state={state}>
                  {shape === 'square' ? `${size} · ${state}` : false}
                </StatusMark>
              ))}
            </View>
          ))}
        </View>
      ))}
    </View>
  )
}

const AllMarks: Story = {
  render: () => <Grid />,
}

// The same marks in the dark scheme, pinned whatever the toolbar says, so the
// accessibility check reads them there too.
const AllMarksDark: Story = {
  globals: { theme: 'dark' },
  render: () => <Grid />,
}

// Under the sample product colour, where `now` takes the product's accent.
const AllMarksProductColor: Story = {
  globals: { theme: 'violet-light' },
  render: () => <Grid />,
}

// Right to left the label moves to the mark's other side, and the mark keeps
// its drawing: the stroke still runs from the top right, and the glyphs are
// not turned over.
const RightToLeft: Story = {
  decorators: [rightToLeft],
  render: function Render() {
    return (
      <View style={stylesOf(useTheme()).column}>
        <StatusMark state="missed">First item · missed</StatusMark>
        <StatusMark shape="diamond" state="late">
          Second item · late
        </StatusMark>
        <StatusMark size="xl">Third item · done</StatusMark>
        <StatusMark shape="square" size="xl" state="missed">
          Fourth item · missed
        </StatusMark>
      </View>
    )
  },
}

// At a large text size the label grows and wraps, and the mark and its glyph
// keep their size.
const LargeText: Story = {
  decorators: [largeText],
  render: function Render() {
    return (
      <View style={stylesOf(useTheme()).column}>
        <StatusMark state="skipped">First item · skipped</StatusMark>
        <StatusMark size="xl">Second item · done</StatusMark>
        <StatusMark shape="pill" size="xl" state="skipped">
          Third item · skipped
        </StatusMark>
      </View>
    )
  },
}

export {
  AllMarks,
  AllMarksDark,
  AllMarksProductColor,
  Default,
  ExtraLarge,
  Large,
  LargeText,
  OwnGlyph,
  RightToLeft,
  Shapes,
  States,
}

export default meta
