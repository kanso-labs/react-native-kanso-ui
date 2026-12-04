import type { ComponentRef, Ref } from 'react'
import type {
  ImageProps,
  ImageSourcePropType,
  ImageStyle,
  StyleProp,
  TextStyle,
  ViewProps,
  ViewStyle,
} from 'react-native'

import { Image, Text as NativeText, View } from 'react-native'

import type { ResolvedTheme } from '../theme/scope'
import type { MarkSize, MarkTone, PersonTone } from './styles'

import { PersonGlyph } from '../glyphs'
import { useLocaleOf } from '../i18n/provider'
import { useTheme } from '../theme/scope'
import { composeStyles } from '../theme/styles'
import { useFontFamily } from '../typography/fonts'
import { familyStyle, useTypeRole } from '../typography/roles'
import { useImageLoadingStatus } from './image'
import { initialOfThing, initialsOfPerson } from './initials'
import {
  GLYPH_SHARE,
  initialsStylesOf,
  markStyles,
  markStylesOf,
  personStylesOf,
} from './styles'

/** The native props a picture's own `Image` takes, as Avatar and ProductIcon take them. */
type MarkImageProps = Pick<
  ImageProps,
  | 'crossOrigin'
  | 'fadeDuration'
  | 'progressiveRenderingEnabled'
  | 'referrerPolicy'
  | 'resizeMethod'
>

type MarkProps = Omit<ViewProps, 'children' | 'style'> & {
  /**
   * Hides the mark from screen readers, for one beside the name it stands
   * for, which would otherwise be announced twice.
   */
  readonly decorative?: boolean
  /** Props for the picture's own `Image`. */
  readonly imgProps?: MarkImageProps
  /** Supplies the fallback's initials, and the accessible name unless decorative. */
  readonly name: string
  readonly ref?: Ref<ComponentRef<typeof View>>
  /**
   * Whether a person with no initials to take, a blank name, draws the
   * anonymous person, or an empty disc, as a loading skeleton wants.
   */
  readonly showPersonIcon?: boolean
  readonly size: MarkSize
  /**
   * Draws a person's mark as Kanso's rounded square, for a team, rather than
   * the circle. A thing's mark is a square already.
   */
  readonly square?: boolean
  /** A picture to show in place of the initials once it has loaded. */
  readonly src?: string
  readonly style?: StyleProp<ViewStyle>
} & (
    | {
        /** Anything else, which ProductIcon draws, in Material Design's. */
        readonly kind: 'thing'
        readonly tone: MarkTone
      }
    | {
        /** A person, which Avatar draws, in one of Kanso's tones. */
        readonly kind: 'person'
        readonly tone: PersonTone
      }
  )

// What each kind of mark is drawn as. The header of `./styles` says why the
// two differ where they do; everything not in this table is the same for
// both.
const KINDS = {
  person: {
    initials: initialsOfPerson,
    resizeMode: 'cover',
    shape: 'circle',
    tintsFallback: false,
  },
  thing: {
    initials: initialOfThing,
    resizeMode: 'contain',
    shape: 'square',
    tintsFallback: true,
  },
} as const

// The role each of a person's tones draws its initials and the anonymous
// person in.
const CONTENT: Readonly<Record<PersonTone, keyof ResolvedTheme['colors']>> = {
  accent: 'onAccentSoft',
  ink: 'onInk',
  neutral: 'ink',
}

// The sizing token each of a person's sizes is drawn at.
const KANSO_SIZE = {
  lg: 'kansoAvatarLg',
  md: 'kansoAvatarMd',
  sm: 'kansoAvatarSm',
} as const satisfies Record<MarkSize, keyof ResolvedTheme['sizing']>

// The voice face's regular weight, which a person's initials take at every
// size.
const VOICE_WEIGHT = 400

/**
 * The small identity mark Avatar and ProductIcon both render: a picture once
 * it has loaded, initials until then or if it fails, named for whoever or
 * whatever it stands for. Shared rather than written into each, so a fix to
 * one reaches both, as on web. Not a component of the library's own, and not
 * exported from the package.
 */
function Mark({
  decorative = false,
  imgProps,
  kind,
  name,
  showPersonIcon = true,
  size,
  square = false,
  src,
  style,
  tone,
  ...props
}: MarkProps) {
  const { initials, resizeMode, shape, tintsFallback } = KINDS[kind]
  const theme = useTheme()
  const label = useTypeRole('labelLarge')
  const voice = familyStyle(
    useFontFamily(theme.typography.fontFamilyVoice, VOICE_WEIGHT),
  )
  const { handlersFor, previous, status } = useImageLoadingStatus(src)

  const own = markStylesOf(theme)
  const text = initialsStylesOf(theme)
  const person = personStylesOf(theme)
  const locale = useLocaleOf(undefined)
  const fallback = initials(name, locale)
  // A person's mark is Kanso's Avatar; a thing's keeps Material Design's
  // until ProductIcon's own family moves. See ./styles.
  const box =
    kind === 'person'
      ? composeStyles<ViewStyle>(
          own.base,
          person[square ? 'square' : 'circle'],
          person[size],
          person[personToneOf(tone)],
        )
      : composeStyles<ViewStyle>(
          own.base,
          own[shape],
          markStyles[size],
          tintsFallback ? undefined : own[thingToneOf(tone)],
        )
  const initialsStyle =
    kind === 'person'
      ? composeStyles<TextStyle>(
          voice,
          person[`${size}Text`],
          person[`${personToneOf(tone)}Text`],
        )
      : composeStyles<TextStyle>(label, text[size], text[thingToneOf(tone)])

  // Announced as an image named for whoever or whatever it stands for,
  // rather than letting the initials be read: "AL" is not what anyone means
  // to announce. A blank name names nothing, so the mark is then a plain
  // view, which a screen reader passes over rather than reading as an image
  // with no name. A decorative mark is hidden outright, its initials with it.
  const named = !decorative && name.trim() !== ''

  // The initials while no picture shows: before the first loads, and once
  // one fails. They are left out under a picture rather than kept beneath
  // it, since a letterboxed logo would show them through its transparent
  // parts.
  const showsPicture = status === 'loaded' || previous !== undefined
  let initialsNode = null
  if (!showsPicture && kind === 'person' && fallback === '') {
    // A person with no initials to take, a blank name or one still loading,
    // draws the anonymous person glyph in the tone's content colour, three
    // fifths of the disc. The glyph hides itself from screen readers.
    initialsNode = showPersonIcon ? (
      <PersonGlyph
        color={theme.colors[CONTENT[personToneOf(tone)]]}
        size={theme.sizing[KANSO_SIZE[size]] * GLYPH_SHARE}
      />
    ) : null
  } else if (!showsPicture) {
    // The initials keep their size whatever the device's text size asks
    // for: the mark is a fixed size and clips what runs past it, and the
    // name a screen reader reads is what they stand for.
    const initialsText = (
      <NativeText allowFontScaling={false} style={initialsStyle}>
        {fallback}
      </NativeText>
    )
    initialsNode = tintsFallback ? (
      <View
        style={composeStyles<ViewStyle>(
          markStyles.fallback,
          kind === 'thing' ? own[thingToneOf(tone)] : undefined,
        )}
      >
        {initialsText}
      </View>
    ) : (
      initialsText
    )
  }

  return (
    <View
      accessible={named ? true : undefined}
      aria-hidden={decorative ? true : undefined}
      aria-label={named ? name : undefined}
      role={named ? 'img' : undefined}
      {...props}
      style={composeStyles<ViewStyle>(box, style)}
    >
      {initialsNode}
      {/* Two pictures at most, laid over the initials. The one last loaded
          stays while a new `src` loads, and the new one is drawn on top of
          it from the start, hidden until it has loaded. Neither is inverted
          by the iOS Smart Invert setting, which is meant for interface
          colours rather than pictures. */}
      {previous === undefined ? null : (
        <Image
          accessibilityIgnoresInvertColors
          key={previous}
          resizeMode={resizeMode}
          source={sourceOf(previous)}
          style={markStyles.image}
        />
      )}
      {src === undefined || status === 'error' ? null : (
        <Image
          accessibilityIgnoresInvertColors
          key={src}
          {...imgProps}
          {...handlersFor(src)}
          resizeMode={resizeMode}
          source={sourceOf(src)}
          style={composeStyles<ImageStyle>(
            markStyles.image,
            status === 'loaded' ? undefined : markStyles.imagePending,
          )}
        />
      )}
    </View>
  )
}

// A person's tone, from a tone the mark was handed: Avatar hands a person
// only Kanso's, and anything else draws as `neutral`.
function personToneOf(tone: MarkTone | PersonTone): PersonTone {
  return tone === 'accent' || tone === 'ink' ? tone : 'neutral'
}

// An address as the source `Image` takes. The compiler keeps the one it made
// for as long as the address is the same, so a re-render hands the image the
// object it already had.
function sourceOf(uri: string): ImageSourcePropType {
  return { uri }
}

// A thing's tone, from a tone the mark was handed: ProductIcon hands a thing
// only Material Design's, and anything else draws as `primary`.
function thingToneOf(tone: MarkTone | PersonTone): MarkTone {
  return tone === 'accent' || tone === 'ink' || tone === 'neutral'
    ? 'primary'
    : tone
}

export type { MarkImageProps, MarkProps }

export { Mark }
