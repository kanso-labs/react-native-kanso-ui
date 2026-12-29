// Holds back the frames Reanimated draws, for a test of a surface whose UI
// thread runs late. Under Jest, Reanimated's JavaScript implementation asks
// for each frame through `requestAnimationFrame`, which it points at a timer,
// so the frames and the JavaScript thread's own timers share one fake clock.
// While held, a frame asked for is kept rather than scheduled, so the clock
// can run past an animation's duration without the animation reaching its
// end, as when a device drops frames. `release` puts the timer back and draws
// each frame kept, at the clock's time then.
function holdFrames() {
  const original = globalThis.requestAnimationFrame
  const kept: FrameRequestCallback[] = []

  globalThis.requestAnimationFrame = (callback: FrameRequestCallback) => {
    kept.push(callback)
    return kept.length
  }

  return {
    release: () => {
      globalThis.requestAnimationFrame = original
      for (const frame of kept.splice(0)) {
        original(frame)
      }
    },
  }
}

export { holdFrames }
