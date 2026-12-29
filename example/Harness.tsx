/* A reviewer's probe: draws this branch's bar and main's in the same page. */
import { useEffect, useRef, useState } from 'react'
import { I18nManager, Platform, RefreshControl, StatusBar, StyleSheet, Text as T, View } from 'react-native'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'

import * as Main from '../before'
import * as Now from '../src'

const HOST = 'http://127.0.0.1:8123'
const post = (path: string, body: unknown) =>
  fetch(`${HOST}/${path}`, { body: JSON.stringify(body), method: 'POST' }).catch(() => {})

let seen: any = null
let scroller: any = null
let touch: any = null
let lift: any = null
let offset: any = null
let at = 0
let top = 0
;(globalThis as any).__probe = (told: any) => {
  seen = told
}

const words: Record<string, any> = {
  desc: { h: 'Typing glyphs', s: 'Quiet hyphens' },
  icon: { h: 'Headline', icon: true },
  kicksub: { h: 'Headline', k: 'Kicker', s: 'Supporting line' },
  label: { h: 'Headline', t: 'label' },
  label2: { h: 'A headline that is long enough for two', t: 'label' },
  link: { h: 'Headline', link: true },
  long: { h: 'Headline and more', t: 'three' },
  noback: { h: 'Headline', back: false },
  one: { h: 'Headline' },
  shorter: { h: 'Headline of 1,240.50', c: '1,240.50' },
  sub: { h: 'Headline', s: 'Supporting line' },
  center: { h: 'Headline', center: true },
  three: { h: 'A headline that is long enough to be set in three lines or so', s: 'Supporting line' },
  two: { h: 'A headline that is long enough for two', s: 'Supporting line' },
  twoplain: { h: 'A headline that is long enough for two' },
  hetwo: { h: 'כותרת ראשית ארוכה מספיק לשתי שורות', s: 'שורת משנה' },
  under: { h: 'Headline and some more', t: 'label' },
  heunder: { h: 'כותרת ראשית ועוד קצת', t: 'label' },
  he: { h: 'כותרת ראשית', s: 'שורת משנה' },
  helong: { h: 'כותרת ראשית ועוד קצת', t: 'three' },
}

function Page({ ask }: { readonly ask: any }) {
  const L: any = ask.impl === 'main' ? Main : Now
  const { AppBar, Button, IconButton, Link, useAppBarCollapse, useTheme } = L
  const c = { ...words[ask.case], ...ask.over }
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  useEffect(() => { top = insets.top }, [insets.top])
  const [viewport, setViewport] = useState(0)
  const { bar, contentInset, scrollView } = useAppBarCollapse({ initialOffset: ask.open ?? 0 })
  const { onLayout, ref } = scrollView
  offset = bar.collapse.offset
  useEffect(() => {
    scroller = ref
    touch = scrollView.onTouchStart
    lift = scrollView.onTouchEnd
  }, [ref])
  const glyph = (color: string) => <View style={{ backgroundColor: color, height: 20, width: 20 }} />
  const ib = (name: string) => <IconButton aria-label={name}>{glyph('#777777')}</IconButton>
  const tint = (text: any, color: string) => (ask.color === 1 ? <T style={{ color }}>{text}</T> : text)
  let headline: any = tint(c.h, '#ff0000')
  if (c.icon) headline = <>{c.h} <View style={{ backgroundColor: '#ff0000', height: 24, width: 24 }} /></>
  if (c.link) headline = <Link href="/x" onPress={(e: any) => { e?.preventDefault?.(); void post('log', { pressed: at }) }}>{c.h}</Link>
  const trailing = c.t === 'three' ? <>{ib('A')}{ib('B')}{ib('C')}{ib('D')}{ib('E')}</>
    : c.t === 'label' ? <Button collapsesLabel icon={glyph('#777777')}>Add an item</Button>
    : c.t === 'none' ? undefined : <>{ib('A')}{ib('B')}</>
  const spacer = ask.reach === null ? 100 : Math.max(0, viewport + (ask.reach ?? 1500) - contentInset.top)
  const [refreshing, setRefreshing] = useState(false)

  return (
    <View style={[styles.fill, { backgroundColor: theme.colors.paper }, ask.rtl === 1 ? styles.rtl : null]}>
      <AppBar
        align={c.center ? 'center' : undefined}
        collapsedHeadline={c.c}
        contentMaxInlineSize={ask.max}
        headline={headline}
        kicker={c.k}
        leading={c.back === false ? undefined : ib('Back')}
        size={ask.size ?? 'md'}
        style={ask.bg === undefined ? undefined : { backgroundColor: ask.bg }}
        subtitle={c.s === undefined ? undefined : tint(c.s, '#0000ff')}
        trailing={trailing}
        {...bar}
      />
      <Animated.ScrollView
        {...scrollView}
        contentContainerStyle={{ paddingBottom: contentInset.bottom, paddingTop: contentInset.top }}
        contentOffset={{ x: 0, y: ask.open ?? 0 }}
        onLayout={(e: any) => { setViewport(e.nativeEvent.layout.height); onLayout(e) }}
        refreshControl={ask.refresh ? <RefreshControl onRefresh={() => { setRefreshing(true); setTimeout(() => setRefreshing(false), 1500) }} progressViewOffset={contentInset.top} refreshing={refreshing} /> : undefined}
        style={styles.fill}
      >
        <View style={{ height: spacer }}>
          <View style={{ backgroundColor: '#00c000', height: 8, marginTop: 40, width: 24 }} />
        </View>
      </Animated.ScrollView>
    </View>
  )
}

export function Harness() {
  const [ask, setAsk] = useState<any>({ case: 'one', key: 0 })
  const reduced = useReducedMotion()
  const last = useRef(0)
  useEffect(() => {
    let live = true
    const take = async () => {
      while (live) {
        try {
          const said = await (await fetch(`${HOST}/ask`)).json()
          if (said.n !== last.current) {
            last.current = said.n
            if (said.op === 'show') { seen = null; setAsk({ ...said, key: said.n }) }
            if (said.op === 'set') setAsk((now: any) => ({ ...now, ...said, key: now.key, over: { ...now.over, ...said.over } }))
            if (said.op === 'to') { at = said.y; if (said.animated !== 1 && said.hold !== 0 && Platform.OS === 'ios') { touch?.() } if (said.hold === 0) { lift?.({ nativeEvent: { touches: [] } }) } scroller?.current?.scrollTo({ animated: said.animated === 1, y: said.y }) }
            if (said.op === 'rtl') { I18nManager.allowRTL(true); I18nManager.forceRTL(said.on === 1) }
            if (said.op === 'busy') {
              const end = Date.now() + said.total
              const hold = () => {
                const until = Date.now() + said.block
                while (Date.now() < until) { /* held */ }
                if (Date.now() < end) setTimeout(hold, 5)
              }
              setTimeout(hold, 300)
            }
            await new Promise<void>((done) => { requestAnimationFrame(() => requestAnimationFrame(() => done())) })
            await post('ack', { isRTL: I18nManager.isRTL, n: said.n, reduced, offset: offset?.get(), seen, top })
          }
        } catch { /* the server is not up yet */ }
        await new Promise((done) => { setTimeout(done, 25) })
      }
    }
    void take()
    return () => { live = false }
  }, [])
  const { ThemeScope } = (ask.impl === 'main' ? Main : Now) as any

  return (
    <SafeAreaProvider>
      <StatusBar hidden />
      <ThemeScope theme={ask.slow === undefined ? undefined : { '--kui-motion-duration-medium1': `${ask.slow}ms` }} scheme={ask.scheme ?? 'light'} style={styles.fill}>
        <Page ask={ask} key={ask.key} />
      </ThemeScope>
    </SafeAreaProvider>
  )
}

const styles = StyleSheet.create({ fill: { flex: 1 }, rtl: { direction: 'rtl' } })
