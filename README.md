# Xbox Picture Enhance

[Deutsch](README.de.md)

Unofficial Chrome extension that scales, sharpens, and steadies Xbox Remote Play. It is not affiliated with Microsoft or AMD.

The upscaler is [AMD FidelityFX Super Resolution 1.0](NOTICE.txt) (EASU and RCAS), running as a WebGL2 shader inside Chrome. It does not require an AMD graphics card. NVIDIA, Intel, and AMD GPUs all work, including integrated graphics, as long as Chrome can create a WebGL2 context. If WebGL2 is missing, the original picture stays on screen.

![Original stream on the left, enhanced picture on the right](Differnce.jpg)

*Same moment from a stream. Left is the original, right is the enhancement.*

## Panel

The panel sits at the bottom left of the stream. Drag its title to move it. The × in the panel closes it.

A tab stays on the left edge, halfway up the picture. Click it to collapse the panel, and click it again to bring the panel back. Green means the filter is on, dark means it is off. Ctrl+Shift+Y toggles the filter without opening the panel.

## Language

Open **Language** in the toolbar popup or in the on-screen panel and choose Deutsch or English. The choice is saved and applies to the popup, the panel, and the toolbar badge. Until you choose, the tool follows Chrome's language.

The name shown in `chrome://extensions` still follows the language of Chrome itself.

## Install

Chrome 111 or newer.

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and select this folder, the one that contains `manifest.json` directly.
4. Reload the Xbox Remote Play page and start a stream.
5. A **Picture** panel appears at the bottom left once the video is there.

Ctrl+Shift+Y toggles the filter. The shortcut can be changed at `chrome://extensions/shortcuts`.

## What you can change

- Sharpness, compression smoothing, and softer motion
- Looks: more realistic, vivid, ultra, custom, or sharp only
- A compare view with the original on the left
- Performance: full, or light when the filter gets heavy
- Console stream: automatic, 1080p HQ, or 1080p

Automatic lets the page send the highest tier. Choose 1080p HQ only if the stream stays below 1440p. The stream tier applies after you reconnect.

## Preview without a console

Open `demo/index.html` in a browser. The page shows the same filter on a small test pattern.

## License

The extension is [MIT](LICENSE). FidelityFX Super Resolution 1.0 is Copyright (c) 2021 Advanced Micro Devices, Inc., also under the MIT license copied in [NOTICE.txt](NOTICE.txt). The GLSL version follows the WebGL port by goingdigital: https://www.shadertoy.com/view/stXSWB
