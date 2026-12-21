// What an animated view's `useAnimatedStyle` hooks write, apart from its
// static style. Reanimated's `getAnimatedStyle` merges the two, so it cannot
// say whether a size or a place is written on every frame of an animation,
// as layout a React commit pauses, or sits still in the static style. Its
// Jest build keeps the animated part alone on the view's `jestAnimatedStyle`,
// which this reads.

type Animatable = { readonly props: Readonly<Record<string, unknown>> }

/** The style keys a view's animated styles write, sorted by name. */
function animatedKeysOf(element: Animatable): string[] {
  const held = element.props.jestAnimatedStyle
  const value =
    typeof held === 'object' && held !== null && 'value' in held
      ? held.value
      : undefined
  const keys =
    typeof value === 'object' && value !== null ? Object.keys(value) : []
  return [...keys].sort()
}

export { animatedKeysOf }
