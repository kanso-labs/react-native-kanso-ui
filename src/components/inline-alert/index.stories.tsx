import type { Meta, StoryObj } from '@storybook/react'

import { useCallback, useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { InlineAlert } from '.'
import { ClockGlyph } from '../../glyphs'
import { useTheme } from '../../theme/scope'
import { themedStyles } from '../../theme/styles'
import { Button } from '../button'

const stylesOf = themedStyles(({ spacing }) =>
  StyleSheet.create({
    column: {
      alignItems: 'stretch',
      gap: spacing.kansoMd,
      maxWidth: 520,
    },
  }),
)

const styles = StyleSheet.create({
  start: { alignItems: 'flex-start' },
})

const meta = {
  args: {
    children: 'Supporting line.',
    title: 'Worth knowing',
  },
  component: InlineAlert,
  title: 'Components/InlineAlert',
} satisfies Meta<typeof InlineAlert>

type Story = StoryObj<typeof meta>

const Default: Story = {}

// Each tone names itself in its icon and its lead as well as its colour.
const Tones: Story = {
  render: function Render() {
    return (
      <View style={stylesOf(useTheme()).column}>
        <InlineAlert title="Late" tone="caution">
          · First item is past its due time.
        </InlineAlert>
        <InlineAlert title="Done" tone="positive">
          · Every item is complete.
        </InlineAlert>
        <InlineAlert title="Worth knowing" tone="info">
          · Second item moved to the next page.
        </InlineAlert>
        <InlineAlert title="Couldn't save the file." tone="critical">
          Check the connection and try again.
        </InlineAlert>
      </View>
    )
  },
}

// The one action that fixes it, the ink button at the end of the line.
const WithAction: Story = {
  args: {
    action: { label: 'Try again' },
    children: 'Check the connection and try again.',
    title: "Couldn't save the file.",
    tone: 'critical',
  },
}

// Added after the screen opened, so it is live: pressing the action fixes
// what it says, and the alert turns positive with no action left, sending
// focus to its words from the button that went rather than dropping it.
function FixedByItsActionStory() {
  const [shown, setShown] = useState(false)
  const [fixed, setFixed] = useState(false)
  const show = useCallback(() => {
    setShown(true)
    setFixed(false)
  }, [])
  const retry = useMemo(
    () => ({
      label: 'Try again',
      onPress: () => {
        setFixed(true)
      },
    }),
    [],
  )

  return (
    <View style={stylesOf(useTheme()).column}>
      <View style={styles.start}>
        <Button onPress={show} variant="outlined">
          Show the alert
        </Button>
      </View>
      {shown ? (
        fixed ? (
          <InlineAlert live title="Saved" tone="positive">
            · The file is up to date.
          </InlineAlert>
        ) : (
          <InlineAlert
            action={retry}
            live
            title="Couldn't save the file."
            tone="critical"
          >
            Check the connection and try again.
          </InlineAlert>
        )
      ) : null}
    </View>
  )
}

const FixedByItsAction: Story = {
  render: () => <FixedByItsActionStory />,
}

// A closer icon in the same tone, drawn in the tone's box and colour.
const WithItsOwnIcon: Story = {
  args: {
    children: '· First item is past its due time.',
    icon: <ClockGlyph />,
    title: 'Late',
    tone: 'caution',
  },
}

export { Default, FixedByItsAction, Tones, WithAction, WithItsOwnIcon }

export default meta
