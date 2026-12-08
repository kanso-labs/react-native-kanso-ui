import type { StyleProp, TextStyle, ViewStyle } from 'react-native'

import { describe, expect, it } from '@jest/globals'
import { render, screen } from '@testing-library/react-native'
import { StyleSheet, View } from 'react-native'

import { Ground, GroundContext } from '.'
import { Badge } from '../components/badge'
import { Button } from '../components/button'
import { Dialog } from '../components/dialog'
import { ThemeScope } from '../theme-scope'
import { scopeFor } from '../theme/scope'

const { colors } = scopeFor('light', {}).theme

// A ground an `ink` mark would sink into, with the mark's colours of its
// own, as SpotlightCard's is. It is written here so these tests read the
// context alone; src/components/spotlight-card tests the card's.
const TINTED = {
  fill: colors.ink,
  mark: { count: colors.ink, fill: colors.onInk },
}

const ICON = <View />

function look(node: {
  props: { style?: StyleProp<TextStyle & ViewStyle> }
}): TextStyle & ViewStyle {
  return StyleSheet.flatten([node.props.style]) ?? {}
}

// The mark over the icon, and its count.
function mark() {
  const pin = screen.getByTestId('badge').children.at(-1)
  if (pin === undefined || typeof pin === 'string') {
    throw new TypeError('expected the pin')
  }
  const drawn = pin.children[0]
  if (typeof drawn === 'string') {
    throw new TypeError('expected the mark')
  }
  const count = drawn.children[1]
  if (typeof count === 'string') {
    throw new TypeError('expected the count')
  }
  return { count: look(count), mark: look(drawn) }
}

describe('a ground', () => {
  it('draws a badge on it in the mark colours it gives', async () => {
    await render(
      <GroundContext value={TINTED}>
        <Badge count={3} testID="badge">
          {ICON}
        </Badge>
      </GroundContext>,
    )

    expect(mark().mark).toMatchObject({
      backgroundColor: colors.onInk,
      boxShadow: `0 0 0 2px ${colors.ink}`,
    })
    expect(mark().count.color).toBe(colors.ink)
  })

  it('sets the mark back to ink where a container gives a fill of its own', async () => {
    await render(
      <GroundContext value={TINTED}>
        <Ground fill={colors.kansoSurface}>
          <Badge count={3} testID="badge">
            {ICON}
          </Badge>
        </Ground>
      </GroundContext>,
    )

    expect(mark().mark).toMatchObject({
      backgroundColor: colors.ink,
      boxShadow: `0 0 0 2px ${colors.kansoSurface}`,
    })
    expect(mark().count.color).toBe(colors.onInk)
  })

  // The trap a context sets: a Dialog draws in a `Modal` where it is
  // rendered, so to React it is still inside what opened it.
  it('sets the mark back to ink in a Dialog opened from inside it', async () => {
    await render(
      <ThemeScope scheme="light">
        <GroundContext value={TINTED}>
          <Dialog defaultOpen>
            <Button>Open</Button>
            <Dialog.Content aria-label="Headline">
              <Badge count={3} testID="badge">
                {ICON}
              </Badge>
            </Dialog.Content>
          </Dialog>
        </GroundContext>
      </ThemeScope>,
    )

    expect(mark().mark).toMatchObject({
      backgroundColor: colors.ink,
      boxShadow: `0 0 0 2px ${colors.kansoSurface}`,
    })
    expect(mark().count.color).toBe(colors.onInk)
  })
})
