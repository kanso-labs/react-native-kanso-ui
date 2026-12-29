import type { ReactElement } from 'react'
import type { StyleProp, TextStyle } from 'react-native'
import type { TestInstance } from 'test-renderer'

import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { render, screen, waitFor } from '@testing-library/react-native'
import { Platform, StyleSheet } from 'react-native'

import { RowContent } from '../row'
import { ThemeScope } from '../theme-scope'
import { Button } from './button'
import { Chip } from './chip'
import { Currency } from './currency'
import { InlineAlert } from './inline-alert'
import { Meter } from './meter'
import { NavigationPane } from './navigation-pane'
import { SegmentedControl } from './segmented-control'
import { StatusMark } from './status-mark'
import { Tag } from './tag'
import { TextField } from './text-field'

// The faces the app has registered with expo-font, which a case fills in.
const mockLoaded = new Set<string>()

jest.mock(
  'expo-font',
  () => ({ isLoaded: (family: string) => mockLoaded.has(family) }),
  { virtual: true },
)

// The families the plain and the mono roles name first, and every face of
// each the app registers here.
const PLAIN = 'Roboto Flex'
const MONO = 'Roboto Mono'
const FACES = ['Regular', 'Medium', 'SemiBold', 'Bold']

// The segment chosen in each sample.
const FIRST = ['first']

// A theme that sets the caption at 400, so a field's error, drawn at
// `t-label`'s 500 over the caption's role, differs from its role, as it does
// not under the defaults, where both are 500.
const LIGHT_CAPTION = { '--kui-typography-t-caption-weight': '400' }

afterEach(() => {
  mockLoaded.clear()
  jest.restoreAllMocks()
})

// The family every copy of the text is drawn in: its own, or the one the
// text around it sets. A label a component measures is drawn twice.
function familiesOf(text: string) {
  return screen
    .getAllByText(text, { includeHiddenElements: true })
    .map((found) => {
      let node: null | TestInstance = found
      while (node !== null) {
        const { fontFamily } = styleOf(node)
        if (fontFamily !== undefined) {
          return fontFamily
        }
        node = node.parent
      }
      return undefined
    })
}

function register(...families: string[]) {
  for (const family of families) {
    mockLoaded.add(family)
    for (const face of FACES) {
      mockLoaded.add(`${family} ${face}`)
    }
  }
}

function styleOf(element: {
  props: { style?: StyleProp<TextStyle> }
}): TextStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

// Each component that draws text at a weight other than its role's, with the
// text and the face it is drawn in once every face is registered. On iOS and
// Android a family names one face, which a `fontWeight` beside it does not
// change, so each names the face for the weight it draws.
const CASES: readonly (readonly [string, ReactElement, string, string])[] = [
  ['a chip’s label at 500', <Chip key="chip">Label</Chip>, 'Label', 'Medium'],
  ['a tag at 700', <Tag key="tag">Label</Tag>, 'Label', 'Bold'],
  [
    'a chosen segment at 600',
    <SegmentedControl aria-label="Label" defaultSelectedKeys={FIRST} key="seg">
      <SegmentedControl.Segment id="first">First item</SegmentedControl.Segment>
      <SegmentedControl.Segment id="second">
        Second item
      </SegmentedControl.Segment>
    </SegmentedControl>,
    'First item',
    'SemiBold',
  ],
  [
    'a selected button’s bold label',
    <Button defaultSelected key="button">
      Label
    </Button>,
    'Label',
    'Bold',
  ],
  [
    'an inline alert’s bold lead',
    <InlineAlert key="alert" title="Headline">
      Supporting line
    </InlineAlert>,
    'Headline',
    'Bold',
  ],
  [
    'a meter’s late caption at 700',
    <Meter
      caption="Supporting line"
      key="meter"
      label="Label"
      late={1}
      maxValue={4}
      segments={4}
      value={2}
    />,
    'Supporting line',
    'Bold',
  ],
  [
    'a pane section’s heading at 600',
    <NavigationPane aria-label="Label" key="pane" selectedRoute="/first">
      <NavigationPane.Section title="Headline">
        <NavigationPane.Item href="/first">First item</NavigationPane.Item>
      </NavigationPane.Section>
    </NavigationPane>,
    'Headline',
    'SemiBold',
  ],
  [
    'a status mark’s label at 400',
    <StatusMark key="mark">Label</StatusMark>,
    'Label',
    'Regular',
  ],
  [
    'an emphasized row’s bold headline',
    <RowContent isEmphasized key="row" variant="list">
      Headline
    </RowContent>,
    'Headline',
    'Bold',
  ],
  [
    'a field’s error at 500',
    <ThemeScope key="field" theme={LIGHT_CAPTION}>
      <TextField error="Supporting line" label="Label" />
    </ThemeScope>,
    'Supporting line',
    'Medium',
  ],
]

describe.each(['android', 'ios'] as const)('weight faces on %s', (os) => {
  it.each(CASES)(
    'draws %s in that weight’s face',
    async (_, ui, text, face) => {
      jest.replaceProperty(Platform, 'OS', os)
      register(PLAIN)
      await render(ui)

      await waitFor(() => {
        for (const family of familiesOf(text)) {
          expect(family).toBe(`${PLAIN} ${face}`)
        }
      })
    },
  )

  // A label is drawn twice more at the chosen weight, out of sight: once to
  // measure the widest a segment can be, once to hold the segment that wide.
  it('draws a resting segment at 500, and its measured copies at 600', async () => {
    jest.replaceProperty(Platform, 'OS', os)
    register(PLAIN)
    await render(
      <SegmentedControl aria-label="Label" defaultSelectedKeys={FIRST}>
        <SegmentedControl.Segment id="first">
          First item
        </SegmentedControl.Segment>
        <SegmentedControl.Segment id="second">
          Second item
        </SegmentedControl.Segment>
      </SegmentedControl>,
    )

    await waitFor(() => {
      expect(
        familiesOf('Second item').toSorted((a, b) =>
          (a ?? '').localeCompare(b ?? ''),
        ),
      ).toEqual([`${PLAIN} Medium`, `${PLAIN} SemiBold`, `${PLAIN} SemiBold`])
    })
  })

  it('draws an amount in the mono family’s medium face', async () => {
    jest.replaceProperty(Platform, 'OS', os)
    register(MONO)
    await render(<Currency currency="USD" locale="en-US" value={12} />)

    await waitFor(() => {
      expect(familiesOf('$12.00')).toEqual([`${MONO} Medium`])
    })
  })

  it('draws a pane row’s figure in the mono family’s medium face', async () => {
    jest.replaceProperty(Platform, 'OS', os)
    register(MONO)
    await render(
      <NavigationPane aria-label="Label" selectedRoute="/first">
        <NavigationPane.Item href="/first" trailing="+01">
          First item
        </NavigationPane.Item>
      </NavigationPane>,
    )

    await waitFor(() => {
      expect(familiesOf('+01')).toEqual([`${MONO} Medium`])
    })
  })
})

// Android's own font draws a weight of 500 or 600 as it draws 400, so text at
// either names its medium face, and text at 400 or 700 its plain one, whatever
// the role around it is set at.
const SYSTEM_CASES: readonly (readonly [
  string,
  ReactElement,
  string,
  string,
])[] = [
  [
    'a chip’s label',
    <Chip key="chip">Label</Chip>,
    'Label',
    'sans-serif-medium',
  ],
  [
    'a chosen segment’s label',
    <SegmentedControl aria-label="Label" defaultSelectedKeys={FIRST} key="seg">
      <SegmentedControl.Segment id="first">First item</SegmentedControl.Segment>
      <SegmentedControl.Segment id="second">
        Second item
      </SegmentedControl.Segment>
    </SegmentedControl>,
    'First item',
    'sans-serif-medium',
  ],
  [
    'a resting segment’s label',
    <SegmentedControl aria-label="Label" defaultSelectedKeys={FIRST} key="seg">
      <SegmentedControl.Segment id="first">First item</SegmentedControl.Segment>
      <SegmentedControl.Segment id="second">
        Second item
      </SegmentedControl.Segment>
    </SegmentedControl>,
    'Second item',
    'sans-serif-medium',
  ],
  [
    'a status mark’s label',
    <StatusMark key="mark">Label</StatusMark>,
    'Label',
    'sans-serif',
  ],
  [
    'a field’s error',
    <ThemeScope key="field" theme={LIGHT_CAPTION}>
      <TextField error="Supporting line" label="Label" />
    </ThemeScope>,
    'Supporting line',
    'sans-serif-medium',
  ],
]

describe('weight faces on Android without registered faces', () => {
  it.each(SYSTEM_CASES)(
    'draws %s in the system font’s face for its weight',
    async (_, ui, text, family) => {
      jest.replaceProperty(Platform, 'OS', 'android')
      await render(ui)

      await waitFor(() => {
        for (const drawn of familiesOf(text)) {
          expect(drawn).toBe(family)
        }
      })
    },
  )
})
