import type { Decorator, Meta, StoryObj } from '@storybook/react'
import type { ReactNode } from 'react'

import { StyleSheet, View } from 'react-native'

import { Button } from '.'
import { PlusGlyph } from '../../glyphs'
import { CloudOffSample } from '../../theming/sample-glyphs'
import { atWidth, largeText, rightToLeft } from '../../theming/samples'
import { Stack } from '../stack'
import { Text } from '../text'

const SIZES = ['xs', 'md', 'lg'] as const

// The default first, then Kanso's highlight, then by how much weight each
// pulls, with the destructive one last. `elevated` is deprecated, and has a
// story of its own.
const VARIANTS = [
  'filled',
  'accent',
  'tonal',
  'outlined',
  'text',
  'critical',
] as const

// The variants a toggle takes, each shown off and on.
const TOGGLE_VARIANTS = ['filled', 'tonal', 'outlined'] as const

const styles = StyleSheet.create({
  // Holds each story's buttons at their own width rather than stretching
  // them across the canvas, as any view in a React Native column is.
  hug: {
    alignItems: 'flex-start',
  },
  // Narrower than the long labels on one line, so they wrap.
  narrow: {
    maxWidth: '100%',
    width: 240,
  },
})

// A column that stretches what it holds, as a form's footer or a sheet's
// actions do, and narrower than the long label.
function Column({ children }: { readonly children: ReactNode }) {
  return (
    <Stack gap="lg" style={styles.narrow}>
      {children}
    </Stack>
  )
}

// The library's own plus, which reads the colour and size the button's slot
// hands it through useIconStyle(), as an app's own icon does. Hoisted so it is
// one stable element per render, which is what react-perf's no-jsx-as-prop is
// after.
const PLUS = <PlusGlyph />
const CLOUD_OFF = <CloudOffSample />

const Hugged: Decorator = (Story) => (
  <View style={styles.hug}>
    <Story />
  </View>
)

const meta = {
  args: {
    children: 'Label',
  },
  component: Button,
  decorators: [Hugged],
  title: 'Actions/Button',
} satisfies Meta<typeof Button>

type Story = StoryObj<typeof meta>

const Default: Story = {}

// Deprecated: Kanso draws no raised button, so this is its raised layer, an
// ink label on the surface at Kanso's first shadow.
const Elevated: Story = {
  args: { variant: 'elevated' },
}

// The label is kept in place while the ring shows, so the button stays the
// width it was, and the ring takes the label's colour on each variant.
const Pending: Story = {
  render: () => (
    <Stack direction="row" gap="md" wrap>
      {VARIANTS.map((variant) => (
        <Button isPending key={variant} variant={variant}>
          Label
        </Button>
      ))}
    </Stack>
  ),
}

// The ring at Kanso's 24dp in the extra-small, medium and large buttons, on
// the ink fill and on the accent fill, so its fit in the 32dp button and its
// colour on each fill can be read side by side.
const PendingSizes: Story = {
  render: () => (
    <Stack gap="md">
      {(['filled', 'accent'] as const).map((variant) => (
        <Stack align="center" direction="row" gap="md" key={variant} wrap>
          {(['xs', 'md', 'lg'] as const).map((size) => (
            <Button isPending key={size} size={size} variant={variant}>
              Label
            </Button>
          ))}
        </Stack>
      ))}
    </Stack>
  ),
}

const Square: Story = {
  args: { shape: 'square' },
}

// Each toggle off and then on. Selecting one changes its container, turns
// its label bold at a width it holds either way, and trades the pill for the
// square corner: filled fills ink, outlined turns its edge ink, and tonal
// lifts to the surface inside an ink edge.
const Toggle: Story = {
  render: () => (
    <Stack direction="row" gap="lg" wrap>
      {TOGGLE_VARIANTS.map((variant) => (
        <Stack direction="row" gap="sm" key={variant}>
          <Button defaultSelected={false} variant={variant}>
            Label
          </Button>
          <Button defaultSelected variant={variant}>
            Label
          </Button>
        </Stack>
      ))}
    </Stack>
  ),
}

// Every variant at rest, then disabled with the reason beside them: Kanso's
// Button page asks for one, since a disabled button that does not say why
// leaves a reader nothing to do. Disabled is Kanso's one look for every
// variant, ink at 12% behind a label at 38%, over whatever the button sits
// on. The selected toggle keeps the corner it takes once selected, which is
// how its state still reads.
const Variants: Story = {
  render: () => (
    <Stack gap="lg">
      <Stack direction="row" gap="md" wrap>
        {VARIANTS.map((variant) => (
          <Button key={variant} variant={variant}>
            Label
          </Button>
        ))}
      </Stack>
      <Stack gap="sm">
        <Stack direction="row" gap="md" wrap>
          {VARIANTS.map((variant) => (
            <Button
              accessibilityHint="Add a title to save"
              isDisabled
              key={variant}
              variant={variant}
            >
              Save
            </Button>
          ))}
          <Button
            accessibilityHint="Add a title to save"
            defaultSelected
            isDisabled
            variant="tonal"
          >
            Save
          </Button>
        </Stack>
        <Text tone="muted">Add a title to save</Text>
      </Stack>
    </Stack>
  ),
}

// A filled button over an outlined one with the same label at each size,
// which come out one width: the outlined edge is drawn inside the padding
// rather than beside it, so a row mixing the two lines up.
const OutlinedBesideFilled: Story = {
  render: () => (
    <Stack align="end" direction="row" gap="lg" wrap>
      {SIZES.map((size) => (
        <Stack align="start" gap="sm" key={size}>
          <Button size={size} variant="filled">
            Label
          </Button>
          <Button size={size} variant="outlined">
            Label
          </Button>
        </Stack>
      ))}
    </Stack>
  ),
}

// An icon before the label at each of the three sizes: Kanso's 20dp, and
// 24dp at `lg`, with the size's gap before the label.
const WithIcon: Story = {
  render: (args) => (
    <Stack align="end" direction="row" gap="lg" wrap>
      {SIZES.map((size) => (
        <Button {...args} icon={PLUS} key={size} size={size} />
      ))}
    </Stack>
  ),
}

// A label too long for the row wraps, as a translation often does at a
// phone's width, and the container grows to hold every line rather than
// keeping its height. A label on one line still draws the size's own height.
const LongLabels: Story = {
  render: () => (
    <Column>
      <Stack align="start" gap="lg">
        <Button variant="filled">
          A label long enough that it wraps onto more lines than one
        </Button>
        <Button variant="tonal">
          A label long enough that it wraps onto more lines than one
        </Button>
        <Button variant="outlined">
          A label long enough that it wraps onto more lines than one
        </Button>
      </Stack>
    </Column>
  ),
}

// A button stretched by the column it sits in, as any view in a React Native
// column is unless the column says otherwise. The label sits in the middle
// either way, and a link wraps its lines centred, as the button form does.
const FullWidth: Story = {
  render: () => (
    <Column>
      <Button variant="filled">Label</Button>
      <Button href="/label" variant="outlined">
        A label long enough that it wraps onto more lines than one
      </Button>
    </Column>
  ),
}

// Unavailable rather than disabled: each button says why after its label,
// stays reachable and is read with the reason after its name, and takes no
// press. One look for every variant, over no fill inside a dashed edge, so
// the state does not rest on colour; the first carries a glyph, as an action
// that needs a connection does.
const Unavailable: Story = {
  render: () => (
    <Stack direction="row" gap="md" wrap>
      <Button icon={CLOUD_OFF} unavailableReason="Needs a connection">
        Search
      </Button>
      {VARIANTS.map((variant) => (
        <Button
          key={variant}
          unavailableReason="Needs a connection"
          variant={variant}
        >
          Save
        </Button>
      ))}
    </Stack>
  ),
}

// A reason longer than a phone's column has room for beside its label: the
// reason wraps onto a line of its own inside the dashed edge, and the button
// grows to hold it rather than cutting it off.
const UnavailableLongWords: Story = {
  decorators: [atWidth('phone')],
  render: () => (
    <Stack align="start" gap="md">
      <Button icon={CLOUD_OFF} unavailableReason="Needs a connection">
        Invite link
      </Button>
      <Button
        icon={CLOUD_OFF}
        unavailableReason="Waiting for a connection to come back before it can be sent"
        variant="outlined"
      >
        Send the invitation
      </Button>
    </Stack>
  ),
}

// Right to left, the glyph at the start edge, which is the right, and the
// reason after the label, to its left.
const UnavailableRightToLeft: Story = {
  decorators: [rightToLeft],
  render: () => (
    <Stack direction="row" gap="md" wrap>
      <Button icon={CLOUD_OFF} unavailableReason="Needs a connection">
        Search
      </Button>
      <Button unavailableReason="Needs a connection" variant="tonal">
        Save
      </Button>
    </Stack>
  ),
}

// At a large text size the button grows with its words, and the reason
// wraps onto a line of its own rather than being cut off.
const UnavailableLargeText: Story = {
  decorators: [atWidth('phone'), largeText],
  render: () => (
    <Stack align="start" gap="md">
      <Button icon={CLOUD_OFF} unavailableReason="Needs a connection">
        Search
      </Button>
      <Button unavailableReason="Needs a connection" variant="outlined">
        Invite link
      </Button>
    </Stack>
  ),
}

export {
  Default,
  Elevated,
  FullWidth,
  LongLabels,
  OutlinedBesideFilled,
  Pending,
  PendingSizes,
  Square,
  Toggle,
  Unavailable,
  UnavailableLargeText,
  UnavailableLongWords,
  UnavailableRightToLeft,
  Variants,
  WithIcon,
}

export default meta
