const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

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

module.exports = config;
