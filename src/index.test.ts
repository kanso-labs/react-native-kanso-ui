import { describe, expect, it } from '@jest/globals'
import * as core from '@kanso-labs/kanso-ui-core'

import { defineProductTheme, productRoles, ProductThemeError } from '.'
import { demoProductThemes } from './theming/themes'

const { palette } = demoProductThemes.violet.productTheme

// kanso-ui-core is a devDependency an app never installs, so the library
// hands on what a product builds its theme with. They are the package's own,
// bundled, so a palette checks the same here as on web.
describe('the product theme API', () => {
  it('is kanso-ui-core’s own', () => {
    expect(defineProductTheme).toBe(core.defineProductTheme)
    expect(productRoles).toBe(core.productRoles)
    expect(ProductThemeError).toBe(core.ProductThemeError)
  })

  // An accent in paper's own colour cannot be told from the page it sits on.
  it('refuses a palette below its contrast targets', () => {
    expect(() =>
      defineProductTheme({
        ...palette,
        light: { ...palette.light, accent: core.light['--kui-color-paper'] },
      }),
    ).toThrow(ProductThemeError)
  })
})
