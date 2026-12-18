# Mon Unicode Converter

A modern, responsive mobile app for converting between Mon legacy encoding and Unicode.

## Features
- Live two-way conversion using the original Rabbit conversion routines.
- Copy and clear actions.
- Mobile-first layout that adapts to tablets and wider screens.
- Conversion runs locally on the device; no text is uploaded.

## Run locally
```bash
npm install
npx expo start
```

Use Expo Go to preview on a phone, or press `a` / `i` in the Expo terminal for an Android/iOS simulator.

## Build
This project uses Expo. Android and iOS production builds can be generated with EAS Build or a configured CI workflow.

## Conversion engine
`src/rabbit.js` contains the Rabbit conversion functions from the original Mon2Unicode project. Please verify the original project's license and font redistribution terms before publishing binaries that bundle additional font files.
