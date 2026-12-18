const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// scoreline-release-signing';

// Signs release builds with the keystore described by SCORELINE_SIGNING_PROPERTIES when it exists.
// Without it, release builds keep Expo's debug signing so anyone can build locally.
// -PscorelineUnsigned leaves release unsigned, which F-Droid needs since it signs builds itself.
const BLOCK = `
${MARKER}
def scorelineSigning = System.getenv("SCORELINE_SIGNING_PROPERTIES") ?: findProperty("scorelineSigning")
if (scorelineSigning && file(scorelineSigning).exists()) {
    def p = new Properties()
    file(scorelineSigning).withInputStream { p.load(it) }
    android.signingConfigs.create("scoreline") {
        storeFile file(p.getProperty("storeFile"))
        storePassword p.getProperty("storePassword")
        keyAlias p.getProperty("keyAlias")
        keyPassword p.getProperty("keyPassword")
    }
    android.buildTypes.release.signingConfig android.signingConfigs.scoreline
} else if (hasProperty("scorelineUnsigned")) {
    android.buildTypes.release.signingConfig null
}
`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    // The block always sits at the end, so cutting at the marker replaces an older copy.
    cfg.modResults.contents = cfg.modResults.contents.split(MARKER)[0].trimEnd() + '\n' + BLOCK;
    return cfg;
  });
};
