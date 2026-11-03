# Opening splash

`buna-logo.png` is copied unchanged from the user-supplied `buna-splash.zip` (assets/logo.png). The supplied CSS reveal/settle/wordmark idea is adapted to React Native Animated in `src/components/OpeningSplash.tsx`.

The opening overlay lasts at most 2.4 seconds, can be skipped immediately, and runs independently of authentication/network. Reduce Motion shows the static logo and wordmark; an unavailable accessibility query falls back to still artwork. All timers and animations are cleaned up on dismissal/unmount.

The original MP4 is not bundled because the code adaptation requires no video player or additional runtime dependency. The Android native splash uses the supplied logo on white, then the in-app opening animation uses the same logo.

App name: BunaLaundry App. Expo semantic version: 2.1.0; opening screen presents requested version 2.1. Android versionCode: 4.
