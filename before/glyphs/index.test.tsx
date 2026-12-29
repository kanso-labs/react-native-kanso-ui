import type { StyleProp, ViewStyle } from 'react-native'
import type { JsonElement } from 'test-renderer'

import { afterEach, describe, expect, it, jest } from '@jest/globals'
import {
  arrowBackPath,
  arrowDownwardPath,
  arrowDropDownPath,
  arrowUpwardPath,
  calendarPath,
  checkCirclePath,
  checkPath,
  chevronDownPath,
  chevronEndPath,
  clockPath,
  closePath,
  errorPath,
  infoPath,
  keyboardPath,
  minusPath,
  personPath,
  plusPath,
  searchPath,
  warningPath,
} from '@kanso-labs/kanso-ui-core/glyphs'
import { render, screen } from '@testing-library/react-native'
import { I18nManager, StyleSheet, Text } from 'react-native'

import * as glyphs from '.'
import { IconStyleContext, useIconStyle } from './icon-style'

// kanso-ui's pause, which kanso-ui-core does not carry yet: Material Symbols'
// filled pause, written here as kanso-ui writes it.
const PAUSE = 'M14 19V5h4v14h-4Zm-8 0V5h4v14H6Z'

// kanso-ui's reorderable list handle and status glyphs, which kanso-ui-core
// does not carry yet either: Material Symbols' drag indicator and swap vert,
// written here as kanso-ui writes them.
const DRAG_INDICATOR =
  'M9 20q-.825 0-1.412-.587T7 18t.588-1.412T9 16t1.413.588T11 18t-.587 1.413T9 20m6 0q-.825 0-1.412-.587T13 18t.588-1.412T15 16t1.413.588T17 18t-.587 1.413T15 20m-6-6q-.825 0-1.412-.587T7 12t.588-1.412T9 10t1.413.588T11 12t-.587 1.413T9 14m6 0q-.825 0-1.412-.587T13 12t.588-1.412T15 10t1.413.588T17 12t-.587 1.413T15 14M9 8q-.825 0-1.412-.587T7 6t.588-1.412T9 4t1.413.588T11 6t-.587 1.413T9 8m6 0q-.825 0-1.412-.587T13 6t.588-1.412T15 4t1.413.588T17 6t-.587 1.413T15 8'
const SWAP_VERT =
  'M8 13V5.825L5.425 8.4L4 7l5-5l5 5l-1.425 1.4L10 5.825V13zm7 9l-5-5l1.425-1.4L14 18.175V11h2v7.175l2.575-2.575L20 17z'

// kanso-ui's open and struck-through eye, which a password toggle draws and
// kanso-ui-core does not carry yet: Material Symbols' visibility and
// visibility off, written here as kanso-ui writes them.
const VISIBILITY =
  'M12 16q1.875 0 3.188-1.312T16.5 11.5t-1.312-3.187T12 7T8.813 8.313T7.5 11.5t1.313 3.188T12 16m0-1.8q-1.125 0-1.912-.788T9.3 11.5t.788-1.912T12 8.8t1.913.788t.787 1.912t-.787 1.913T12 14.2m0 4.8q-3.65 0-6.65-2.037T1 11.5q1.35-3.425 4.35-5.462T12 4t6.65 2.038T23 11.5q-1.35 3.425-4.35 5.463T12 19m0-2q2.825 0 5.188-1.487T20.8 11.5q-1.25-2.525-3.613-4.012T12 6T6.813 7.488T3.2 11.5q1.25 2.525 3.613 4.013T12 17'
const VISIBILITY_OFF =
  'm16.1 13.3l-1.45-1.45q.225-1.175-.675-2.2t-2.325-.8L10.2 7.4q.425-.2.863-.3T12 7q1.875 0 3.188 1.313T16.5 11.5q0 .5-.1.938t-.3.862m3.2 3.15l-1.45-1.4q.95-.725 1.688-1.587T20.8 11.5q-1.25-2.525-3.588-4.012T12 6q-.725 0-1.425.1T9.2 6.4L7.65 4.85q1.025-.425 2.1-.638T12 4q3.775 0 6.725 2.087T23 11.5q-.575 1.475-1.513 2.738T19.3 16.45m.5 6.15l-4.2-4.15q-.875.275-1.762.413T12 19q-3.775 0-6.725-2.087T1 11.5q.525-1.325 1.325-2.463T4.15 7L1.4 4.2l1.4-1.4l18.4 18.4zM5.55 8.4q-.725.65-1.325 1.425T3.2 11.5q1.25 2.525 3.588 4.013T12 17q.5 0 .975-.062t.975-.138l-.9-.95q-.275.075-.525.113T12 16q-1.875 0-3.187-1.312T7.5 11.5q0-.275.038-.525t.112-.525zm4.2 4.2'

// The paths @kanso-labs/kanso-ui-core publishes, read from the package rather
// than from the source under test, so a glyph drawing any other path fails its
// case. The pause, the drag indicator, the swap and the two eyes are the
// exceptions, above.
const PATHS: Record<keyof typeof glyphs, string> = {
  ArrowBackGlyph: arrowBackPath,
  ArrowDownwardGlyph: arrowDownwardPath,
  ArrowDropDownGlyph: arrowDropDownPath,
  ArrowUpwardGlyph: arrowUpwardPath,
  CalendarGlyph: calendarPath,
  CheckCircleGlyph: checkCirclePath,
  CheckGlyph: checkPath,
  ChevronDownGlyph: chevronDownPath,
  ChevronEndGlyph: chevronEndPath,
  ClockGlyph: clockPath,
  CloseGlyph: closePath,
  DragIndicatorGlyph: DRAG_INDICATOR,
  ErrorGlyph: errorPath,
  IndeterminateGlyph: minusPath,
  InfoGlyph: infoPath,
  KeyboardGlyph: keyboardPath,
  MinusGlyph: minusPath,
  PauseGlyph: PAUSE,
  PersonGlyph: personPath,
  PlusGlyph: plusPath,
  SearchGlyph: searchPath,
  SwapVertGlyph: SWAP_VERT,
  VisibilityGlyph: VISIBILITY,
  VisibilityOffGlyph: VISIBILITY_OFF,
  WarningGlyph: warningPath,
}

// The two that say "back" and "further in" rather than "left" and "right".
const MIRRORED = new Set<string>(['ArrowBackGlyph', 'ChevronEndGlyph'])

const PATH_OF = new Map<string, string>(Object.entries(PATHS))

const CASES = Object.entries(glyphs).map(([name, Glyph]) => ({ Glyph, name }))

// A slot's colour and size, and a second pair a call site overrides them with.
const SLOT = { color: '#6750a4', size: 18 }
const OWN = { color: '#b3261e', size: 20 }

// Testing Library leaves out what a screen reader cannot reach, which is every
// glyph, so a case reading one asks for hidden elements too.
function hidden(testID: string) {
  return screen.getByTestId(testID, { includeHiddenElements: true })
}

function pathsIn(node: JsonElement): unknown[] {
  const d: unknown = node.props.d
  return [
    ...(node.type === 'RNSVGPath' ? [d] : []),
    ...node.children.flatMap((child) =>
      typeof child === 'string' ? [] : pathsIn(child),
    ),
  ]
}

// An icon of the app's own, standing in for one another library draws, which
// writes out what it was handed.
function Probe() {
  const { color, size } = useIconStyle()
  return <Text testID="icon">{`${String(color)} ${String(size)}`}</Text>
}

function transformOf(element: { props: { style?: StyleProp<ViewStyle> } }) {
  return StyleSheet.flatten(element.props.style)?.transform
}

afterEach(() => {
  jest.restoreAllMocks()
})

describe('glyphs', () => {
  it('draws exactly the glyphs it has a path for', () => {
    expect(Object.keys(glyphs).toSorted()).toEqual(
      Object.keys(PATHS).toSorted(),
    )
  })

  it.each(CASES)('draws $name on the 24-unit grid', async ({ Glyph, name }) => {
    await render(<Glyph testID="glyph" />)
    const tree = screen.toJSON()
    if (tree === null) {
      throw new Error('expected the glyph to render an svg')
    }

    expect(pathsIn(tree)).toEqual([PATH_OF.get(name)])
    expect(hidden('glyph').props).toMatchObject({ vbHeight: 24, vbWidth: 24 })
  })

  // The control around a glyph carries the name, so the glyph says nothing:
  // `accessibilityElementsHidden` hides it from VoiceOver and
  // `importantForAccessibility` from TalkBack.
  it.each(CASES)('hides $name from screen readers', async ({ Glyph }) => {
    await render(<Glyph testID="glyph" />)

    expect(hidden('glyph').props).toMatchObject({
      accessibilityElementsHidden: true,
      importantForAccessibility: 'no-hide-descendants',
    })
    expect(screen.queryByTestId('glyph')).toBeNull()
  })

  it('draws at 24dp in no colour of its own outside a slot', async () => {
    await render(<glyphs.CheckGlyph testID="glyph" />)

    expect(hidden('glyph').props).toMatchObject({
      color: undefined,
      fill: 'currentColor',
      height: 24,
      width: 24,
    })
  })

  it('takes its colour and size from the slot it sits in', async () => {
    await render(
      <IconStyleContext value={SLOT}>
        <glyphs.CheckGlyph testID="glyph" />
      </IconStyleContext>,
    )

    expect(hidden('glyph').props).toMatchObject({
      color: SLOT.color,
      fill: 'currentColor',
      height: SLOT.size,
      width: SLOT.size,
    })
  })

  it('takes its own colour and size over the slot', async () => {
    await render(
      <IconStyleContext value={SLOT}>
        <glyphs.CheckGlyph color={OWN.color} size={OWN.size} testID="glyph" />
      </IconStyleContext>,
    )

    expect(hidden('glyph').props).toMatchObject({
      color: OWN.color,
      height: OWN.size,
      width: OWN.size,
    })
  })

  it.each(CASES)('keeps $name unturned left to right', async ({ Glyph }) => {
    jest.replaceProperty(I18nManager, 'isRTL', false)
    await render(<Glyph testID="glyph" />)

    expect(transformOf(hidden('glyph'))).toBeUndefined()
  })

  it.each(CASES)(
    'turns $name over right to left only if it points onward or back',
    async ({ Glyph, name }) => {
      jest.replaceProperty(I18nManager, 'isRTL', true)
      await render(<Glyph testID="glyph" />)

      expect(transformOf(hidden('glyph'))).toEqual(
        MIRRORED.has(name) ? [{ scaleX: -1 }] : undefined,
      )
    },
  )
})

describe('useIconStyle', () => {
  it('hands an icon of the app’s own the slot’s colour and size', async () => {
    await render(
      <IconStyleContext value={SLOT}>
        <Probe />
      </IconStyleContext>,
    )

    expect(screen.getByTestId('icon')).toHaveTextContent('#6750a4 18')
  })

  it('hands 24dp and no colour outside a slot', async () => {
    await render(<Probe />)

    expect(screen.getByTestId('icon')).toHaveTextContent('undefined 24')
  })
})
