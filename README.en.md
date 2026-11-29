# S-N Listening Analytics

[简体中文](README.md) · [Download v1.2.0](https://github.com/dofening/sn-listening-analytics/releases/tag/v1.2.0)

Drop a Spotify history export into S-N to explore what you listened to over time. Which song came back after a long absence? Did you skip more often on a first listen than on a replay? Follow a chart down to its dates, flags and sample counts. The Windows app, Android app and standalone HTML share one analysis engine and support English and Simplified Chinese.

![English interface with synthetic demo data](docs/preview-en.png)

## Download and open

Choose one file from the v1.2.0 release. Each edition can analyse data offline.

| Platform | Release file | How to open it |
| --- | --- | --- |
| Windows x64 | `sn-listening-analytics-1.2.0-windows-x64.exe` | Run the executable. It requires .NET Framework 4.x and the Microsoft Edge WebView2 Runtime. |
| Android 8.0 or later | `sn-listening-analytics-1.2.0-android.apk` | Open the APK and confirm installation in Android. Use the system file picker to choose an export. |
| Desktop browser | `sn-listening-analytics-1.2.0-offline.html` | Download the file and open it in a recent Chrome or Edge browser. Scripts, icons and the genre dictionary are embedded. |

1. Explore the fictional demo, then use the import button to choose the official Spotify ZIP or multiple history JSON files.
2. Select a date range at the top. You can also drag files onto the desktop interface or use Android’s system file picker.
3. Switch languages without importing again. Track titles, artist names and album names stay as supplied.

## What you can explore

| Question | Where to look |
| --- | --- |
| How much time did I spend listening? | The overview shows listening time, active days and monthly or daily trends. Time comparisons use explicit assumptions such as two hours per film or 30 minutes per walk. |
| When and where did I press play? | Rhythm charts show a weekday-by-hour heatmap and calendar. Insights break down time by device, track zero-duration events and list recorded start and end reasons. |
| Did I discover new songs or revisit favourites? | Follow monthly discoveries and compare skip rates on first plays, repeats, shuffle-on and shuffle-off plays. Compare two months side by side or open a day in the listening diary. |
| Which tracks or artists kept coming back? | Rankings show artists, tracks and albums by listening time. Open an item to follow its history, listening hours and returns. |
| What does my listening style look like? | Explore matched artists’ genres, dictionary coverage and version clues found in track titles. A playful music MBTI type includes the rules behind each letter. |
| What was in my export? | The archive viewer lists files and fields and recognises JSON or CSV histories, saved items, playlists, searches and follows. Results depend on which fields the export contains. |

## How the numbers work

- **Counted plays** have a valid end time and a positive duration. Zero-duration events have their own count. Cross-file duplicate matching keeps repetitions present within an individual file. Dates and hours use the device’s local time at the end of each play.
- **Track rankings** group by title and artist. A separate count of Spotify track IDs helps identify cases where one name refers to multiple catalogue items. Music videos count towards music time. Podcasts and other media also contribute to total listening time.
- **Discovery and returns** use first appearances across the entire import. Applying a date filter keeps that reference point. The first play in an export may be later than the listener’s first encounter with a song.
- **Skip rates** use only plays that have a recorded skip flag. Shuffle, offline and private-session flags report their own coverage. Device families and connection regions come from the export. A connection region describes the country or region code reported for playback.
- **Sessions** use the recorded end time minus play duration to estimate a start. A gap longer than 30 minutes starts a new session. Accumulated play time and elapsed span are separate figures. Overlapping streams can make play time longer than the span.
- **Genre and music type** use separate evidence. The offline dictionary divides a matched artist’s time equally among their Wikidata P136 genre tags, leaving unmatched time unassigned. Music MBTI is a game based on listening behaviour, independent of psychological assessment.

## Privacy and compatibility

Files are processed in memory on the device. Viewing a report requires no account. Release builds contain a fictional demo and an offline public genre dictionary. The engine retains the fields it needs. The archive viewer lists file information for private account and payment files without reading their values. Text in imported files is treated as data.

The importer supports common single-volume, unencrypted ZIPs and basic or extended listening histories. When the end of a ZIP is missing, complete history entries may still be recoverable. Recovered bytes must pass size and CRC checks. For ZIP64, split archives or unsupported compression methods, extract the files before importing. Missing fields in older exports appear as unavailable.

## Build from source

Run these commands from the repository root. The web build and checks require a recent Node.js. The native release scripts run in PowerShell on Windows.

```powershell
New-Item -ItemType Directory -Force dist | Out-Null
node standalone.mjs dist/sn-listening-analytics-1.2.0-offline.html
node tests/engine.mjs
node tools/check-genres.mjs
node tools/check-journeys.mjs
```

**Windows.** Install the .NET Framework 4.x build tools. Extract the official `Microsoft.Web.WebView2` NuGet SDK into the relative directory `.deps/webview2` and pass its package root to the build script.

```powershell
./windows/build.ps1 -SdkDir ./.deps/webview2 -Output ./dist/sn-listening-analytics-1.2.0-windows-x64.exe
```

**Android.** Install JDK 17, Android SDK Platform 35 and Build-Tools 35.0.0, then set `JAVA_HOME` and `ANDROID_HOME`. The build creates or reuses a non-exportable signing certificate in the current Windows user’s certificate store. The command requires no signing password. Use the same signing identity for future updates to your own build.

```powershell
./android/build.ps1 -OutputApk ./dist/sn-listening-analytics-1.2.0-android.apk
```

The application lives in [web](web), [windows](windows) and [android](android). [tools](tools) contains dictionary builders and checks.

## Licence and attribution

© 2026 dofen. The original code, documentation and public red S/N waveform icon use the MIT licence. pako and Microsoft WebView2 retain their respective terms and notices. Wikidata structured data is available under CC0. Spotify trademarks belong to their respective owner. S-N is independently developed. Personal listening exports belong to their users and are outside this repository. [MIT licence](LICENSE) · [Open-source declaration, Chinese](开源声明.md) · [Copyright statement, Chinese](版权声明.txt) · [Third-party licences](licenses)
