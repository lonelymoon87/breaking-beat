# Breaking Beat

[简体中文](README.zh-CN.md)

![Cindy on the Sunset Terrace in Breaking Beat](plugin/assets/cover.jpg)

**[Play in your browser](https://lonelymoon87.github.io/breaking-beat/)** · [Open in Orca](https://www.onorca.dev/plugins/lonelymoon87/breaking-beat) · [Download v1.0.0](https://github.com/lonelymoon87/breaking-beat/releases/tag/v1.0.0)

While your agents work, give your shoulders a break. Follow Cindy or James through a seated routine, or put your timing to the test in a five-key rhythm game. No webcam, account or tracking.

## Pick a way to play

- **Orca 1.4.324 or later** — Find **Breaking Beat** under **Plugins → Games**, or use **Open in Orca** on the [community listing](https://www.onorca.dev/plugins/lonelymoon87/breaking-beat). Review the permissions and choose **Install**. If the listing is still indexing, use the macOS download below.
- **Browser or phone** — [Play online](https://lonelymoon87.github.io/breaking-beat/). The game loads songs as you pick them. If the room is quiet, tap the screen or open **▾ → Background Music**.
- **Offline** — Download [the standalone HTML](https://github.com/lonelymoon87/breaking-beat/releases/download/v1.0.0/breaking-beat-1.0.0-offline.html) and open it in Chrome. The entire game fits in one file.
- **Local Orca install on macOS** — Unzip [the Mac package](https://github.com/lonelymoon87/breaking-beat/releases/download/v1.0.0/breaking-beat-1.0.0-macOS.zip). Keep the plugin folder beside `安装并打开.command`. With Orca in Applications, open the command, review the fingerprint and permissions, then type `INSTALL`. Any other input cancels.

## Your first round

Pick a stable chair and leave room to move. Stay within a comfortable range and stop if anything hurts.

**Workout** starts with a four-beat count-in. Mirror the coach and watch for the next move two beats ahead. There’s no score. Pause to try a tricky section again or loop it. A complete round counts toward your daily goal of three.

**Rhythm** turns those moves into notes. Press the matching key as each note crosses the hit zone. On a phone, tap the five pads with your thumbs. Hold long notes until **Release**, then lift the same finger.

| Note | ← | ↑ | ● | ↓ | → |
| --- | --- | --- | --- | --- | --- |
| Key | ← or A | ↑ or W | Space | ↓ or S | → or D |

Each PERFECT fills one of 12 FEVER bars. Miss a note, hit the wrong key, let go early or make two stray taps in a row and your combo ends. The recap shows your best combo, your personal best for the song and which move cost you the most misses.

Press **M** to mute or unmute and **Esc** to pause, resume or close a menu. Open **Settings** to switch languages or adjust input timing. **Style** saves a separate look for each coach.

## 24 original tracks

Choose an area, a tempo and one of two songs. Tap **▶** for a 12-second preview or tap the title to select it silently. A full track lasts about **59–99 seconds**. The daily pick cycles through all 24 songs.

| Focus | Easy Stretch | Steady Groove | Power Beat |
| --- | --- | --- | --- |
| Neck & Shoulders | Warm Rays / First Light | Sunset Groove / Shibuya Jazz | Neon Rush / City Lights |
| Core & Pelvic Floor | Still Air / Forest Harp | Core Pulse / Sunset Bossa | Heartbeat / Neon Pulse |
| Arms & Wrists | Gentle Reach / Rainy Rhodes | Easy Swing / Retro Funk | Power Punch / Arcade Pop |
| Legs & Ankles | Easy Flow / Sea Breeze | In Step / Soul Strut | Power March / Island Bounce |

## Privacy

The game has no analytics, ads or camera access. Scores, preferences and check-ins stay on your device. **Settings → Reset Local Data** clears them for the current edition. The web host receives ordinary requests for static files.

The sandboxed Orca panel uses `storage:own` for saves and `agent:read` for optional break reminders. Agent status stays in memory. Turn reminders off in Settings. Web and offline editions have no agent integration.

## Build locally

Use Node.js 22.12+ with npm, Google Chrome and the Orca CLI. Tests also need FFmpeg. The installer and ZIP checks run on macOS.

```sh
npm ci
npm run build
npm test
npm run installer
npm run package
```

The build restores missing media from [plugin/](plugin/) into the ignored assets directory. No master recordings are needed. It produces the standalone page, static site and Orca panel in `release/`. To preview the site, run `python3 -m http.server 8080 --bind 127.0.0.1 --directory release/web` and visit [localhost](http://127.0.0.1:8080/). See [how the charts work](docs/CHARTS.md).

## License and credits

The code is available under the [MIT License](LICENSE). The 24 original recordings and brand visuals are distributed free of charge with this project. If you redistribute a rebranded version, please use your own name and branding. The music and studio backdrops were created with AI assistance. The bundled HTML includes third-party license notices.
