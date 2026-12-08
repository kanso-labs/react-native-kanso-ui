import type { StorybookConfig } from '@storybook/react-native'

import { STORY_SECTIONS } from '../../src/story-groups'

// The story files the web Storybook reads, in the repository's src, in the
// order its sidebar lists them: the generator Metro runs evaluates this file
// in Node and writes the sort into storybook.requires.ts, so the device reads
// the same list.
const main: StorybookConfig = {
  stories: ['../../src/**/*.stories.tsx'],
  storySorts: [{ method: 'alphabetical', order: [...STORY_SECTIONS] }],
}

export default main
