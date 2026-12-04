import type { Meta, StoryObj } from '@storybook/react'

import { StyleSheet, View } from 'react-native'

import { StatusMark } from '.'
import { useTheme } from '../../theme/scope'
import { themedStyles } from '../../theme/styles'

const stylesOf = themedStyles(({ spacing }) =>
  StyleSheet.create({
    column: {
      alignItems: 'flex-start',
      gap: spacing.kansoMd,
    },
  }),
)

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

// The fill is the state, and the label says it in words, since done, late
// and now differ in colour alone.
const States: Story = {
  render: function Render() {
    return (
      <View style={stylesOf(useTheme()).column}>
        <StatusMark state="done">First item · done</StatusMark>
        <StatusMark state="next">Second item · next</StatusMark>
        <StatusMark state="late">Third item · late</StatusMark>
        <StatusMark state="now">Fourth item · now</StatusMark>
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

export { Default, Large, Shapes, States }

export default meta
