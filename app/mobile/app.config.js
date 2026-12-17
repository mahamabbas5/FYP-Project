
module.exports = ({ config }) => ({
  ...config,
  owner: "smahams-gang",
  name: "mobile",
  slug: "fitcheck",
  plugins: [
    ...(config.plugins ?? []),
    "expo-image",
    "expo-splash-screen",
    "expo-web-browser",
  ],
  android: {
    ...config.android,
    package: "com.fitcheck.app",
    googleServicesFile: "./google-services.json",
  },
  extra: {
    ...config.extra,
    eas: {
      ...config.extra?.eas,
      projectId: "1006afec-e03b-41a4-894a-adb31691e9ba",
    },
  },
});
