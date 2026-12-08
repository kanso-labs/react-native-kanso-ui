// The groups a component's story is filed under, in the order the Storybook
// sidebar lists them. They are the groups https://design.kansolabs.org/components
// sorts the library into, the same names in the same order as kanso-ui's
// Storybook, with Layout after them for the components that arrange others. A
// component's story is titled `<Group>/<Component>`, such as `Actions/Button`,
// and `src/story-groups.test.ts` fails on one filed anywhere else.
//
// The list is Storybook material rather than library API: nothing under
// `src/index.ts` reaches it. Both Storybooks' `main.ts` hand it to Storybook
// as `storySorts`, which Node evaluates, so the sidebar's order is read from
// here rather than restated.
export const componentGroups = [
  'Actions',
  'Selection',
  'Inputs',
  'Content',
  'Status',
  'Feedback',
  'Navigation',
  'Layout',
] as const

export type ComponentGroup = (typeof componentGroups)[number]

// Every top-level section of the sidebar, in order: the foundations a reader
// starts from, the component groups, then the pages that draw the whole
// library in a scheme, and the privacy note last.
export const storyOrder = [
  'Foundations',
  ...componentGroups,
  'Theming',
  'Privacy',
] as const
