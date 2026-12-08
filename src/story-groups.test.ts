import { describe, expect, it, jest } from '@jest/globals'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import {
  COMPONENT_GROUP,
  COMPONENT_GROUPS,
  STORY_SECTIONS,
} from './story-groups'

const ROOT = path.join(__dirname, '..')
const COMPONENTS = path.join(__dirname, 'components')

// Every story file under src, found on disk as src/stories.test.tsx finds
// them, so a new one is checked the moment it exists.
const files = readdirSync(__dirname, { recursive: true })
  .map(String)
  .filter((file) => file.endsWith('.stories.tsx'))
  .map((file) => path.join(__dirname, file))

// Every component, named as its directory under src/components gives it, as
// the showcase's test reads it: `button-group` holds ButtonGroup.
const components = readdirSync(COMPONENTS, { withFileTypes: true })
  .filter(
    (entry) =>
      entry.isDirectory() &&
      existsSync(path.join(COMPONENTS, entry.name, 'index.tsx')),
  )
  .map((entry) => nameOf(entry.name))

const ALLOWED = `Allowed sections, in sidebar order: ${STORY_SECTIONS.join(', ')}. A component's story is titled '<Group>/<Component>', with the group COMPONENT_GROUP in src/story-groups.ts gives it, one of ${COMPONENT_GROUPS.join(', ')}; any other page goes under ${STORY_SECTIONS.filter((section) => !(COMPONENT_GROUPS as readonly string[]).includes(section)).join(', ')}.`

// The component a story file is about, or nothing for a page that is not one
// component's.
function componentOf(file: string): string | undefined {
  const relative = path.relative(COMPONENTS, file)

  return relative.startsWith('..')
    ? undefined
    : nameOf(relative.split(path.sep)[0])
}

function nameOf(directory: string): string {
  return directory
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

const stories = files.map((file) => ({
  component: componentOf(file),
  file: path.relative(ROOT, file),
  title: titleOf(file),
}))

// Named failures rather than whole lists, so a failure says which story went
// astray, and the allowed sections beside it say where it may go instead.
function report(astray: readonly string[]) {
  return { allowed: ALLOWED, astray }
}

describe('the story groups', () => {
  it('finds the story files and the components', () => {
    expect(stories.length).toBeGreaterThan(0)
    expect(components.length).toBeGreaterThan(0)
  })

  it('files every story under a section the sidebar lists', () => {
    expect(
      report(
        stories
          .filter(
            ({ title }) =>
              title === undefined ||
              !(STORY_SECTIONS as readonly string[]).includes(
                title.split('/')[0],
              ),
          )
          .map(
            ({ file, title }) =>
              `${file}: ${title === undefined ? 'no single literal title' : `'${title}'`}`,
          ),
      ),
    ).toEqual(report([]))
  })

  // Both ways, so a component no entry groups and an entry no component has
  // fail alike, the second when a component is renamed or removed.
  it('groups every component, and nothing else', () => {
    const ungrouped = components.filter(
      (name) => COMPONENT_GROUP[name] === undefined,
    )
    const unknown = Object.keys(COMPONENT_GROUP).filter(
      (name) => !components.includes(name),
    )

    expect({ ungrouped, unknown }).toEqual({ ungrouped: [], unknown: [] })
  })

  it("files every component's story under its own group", () => {
    expect(
      report(
        stories
          .filter(
            (story): story is typeof story & { component: string } =>
              story.component !== undefined,
          )
          .filter(
            ({ component, title }) =>
              title !== `${COMPONENT_GROUP[component]}/${component}`,
          )
          .map(
            ({ component, file, title }) =>
              `${file}: '${title}', expected '${COMPONENT_GROUP[component] ?? '<Group>'}/${component}'`,
          ),
      ),
    ).toEqual(report([]))
  })

  // A page about no one component, such as a Theming scheme, filed under a
  // component group would read as a component of that group.
  it('files no other page under a component group', () => {
    expect(
      report(
        stories
          .filter(
            ({ component, title }) =>
              component === undefined &&
              (COMPONENT_GROUPS as readonly string[]).includes(
                title?.split('/')[0] ?? '',
              ),
          )
          .map(({ file, title }) => `${file}: '${title}'`),
      ),
    ).toEqual(report([]))
  })

  // The one story outside src, which both Storybooks would otherwise list
  // after every group, wherever the list put it.
  it('lists the privacy page', () => {
    const page = readFileSync(path.join(ROOT, '.storybook/privacy.mdx'), 'utf8')

    expect(page).toContain('<Meta name="Privacy" title="Privacy" />')
    expect(STORY_SECTIONS).toContain('Privacy')
  })

  // The device's main.ts is plain enough to load here, by path, since its
  // types come from the example app's own install, which the root's
  // type-check never sees. The web one reads Vite and import.meta, which Jest
  // does not run, so its text is checked to hand Storybook the same list, on
  // lines a comment cannot stand in for.
  it('sorts both sidebars by the list', () => {
    const device = jest.requireActual<{
      default: { storySorts?: unknown }
    }>(path.join(ROOT, 'example/.rnstorybook/main.ts')).default

    expect(device.storySorts).toEqual([
      { method: 'alphabetical', order: [...STORY_SECTIONS] },
    ])

    const web = readFileSync(path.join(ROOT, '.storybook/main.ts'), 'utf8')

    expect(web).toMatch(
      /^import \{ STORY_SECTIONS \} from '\.\.\/src\/story-groups\.ts'$/m,
    )
    expect(web).toMatch(
      /^ {2}storySorts: \[\{ method: 'alphabetical', order: \[\.\.\.STORY_SECTIONS\] \}\],$/m,
    )
    expect(web.match(/storySorts:/g)).toHaveLength(1)
  })
})
