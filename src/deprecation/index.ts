// What a family that has moved to Kanso warns with, for a prop or a value
// Kanso drops: the prop still compiles and still draws, and a development
// build says once what to use instead, so a call site learns of it before a
// later breaking release removes it. web's src/deprecation does the same.
//
// A development build is React Native's `__DEV__`, which Metro sets on a
// device and React Native Web's Vite plugin sets from the mode, so a release
// build never warns. src/button/size.ts warns the actions family's sizes the
// same way.

const warned = new Set<string>()

/**
 * Warns, once per `component` and `what` in a development build, that `what`
 * is deprecated: what it draws now, and what to use instead.
 *
 * ```ts
 * warnDeprecated('Chip', 'elevated', 'draws the outlined chip. Leave it out')
 * ```
 */
function warnDeprecated(component: string, what: string, instead: string) {
  const key = `${component}:${what}`

  if (__DEV__ && !warned.has(key)) {
    warned.add(key)
    console.warn(
      `react-native-kanso-ui: ${component}'s ${what} is deprecated and ${instead}; it will be removed in a later breaking release.`,
    )
  }
}

/**
 * Warns, once per `component` and `what` in a development build, that `what`
 * is a prop or value kanso-ui takes that has no meaning on a phone, and what
 * the component does with it instead. Such a prop is accepted, so a call site
 * shared with web compiles, rather than diverging from web's without a word.
 *
 * ```ts
 * warnIgnored('AppBar', 'search', 'draws nothing on a phone')
 * ```
 */
function warnIgnored(component: string, what: string, instead: string) {
  const key = `ignored:${component}:${what}`

  if (__DEV__ && !warned.has(key)) {
    warned.add(key)
    console.warn(
      `react-native-kanso-ui: ${component}'s ${what} is kanso-ui's for the web and ${instead}.`,
    )
  }
}

/**
 * Warns once per `key` in a development build with `message` as written,
 * for a deprecation no prop names: a whole component.
 *
 * ```ts
 * warnOnce('NavigationRail', 'NavigationRail is deprecated. …')
 * ```
 */
function warnOnce(key: string, message: string) {
  const once = `once:${key}`

  if (__DEV__ && !warned.has(once)) {
    warned.add(once)
    console.warn(`react-native-kanso-ui: ${message}`)
  }
}

export { warnDeprecated, warnIgnored, warnOnce }
