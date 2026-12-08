import { describe, expect, it, jest } from '@jest/globals'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { componentGroups, storyOrder } from './story-groups'

const ROOT = path.join(__dirname, '..')
const COMPONENTS = path.join(__dirname, 'components')

// Every story file under src, found on disk as src/stories.test.tsx finds
// them, so a new one is checked the moment it exists.
const files = readdirSync(__dirname, { recursive: true })
  .map(String)
  .filter((file) => file.endsWith('.stories.tsx'))
  .map((file) => path.join(__dirname, file))

// The name a component's folder gives it, as the showcase's test reads it:
// `button-group` holds ButtonGroup.
function componentOf(file: string): string | undefined {
  const relative = path.relative(COMPONENTS, file)
  if (relative.startsWith('..')) {
    return undefined
  }

  return relative
    .split(path.sep)[0]
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('')
}

// A story file's title, read from its source rather than by importing it,
// which would load every component in the library. The meta object is the one
// place a story file sets a title, and the formatter writes it on a line of
// its own, so there is exactly one such line in each file.
function titleOf(file: string): string | undefined {
  const titles = [
    ...readFileSync(file, 'utf8').matchAll(/^ {2}title: '([^']+)',$/gm),
  ]

  return titles.length === 1 ? titles[0][1] : undefined
}

const ALLOWED = `Allowed groups, in sidebar order: ${storyOrder.join(', ')}. A component's story is titled '<Group>/<Component>', with one of ${componentGroups.join(', ')}; src/story-groups.ts holds the list.`

describe('the story groups', () => {
  it('finds the story files', () => {
    expect(files.length).toBeGreaterThan(0)
  })

  // Named failures rather than whole lists, so a failure says which story
  // went astray and where it may go instead.
  it('files every story under a section the sidebar lists', () => {
    const astray = files
      .map((file) => ({ file, title: titleOf(file) }))
      .filter(
        ({ title }) =>
          title === undefined ||
          !(storyOrder as readonly string[]).includes(title.split('/')[0]),
      )
      .map(
        ({ file, title }) =>
          `${path.relative(ROOT, file)}: ${title === undefined ? 'no single literal title' : `'${title}'`}`,
      )

    expect({ allowed: ALLOWED, astray }).toEqual({
      allowed: ALLOWED,
      astray: [],
    })
  })

  it("files every component's story under its group, named as its folder", () => {
    const astray = files
      .map((file) => ({
        component: componentOf(file),
        file,
        title: titleOf(file),
      }))
      .filter(
        (story): story is typeof story & { component: string } =>
          story.component !== undefined,
      )
      .filter(({ component, title }) => {
        const [group, name, ...rest] = title?.split('/') ?? []

        return (
          !(componentGroups as readonly string[]).includes(group) ||
          name !== component ||
          rest.length > 0
        )
      })
      .map(
        ({ component, file, title }) =>
          `${path.relative(ROOT, file)}: '${title}', expected '<Group>/${component}'`,
      )

    expect({ allowed: ALLOWED, astray }).toEqual({
      allowed: ALLOWED,
      astray: [],
    })
  })

  // The one story outside src, which both Storybooks would otherwise list
  // after every group, wherever the list put it.
  it('lists the privacy page', () => {
    const page = readFileSync(path.join(ROOT, '.storybook/privacy.mdx'), 'utf8')

    expect(page).toContain('<Meta name="Privacy" title="Privacy" />')
    expect(storyOrder).toContain('Privacy')
  })

  // The device's main.ts is plain enough to load here, by path, since its
  // types come from the example app's own install, which the root's
  // type-check never sees. The web one reads Vite and import.meta, which Jest
  // does not run, so its text is checked to hand Storybook the same list.
  it('sorts both sidebars by the list', () => {
    const device = jest.requireActual<{
      default: { storySorts?: unknown }
    }>(path.join(ROOT, 'example/.rnstorybook/main.ts')).default

    expect(device.storySorts).toEqual([
      { method: 'alphabetical', order: [...storyOrder] },
    ])

    const web = readFileSync(path.join(ROOT, '.storybook/main.ts'), 'utf8')

    expect(web).toContain("import { storyOrder } from '../src/story-groups'")
    expect(web).toContain(
      "storySorts: [{ method: 'alphabetical', order: [...storyOrder] }],",
    )
  })
})
