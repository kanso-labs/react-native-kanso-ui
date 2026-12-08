// A title's runs: the stretches of it no line break falls inside, split the
// way iOS's and Android's line breakers split a text, and the web's, so the
// widest of them is the narrowest the title can be laid out.
//
// - Breaking whitespace ends a run and is dropped, but a no-break space,
//   U+00A0, U+2007 or U+202F, is part of one, so "10 km" written with one is a
//   single run. A zero-width space ends a run too.
// - A hyphen ends the run it closes, "sign-in" being "sign-" and "in", but
//   for one before a number, which stays with it, as in "-5". A slash does
//   not, since Chromium breaks after none between two letters, so
//   "Read/write" is one run, as the web's card measures it.
// - Two Han, Hiragana, Katakana or Hangul characters side by side are two
//   runs, since the platforms and Chromium break between them, so a long
//   Korean word wraps between its syllables. A mark such as the prolonged sound
//   mark, or a closing full stop, is neither, and stays with the character
//   before it, as the platforms keep it there.
// - Thai, Lao, Khmer and Myanmar write no space between words, and both
//   platforms break them at words found in a dictionary. `Intl.Segmenter`'s
//   word boundaries stand in for those where the engine has it. Hermes has no
//   `Intl.Segmenter` on either platform, so a title in one of those scripts
//   has no runs there, and is not measured.

// Whitespace a line may break at: everything `\s` matches but the no-break
// spaces and U+FEFF, which is a no-break space too, and the zero-width space,
// which `\s` leaves out.
const SPACE = /^(?:[^\S\u00A0\u2007\u202F\uFEFF]|\u200B)$/u

// A hyphen, after which a line may break, but for before a number.
const BREAK_AFTER = /^[-\u2010]$/u
const NUMBER = /^\p{N}$/u

// A character a line may break before and after when its neighbour is one too.
const IDEOGRAPHIC =
  /^[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}]$/u

// The scripts written with no space between words.
const UNSPACED =
  /[\p{Script=Khmer}\p{Script=Lao}\p{Script=Myanmar}\p{Script=Thai}]/u
const UNSPACED_CHARACTER = new RegExp(`^${UNSPACED.source}$`, 'u')

type WordSegmenter = new (
  locales: undefined,
  options: { readonly granularity: 'word' },
) => { segment: (text: string) => Iterable<{ readonly index: number }> }

/**
 * `title`'s runs, in order, or `undefined` where the title is in a script the
 * engine cannot find words in; see the header.
 */
function runsOf(title: string): readonly string[] | undefined {
  const words = UNSPACED.test(title) ? wordBoundariesOf(title) : new Set()
  if (words === undefined) {
    return undefined
  }
  const runs: string[] = []
  let run = ''
  let previous = ''
  let at = 0
  for (const character of title) {
    if (SPACE.test(character)) {
      if (run !== '') {
        runs.push(run)
      }
      run = ''
    } else {
      const breaks =
        (BREAK_AFTER.test(previous) && !NUMBER.test(character)) ||
        (IDEOGRAPHIC.test(previous) && IDEOGRAPHIC.test(character)) ||
        (words.has(at) &&
          UNSPACED_CHARACTER.test(previous) &&
          UNSPACED_CHARACTER.test(character))
      if (run !== '' && breaks) {
        runs.push(run)
        run = ''
      }
      run += character
    }
    previous = run === '' ? '' : character
    at += character.length
  }
  if (run !== '') {
    runs.push(run)
  }
  return runs
}

/**
 * Where `Intl.Segmenter` puts a word boundary in `text`, as offsets in UTF-16
 * code units, or `undefined` where the engine has no `Intl.Segmenter`.
 */
function wordBoundariesOf(text: string): ReadonlySet<number> | undefined {
  // Read as possibly absent: Hermes has none, whatever the types say.
  const { Segmenter } = Intl as { readonly Segmenter?: WordSegmenter }
  if (Segmenter === undefined) {
    return undefined
  }
  const boundaries = new Set<number>()
  for (const { index } of new Segmenter(undefined, {
    granularity: 'word',
  }).segment(text)) {
    boundaries.add(index)
  }
  return boundaries
}

export { runsOf }
