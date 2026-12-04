import type { Meta, StoryObj } from '@storybook/react'

import { LoadingIndicator } from '.'

const meta = {
  args: {
    'aria-label': 'Label',
  },
  component: LoadingIndicator,
  title: 'Components/LoadingIndicator',
} satisfies Meta<typeof LoadingIndicator>

type Story = StoryObj<typeof meta>

// On its container disc, as drawn over content.
const Contained: Story = {
  args: {
    contained: true,
  },
}

const Default: Story = {}

// Kanso's small spinner, for a row or a button.
const Small: Story = {
  args: {
    size: 'sm',
  },
}

export { Contained, Default, Small }

export default meta
