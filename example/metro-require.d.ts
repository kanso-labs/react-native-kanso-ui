/// <reference types="@storybook/react-native/metro-env" />

// .rnstorybook/storybook.requires.ts, which Storybook writes, finds the story
// files with Metro's require.context. Storybook types it on Node's
// NodeJS.Require, but React Native types require as a NodeRequire of its own
// that extends nothing, so this extends it with Metro's.
interface NodeRequire extends NodeJS.Require {}
