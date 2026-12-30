const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

const LAYERS = ['shared', 'storage', 'portal', 'records', 'features', 'app'];
const FEATURE_INDEX = { group: ['@/features/*/*'], message: 'Import another feature only through its index file, and your own feature with a relative path.' };

const layerRules = LAYERS.map((layer, index) => {
  const above = LAYERS.slice(index + 1).flatMap(name => [`@/${name}`, `@/${name}/*`]);
  const patterns = [...(above.length ? [{ group: above, message: `Code in src/${layer} may not use the folders above it.` }] : []), ...(layer === 'features' ? [FEATURE_INDEX] : [])];
  return { files: [`src/${layer}/**/*.{ts,tsx}`], rules: patterns.length ? { 'no-restricted-imports': ['error', { patterns }] } : {} };
});

module.exports = defineConfig([expoConfig, ...layerRules, { ignores: ['dist/*', 'android/*', 'ios/*', '.expo/*', 'node_modules/*'] }]);