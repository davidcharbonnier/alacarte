const fs = require('node:fs');
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');
const { withUniwindConfig } = require('uniwind/metro');

const config = getDefaultConfig(__dirname);

// Uniwind reads theme values only as `@variant <theme>` inside `@layer theme`; the shared tokens
// file (web) writes light as `:root { ... }` and dark as `.dark { ... }`. Derive the Uniwind form
// at start-up so packages/tokens/theme.css stays the single source: the `.dark` block becomes
// `@variant dark`, and the light values of the same variables are repeated as `@variant light`
// (a theme without its own value logs "Theme light is missing variable ..." for each one).
// Android takes a font-family as one exact name, not a CSS fallback list, so only the first
// family of --font-sans/--font-serif is kept.
const tokens = fs.readFileSync(path.join(__dirname, '../../packages/tokens/theme.css'), 'utf8');
const rootBlock = /^:root \{([^}]*)\}/m.exec(tokens)?.[1];
const native = tokens
  .replace(/^\.dark \{([^}]*)\}/m, (_, dark) => {
    const darkNames = new Set(dark.match(/--[\w-]+(?=:)/g));
    const light = rootBlock
      .split('\n')
      .filter((l) => darkNames.has(l.match(/--[\w-]+(?=:)/)?.[0]))
      .join('\n');
    return `@layer theme {\n  :root {\n    @variant light {\n${light}\n    }\n    @variant dark {${dark}}\n  }\n}`;
  })
  .replace(/(--font-(?:sans|serif): '[^']+')[^;]*;/g, '$1;');
if (!rootBlock || !native.includes('@variant dark'))
  throw new Error('packages/tokens/theme.css: no :root or .dark block to convert');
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
