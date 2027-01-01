<p align="center">English | <a href="README.zh-CN.md">简体中文</a></p>
<h1 align="center">Breaking Beat</h1>
<p align="center"><strong>Break bad posture. Hit the beat.</strong></p>
<p align="center">
  <a href="https://beat.lonelymoon.app/"><img src="https://img.shields.io/badge/Play_Online-beat.lonelymoon.app-B6FA66?style=flat-square" alt="Play online at beat.lonelymoon.app"></a>
  <a href="https://www.onorca.dev/plugins/lonelymoon87/breaking-beat"><img src="https://img.shields.io/badge/Orca_Plugin-Listing_Status-8173F3?style=flat-square" alt="Orca plugin listing status"></a>
  <a href="https://github.com/lonelymoon87/breaking-beat/releases/tag/v1.0.2"><img src="https://img.shields.io/badge/Release-v1.0.2-47C7D9?style=flat-square" alt="Release v1.0.2"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-596579?style=flat-square" alt="MIT license"></a>
</p>

[![Breaking Beat cover](plugin/assets/cover.jpg)](https://beat.lonelymoon.app/)

Bored while your AI agents work? Stay in your chair and move for a minute with 3D coaches Cindy and James.

**[Play now at beat.lonelymoon.app](https://beat.lonelymoon.app/)**

## Two Modes

### Workout Mode

Follow the beat and mirror the coach on screen.

[![Workout mode with Cindy on the Sunset Terrace](docs/media/demo-workout.gif)](https://beat.lonelymoon.app/)

### Rhythm Mode

Hit the keys on beat and chase high combos and FEVER.

[![Rhythm mode with James on the Neon Skyline](docs/media/demo-rhythm.gif)](https://beat.lonelymoon.app/)

## Features

- Choose from four body areas and three difficulty levels for a quick break at your desk.
- Dress up two 3D coaches with outfits and accessories, and switch between three studios.
- Switch between Workout mode and Rhythm mode whenever you like.
- Instant mute, auto-pause on tab switch, and Agent-driven break prompts in the Orca plugin.
- Track workout time, streaks, and a 4-week heatmap locally with no account or tracking.

## Screenshots

<table>
  <tr>
    <td width="50%" align="center"><img src="plugin/assets/shot-home.jpg" width="100%" alt="Home screen and track previews"><br>Home screen &amp; previews</td>
    <td width="50%" align="center"><img src="plugin/assets/shot-workout-en.jpg" width="100%" alt="Large cues and two-beat warning"><br>Large cues &amp; heads-up</td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="docs/media/shot-coach-style-en.jpg" width="100%" alt="Coaches, outfits, and studios"><br>Coaches, outfits &amp; studios</td>
    <td width="50%" align="center"><img src="docs/media/shot-stats-en.jpg" width="100%" alt="Workout time and 4-week heatmap"><br>Workout time and 4-week heatmap</td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="plugin/assets/shot-rhythm.jpg" width="100%" alt="Desktop five-key Rhythm mode"><br>Desktop 5-key Rhythm mode</td>
    <td width="50%" align="center"><img src="docs/media/shot-recaps-en.jpg" width="100%" alt="Workout and Rhythm recaps"><br><a href="docs/media/poster-en.png">Workout</a> and <a href="docs/media/poster-rhythm-en.png">Rhythm recaps</a></td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="docs/media/shot-mobile-rhythm-en.jpg" width="240" alt="Mobile five-pad Rhythm layout"><br>Mobile 5-pad controls</td>
    <td width="50%" align="center"><img src="docs/media/shot-orca-wait-en.jpg" width="240" alt="Orca sidebar break prompt"><br>Orca sidebar prompt</td>
  </tr>
</table>

## How to Play

1. **Web** — Open [beat.lonelymoon.app](https://beat.lonelymoon.app/) on your computer or phone.
2. **Orca Plugin** — Search for **Breaking Beat** under Games in the Orca plugin store, check the [listing status](https://www.onorca.dev/plugins/lonelymoon87/breaking-beat), or download the macOS installer from [Releases](https://github.com/lonelymoon87/breaking-beat/releases/tag/v1.0.2).

## Tracks

4 body areas, 3 difficulty tiers, 24 original tracks running 59 to 99 seconds each.

| Area | Easy Stretch | Steady Groove | Power Beat |
| --- | --- | --- | --- |
| Neck & Shoulders | 76 BPM | 92 BPM | 104 BPM |
| Core & Pelvic Floor | 72 BPM | 96 BPM | 104 BPM |
| Arms & Wrists | 76 BPM | 96 BPM | 116 BPM |
| Legs & Ankles | 80 BPM | 92 BPM | 104 BPM |

## Privacy & Build

Use Stats to export or restore a JSON backup. Everything stays on your device with no telemetry, webcam, or cloud account. The Orca panel only asks for `storage:own` and read-only `agent:read`.

Built with Three.js, Blender skinned meshes, and Web Audio. See [docs/CHARTS.md](docs/CHARTS.md) for beat grids.

```sh
npm ci && npm run build && npm test
python3 -m http.server 8080 --bind 127.0.0.1 --directory release/web
```

## License

Open source under the [MIT License](LICENSE). Music and studio backdrops were made with AI assistance. Third-party notices ship inside the HTML build.
