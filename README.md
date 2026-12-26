# Pluckwell

A free guitar tuner, metronome and chord library for iPhone. It installs from Safari and works offline. There are no ads, accounts or tracking, and sound never leaves the phone.

```
npm install
npm run dev     # local development
./check.sh      # types, production build and tests together
```

Pushing to `main` tests, builds and publishes through `.github/workflows/deploy.yml`. In the repository settings, set Pages > Source to "GitHub Actions" once.

- `src/audio/pitch.ts`: McLeod Pitch Method detector (93 ms window, 240 ms below 100 Hz)
- `src/audio/tracker.ts`: noise gate, confidence threshold, median filter, octave-jump protection, hold
- `src/audio/engine.ts`: microphone, playback and iPhone interruption handling
- `src/music/`: notes, tunings and chords
- `src/ui/`: one file per screen
