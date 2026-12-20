# LumaVox

LumaVox is a free, open-source singing voice studio. Write lyrics, place notes on a piano roll, and synthesize a singing voice in the browser or in the desktop and Android apps.

It is built as one project with two editions:

| Edition | Where it runs | Voices | Features |
| --- | --- | --- | --- |
| **Studio** | Android, Windows, Linux, and the full web build | Luma + imported UTAU/OpenUtau banks + 118-singer GitHub voice library | Piano roll, lyric fitting, Voice Lab, octave doubling, 3 backing tracks, WAV export, voicebank import |
| **Web Lite** | Browser / GitHub Pages | Luma + 118-singer GitHub voice library | Piano roll, lyric fitting, playback, 1 backing track, Android APK download |

Web Lite removes the studio-only tools and keeps one backing track. It is the small version for the browser.

**Try Web Lite:** https://wgsgmilo-bit.github.io/lumavox/

![LumaVox Studio](screenshots/studio-desktop.jpg)

![LumaVox Web Lite](screenshots/lite-desktop.jpg)

![Voice Library](screenshots/voice-library.jpg)

| Studio on a phone | Web Lite on a phone |
| --- | --- |
| ![Studio mobile](screenshots/studio-mobile.jpg) | ![Web Lite mobile](screenshots/lite-mobile.jpg) |

## Voices

- **Luma** — the only built-in voice and the only voice made by LumaVox. Warm alto, soft and steady.
- **Voice Library** — a searchable list of **118 existing singers and 335 variants** from the [OpenUtau SVS Index](https://github.com/openutau/svs-index) on GitHub. It includes existing Vocaloid entries such as Hatsune Miku, plus UTAU, DiffSinger, OpenUtau, and other voicebanks. Each entry links to its own download page or file.

The Voice Library is a catalog, not a set of bundled audio files. LumaVox does not synthesize or play these voicebanks. Each voicebank has its own license and needs its own engine. Check the license before you use one.

The library has 118 singers, not 1,000+. No larger collection of existing, directly usable singing voices was found on GitHub. The list can grow when the upstream index grows; run `npm run catalog:update` to refresh it.

## Features

- **Piano roll** — tap the grid to add notes, drag to move them, drag the right edge to resize, and delete with the Delete key or the inspector.
- **Lyrics** — type syllables separated by spaces or hyphens. "Spread over melody" fits the lyric syllables to the notes in time order.
- **Playback** — Web Audio playback with a moving playhead, active-note highlight, a translucent singing mouth behind the piano roll, loop, and Space-bar play/pause.
- **Default song** — a short medley of "Daisy Bell" and "Hello! Ma Baby" with Luma.
- **Voice Library** — search 118 singers and 335 variants by name, owner, language, or tag. Open a singer to see variants and links to the voicebank.
- **Voicebank import** (Studio) — load a UTAU or OpenUtau `.zip` or `.rar` voicebank and sing with its WAV samples. Web Lite does not include this.
- **Backing tracks** — add a small procedural backing track under the vocal. Studio has Warm Pad, Night Pulse, and Soft Keys. Web Lite has Warm Pad only. Both editions have a volume control.
- **Voice Lab** (Studio) — shape brightness, breathiness, vibrato, and other voice parameters.
- **Octave double** (Studio) — layer a second voice an octave up or down.
- **WAV export** (Studio) — render the song offline to a stereo 44.1 kHz, 16-bit WAV file. The selected backing track is mixed in.
- **Local project save** — the current project is kept in `localStorage`.
- **Responsive layout** — works on desktop, tablet, and phone screens.

## Import a UTAU / OpenUtau voicebank (Studio)

Studio can import a voicebank from a `.zip` or `.rar` file:

1. Download a UTAU or OpenUtau voicebank `.zip` or `.rar` from the Voice Library (or another source).
2. Open LumaVox Studio and click **Import UTAU / OpenUtau voicebank (.zip, .rar)**.
3. Pick the file. LumaVox reads the `oto.ini` and WAV samples, then selects the new voice.
4. Set note lyrics to syllables the bank supports, such as `a`, `ka`, `la`, or Japanese kana. Play the song.

How it works:

- Uses the bank's recorded WAV samples. It is a small sample player, not the full UTAU engine.
- Reads CV, VCV, CVVC, romaji, kana, and common English phoneme aliases. For English words, it picks close vowel and consonant sounds, so pronunciation is approximate.
- Accepts untidy banks. If `oto.ini` is missing, incomplete, or does not match the WAV files, LumaVox builds aliases from the WAV names. A `character.txt` in a subfolder is also read. Short `oto.ini` lines without number fields are accepted.
- Reduces background noise in each WAV sample before playback: a high-pass filter removes rumble, and a light spectral gate lowers steady hiss and room tone. This changes the sound, so check a bank you like before you rely on it.
- Stores the imported voice in the browser or app storage (IndexedDB). A very large bank may not fit; LumaVox will say so, and the voice works until you reload.
- There is no file size limit. Very large voicebanks can use a lot of memory and storage, and may slow down or crash your device.
- **Imported files** lists every imported voice with a **Delete** button. Use it to remove a file and free space.
- Limits: `.zip` and `.rar` are supported. `.7z` is not supported. Password-protected RAR files and multi-part RAR files (`.part1.rar`, `.part2.rar`, and so on) are not supported. ZIP64 archives over 4 GB are not supported. Vocaloid and DiffSinger voicebanks are not supported.
- RAR files are read in the browser with `node-unrar-js`, which uses the official UnRAR code. Its license is in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- The Voice Lab sliders work on Luma only. Octave double works with imported voices.
- Check the voicebank license before you use it.

Web Lite does not have voicebank import.

## Run locally

Requirements: Node.js 20.19+ (Node 24 is used in CI) and npm.

```bash
npm ci

# Full Studio web build, http://localhost:3003
npm run dev

# Web Lite build, http://localhost:3003
npm run dev:lite

# Production builds
npm run build        # Studio -> dist/
npm run build:lite   # Web Lite -> dist-lite/

# Checks
npm run typecheck
npm run smoke:synth

# Refresh the GitHub voice catalog
npm run catalog:update
```

`npm run smoke:synth` checks lyric parsing, note fitting, voice rendering, backing tracks, WAV headers, and output levels without a browser. Icons and splash screens are generated automatically before `dev`, `build`, and `build:lite`; run `npm run icons` to generate them by hand.

## Desktop apps (Windows and Linux)

The desktop apps use Electron. The renderer is the same Studio build as the full web app.

```bash
# Linux AppImage -> release/LumaVox-1.0.0-linux-x86_64.AppImage
npm run dist:linux

# Windows portable exe -> release/LumaVox-1.0.0-windows-x64.exe
npm run dist:win
```

Build the Windows package on Windows (the GitHub Actions workflow does this). The Linux AppImage can be built on Linux. The desktop shell is in `electron/main.cjs`; it uses context isolation, sandboxing, a single-instance lock, and a save dialog for WAV exports.

## Android app

The Android app uses Capacitor and packages the Studio build.

```bash
npm run android:sync
cd android
./gradlew assembleDebug
```

The debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`.

The Web Lite page also offers the current debug APK for direct download:

```text
https://wgsgmilo-bit.github.io/lumavox/LumaVox-Android.apk
```

The APK is stored at `downloads/LumaVox-Android.apk`. `npm run build:lite` copies it into `dist-lite`, so it does not get bundled into the Android or desktop apps. Replace that file when you publish a new APK. The APK on the Web Lite page includes the Studio voicebank importer.

Requirements for a local Android build:

- JDK 21
- Android SDK platform `platforms;android-37.0`
- Android SDK build-tools `37.0.0`
- Android SDK platform-tools

The app ID is `studio.lumavox.app`, with minSdk 26 and targetSdk 37. The APK from CI is debug-signed. For a store release, configure your own release keystore and signing config.

## GitHub Actions

Three workflows live in `.github/workflows/`:

| Workflow | What it does | Artifact |
| --- | --- | --- |
| `web.yml` | Typechecks, runs the synth smoke test, builds Studio and Web Lite, and deploys Web Lite to GitHub Pages on pushes to `main` | `LumaVox-Web-Lite` |
| `android.yml` | Builds the Studio web bundle, syncs Capacitor, and builds a debug APK | `LumaVox-Android` (contains `LumaVox-Android.apk`) |
| `desktop.yml` | Builds the Windows portable exe and the Linux AppImage in a matrix | `LumaVox-Windows`, `LumaVox-Linux` |

All three run on pushes to `main`, pull requests to `main`, version tags (`v*`), and manual `workflow_dispatch`. Download artifacts from the **Actions** tab of a workflow run. Artifacts are kept for 30 days.

### GitHub Pages

The `web.yml` workflow publishes `dist-lite` to GitHub Pages. In the repository settings, open **Pages** and set **Build and deployment → Source** to **GitHub Actions**. The workflow also asks GitHub to enable Pages automatically. The Web Lite app is live at:

```text
https://wgsgmilo-bit.github.io/lumavox/
```

## Project layout

```text
src/
  App.tsx                 Main app, layout, persistence, export
  components/             Piano roll, voice picker, voice import, voice library, inspector, icons
  data/
    voices.ts             Luma, the only built-in voice
    voice-catalog.json    Bundled OpenUtau SVS Index snapshot (118 singers)
    catalog.ts            Catalog types, search, and link helpers
    demo.ts               Demo song
  hooks/useSinger.ts      Render cache, playback, loop, playhead
  lib/
    synth.ts              Formant-additive singing synthesizer and sample-voice playback
    backing.ts            Procedural backing tracks
    voicebank.ts          UTAU/OpenUtau import, WAV decode, alias matching, IndexedDB
    archive.ts            Archive interface, path cleanup, ZIP/RAR detection
    zip.ts                Small ZIP reader for voicebanks
    rar.ts                RAR and RAR5 reader for voicebanks (node-unrar-js)
    unrar-wasm.ts         Inlined UnRAR WebAssembly binary for browser builds
    lyrics.ts             Syllable parsing and lyric fitting
    music.ts              Notes, timing, pitch helpers
    wav.ts                WAV encoding
    export-audio.ts       Browser and Capacitor export
  styles.css              Dark studio UI and responsive layout
electron/main.cjs         Electron main process
android/                  Capacitor Android project
scripts/
  generate-icons.mjs      Web, desktop, Android launcher and splash icons
  fetch-voice-catalog.mjs Refresh the GitHub voice catalog
  smoke-synth.ts          Audio engine smoke test
downloads/
  LumaVox-Android.apk     Current debug APK, copied into the Web Lite site
.github/workflows/        Web Lite, Android, and desktop builds
```

## Notes and limits

- LumaVox is a formant-additive synthesizer, not a sample-based Vocaloid engine. English pronunciation is approximate and depends on the syllable spelling.
- The Voice Library lists external voicebanks from GitHub. LumaVox does not download, host, or play them. Each voicebank has its own license and engine.
- The library currently has 118 singers and 335 variants. It is not 1,000+ because no larger collection of existing, directly usable singing voices was found on GitHub.
- The Android APK from CI is a debug build. It is installable on a device, but it is not signed for the Play Store.
- The Windows and Linux desktop builds are unsigned. Windows SmartScreen may show a warning until the app is code-signed.
- **Voicebank import** (Studio) is a basic sample player, not a full UTAU engine. It supports `.zip` and `.rar` files with WAV samples. A missing or untidy `oto.ini` is accepted, and aliases are built from WAV names when needed. Samples get light background-noise reduction. Password-protected and multi-part RAR files are not supported. There is no file size limit, but very large banks depend on device memory and storage and may slow down or crash the device. Vocaloid and DiffSinger banks are not supported. Pronunciation is approximate for complex English words.
- Web Lite intentionally has no Voice Lab, no octave doubling, no WAV export, no voicebank import, and one backing track.

## Third-party data

The voice catalog is based on the [OpenUtau SVS Index](https://github.com/openutau/svs-index), licensed under the MIT License. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and `src/data/svs-index-LICENSE.txt`. Voicebank names, links, and voicebanks belong to their owners.

## License

MIT. See [LICENSE](LICENSE).
