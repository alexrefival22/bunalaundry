const { withAppBuildGradle } = require("expo/config-plugins");
module.exports = function withStandaloneDebug(config) {
  return withAppBuildGradle(config, (mod) => {
    if (!mod.modResults.contents.includes("    debuggableVariants = []")) {
      mod.modResults.contents = mod.modResults.contents.replace(
        "react {",
        "react {\n    debuggableVariants = []",
      );
    }
    return mod;
  });
};
