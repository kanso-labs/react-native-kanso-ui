/* A reviewer's probe: draws this branch's bar and main's in the same page. */
import { useEffect, useRef, useState } from 'react'
import { I18nManager, Platform, RefreshControl, StatusBar, StyleSheet, Text as T, View } from 'react-native'
import Animated, { useAnimatedReaction, useReducedMotion } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'

import * as Main from '../before'
import * as Now from '../src'

const HOST = 'http://127.0.0.1:8123'
const post = (path: string, body: unknown) =>
  fetch(`${HOST}/${path}`, { body: JSON.stringify(body), method: 'POST' }).catch(() => {})

let seen: any = null
let scroller: any = null
let touch: any = null
let at = 0
let trace: any[] = []
const push = (t: number, y: number) => { trace.push([t, Math.round(y * 100) / 100]) }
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
  he: { h: 'כותרת ראשית', s: 'שורת משנה' },
  hetwo: { h: 'כותרת ראשית ועוד קצת מילים אחרות כאן', s: 'שורת משנה' },
  shorterplain: { h: 'Headline of 1,240.50' },
  m1: { h: '12 כותרת ראשית ועוד קצת מילים אחרות כאן' },
  m2: { h: '📅 כותרת ראשית ועוד קצת מילים אחרות כאן' },
  m3: { h: '(כותרת) ראשית ועוד קצת מילים אחרות כאן' },
  m4: { h: '\u200fA headline that is long enough for two' },
  m5: { h: '1,240.50 + 2,026.12 - 45,678.90 = 12.34 + 77' },
  m6: { h: 'Headline ראשית ועוד קצת מילים אחרות כאן' },
  m7: { h: 'כותרת ראשית ועוד קצת מילים אחרות כאן', link: true },
  m8: { h: '\u200eכותרת ראשית ועוד קצת מילים אחרות כאן' },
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
  useEffect(() => {
    scroller = ref
    touch = scrollView.onTouchStart
  }, [ref])
  useAnimatedReaction(() => bar.collapse.offset.value, (y: number, was: any) => { 'worklet'; if (y !== was) { scheduleOnRN(push, Date.now(), y) } })
  const glyph = (color: string) => <View style={{ backgroundColor: color, height: 20, width: 20 }} />
  const ib = (name: string) => <IconButton aria-label={name}>{glyph('#777777')}</IconButton>
  const tint = (text: any, color: string) => (ask.color === 1 ? <T style={{ color }}>{text}</T> : text)
  let headline: any = tint(c.h, '#ff0000')
  if (c.icon) headline = <>{c.h} <View style={{ backgroundColor: '#ff0000', height: 24, width: 24 }} /></>
  if (c.link) headline = <Link href="/x" onPress={(e: any) => { e?.preventDefault?.(); void post('log', { pressed: at }) }}>{c.h}</Link>
  const trailing = c.t === 'three' ? <>{ib('A')}{ib('B')}{ib('C')}</>
    : c.t === 'label' ? <Button collapsesLabel icon={glyph('#777777')}>Add an item</Button>
    : c.t === 'none' ? undefined : <>{ib('A')}{ib('B')}</>
  const spacer = ask.reach === null ? 100 : Math.max(0, viewport + (ask.reach ?? 1500) - contentInset.top)
  const [refreshing, setRefreshing] = useState(false)

  return (
    <View style={[styles.fill, { backgroundColor: theme.colors.paper }, ask.rtl === 1 ? styles.rtl : null]}>
      <AppBar
        align={c.center ? 'center' : undefined}
        collapsedHeadline={c.c ?? undefined}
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
        showsVerticalScrollIndicator={false}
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
            if (said.op === 'show') { seen = null; trace = []; setAsk({ ...said, key: said.n }) }
            if (said.op === 'set') setAsk((now: any) => ({ ...now, ...said, key: now.key, over: { ...now.over, ...said.over } }))
            if (said.op === 'to') { at = said.y; if (said.animated !== 1 && said.free !== 1 && Platform.OS === 'ios') { touch?.() } scroller?.current?.scrollTo({ animated: said.animated === 1, y: said.y }) }
            if (said.op === 'clear') { trace = [] }
            if (said.op === 'seq') {
              trace = []
              for (const part of said.parts) {
                setTimeout(() => {
                  push(Date.now(), -1)
                  setAsk((now: any) => ({ ...now, ...part.set, key: part.set?.case ? now.key + 0.5 : now.key }))
                  if (part.block) { requestAnimationFrame(() => { const until = Date.now() + part.block; while (Date.now() < until) { /* held */ } push(Date.now(), -2) }) }
                }, part.at)
              }
            }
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
            await post('ack', { isRTL: I18nManager.isRTL, n: said.n, reduced, seen, top, trace })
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
      <ThemeScope scheme={ask.scheme ?? 'light'} style={styles.fill}>
        <Page ask={ask} key={ask.key} />
      </ThemeScope>
    </SafeAreaProvider>
  )
}

const styles = StyleSheet.create({ fill: { flex: 1 }, rtl: { direction: 'rtl' } })
