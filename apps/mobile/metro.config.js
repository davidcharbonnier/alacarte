const fs = require('node:fs');
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');
const { withUniwindConfig } = require('uniwind/metro');

const config = getDefaultConfig(__dirname);

// Uniwind reads dark variable values only as `@variant dark` inside `@layer theme`; the shared
// tokens file (web) writes them as a `.dark { ... }` block. Derive the Uniwind form at start-up
// so packages/tokens/theme.css stays the single source. Android takes a font-family as one exact
// name, not a CSS fallback list, so only the first family of --font-sans/--font-serif is kept.
const tokens = fs.readFileSync(path.join(__dirname, '../../packages/tokens/theme.css'), 'utf8');
const native = tokens
  .replace(/^\.dark \{([^}]*)\}/m, '@layer theme {\n  :root {\n    @variant dark {$1}\n  }\n}')
  .replace(/(--font-(?:sans|serif): '[^']+')[^;]*;/g, '$1;');
if (!native.includes('@variant dark'))
  throw new Error('packages/tokens/theme.css: no .dark block to convert');
if (/--font-(sans|serif): '[^']+',/.test(native))
  throw new Error('packages/tokens/theme.css: font variables not reduced to one family');
fs.writeFileSync(path.join(__dirname, 'src/theme.generated.css'), native);

// React Native needs its exact React (19.2.x) and one TanStack Query: the workspace packages
// (api-client) resolve their own copies under pnpm, which would break hooks and the query context.
const singletons = ['react', '@tanstack/react-query'];
const fromApp = path.join(__dirname, 'package.json');

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const pinned = singletons.some((m) => moduleName === m || moduleName.startsWith(`${m}/`));
  return context.resolveRequest(
    pinned ? { ...context, originModulePath: fromApp } : context,
    moduleName,
    platform,
  );
};

// Outermost wrapper (Uniwind requirement).
module.exports = withUniwindConfig(config, {
  cssEntryFile: './src/global.css',
  dtsFile: './src/uniwind-types.d.ts',
});
