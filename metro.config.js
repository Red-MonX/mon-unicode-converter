const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Bundle the dictionary TSV files as app assets so they work offline.
config.resolver.assetExts = [...config.resolver.assetExts, 'tsv'];

module.exports = config;
