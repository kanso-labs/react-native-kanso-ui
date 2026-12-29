import { useState } from 'react'
import { Pressable, View } from 'react-native'
import Animated from 'react-native-reanimated'

import { AppBar, useAppBarCollapse } from './index'

function Page({ collapsedHeadline, left, size }: any) {
  const [reach, setReach] = useState(1500)
  const [viewport, setViewport] = useState(0)
  const { bar, contentInset, scrollView } = useAppBarCollapse()
  return (
    <View style={{ height: 700 }}>
      <AppBar collapsedHeadline={collapsedHeadline} headline="Headline" size={size} subtitle="Supporting line" {...bar} />
      <Animated.ScrollView
        {...scrollView}
        contentContainerStyle={{ paddingBottom: contentInset.bottom, paddingTop: contentInset.top }}
        onLayout={(event: any) => {
          setViewport(event.nativeEvent.layout.height)
          scrollView.onLayout(event)
        }}
        testID="page"
      >
        <View style={{ height: Math.max(0, viewport + reach - contentInset.top) }} />
      </Animated.ScrollView>
      <Pressable onPress={() => setReach(left)} testID="shorten" style={{ height: 10, width: 10 }} />
    </View>
  )
}
export default { component: Page, title: 'Navigation/Probe' }
export const Shorter = { args: { left: 69, size: 'md' } }
