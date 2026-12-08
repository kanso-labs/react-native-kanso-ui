import { storybookTest } from '@storybook/addon-vitest/vitest-plugin'
import { playwright } from '@vitest/browser-playwright'
import path from 'node:path'
import { defineConfig } from 'vitest/config'

// The web Storybook's stories, run in Chromium through Storybook's Vitest
// addon, which is where addon-a11y fails a story: the preview sets its `test`
// to 'error', so a contrast or labelling violation in what React Native Web
// draws fails `npm run test:storybook`. Jest renders the same stories through
// React Native's own host components in `npm test`; this run is the one with a
// browser, so it is the one that can measure colour and read the accessibility
// tree.
//
// The plugin builds the Vite configuration from .storybook/main.ts, the token
// plugin and the React Compiler included, so the stories run exactly as the
// Storybook serves them. `test:storybook` passes `--mode development` for the
// same reason: React Native Web's Vite plugin sets `__DEV__` from the mode, and
// under Vitest's own `test` mode it is false, which turns off every check a
// library makes only in development, so a story that throws in the Storybook
// on one of them would pass a run in `test` mode.
//
// The browser asks for reduced motion, so a check reads what an overlay
// settles on rather than a frame of its entrance. axe measures colour with
// every ancestor's opacity blended in, and a panel caught mid-fade under a
// loaded run read as low contrast however its tokens pair. Reanimated reads
// `prefers-reduced-motion` on web, which is what the components' own
// reduced-motion branches follow; the motion itself is pinned in Jest.
// The tests that need a browser's layout, `src/**/*.browser.test.tsx`, run in
// the same project, under the same Vite configuration the stories do, React
// Native Web and the React Compiler included. The Storybook plugin sets the
// project's `include` to the stories alone, and drops one of the config's own,
// so the files are added to the list it sets, in a plugin that runs after it.
const browserTests = {
  config: (config: { test?: { include?: string[] } }) => {
    config.test?.include?.push('src/**/*.browser.test.tsx')
  },
  name: 'browser-tests',
}

// The API's write and exec permissions, which the DevTools protocol that
// src/components/timeline's browser test reads Chromium's own accessibility
// tree through needs, on a server no host is set for, which binds to
// localhost. Vitest allows both there, but Storybook's plugin turns them off
// unless the config sets them, and a config that sets them sets them
// whatever host a later setting, such as `--browser.api.host`, binds the
// server to, which would bypass Vitest's own refusal of both on a server
// open to the network. So they are set here, after Storybook's plugin, on
// the resolved config, and only while no host is set; with one, Storybook's
// refusal stands.
const localApi = {
  configureVitest: ({
    project,
  }: {
    project: {
      config: {
        api?: ApiPermissions
        browser: { api?: ApiPermissions }
      }
    }
  }) => {
    for (const api of [project.config.api, project.config.browser.api]) {
      if (api !== undefined && api.host === undefined) {
        api.allowExec = true
        api.allowWrite = true
      }
    }
  },
  name: 'local-api',
}

type ApiPermissions = {
  allowExec?: boolean
  allowWrite?: boolean
  host?: boolean | string
}

export default defineConfig({
  plugins: [
    storybookTest({ configDir: path.join(import.meta.dirname, '.storybook') }),
    browserTests,
    localApi,
  ],
  test: {
    browser: {
      enabled: true,
      headless: true,
      instances: [{ browser: 'chromium' }],
      provider: playwright({ contextOptions: { reducedMotion: 'reduce' } }),
    },
    name: 'storybook',
    // The file `Upload test results to Codecov` hands over, beside Jest's.
    // `default` stays in the list because naming `reporters` at all replaces
    // the terminal output rather than adding to it.
    outputFile: { junit: '.vitest/test-results.junit.xml' },
    reporters: ['default', 'junit'],
  },
})
