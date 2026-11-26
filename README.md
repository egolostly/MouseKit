<div align="center">

<img src="assets/banner.png" alt="MouseKit – polling rate, DPI, button and sensitivity tests" width="100%">

<br>

![Version](https://img.shields.io/badge/version-1.1.0-4cc2ff?style=flat-square)
![Python](https://img.shields.io/badge/python-3.9+-3776ab?style=flat-square&logo=python&logoColor=white)
![Platform](https://img.shields.io/badge/platform-windows%20%7C%20macOS%20%7C%20linux-1d2028?style=flat-square)
![License](https://img.shields.io/badge/license-MIT-22c55e?style=flat-square)
[![Made by](https://img.shields.io/badge/made%20by-EgoLost-4cc2ff?style=flat-square&logo=github)](https://github.com/egolostly)

**[Download](../../releases/latest)** &nbsp;·&nbsp;
**[Auto test](#auto-test)** &nbsp;·&nbsp;
**[Tests](#tests)** &nbsp;·&nbsp;
**[Quick start](#quick-start)** &nbsp;·&nbsp;
**[Sensitivity](#sensitivity-converter)** &nbsp;·&nbsp;
**[FAQ](#faq)**

</div>

<br>

MouseKit checks the things a mouse box promises and a spec sheet can't prove. Is it really polling at 1000 Hz? Is 800 DPI actually 800? Is the left button starting to double-click? It also carries your sensitivity from one game to another, so a new game feels like the old one from the first round.

Not sure what any of that means? Every page explains in plain words what it measures, why it matters and how to do it – and the **Auto test** walks you through everything in about two minutes.

One small app, no account, no telemetry. Results stay in one JSON file in your home folder.

<div align="center">
<img src="assets/overview.png" alt="MouseKit overview" width="900">
</div>

## Auto test

Press **Start auto test** and follow the bar at the top of the window. MouseKit tells you what to do, notices when a step is done and moves on by itself:

1. **Polling rate** – move the mouse in circles until the bar fills
2. **Buttons and wheel** – click every button and scroll both ways (no side buttons? skip them)
3. **DPI** – three slides along a ruler (optional, turn it off if you don't have one)
4. **Reaction time** – one round of five tries
5. **Click speed** – five seconds of fast clicking

At the end you get one verdict per part – *healthy*, *check this* or *problem* – with a short reason and, where it helps, what to change. The report can be copied or saved as a text file to `Documents/MouseKit`.

<div align="center">
<img src="assets/auto.png" alt="Auto test report" width="900">
</div>

## Tests

<table>
<tr>
<td width="50%" valign="top">

### Polling rate
- Live rate, average, peak and interval jitter
- Graph of the last few seconds
- Detects 125 to 8000 Hz and compares it with what you set

</td>
<td width="50%" valign="top">

### DPI
- Measures real DPI against a ruler
- Reads **raw sensor counts** – Windows pointer speed and acceleration don't skew it
- Averages several tries and flags crooked ones

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Buttons
- Left, right, middle, back, forward and the wheel
- Catches **double-clicking switches** with an adjustable limit
- Spots a wheel that skips the wrong way

</td>
<td width="50%" valign="top">

### Reaction & click speed
- Reaction time in rounds of five, with your best ever
- 5 and 10 second click-speed runs

</td>
</tr>
<tr>
<td colspan="2" valign="top">

### Sensitivity converter
- 14 games plus a custom yaw value, cm/360 and in/360
- Your sensitivity in every game at once – click a row to copy it

</td>
</tr>
</table>

Everything ends up on the **Overview** page, with a one-click text report you can paste into a review, a support ticket or a chat.

## Quick start

### Download

From the **[latest release](../../releases/latest)** pick one:

| File | |
|---|---|
| **`MouseKit-Setup.exe`** | Installer – adds a desktop shortcut, a Start menu entry and an uninstaller. No admin rights needed |
| `MouseKit.exe` | Portable – a single file, nothing to install |

The installer asks for:

- **Desktop shortcut** – ticked by default

Windows 10 and 11 already include everything it needs. Your settings live in your home folder, so updating or uninstalling keeps them.

> Windows SmartScreen may warn about an unsigned app the first time. Click **More info → Run anyway**, or build it yourself from source below.

### Run from source

Requires Python 3.9 or newer.

```bash
git clone https://github.com/egolostly/MouseKit.git
cd MouseKit
pip install -r requirements.txt
python mousekit.py
```

On Linux, pywebview also needs GTK or Qt – see the [pywebview installation guide](https://pywebview.flowershow.app/guide/installation). The UI also runs in Chrome or Edge: open `ui/index.html` and results are kept in `localStorage`.

### Build the executable

```bash
pip install pyinstaller
pyinstaller --onefile --windowed --name MouseKit --icon ui/icon.ico --add-data "ui;ui" mousekit.py
```

The executable lands in `dist/`. On macOS and Linux use `:` instead of `;` in `--add-data`.

## How the tests work

### Polling rate

<div align="center">
<img src="assets/polling.png" alt="Polling rate test" width="860">
</div>

Move the mouse in fast circles inside the box. Browsers hand out pointer events once per frame, but every event carries the individual reports it merged, each with its own timestamp – MouseKit counts those. A mouse only reports when it moves, so slow movement always reads lower; the detected rate comes from the top end of what it sees.

### DPI

<div align="center">
<img src="assets/dpi.png" alt="DPI test" width="860">
</div>

1. Put a ruler next to the mouse and line up its left edge with 0
2. Click the box, slide the mouse exactly 10 cm (or the distance you picked) to the right
3. Click again. Repeat three times

The app locks the cursor and reads unadjusted movement, which is the raw count from the sensor. Measured DPI is simply counts ÷ inches moved. A few percent off is normal for most sensors.

### Buttons

<div align="center">
<img src="assets/buttons.png" alt="Button test" width="860">
</div>

Click every button at a normal pace and scroll both ways. A worn switch bounces and registers two presses a few milliseconds apart – much faster than any finger – so any two presses closer than the limit (80 ms by default) are flagged as a double-click.

### Reaction

<div align="center">
<img src="assets/reaction.png" alt="Reaction test" width="860">
</div>

Wait for green, click. A round is five tries. The time includes your monitor and mouse latency, so the same person scores better on a faster setup.

## Sensitivity converter

<div align="center">
<img src="assets/sensitivity.png" alt="Sensitivity converter" width="860">
</div>

Every game turns the camera a fixed number of degrees per mouse count at sensitivity 1 – its yaw. Keep `DPI × sens × yaw` the same and the aim feels identical.

```
target sens = sens × source yaw × source DPI / (target yaw × target DPI)
cm/360      = 360 × 2.54 / (DPI × sens × yaw)
```

| Game | Yaw | Game | Yaw |
|---|---|---|---|
| Counter-Strike 2 | 0.022 | Rainbow Six Siege | 0.00572958 |
| Valorant | 0.07 | Marvel Rivals | 0.0175 |
| Apex Legends | 0.022 | Deadlock | 0.044 |
| Overwatch 2 | 0.0066 | The Finals | 0.001 |
| Call of Duty | 0.0066 | Escape from Tarkov | 0.125 |
| Fortnite (per 1%) | 0.005555 | Rust | 0.1125 |
| Team Fortress 2 | 0.022 | Quake Champions | 0.022 |

Missing a game? Pick **Custom yaw…** and enter its value. The converter matches hip-fire; scoped and ADS multipliers differ per game.

## Keyboard shortcuts

| Key | Action |
|---|---|
| <kbd>1</kbd> – <kbd>7</kbd> | Overview, Auto test, Polling rate, DPI, Buttons, Reaction, Sensitivity |
| <kbd>Esc</kbd> | Cancel a DPI try |

## FAQ

<details>
<summary><b>My 4000 / 8000 Hz mouse reads lower than that.</b></summary>
<br>

Use a USB port directly on the motherboard, not a hub or a front-panel port, and move the mouse faster. At those rates the result also depends on your CPU and on the app being in focus. Most mice also need their software open once to switch to the higher rate.
</details>

<details>
<summary><b>The measured DPI is 3% off. Is my mouse broken?</b></summary>
<br>

No. Small deviations are common, and a ruler measurement has its own error of a millimetre or two. Do three tries and look at the average. Above 5–8%, check the DPI step in your mouse software.
</details>

<details>
<summary><b>Does the double-click test really work?</b></summary>
<br>

It catches the typical failure: a switch that bounces and sends two presses within a few milliseconds. Click normally while testing – if you jitter-click on purpose, raise the limit or the test will flag your own clicks.
</details>

<details>
<summary><b>My antivirus flags the .exe.</b></summary>
<br>

Single-file PyInstaller builds are a common false positive because of how they unpack themselves. The full source is here – build it yourself if you'd rather not trust a binary.
</details>

<details>
<summary><b>Can I hide the explanation boxes?</b></summary>
<br>

Yes – the × on any of them hides all of them. The <kbd>?</kbd> button next to each page title brings them back.
</details>

<details>
<summary><b>Where are my results stored?</b></summary>
<br>

In `~/.mousekit.json`. Delete it to start over. Saved auto test reports go to `Documents/MouseKit`.
</details>

## Project structure

```
mousekit.py        app window and the small Python API used by the UI
ui/index.html      markup
ui/style.css       styles
ui/store.js        settings storage and shared helpers
ui/polling.js      polling rate test
ui/dpi.js          DPI measurement
ui/clicks.js       button and wheel test
ui/reaction.js     reaction time and click speed
ui/sens.js         game list and sensitivity converter
ui/auto.js         guided auto test and its report
ui/app.js          navigation, overview and report
ui/icon.ico        app and exe icon
assets/            images used in this README
```

Plain HTML, CSS and JavaScript – no build step, no framework. Python hosts it in a native window through [pywebview](https://pywebview.flowershow.app/).

## Roadmap

- [ ] Sensor angle snapping and jitter test
- [ ] Click latency comparison between two mice
- [ ] More games in the converter
- [ ] Export results as an image

## Contributing

Bug reports and pull requests are welcome. To add a game, put one line in `GAMES` at the top of `ui/sens.js` and link the source of its yaw value in the PR.

## Also by me

**[CrossKit](https://github.com/egolostly/CrossKit)** – crosshair editor, pro crosshairs and settings, and a screen overlay.

## License

[MIT](LICENSE)

<br>

<div align="center">
<sub>made by. <a href="https://github.com/egolostly"><b>EgoLost</b></a></sub>
</div>
