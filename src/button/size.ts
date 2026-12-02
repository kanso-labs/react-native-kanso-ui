// The sizes the actions family draws, and the ones it accepts but no longer
// draws, as web's src/button/size.ts sets them out. Kanso keeps Material
// Design's expressive scale for buttons but not its oversized end: a button,
// an icon button or a FAB stops at Kanso's largest control, 56dp. Button's
// and IconButton's `xl` and `xxl`, 96dp and 136dp once, still compile and
// render, at `lg`, and so do the FAB's `lg` and `xl`, at its one 56dp size.
// Each warns once in a development build, so a call site learns of it before
// a later breaking release removes them.
//
// A development build is React Native's `__DEV__`, which Metro sets on a
// device and React Native Web's Vite plugin sets from the mode, so a release
// build never warns.

/** A size as a component may be given it, deprecated steps included. */
type ActionSize = 'lg' | 'md' | 'xl' | 'xs' | 'xxl'

/** A size a component draws: Kanso's 32dp, 40dp and 56dp. */
type DrawnSize = 'lg' | 'md' | 'xs'

const warned = new Set<string>()

/**
 * The size a component draws for the one it was given: itself, or `lg` for
 * the deprecated `xl` and `xxl`, which it warns about.
 */
function drawnSize(size: ActionSize, component: string): DrawnSize {
  if (size !== 'xl' && size !== 'xxl') {
    return size
  }
  warnDeprecatedSize(component, size, 'lg')
  return 'lg'
}

/**
 * Warns, once per component and size in a development build, that `size` is
 * deprecated and renders at `drawn`.
 */
function warnDeprecatedSize(component: string, size: string, drawn: string) {
  const key = `${component}:${size}`

  if (__DEV__ && !warned.has(key)) {
    warned.add(key)
    console.warn(
      `react-native-kanso-ui: ${component}'s size="${size}" is deprecated and renders at size="${drawn}", Kanso's largest. Use size="${drawn}"; "${size}" will be removed in a later breaking release.`,
    )
  }
}

export { drawnSize, warnDeprecatedSize }
export type { ActionSize, DrawnSize }
