const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Watch just the campus modules used by both clients.
config.watchFolders.push(
  path.resolve(__dirname, '../src/shared/campus'),
  path.resolve(__dirname, '../src/shared/mess'),
);
config.resolver.nodeModulesPaths = [
  ...(config.resolver.nodeModulesPaths ?? []),
  path.resolve(__dirname, 'node_modules'),
];
module.exports = config;
