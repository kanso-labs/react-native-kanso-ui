import { RobotoFlex_400Regular } from '@expo-google-fonts/roboto-flex/400Regular'
import { RobotoMono_400Regular } from '@expo-google-fonts/roboto-mono/400Regular'
import { RobotoMono_500Medium } from '@expo-google-fonts/roboto-mono/500Medium'
import { RobotoSerif_300Light } from '@expo-google-fonts/roboto-serif/300Light'
import { RobotoSerif_400Regular } from '@expo-google-fonts/roboto-serif/400Regular'
import { registerRootComponent } from 'expo'
import { useFonts } from 'expo-font'
import { createElement } from 'react'

import Storybook from './.rnstorybook'

// The families the tokens name first, each under the name a type role looks
// for: the family's own for its regular face, and the family followed by the
// face's for any other, as the README's Fonts section says, rather than the
// keys @expo-google-fonts exports them under. The display, headline and
// title-large roles are set in Roboto Serif at 300, and the mono roles at 500.
// @expo-google-fonts carries Roboto Flex in its regular face alone, so its 500
// and 600 roles draw that face at the weight React Native is handed.
const FACES = {
  'Roboto Flex': RobotoFlex_400Regular,
  'Roboto Mono': RobotoMono_400Regular,
  'Roboto Mono Medium': RobotoMono_500Medium,
  'Roboto Serif': RobotoSerif_400Regular,
  'Roboto Serif Light': RobotoSerif_300Light,
}

// The app is the on-device Storybook and nothing else, drawn once its faces
// are registered, or once registering them has failed, when the roles fall
// back to the platform's faces.
function App() {
  const [loaded, error] = useFonts(FACES)

  return loaded || error !== null ? createElement(Storybook) : null
}

registerRootComponent(App)
