const { withAppBuildGradle } = require('expo/config-plugins');

const PROPERTIES = `def signingFile = rootProject.file('../credentials/signing.properties')
def signing = new Properties()
if (signingFile.exists()) signingFile.withInputStream { signing.load(it) }

android {`;

const RELEASE_CONFIG = `signingConfigs {
        if (signingFile.exists()) {
            release {
                storeFile new File(signingFile.parentFile, signing.getProperty('storeFile'))
                storePassword signing.getProperty('storePassword')
                keyAlias signing.getProperty('keyAlias')
                keyPassword signing.getProperty('keyPassword')
            }
        }`;

function replaceOnce(contents, pattern, replacement) {
  if (!pattern.test(contents)) throw new Error('withReleaseSigning: the Android project template has changed.');
  return contents.replace(pattern, () => replacement);
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, result => {
    let contents = result.modResults.contents;
    if (contents.includes('signingFile')) return result;
    contents = replaceOnce(contents, /^android \{/m, PROPERTIES);
    contents = replaceOnce(contents, /signingConfigs \{/, RELEASE_CONFIG);
    contents = contents.replace(/(buildTypes \{[\s\S]*?release \{[\s\S]*?signingConfig )signingConfigs\.debug/, (match, before) => `${before}signingFile.exists() ? signingConfigs.release : signingConfigs.debug`);
    if (!contents.includes('signingConfigs.release')) throw new Error('withReleaseSigning: the release build type was not found.');
    result.modResults.contents = contents;
    return result;
  });
};