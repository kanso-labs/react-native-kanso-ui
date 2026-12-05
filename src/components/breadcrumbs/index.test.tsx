import type { ComponentRef, ReactNode } from 'react'
import type { StyleProp, TextStyle, ViewStyle } from 'react-native'
import type { TestInstance } from 'test-renderer'

import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { chevronEndPath } from '@kanso-labs/kanso-ui-core/glyphs'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { createRef } from 'react'
import {
  Dimensions,
  I18nManager,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native'

import { Breadcrumbs, BreadcrumbsItem } from '.'
import { I18nProvider } from '../../i18n/provider'
import { RouterProvider } from '../../router'
import { withOpacity } from '../../theme/color'
import { scopeFor } from '../../theme/scope'

const { theme } = scopeFor('light', {})
const { colors, stateLayerOpacity, typography } = theme

const CALL_SITE = { marginTop: 4 }

const OS = Platform.OS

afterEach(() => {
  jest.restoreAllMocks()
  Platform.OS = OS
})

// The one chevron an item draws after its link.
function chevronOf(testID: string) {
  const all = chevrons(item(testID))
  const [chevron] = all
  if (all.length !== 1) {
    throw new TypeError(`expected one chevron in ${testID}`)
  }
  return chevron
}

// The svgs drawing a chevron, hidden ones included, since a screen reader is
// kept from every one of them.
function chevrons(scope?: TestInstance) {
  const svgs = (scope ?? screen.root)?.queryAll(
    (node) =>
      node.type === 'RNSVGSvgView' &&
      node.queryAll(
        (path) => path.type === 'RNSVGPath' && path.props.d === chevronEndPath,
      ).length > 0,
  )
  return svgs ?? []
}

function item(testID: string) {
  return screen.getByTestId(testID, { includeHiddenElements: true })
}

// The labels of the links given, in order.
function namesOf(links: readonly TestInstance[]) {
  return links.map((link) => String(link.props.children))
}

function parentOf(node: TestInstance) {
  if (node.parent === null) {
    throw new TypeError('expected a parent')
  }
  return node.parent
}

// The view around a crumb's label: the one its 48dp reach is taken from, or
// the one a disabled crumb is an element of its own in.
function reachOf(name: string) {
  return parentOf(parentOf(textOf(name)))
}

function Routed({
  children,
  navigate,
}: {
  readonly children: ReactNode
  readonly navigate: (href: string) => void
}) {
  return <RouterProvider navigate={navigate}>{children}</RouterProvider>
}

function styleOf(element: {
  props: { style?: StyleProp<TextStyle | ViewStyle> }
}): TextStyle & ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

function textOf(name: string) {
  return screen.getByText(name, { includeHiddenElements: true })
}

/** The three-item trail every case starts from, with an id on each item. */
function Trail({
  isDisabled,
  onAction,
}: {
  readonly isDisabled?: boolean
  readonly onAction?: (key: number | string) => void
}) {
  return (
    <Breadcrumbs aria-label="Label" isDisabled={isDisabled} onAction={onAction}>
      <BreadcrumbsItem href="/first" id="first" testID="first">
        First item
      </BreadcrumbsItem>
      <BreadcrumbsItem href="/second" id="second" testID="second">
        Second item
      </BreadcrumbsItem>
      <BreadcrumbsItem id="third" testID="third">
        Third item
      </BreadcrumbsItem>
    </Breadcrumbs>
  )
}

// A component that writes words of its own, which the trail cannot read.
function Unread() {
  return <Text>Unread</Text>
}

describe('Breadcrumbs', () => {
  it('passes style, ref and testID through to the row', async () => {
    const ref = createRef<ComponentRef<typeof View>>()

    await render(
      <Breadcrumbs
        aria-label="Label"
        ref={ref}
        style={CALL_SITE}
        testID="trail"
      >
        <BreadcrumbsItem>First item</BreadcrumbsItem>
      </Breadcrumbs>,
    )

    expect(styleOf(screen.getByTestId('trail'))).toMatchObject(CALL_SITE)
    expect(ref.current).not.toBeNull()
  })

  it('passes style, ref and testID through to an item’s row', async () => {
    const ref = createRef<ComponentRef<typeof View>>()

    await render(
      <Breadcrumbs aria-label="Label">
        <BreadcrumbsItem ref={ref} style={CALL_SITE} testID="first">
          First item
        </BreadcrumbsItem>
      </Breadcrumbs>,
    )

    expect(styleOf(item('first'))).toMatchObject(CALL_SITE)
    expect(ref.current).not.toBeNull()
  })

  describe('semantics', () => {
    // The trail is not an accessibility element itself, which would hide its
    // links, so it is not one Testing Library finds by role.
    it('is one group, named by its label', async () => {
      await render(<Trail />)

      expect(parentOf(item('first')).props).toMatchObject({
        'aria-label': 'Label',
        role: 'group',
      })
    })

    // kanso-ui's trail is a `nav`, which a screen reader lists among the
    // page's landmarks.
    it('is a navigation landmark named by its label on the web', async () => {
      Platform.OS = 'web'
      await render(<Trail />)

      expect(parentOf(item('first')).props).toMatchObject({
        'aria-label': 'Label',
        role: 'navigation',
      })
    })

    // React Aria names web's trail "Breadcrumbs" in the locale's words when
    // its call site names it nothing.
    it('names a trail its call site leaves unnamed Breadcrumbs, in the locale’s words', async () => {
      await render(
        <I18nProvider locale="fr-FR">
          <Breadcrumbs testID="trail">
            <BreadcrumbsItem>First item</BreadcrumbsItem>
          </Breadcrumbs>
        </I18nProvider>,
      )

      expect(screen.getByTestId('trail').props['aria-label']).toBe(
        'Chemin de navigation',
      )
    })

    it('keeps the name a call site gives, by label or by reference', async () => {
      await render(
        <Breadcrumbs aria-labelledby="heading" testID="trail">
          <BreadcrumbsItem>First item</BreadcrumbsItem>
        </Breadcrumbs>,
      )

      expect(screen.getByTestId('trail').props['aria-label']).toBeUndefined()
    })

    // React Native reads `aria-label` ahead of `accessibilityLabel`, so a
    // default beside either would replace the call site's name.
    it.each([
      { accessibilityLabel: 'Path' },
      { accessibilityLabelledBy: 'heading' },
    ])('keeps the name a call site gives as %o', async (name) => {
      await render(
        <Breadcrumbs {...name} testID="trail">
          <BreadcrumbsItem>First item</BreadcrumbsItem>
        </Breadcrumbs>,
      )

      expect(screen.getByTestId('trail').props['aria-label']).toBeUndefined()
    })

    // TalkBack made a named group one stop that read its name alone, and
    // never reached the crumbs inside it.
    it('takes no name on Android, whatever the call site gives', async () => {
      Platform.OS = 'android'
      await render(<Trail />)

      expect(parentOf(item('first')).props).toMatchObject({ role: 'group' })
      expect(parentOf(item('first')).props['aria-label']).toBeUndefined()

      await render(
        <Breadcrumbs accessibilityLabel="Path" testID="trail">
          <BreadcrumbsItem>First item</BreadcrumbsItem>
        </Breadcrumbs>,
      )

      const { props } = screen.getByTestId('trail')

      expect([props.accessibilityLabel, props['aria-label']]).toEqual([
        undefined,
        undefined,
      ])
    })

    // TalkBack lands on no link inside a text, so on Android the crumb's
    // reach is the link it lands on, and the current item a stop of its own.
    it('makes each crumb a link on Android, and the current item an element of its own', async () => {
      Platform.OS = 'android'
      const navigate = jest.fn()
      await render(
        <Routed navigate={navigate}>
          <Trail />
        </Routed>,
      )

      expect(reachOf('First item').props).toMatchObject({
        accessible: true,
        role: 'link',
      })
      expect(
        reachOf('First item').props.importantForAccessibility,
      ).toBeUndefined()
      expect(
        screen.getByLabelText('Third item, current page').props,
      ).toMatchObject({ accessible: true })
      expect(
        screen.getByLabelText('Third item, current page').props.role,
      ).toBeUndefined()

      await fireEvent.press(reachOf('Second item'))

      expect(navigate.mock.calls).toEqual([['/second']])
    })

    it('draws every item before the last as a link', async () => {
      await render(<Trail />)

      expect(namesOf(screen.getAllByRole('link'))).toEqual([
        'First item',
        'Second item',
      ])
    })

    it('draws the last item as text, which leads nowhere', async () => {
      await render(<Trail />)

      expect(screen.queryByRole('link', { name: 'Third item' })).toBeNull()
      expect(textOf('Third item').props.onPress).toBeUndefined()
      expect(textOf('Third item').props).not.toHaveProperty('aria-current')
    })

    // iOS and Android have no `aria-current`, so the item's name says it.
    it.each(['android', 'ios'] as const)(
      'names the last item as the current page on %s',
      async (os) => {
        Platform.OS = os
        await render(<Trail />)

        expect(textOf('Third item').props['aria-label']).toBe(
          'Third item, current page',
        )
        expect(textOf('Second item').props['aria-label']).toBeUndefined()
      },
    )

    it('says the current page in the locale’s words', async () => {
      await render(
        <I18nProvider locale="de-DE">
          <Trail />
        </I18nProvider>,
      )

      expect(textOf('Third item').props['aria-label']).toBe(
        'Third item, aktuelle Seite',
      )
    })

    it('leaves an item whose label cannot be read to its own text', async () => {
      await render(
        <Breadcrumbs aria-label="Label">
          <BreadcrumbsItem>
            <Unread />
          </BreadcrumbsItem>
        </Breadcrumbs>,
      )

      expect(textOf('Unread').props['aria-label']).toBeUndefined()
    })

    it('marks the last item as the page on the web', async () => {
      Platform.OS = 'web'
      await render(<Trail />)

      expect(textOf('Third item').props['aria-current']).toBe('page')
      expect(textOf('Third item').props['aria-label']).toBeUndefined()
      expect(textOf('Second item').props).not.toHaveProperty('aria-current')
    })

    it('puts a chevron after every item but the last', async () => {
      await render(<Trail />)

      expect(chevrons(item('first'))).toHaveLength(1)
      expect(chevrons(item('second'))).toHaveLength(1)
      expect(chevrons(item('third'))).toHaveLength(0)
    })

    it('keeps every chevron from a screen reader', async () => {
      await render(<Trail />)

      for (const chevron of chevrons()) {
        expect(chevron.props).toMatchObject({
          accessibilityElementsHidden: true,
          importantForAccessibility: 'no-hide-descendants',
        })
      }
      expect(chevrons()).toHaveLength(2)
    })

    it('takes its items as one fragment', async () => {
      await render(
        <Breadcrumbs aria-label="Label">
          <>
            <BreadcrumbsItem href="/first">First item</BreadcrumbsItem>
            <BreadcrumbsItem>Second item</BreadcrumbsItem>
          </>
        </Breadcrumbs>,
      )

      expect(namesOf(screen.getAllByRole('link'))).toEqual(['First item'])
      expect(screen.queryByRole('link', { name: 'Second item' })).toBeNull()
    })

    it('ends at the last item of the last fragment', async () => {
      const error = jest.spyOn(console, 'error')

      await render(
        <Breadcrumbs aria-label="Label">
          <>
            <BreadcrumbsItem href="/first">First item</BreadcrumbsItem>
          </>
          <>
            <BreadcrumbsItem href="/second">Second item</BreadcrumbsItem>
            <BreadcrumbsItem>Third item</BreadcrumbsItem>
          </>
        </Breadcrumbs>,
      )

      expect(screen.getAllByRole('link')).toHaveLength(2)
      expect(screen.queryByRole('link', { name: 'Third item' })).toBeNull()
      expect(error).not.toHaveBeenCalled()
    })
  })

  describe('pressing', () => {
    it('follows an item’s href through the router', async () => {
      const navigate = jest.fn()

      await render(
        <Routed navigate={navigate}>
          <Trail />
        </Routed>,
      )
      await fireEvent.press(screen.getByRole('link', { name: 'Second item' }))

      expect(navigate.mock.calls).toEqual([['/second']])
    })

    it('hands onAction the id of the item pressed', async () => {
      const navigate = jest.fn()
      const onAction = jest.fn()

      await render(
        <Routed navigate={navigate}>
          <Trail onAction={onAction} />
        </Routed>,
      )
      await fireEvent.press(screen.getByRole('link', { name: 'First item' }))

      expect(onAction.mock.calls).toEqual([['first']])
      expect(navigate.mock.calls).toEqual([['/first']])
    })

    it('calls onAction for an item with no href', async () => {
      const onAction = jest.fn()

      await render(
        <Breadcrumbs aria-label="Label" onAction={onAction}>
          <BreadcrumbsItem id={1}>First item</BreadcrumbsItem>
          <BreadcrumbsItem id={2}>Second item</BreadcrumbsItem>
        </Breadcrumbs>,
      )
      await fireEvent.press(screen.getByRole('link', { name: 'First item' }))

      expect(onAction.mock.calls).toEqual([[1]])
    })

    it('reports nothing for an item with no id', async () => {
      const onAction = jest.fn()

      await render(
        <Breadcrumbs aria-label="Label" onAction={onAction}>
          <BreadcrumbsItem>First item</BreadcrumbsItem>
          <BreadcrumbsItem>Second item</BreadcrumbsItem>
        </Breadcrumbs>,
      )

      expect(
        screen.getByRole('link', { name: 'First item' }).props.onPress,
      ).toBeUndefined()
    })

    // Rows 4dp apart put the lower row's reach over the lower half of the
    // row above, so a press on "First item" followed "Fourth item".
    it('sets wrapped rows apart so their reaches meet edge to edge', async () => {
      await render(<Trail />)

      const { fontScale } = Dimensions.get('window')

      const trail = screen.getByTestId('first').parent

      expect(styleOf(trail ?? { props: {} })).toMatchObject({
        gap: 6,
        rowGap: Math.max(48 - typography.tBodySmallLineHeight * fontScale, 6),
      })
    })

    it('reaches a crumb 48dp tall, and no further along the row', async () => {
      await render(<Trail />)

      // Half of what a line of t-body-small, at the device's text size,
      // leaves of 48dp: 14dp above and below a 20dp line.
      const { fontScale } = Dimensions.get('window')
      const reach = (48 - typography.tBodySmallLineHeight * fontScale) / 2

      expect(reachOf('First item').props.hitSlop).toEqual({
        bottom: reach,
        left: 0,
        right: 0,
        top: reach,
      })
      expect(reachOf('First item').props.accessible).toBe(false)
      expect(styleOf(reachOf('First item'))).toEqual({ flexShrink: 1 })
    })

    it('takes a press within its reach as one on the link, and a press on the link once', async () => {
      const navigate = jest.fn()
      const onAction = jest.fn()

      await render(
        <Routed navigate={navigate}>
          <Trail onAction={onAction} />
        </Routed>,
      )
      await fireEvent.press(reachOf('Second item'))

      expect(onAction.mock.calls).toEqual([['second']])
      expect(navigate.mock.calls).toEqual([['/second']])

      await fireEvent.press(screen.getByRole('link', { name: 'First item' }))

      expect(onAction.mock.calls).toEqual([['second'], ['first']])
      expect(navigate.mock.calls).toEqual([['/second'], ['/first']])
    })

    it('reaches no further where nothing follows a press, or on the web', async () => {
      await render(<Trail isDisabled />)

      expect(reachOf('First item').props.hitSlop).toBeUndefined()

      await render(
        <Breadcrumbs aria-label="Label">
          <BreadcrumbsItem>First item</BreadcrumbsItem>
          <BreadcrumbsItem>Second item</BreadcrumbsItem>
        </Breadcrumbs>,
      )

      expect(reachOf('First item').props.hitSlop).toBeUndefined()

      Platform.OS = 'web'
      await render(<Trail />)

      expect(reachOf('First item').props.hitSlop).toBeUndefined()
    })

    // A link inside text is a link on iOS and Android only while it can be
    // followed, so there a disabled crumb is held in an element of its own.
    it('keeps each disabled crumb a disabled link to a screen reader, apart from the current item', async () => {
      await render(<Trail isDisabled />)

      for (const name of ['First item', 'Second item']) {
        const { props } = reachOf(name)
        expect([props.role, props.accessible, props['aria-disabled']]).toEqual([
          'link',
          true,
          true,
        ])
      }
      // The current item is text alone, in the item's own view.
      expect(textOf('Third item').props.role).toBeUndefined()
      expect(parentOf(textOf('Third item')).props.role).toBeUndefined()
    })

    it('leaves a disabled crumb its link alone under React Native Web', async () => {
      Platform.OS = 'web'
      await render(<Trail isDisabled />)

      // The link is the item's own text there, with nothing round it.
      expect(textOf('First item').props.role).toBe('link')
      expect(parentOf(textOf('First item')).props.role).toBeUndefined()
    })

    it('disables every link while the trail is disabled', async () => {
      const navigate = jest.fn()
      const onAction = jest.fn()

      await render(
        <Routed navigate={navigate}>
          <Trail isDisabled onAction={onAction} />
        </Routed>,
      )

      const links = [textOf('First item'), textOf('Second item')]

      expect(links.map((link) => link.props['aria-disabled'] === true)).toEqual(
        [true, true],
      )
      await fireEvent.press(textOf('First item'))
      await fireEvent.press(textOf('Second item'))
      expect(navigate).not.toHaveBeenCalled()
      expect(onAction).not.toHaveBeenCalled()
    })
  })

  describe('appearance', () => {
    it('lays the items out in a row that wraps', async () => {
      await render(
        <Breadcrumbs aria-label="Label" testID="trail">
          <BreadcrumbsItem>First item</BreadcrumbsItem>
        </Breadcrumbs>,
      )

      expect(styleOf(screen.getByTestId('trail'))).toMatchObject({
        alignItems: 'center',
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
      })
    })

    it('lets an item shrink to the row, so its label wraps inside it', async () => {
      await render(<Trail />)

      expect(styleOf(item('first'))).toMatchObject({
        alignItems: 'center',
        columnGap: 6,
        flexDirection: 'row',
        flexShrink: 1,
      })
      expect(styleOf(textOf('Third item'))).toMatchObject({ flexShrink: 1 })
    })

    it('sets every item in t-body-small', async () => {
      await render(<Trail />)

      const link = screen.getByRole('link', { name: 'First item' })

      for (const label of [parentOf(link), textOf('Third item')]) {
        expect(styleOf(label)).toMatchObject({
          fontSize: typography.tBodySmallSize,
          letterSpacing: typography.tBodySmallTracking,
          lineHeight: typography.tBodySmallLineHeight,
        })
      }
    })

    it('draws the links in ink-muted at weight 500, and the current item in ink at 600', async () => {
      await render(<Trail />)

      const link = screen.getByRole('link', { name: 'First item' })

      expect(styleOf(parentOf(link))).toMatchObject({
        color: colors.inkMuted,
        fontWeight: 500,
      })
      expect(styleOf(link).color).toBeUndefined()
      expect(styleOf(textOf('Third item'))).toMatchObject({
        color: colors.ink,
        fontWeight: 600,
      })
    })

    // Kanso's page: the underline marks a link in every state, and the
    // weight and the missing rule tell the current item from the links.
    it('underlines every link in outline, and not the current item', async () => {
      await render(<Trail />)

      for (const name of ['First item', 'Second item']) {
        expect(styleOf(screen.getByRole('link', { name }))).toMatchObject({
          textDecorationColor: colors.outline,
          textDecorationLine: 'underline',
        })
      }
      expect(styleOf(textOf('Third item')).textDecorationLine).toBeUndefined()
    })

    it('holds a link on the web at least 32dp tall', async () => {
      Platform.OS = 'web'
      await render(<Trail />)

      const link = screen.getByRole('link', { name: 'First item' })

      expect(styleOf(link)).toMatchObject({
        minHeight: 32,
        paddingVertical: (32 - typography.tBodySmallLineHeight) / 2,
      })
    })

    it('draws a disabled link in ink at the Kanso disabled opacity', async () => {
      await render(<Trail isDisabled />)

      expect(styleOf(textOf('First item')).color).toBe(
        withOpacity(colors.ink, stateLayerOpacity.kansoDisabledContent),
      )
    })

    it('draws the chevron at 18dp in ink-muted', async () => {
      await render(<Trail />)

      const chevron = chevronOf('first')

      expect(chevron.props).toMatchObject({
        color: colors.inkMuted,
        height: 18,
        width: 18,
      })
      expect(styleOf(chevron)).toMatchObject({ flexShrink: 0 })
    })

    it('mirrors the chevron under right-to-left', async () => {
      jest.replaceProperty(I18nManager, 'isRTL', true)
      await render(<Trail />)

      const chevron = chevronOf('first')

      expect(styleOf(chevron).transform).toEqual([{ scaleX: -1 }])
    })

    it('leaves the chevron as drawn under left-to-right', async () => {
      await render(<Trail />)

      const chevron = chevronOf('first')

      expect(styleOf(chevron).transform).toBeUndefined()
    })
  })
})
