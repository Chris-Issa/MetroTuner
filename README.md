# MetroTuner

An instrument tuner for your phone, built with Expo and React Native.

Play a note and the app shows which one it is, how many cents you're off, and whether you're flat or sharp. A trace scrolls down as you play, so you can see how the pitch moves and not just where it is right now.

I'm a music producer as well as a software engineer, so this one is for me too.

## How it works

1. **Listen.** `src/useTuner.ts` reads the microphone.
2. **Find the pitch.** `src/pitch.ts` implements the [YIN algorithm](https://doi.org/10.1121/1.1458024) in plain TypeScript, for notes from 50 to 1500 Hz. In the tests, pure tones come out within 1 cent.
3. **Steady it.** `src/tuning.ts` turns raw readings into something you can tune to: a median filter and smoothing, a guard against octave jumps, and colors that don't flicker at the limits.
4. **Draw it.** The note strip, marker and trace use React Native SVG and Reanimated.

The pitch and tuning logic has no React in it, so it can be tested without a phone.

## Run it

You need Node 24 and Xcode or Android Studio. The microphone library is native code, so Expo Go won't work.

```sh
npm install
npm run ios      # or: npm run android
```

To run the app on your own iPhone, change `bundleIdentifier` and `appleTeamId` in `app.json` to yours.

## Checks

```sh
npm run lint
npm run typecheck
npm test
```

Git hooks run them on commit and push, and GitHub Actions runs them on every pull request.

## Status

Work in progress. The tuner works, and I'm still adjusting how the needle reacts to a freshly plucked string.
