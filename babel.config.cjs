// Jest's transform, through babel-jest. The build does not read this file: it
// passes the same compiler plugin to tsdown itself, in tsdown.config.ts, so the
// suite runs what the React Compiler emits, as the published package does.
//
// The compiler is kept to the repository's own code. Jest also transforms
// Storybook's packages through this file, since they ship ESM alone, and the
// compiler has no business rewriting them.
//
// The worklets plugin comes after it, as its install guide asks, and is the
// suite's and the web Storybook's, which .storybook/main.ts gives it in the
// same order. The package ships its worklets as functions marked
// `'worklet'`, and an app's own Babel runs this plugin over them, through
// babel-preset-expo or the line Reanimated's install guide adds, so the
// package never carries code compiled for one release of worklets. It is an
// override of its own, after the compiler's, because Babel appends an
// override's plugins to the list in order.
//
// React Native's preset leaves `import()` for Metro, which bundles it, and
// Jest runs a module without a bundler, so the suite turns it into a
// `require` that Jest's module registry, mocks included, can answer.
//
// yoga-layout, which src/testing/yoga.ts lays trees out with, is an ES module
// whose WebAssembly loader reads `import.meta.url`, and Jest runs the modules
// Babel hands it as CommonJS, where `import.meta` is a syntax error. The
// loader only reads the URL to find a file beside it, and the package carries
// its WebAssembly inline, so the module's own file URL stands in for it.
/**
 * @param {typeof import('@babel/core')} babel
 * @returns {import('@babel/core').PluginObj}
 */
function importMetaUrl({ template, types }) {
  return {
    visitor: {
      MetaProperty(path) {
        const { parent } = path
        if (
          path.node.meta.name === 'import' &&
          types.isMemberExpression(parent) &&
          types.isIdentifier(parent.property, { name: 'url' })
        ) {
          path.parentPath.replaceWith(
            template.expression.ast(
              "require('node:url').pathToFileURL(__filename).href",
            ),
          )
        }
      },
    },
  }
}

module.exports = {
  overrides: [
    {
      exclude: /node_modules/,
      plugins: [
        ['babel-plugin-react-compiler', { panicThreshold: 'all_errors' }],
      ],
    },
    {
      plugins: ['react-native-worklets/plugin'],
    },
    {
      plugins: [importMetaUrl],
      test: /node_modules[\\/]yoga-layout[\\/]/,
    },
  ],
  plugins: ['@babel/plugin-transform-dynamic-import'],
  presets: ['module:@react-native/babel-preset'],
}
