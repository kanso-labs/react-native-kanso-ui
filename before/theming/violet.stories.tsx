// The sample product colour, kanso-ui-core's violet, which is no demo scheme
// but a product theme: `ThemeScope` with `productTheme`, over either of the
// library's two schemes, as an app brings its own colour. The Theme toolbar
// offers both, and this is the page that shows them, so each story pins one
// with `globals`, which beats the toolbar, as the schemes' files do.
//
// The page runs the accessibility check every story gets, which is what holds
// the product's pairs to AA in both schemes.

import type { Meta, StoryObj } from '@storybook/react'

import Showcase from './showcase'

const meta = {
  args: { name: 'violet-light' },
  component: Showcase,
  tags: ['!autodocs'],
  title: 'Theming/Violet',
} satisfies Meta<typeof Showcase>

type Story = StoryObj<typeof meta>

const Light: Story = {
  globals: { theme: 'violet-light' },
}

const Dark: Story = {
  args: { name: 'violet-dark' },
  globals: { theme: 'violet-dark' },
}

export { Dark, Light }

export default meta
