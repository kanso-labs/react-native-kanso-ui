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

export { warnDeprecated }
