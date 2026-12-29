import type { ReactNode } from 'react'

import { useEffect, useMemo, useRef, useState } from 'react'
import { I18nManager, Linking, StatusBar, StyleSheet, Text as RNText, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { SafeAreaProvider } from 'react-native-safe-area-context'

import type { AppBarProps } from '../src'

import * as Now from '../src'
import * as NowGlyphs from '../src/glyphs'
import * as Before from '../src'
import * as BeforeGlyphs from '../src/glyphs'

type Case = Partial<AppBarProps> & { readonly rtl?: boolean; readonly paragraphs?: number }

function kitOf(L: typeof Now, G: typeof NowGlyphs) {
const { Button, IconButton, Link } = L
const { ArrowBackGlyph, PlusGlyph, SearchGlyph } = G
const BACK = <IconButton aria-label="Back"><ArrowBackGlyph /></IconButton>
const SEARCH = <IconButton aria-label="Search"><SearchGlyph /></IconButton>
const ADD = <Button collapsesLabel icon={<PlusGlyph />}>Add item</Button>
const TWO_ACTIONS = <>{SEARCH}<IconButton aria-label="More"><PlusGlyph /></IconButton></>
const THREE_ACTIONS = <>{SEARCH}<IconButton aria-label="More"><PlusGlyph /></IconButton><IconButton aria-label="Other"><SearchGlyph /></IconButton></>

const RED = { color: '#ff0000' }
const BLUE = { color: '#0000ff' }
const UNDER = <RNText style={BLUE}>Supporting line</RNText>
const CASES: Record<string, Case> = {
  c1: { headline: <RNText style={RED}>Aging days</RNText>, subtitle: UNDER },
  c1k: { headline: <RNText style={RED}>Aging days</RNText>, kicker: 'Kicker', subtitle: UNDER },
  c2: { headline: <RNText style={RED}>A paging headline that goes on two</RNText>, subtitle: UNDER },
  c3: { headline: <RNText style={RED}>A paging headline that goes on to a third of its lines here</RNText>, subtitle: UNDER },
  clabel: { headline: <RNText style={RED}>Headline</RNText>, trailing: ADD },
  collapsed: { collapsedHeadline: '$1,245.32', headline: 'Headline of $1,245.32' },
  kicker: { kicker: 'Kicker', subtitle: 'Supporting line' },
  label: { trailing: ADD },
  label2: { headline: 'A headline long enough for two lines', trailing: ADD },
  link: { headline: <Link href="/headline" onPress={() => { console.log('PRESSED') }}>Headline</Link> },
  long: { headline: 'Headline and more', trailing: THREE_ACTIONS },
  long3: { headline: 'Headline and then more', trailing: THREE_ACTIONS },
  longhe3: { headline: 'כותרת ראשית ועוד הרבה מילים', trailing: THREE_ACTIONS },
  longhe: { headline: 'כותרת ראשית ועוד מילים', trailing: THREE_ACTIONS },
  longrtl: { headline: 'Headline and more', rtl: true, trailing: THREE_ACTIONS },
  noback: { leading: undefined },
  one: {},
  rtl: { headline: 'כותרת ראשית', rtl: true },
  rtl2: { headline: 'כותרת ראשית ארוכה מאוד בשתי שורות', rtl: true, subtitle: 'שורת משנה' },
  rtlen: { headline: 'Headline', rtl: true, subtitle: 'Supporting line' },
  short: { paragraphs: 9 },
  span: { headline: <>You have <RNText style={{ color: '#a03030' }}>12 items</RNText></> },
  sub: { subtitle: 'Supporting line' },
  sub2: { headline: 'A headline long enough for two lines', subtitle: 'Supporting line' },
  sub3: { headline: 'A headline that is long enough to need three lines here', subtitle: 'Supporting line' },
  two: { headline: 'A headline long enough for two lines' },
}

return { BACK, CASES, L, TWO_ACTIONS }
}
const KITS = { before: kitOf(Before as any, BeforeGlyphs as any), now: kitOf(Now, NowGlyphs) }

type Ask = { old: boolean; busy: number; name: string; scheme: 'dark' | 'light'; size: 'lg' | 'md'; open: number; paragraphs?: number; words?: string; n: number }

const DRIVE = process.env.EXPO_PUBLIC_DRIVE
const say = console.log
console.log = (...all: unknown[]) => {
  say(...all)
  if (DRIVE !== undefined) fetch(`${DRIVE}/log`, { body: all.map(String).join(' '), method: 'POST' }).catch(() => {})
}
let count = 0
let scroller: { scrollTo: (to: { animated: boolean; y: number }) => void } | null = null

function read(url: null | string, now: Ask): Ask {
  if (url === null) return now
  const [path = '', query = ''] = (url.split('://')[1] ?? '').split('?')
  const q = Object.fromEntries(query.split('&').filter(Boolean).map((one) => one.split('=')))
  if (path === 'to') {
    scroller?.scrollTo({ animated: q.animated === '1', y: Number(q.y) })
    return now
  }
  if (path === 'force') {
    I18nManager.allowRTL(true)
    I18nManager.forceRTL(q.rtl === '1')
    console.log('FORCE', q.rtl, 'now', I18nManager.isRTL, I18nManager.doLeftAndRightSwapInRTL)
    return now
  }
  if (path === 'set') {
    return {
      ...now,
      busy: q.busy === undefined ? now.busy : Number(q.busy),
      paragraphs: q.paragraphs === undefined ? now.paragraphs : Number(q.paragraphs),
      words: q.words === undefined ? now.words : decodeURIComponent(q.words),
    }
  }
  count += 1
  return {
    busy: Number(q.busy ?? 0),
    n: count,
    name: path,
    old: q.old === '1',
    open: Number(q.open ?? 0),
    paragraphs: q.paragraphs === undefined ? undefined : Number(q.paragraphs),
    scheme: q.scheme === 'dark' ? 'dark' : 'light',
    size: q.size === 'lg' ? 'lg' : 'md',
  }
}

function Page({ ask }: { readonly ask: Ask }) {
  const { BACK, CASES, L, TWO_ACTIONS } = ask.old ? KITS.before : KITS.now
  const { AppBar, Text, useAppBarCollapse, useTheme } = L
  const { paragraphs = 30, rtl, ...props } = CASES[ask.name] ?? {}
  const theme = useTheme()
  const { bar, contentInset, scrollView } = useAppBarCollapse({ initialOffset: ask.open })
  const { ref } = scrollView
  useEffect(() => {
    scroller = { scrollTo: (to) => (ref.current as any)?.scrollTo(to) }
  }, [ref])
  const content = useMemo(() => {
    const rows: ReactNode[] = []
    for (let i = 0; i < (ask.paragraphs ?? paragraphs); i += 1) {
      rows.push(<Text key={i} tone="muted">Supporting line. Scroll this screen to watch the bar give its height back to the content.</Text>)
    }
    return rows
  }, [ask.paragraphs, paragraphs])
  const over = ask.words === undefined ? null : { headline: ask.words }

  return (
    <View style={[styles.fill, rtl === true ? styles.rtl : null, { backgroundColor: theme.colors.paper }]}>
      <AppBar headline="Headline" leading={BACK} size={ask.size} trailing={TWO_ACTIONS} {...props} {...over} {...bar} />
      <Animated.ScrollView
        {...scrollView}
        contentContainerStyle={{ gap: 12, paddingBottom: 16 + contentInset.bottom, paddingHorizontal: 16, paddingTop: 16 + contentInset.top }}
        contentOffset={{ x: 0, y: ask.open }}
        style={styles.fill}
      >
        {content}
      </Animated.ScrollView>
    </View>
  )
}

export function Harness() {
  const [ask, setAsk] = useState<Ask>()
  const latest = useRef<Ask>({ busy: 0, n: 0, name: 'one', old: false, open: 0, scheme: 'light', size: 'md' })
  useEffect(() => {
    const take = (url: null | string) => {
      latest.current = read(url, latest.current)
      setAsk(latest.current)
    }
    // Asks a server beside the simulator what to show, where a link would ask first.
    if (process.env.EXPO_PUBLIC_DRIVE !== undefined) {
      take('travel://one')
      let last = ''
      const poll = setInterval(() => {
        fetch(`${process.env.EXPO_PUBLIC_DRIVE}/ask`)
          .then((answer) => answer.text())
          .then((said) => {
            if (said !== last && said !== '') {
              last = said
              take(`travel://${said.split(' ')[1]}`)
            }
          })
          .catch(() => {})
      }, 100)
      return () => clearInterval(poll)
    }
    void Linking.getInitialURL().then((url) => take(url ?? null))
    const said = Linking.addEventListener('url', ({ url }) => take(url))
    return () => said.remove()
  }, [])
  // Holds the JavaScript thread for `busy` ms at a time, with 5 ms between.
  useEffect(() => {
    if (ask === undefined || ask.busy === 0) return undefined
    let live = true
    const hold = () => {
      if (!live) return
      const until = Date.now() + ask.busy
      while (Date.now() < until) { /* held */ }
      setTimeout(hold, 5)
    }
    hold()
    return () => { live = false }
  }, [ask?.busy])

  const { ThemeScope } = (ask?.old === true ? KITS.before : KITS.now).L
  return ask === undefined ? null : (
    <SafeAreaProvider>
      <StatusBar barStyle={ask.scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <ThemeScope scheme={ask.scheme} style={styles.fill}>
        <Page ask={ask} key={ask.n} />
      </ThemeScope>
    </SafeAreaProvider>
  )
}

const styles = StyleSheet.create({ fill: { flex: 1 }, rtl: { direction: 'rtl' } })
