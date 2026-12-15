import type { Decorator, Meta, StoryObj } from '@storybook/react'

import { StyleSheet, View } from 'react-native'

import { IconButton } from '.'
import { PlusGlyph, SearchGlyph } from '../../glyphs'
import { CloudOffSample } from '../../theming/sample-glyphs'
import { largeText, rightToLeft } from '../../theming/samples'
import { Button } from '../button'
import { Stack } from '../stack'

const SIZES = ['xs', 'md', 'lg'] as const

const VARIANTS = ['standard', 'outlined', 'tonal', 'filled'] as const

const styles = StyleSheet.create({
  // Holds each story's buttons at their own size rather than in a stretched
  // row, as the button stories do.
  hug: {
    alignItems: 'flex-start',
  },
})

// The library's own plus, which reads the colour and size the button hands it
// through useIconStyle(), as an app's own icon does. Hoisted so it is one
// stable element per render, which is what react-perf's no-jsx-as-prop is
// after.
const PLUS = <PlusGlyph />
const SEARCH = <SearchGlyph />
const CLOUD_OFF = <CloudOffSample />

const Hugged: Decorator = (Story) => (
  <View style={styles.hug}>
    <Story />
  </View>
)

const meta = {
  args: {
    'aria-label': 'Add',
    children: PLUS,
  },
  component: IconButton,
  decorators: [Hugged],
  title: 'Actions/IconButton',
} satisfies Meta<typeof IconButton>

type Story = StoryObj<typeof meta>

const Default: Story = {}

const Outlined: Story = {
  args: { variant: 'outlined' },
}

// The ring takes the icon's place, at Kanso's 24dp and in the icon's colour.
const Pending: Story = {
  args: { isPending: true },
}

// The ring at Kanso's 24dp in the extra-small, medium and large buttons, on
// the standard button and on a selected filled toggle, so its fit in the 32dp
// button can be read beside the larger two.
const PendingSizes: Story = {
  render: () => (
    <Stack gap="md">
      {(['standard', 'filled'] as const).map((variant) => (
        <Stack align="center" direction="row" gap="md" key={variant}>
          {SIZES.map((size) => (
            <IconButton
              aria-label="Add"
              defaultSelected={variant === 'filled' ? true : undefined}
              isPending
              key={size}
              size={size}
              variant={variant}
            >
              {PLUS}
            </IconButton>
          ))}
        </Stack>
      ))}
    </Stack>
  ),
}

// A filled toggle, unselected: the ink icon on `container`, rather than the
// plain filled button's ink, which would already look selected.
const Toggle: Story = {
  args: { defaultSelected: false, variant: 'filled' },
}

// The same toggle selected, filled ink and at the squarer corner.
const ToggleSelected: Story = {
  args: { defaultSelected: true, variant: 'filled' },
}

// A toggle whose new state is still being saved: the ring takes the icon's
// place, and a press changes nothing until the call site clears `isPending`.
const TogglePending: Story = {
  args: { defaultSelected: true, isPending: true, variant: 'filled' },
}

// The four variants, then each as a toggle unselected and then selected,
// then each disabled. A selected toggle keeps its variant: filled fills ink,
// outlined turns its ring ink, tonal lifts inside an ink edge, and standard
// turns its muted icon ink, each at the squarer corner.
const Variants: Story = {
  render: () => (
    <Stack gap="lg">
      <Stack direction="row" gap="md" wrap>
        {VARIANTS.map((variant) => (
          <IconButton aria-label="Add" key={variant} variant={variant}>
            {PLUS}
          </IconButton>
        ))}
      </Stack>
      <Stack direction="row" gap="md" wrap>
        {VARIANTS.map((variant) => (
          <IconButton
            aria-label="Add"
            defaultSelected={false}
            key={variant}
            variant={variant}
          >
            {PLUS}
          </IconButton>
        ))}
      </Stack>
      <Stack direction="row" gap="md" wrap>
        {VARIANTS.map((variant) => (
          <IconButton
            aria-label="Add"
            defaultSelected
            key={variant}
            variant={variant}
          >
            {PLUS}
          </IconButton>
        ))}
      </Stack>
      <Stack direction="row" gap="md" wrap>
        {VARIANTS.map((variant) => (
          <IconButton
            aria-label="Add"
            isDisabled
            key={variant}
            variant={variant}
          >
            {PLUS}
          </IconButton>
        ))}
      </Stack>
    </Stack>
  ),
}

// Each size beside a button of the same size, which the two share their
// heights for, so a row mixing them lines up.
const BesideButton: Story = {
  render: () => (
    <Stack gap="lg">
      {SIZES.map((size) => (
        <Stack align="center" direction="row" gap="md" key={size}>
          <IconButton aria-label="Add" size={size} variant="tonal">
            {PLUS}
          </IconButton>
          <Button icon={PLUS} size={size} variant="tonal">
            Label
          </Button>
        </Stack>
      ))}
    </Stack>
  ),
}

// Unavailable rather than disabled, on every variant: each stays reachable,
// is read with the reason after its name, and takes no press, drawn over no
// fill inside a dashed ring. An icon has no room for words, so a pointer
// resting on one, or a press held on it, opens a tooltip with its name and
// the reason, "Search · Needs a connection".
const Unavailable: Story = {
  render: () => (
    <Stack direction="row" gap="md" wrap>
      {VARIANTS.map((variant) => (
        <IconButton
          aria-label="Search"
          key={variant}
          unavailableReason="Needs a connection"
          variant={variant}
        >
          {SEARCH}
        </IconButton>
      ))}
    </Stack>
  ),
}

// An unavailable icon button beside an unavailable button, right to left:
// the row runs from the right, and the button's glyph and reason mirror.
const UnavailableRightToLeft: Story = {
  decorators: [rightToLeft],
  render: () => (
    <Stack align="center" direction="row" gap="md" wrap>
      <IconButton aria-label="Search" unavailableReason="Needs a connection">
        {SEARCH}
      </IconButton>
      <Button icon={CLOUD_OFF} unavailableReason="Needs a connection">
        Search
      </Button>
    </Stack>
  ),
}

// At a large text size the icon button keeps its 40dp circle, since it holds
// no words, while the button beside it grows with its label and reason.
const UnavailableLargeText: Story = {
  decorators: [largeText],
  render: () => (
    <Stack align="center" direction="row" gap="md" wrap>
      <IconButton aria-label="Search" unavailableReason="Needs a connection">
        {SEARCH}
      </IconButton>
      <Button icon={CLOUD_OFF} unavailableReason="Needs a connection">
        Search
      </Button>
    </Stack>
  ),
}

export {
  BesideButton,
  Default,
  Outlined,
  Pending,
  PendingSizes,
  Toggle,
  TogglePending,
  ToggleSelected,
  Unavailable,
  UnavailableLargeText,
  UnavailableRightToLeft,
  Variants,
}

export default meta
