import Svg, { Path } from 'react-native-svg'

import { HIDDEN } from '../glyphs/hidden'
import { useIconStyle } from '../glyphs/icon-style'

// Icons a call site brings to a slot that takes one, drawn as an app's own
// would be: the colour and size the slot hands out through `useIconStyle()`,
// hidden from a screen reader since the slot's words already say it. These
// are Material Symbols' cloud_off, cloud_upload and rate_review on their
// 960-unit grid,
// the glyphs kanso-ui's stories draw for the same samples. Storybook material,
// as the rest of this directory is: nothing under src/index.ts reaches it.

const CLOUD_OFF_PATH =
  'M792-56 686-160H260q-92 0-156-64T40-380q0-77 47.5-137T210-594q3-8 6-15.5t6-16.5L56-792l56-56 736 736-56 56ZM260-240h346L284-562q-2 11-3 21t-1 21h-20q-58 0-99 41t-41 99q0 58 41 99t99 41Zm185-161Zm419 191-58-56q17-14 25.5-32.5T840-340q0-42-29-71t-71-29h-60v-80q0-83-58.5-141.5T480-720q-27 0-52 6.5T380-693l-58-58q35-24 74.5-36.5T480-800q117 0 198.5 81.5T760-520q69 8 114.5 59.5T920-340q0 39-15 72.5T864-210ZM593-479Z'

const CLOUD_UPLOAD_PATH =
  'M260-160q-91 0-155.5-63T40-377q0-78 47-139t123-78q25-92 100-149t170-57q117 0 198.5 81.5T760-520q69 8 114.5 59.5T920-340q0 75-52.5 127.5T740-160H520q-33 0-56.5-23.5T440-240v-206l-64 62-56-56 160-160 160 160-56 56-64-62v206h220q42 0 71-29t29-71q0-42-29-71t-71-29h-60v-80q0-83-58.5-141.5T480-720q-83 0-141.5 58.5T280-520h-20q-58 0-99 41t-41 99q0 58 41 99t99 41h100v80H260Zm220-280Z'

const RATE_REVIEW_PATH =
  'M240-400h122l200-200q9-9 13.5-20.5T580-643q0-11-5-21.5T562-684l-36-38q-9-9-20-13.5t-23-4.5q-11 0-22.5 4.5T440-722L240-522v122Zm280-243-37-37 37 37ZM300-460v-38l101-101 20 18 18 20-101 101h-38Zm121-121 18 20-38-38 20 18Zm26 181h273v-80H527l-80 80ZM80-80v-720q0-33 23.5-56.5T160-880h640q33 0 56.5 23.5T880-800v480q0 33-23.5 56.5T800-240H240L80-80Zm126-240h594v-480H160v525l46-45Zm-46 0v-480 480Z'

/** A cloud struck through: an action that needs a connection. */
function CloudOffSample() {
  return <SampleGlyph path={CLOUD_OFF_PATH} />
}

/** A cloud with an arrow going up: something not sent yet. */
function CloudUploadSample() {
  return <SampleGlyph path={CLOUD_UPLOAD_PATH} />
}

/** A speech bubble with a pencil: something that needs a look. */
function RateReviewSample() {
  return <SampleGlyph path={RATE_REVIEW_PATH} />
}

function SampleGlyph({ path }: { readonly path: string }) {
  const { color, size } = useIconStyle()

  return (
    <Svg
      {...HIDDEN}
      color={color}
      fill="currentColor"
      height={size}
      viewBox="0 -960 960 960"
      width={size}
    >
      <Path d={path} />
    </Svg>
  )
}

export { CloudOffSample, CloudUploadSample, RateReviewSample }
