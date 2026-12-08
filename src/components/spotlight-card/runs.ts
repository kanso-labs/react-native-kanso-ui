// A title's runs: the stretches of it no line break falls inside, split the
// way iOS's and Android's line breakers split a text, and the web's, so the
// widest of them is the narrowest the title can be laid out. The breaks are
// Unicode's line breaking rules, UAX #14, which ICU on Android, CoreText on
// iOS and Chromium all follow, as far as a title needs them.
//
// - Breaking whitespace ends a run and is dropped, but a no-break space,
//   U+00A0, U+2007 or U+202F, is part of one, so "10 km" written with one is a
//   single run. A zero-width space ends a run too.
// - A hyphen ends the run it closes, "sign-in" being "sign-" and "in", but
//   for one before a number, which stays with it, as in "-5". An en dash ends
//   the run it closes too. An em dash is a run of its own, a break on either
//   side of it, but two of them side by side stay together. A slash ends
//   none, since Chromium breaks after none between two letters, so
//   "Read/write" is one run, as the web's card measures it.
// - A soft hyphen ends the run it closes, which takes the hyphen a line drawn
//   there ends with, on iOS and the web. Android breaks at none while its
//   hyphenation is off, as the title's is until it takes the whole row, so
//   there the word stays one run.
// - Two Han, Hiragana, Katakana or Hangul characters side by side are two
//   runs, since the platforms and Chromium break between them, so a long
//   Korean word wraps between its syllables. So are one of them and a Latin
//   letter or a digit beside it. An opening bracket such as 「 starts a run and
//   stays with the character after it. A character a line may not start
//   with, a closing bracket such as 」, 、 or 。, a small kana or the
//   prolonged sound mark ー, stays with the character before it, and a run
//   may end after it.
// - Thai, Lao, Khmer and Myanmar write no space between words, and both
//   platforms break them at words found in a dictionary. `Intl.Segmenter`'s
//   word boundaries stand in for those where the engine has it. Hermes has no
//   `Intl.Segmenter` on either platform, so a title with any character in one
//   of those scripts has no runs there, its Latin words included, and is not
//   measured.

// Whitespace a line may break at: everything `\s` matches but the no-break
// spaces and U+FEFF, which is a no-break space too, and the zero-width space,
// which `\s` leaves out.
const SPACE = /^(?:[^\S\u00A0\u2007\u202F\uFEFF]|\u200B)$/u

// A hyphen, after which a line may break, but for before a number.
const HYPHEN = /^[-\u2010]$/u
const NUMBER = /^\p{N}$/u
const EN_DASH = '\u2013'
const EM_DASH = '\u2014'
const SOFT_HYPHEN = '\u00AD'

// A letter or a digit, which a line may break between and an ideograph.
const WORD = /^[\p{L}\p{N}]$/u

// A character a line may break before and after when its neighbour is one too.
const IDEOGRAPHIC =
  /^[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}]$/u

// The East Asian characters a line may not start with: closing brackets,
// commas and full stops, small kana, the prolonged sound mark and the
// iteration marks.
const NO_START =
  /^[、。々〉》」』】〕〗〙〛〞〟ぁぃぅぇぉっゃゅょゎゕゖゝゞァィゥェォッャュョヮヵヶ・ーヽヾㇰ-ㇿ！），．：；？］｝｠｡｣-･ｧ-ｰ]$/u

// The East Asian opening brackets, which a line may not end with.
const OPENING = /^[〈《「『【〔〖〘〚〝（［｛｟｢]$/u

// The scripts written with no space between words.
const UNSPACED =
  /[\p{Script=Khmer}\p{Script=Lao}\p{Script=Myanmar}\p{Script=Thai}]/u
const UNSPACED_CHARACTER = new RegExp(`^${UNSPACED.source}$`, 'u')

type WordSegmenter = new (
  locales: undefined,
  options: { readonly granularity: 'word' },
) => { segment: (text: string) => Iterable<{ readonly index: number }> }

/**
 * Whether a line may break between `previous` and `character`; see the
 * header. `word` says whether `Intl.Segmenter` found a word boundary there.
 */
function breaksBetween(
  previous: string,
  character: string,
  {
    softHyphens,
    word,
  }: { readonly softHyphens: boolean; readonly word: boolean },
): boolean {
  if (NO_START.test(character) || OPENING.test(previous)) {
    return false
  }
  if (character === EM_DASH) {
    return previous !== EM_DASH
  }
  if (previous === EM_DASH || previous === EN_DASH || OPENING.test(character)) {
    return true
  }
  if (HYPHEN.test(previous)) {
    return !NUMBER.test(character)
  }
  if (previous === SOFT_HYPHEN) {
    return softHyphens
  }
  if (
    (IDEOGRAPHIC.test(previous) || NO_START.test(previous)) &&
    WORD.test(character)
  ) {
    return true
  }
  if (IDEOGRAPHIC.test(character) && WORD.test(previous)) {
    return true
  }
  return (
    word &&
    UNSPACED_CHARACTER.test(previous) &&
    UNSPACED_CHARACTER.test(character)
  )
}

/**
 * `title`'s runs, in order, or `undefined` where the title is in a script the
 * engine cannot find words in; see the header. `softHyphens` says whether a
 * line breaks at a soft hyphen, as it does on iOS and the web.
 */
function runsOf(
  title: string,
  { softHyphens }: { readonly softHyphens: boolean },
): readonly string[] | undefined {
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
      if (
        run !== '' &&
        breaksBetween(previous, character, {
          softHyphens: softHyphens && run !== SOFT_HYPHEN,
          word: words.has(at),
        })
      ) {
        // A line broken at a soft hyphen ends with a hyphen drawn there.
        runs.push(previous === SOFT_HYPHEN ? `${run.slice(0, -1)}-` : run)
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
