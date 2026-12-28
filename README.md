
<div align="center">

<img src="icons/revaa-128.png" width="100" alt="Revaa Logo">

# Revaa Assistant

### Beyond Clicks. Beyond Keyboards.

**Control the web with your voice and hand gestures.**

![Version](https://img.shields.io/badge/version-0.2.0-blue)
![Manifest](https://img.shields.io/badge/Manifest-V3-green)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-F7DF1E)
![AI](https://img.shields.io/badge/AI-Local%20Inference-purple)
![Chrome](https://img.shields.io/badge/Chrome-Supported-4285F4)
![Brave](https://img.shields.io/badge/Brave-Supported-FB542B)

[Features](#features) • [Installation](#installation) • [Architecture](#architecture) • [Commands](#voice-commands) • [Developer](#developer)

</div>

---

## Overview

Revaa is an intelligent, multimodal browser assistant that enables users to interact with websites, control media, navigate browsers, and perform digital tasks through natural voice commands and hand gestures.

Built with a local-first architecture, Revaa combines on-device speech recognition, multilingual command parsing, computer vision, browser automation, and context-aware action execution.

Unlike traditional voice assistants that depend heavily on cloud-based AI services, Revaa focuses on lightweight processing and direct interaction with web applications.

The vision is simple: make interacting with technology as natural as speaking or moving your hands.

## Features

### 🎙️ Intelligent Voice Control

- English, Hindi, and Hinglish voice commands.
- Local speech recognition using quantized Whisper models.
- Real-time speech transcription.
- Context-aware command parsing.
- Conservative phonetic and spelling correction.
- Voice session management.
- Confirmation for protected operations.
- Rejection of conflicting and ambiguous commands.

### ✋ Hand Gesture Recognition

Revaa enables camera-based interaction through real-time hand tracking and gesture recognition.

| Gesture | Action |
|---|---|
| Open palm | Pause video or stop auto-scroll |
| Thumb up | Increase playback speed |
| Thumb down | Decrease playback speed |
| L-shaped gesture | Toggle fullscreen |
| Three fingers | Open YouTube home |
| Four fingers | Open YouTube Shorts |
| Index finger movement | Scroll down or next Short |
| Index and middle fingers | Scroll up or previous Short |
| Two-hand heart | Like video |
| Moving closed fist | Move virtual pointer |
| OK sign | Click using virtual pointer |

Gesture tracking runs on the device and requires camera permission.

### ▶️ Advanced YouTube Automation

- Play, pause, resume, and restart videos.
- Navigate YouTube Shorts.
- Search for videos using voice.
- Select videos through numbered thumbnail labels.
- Navigate recommendations and playlists.
- Control volume and playback speed.
- Seek to timestamps or percentages.
- Change video quality.
- Enable or disable captions.
- Select subtitle languages when available.
- Fullscreen, theater mode, and miniplayer controls.
- Access watch history, subscriptions, and playlists.
- Activate the available Skip Ad button.
- Track previously played videos.

### 🌐 Browser Automation

- Create, close, switch, and restore tabs.
- Browser back and forward navigation.
- Open websites using voice.
- Perform web searches.
- Reload pages.
- Zoom in and out.
- Access browser history, downloads, and bookmarks.
- Find text on webpages.

### 🖱️ Webpage Interaction

Revaa can interact with supported visible webpage elements without conventional manual input.

- Click buttons and links by name.
- Select numbered interactive elements.
- Focus form input fields.
- Type and edit text using voice.
- Copy, cut, and paste.
- Undo and redo supported text operations.
- Scroll pages and individual containers.
- Enable continuous scrolling.
- Dismiss supported dialogs.
- Navigate between interactive elements.

### 🎬 Generic Media Control

Revaa supports accessible HTML audio and video elements beyond YouTube.

Supported operations include:

- Playback control.
- Volume adjustment.
- Seek and rewind.
- Playback speed adjustment.
- Media restart.

Compatibility depends on the website's player implementation and browser restrictions.

### 🧠 Local Command Intelligence

Revaa uses a dedicated command-processing layer to convert speech into structured actions.

Its command engine includes:

- Multilingual text normalization.
- Intent and parameter extraction.
- Context-sensitive action routing.
- Nearby-word and phonetic correction.
- Conflict detection.
- Protected-action confirmation.
- Feedback-based command learning components.
- Preservation of original search queries and dictated text.

## Voice Commands

| Command | Action |
|---|---|
| `Video chalao` | Play video |
| `Video roko` | Pause video |
| `Agla short` | Open next Short |
| `Teesra video play karo` | Play third indexed video |
| `30 seconds aage karo` | Seek forward |
| `Set volume to 40 percent` | Adjust volume |
| `Set speed to 1.5x` | Change playback speed |
| `Full screen karo` | Enter fullscreen |
| `Search YouTube for coding` | Search YouTube |
| `Open result 3` | Open indexed result |
| `Switch to tab 3` | Switch browser tabs |
| `Find on page JavaScript` | Find webpage text |
| `Focus search box` | Focus search input |
| `Scroll continuously down` | Enable auto-scroll |
| `Open camera` | Enable gesture interface |
| `Close camera` | Release camera |
| `Cancel` | Stop listening |

For the complete multilingual command reference, see:

📖 [Revaa Command Guide](COMMANDS_HINGLISH.md)

## Architecture

Revaa follows a modular architecture that separates input processing, command interpretation, and website-specific execution.

```mermaid
flowchart TD
    A[Voice Input] --> B[Audio Capture]
    B --> C[Local Speech Recognition]
    C --> D[Command Parser]

    E[Camera Input] --> F[Hand Gesture Recognition]
    F --> G[Gesture Action Mapping]

    D --> H[Action Routing]
    G --> H

    H --> I[YouTube Adapter]
    H --> J[Generic Media Engine]
    H --> K[Browser Actions]
    H --> L[Page Interaction]

    I --> M[Action Execution]
    J --> M
    K --> M
    L --> M

    M --> N[User Feedback]
```

## Technology Stack

| Technology | Purpose |
|---|---|
| JavaScript | Core application logic |
| HTML & CSS | Extension interface |
| Chrome Extension Manifest V3 | Browser integration |
| Whisper Base | Speech-to-text recognition |
| Quantized ONNX Models | Local speech inference |
| Computer Vision | Hand gesture recognition |
| WebAssembly | Local model execution |
| Chrome Extension APIs | Browser automation |
| DOM APIs | Webpage interaction |
| Node.js | Development and benchmarking |
| Python | Extension packaging |

## Project Structure

```text
Revaa-Assistant/
│
├── gestures/
│   └── Camera and gesture recognition
├── local-speech/
│   └── Local speech engine and models
├── feedback/
│   └── User feedback interface
├── icons/
│   └── Extension assets
├── scripts/
│   └── Model verification and packaging
├── pdf/
│
├── manifest.json
├── popup.html
├── popup.js
├── manual.html
│
├── command-parser.js
├── command-learning-worker.js
├── command-conflict-audit.js
├── benchmark-parser.js
│
├── audio-capture.js
├── local-speech-router.js
├── local-command-receiver.js
│
├── youtube-adapter.js
├── generic-media.js
├── player-engine.js
├── player-dom.js
├── video-indexer.js
├── playback-history.js
├── ad-skipper.js
│
├── browser-actions.js
├── page-interaction.js
├── fullscreen-input.js
├── session-manager.js
├── service-worker.js
│
├── feedback-widget.js
├── feedback-worker.js
│
├── COMMANDS_HINGLISH.md
├── package.json
└── README.md
```

## Installation

### Prerequisites

- Google Chrome 135+ or a compatible Brave browser.
- Microphone for voice control.
- Webcam for hand gesture recognition.

### Step 1: Clone the Repository

```bash
git clone https://github.com/Ayushg885/Revaa-Assistant.git
cd Revaa-Assistant
```

### Step 2: Load the Extension

1. Open Chrome or Brave.
2. Navigate to `chrome://extensions` or `brave://extensions`.
3. Enable Developer Mode.
4. Click Load unpacked.
5. Select the cloned repository folder containing `manifest.json`.
6. Pin Revaa to your browser toolbar.

### Step 3: Start Revaa

1. Open a regular website or YouTube.
2. Open the Revaa extension popup.
3. Start a command session.
4. Allow microphone access.
5. Speak a supported command.

For gesture control, say `Open camera` and grant camera permission.

When using Brave, keep the extension's voice-engine tab open.

## Development

### Run Tests

```bash
npm test
```

### Audit Command Conflicts

```bash
npm run audit:commands
```

### Run Parser Benchmarks

```bash
npm run benchmark:parse
```

### Run Development Checks

```bash
npm run check
```

### Package the Extension

```bash
npm run package
```

The packaging script verifies the bundled speech model and generates an extension ZIP.

Reload the browser extension and refresh the active webpage after making changes.

## Privacy and Permissions

Revaa is designed around local-first processing.

Browser permissions are required for functionality including:

- Tab and session management.
- Webpage scripting.
- Clipboard operations.
- Extension settings and storage.
- Trusted player interactions.
- Microphone and camera access.

The extension uses broad website permissions to support interaction across webpages.

Browser debugger access is used for certain trusted player operations, including fullscreen controls. These operations can be enabled through the extension popup.

Users can stop voice sessions and release the camera when they are not required.

## Current Limitations

- Some website-specific controls may not be accessible.
- DRM-protected and custom media players may restrict automation.
- Gesture accuracy depends on lighting, camera quality, and hand position.
- Synthetic pointer interactions may not be accepted by every website.
- Operating-system-level mouse and keyboard control is outside the current browser extension's scope.
- Speech recognition accuracy may vary with background noise and pronunciation.

## Accessibility

Revaa aims to improve digital accessibility for:

- Individuals with limited mobility.
- Users who prefer hands-free computing.
- Multilingual users.
- Elderly users.
- Multitasking professionals.
- Users seeking alternative interaction methods.

## Roadmap

- [x] Voice-based browser control
- [x] English, Hindi and Hinglish commands
- [x] YouTube and Shorts automation
- [x] Local speech recognition
- [x] Camera-based gesture recognition
- [x] Virtual pointer interaction
- [x] Numbered video selection
- [x] Command correction
- [x] Generic HTML media controls
- [ ] Expanded website integrations
- [ ] Personalized command customization
- [ ] Intelligent multi-step workflows
- [ ] Desktop-level automation
- [ ] Mobile platform integration
- [ ] Unified cross-platform assistant

## Contributing

Contributions, suggestions, bug reports, and feature requests are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Implement your changes.
4. Run the relevant development checks.
5. Submit a pull request.

Report issues through the repository's GitHub Issues section.

## Developer

**Ayush Gupta**

Computer Science and Engineering  
Harcourt Butler Technical University, Kanpur, India

Passionate about artificial intelligence, software engineering, automation, computer vision, and human-computer interaction.

GitHub: [@Ayushg885](https://github.com/Ayushg885)

## Vision

Revaa is more than a voice-controlled browser extension.

It is a step toward a future where the boundaries between humans and computers become increasingly natural, accessible, and intuitive.

The long-term goal is to build a unified intelligence layer that enables users to interact with digital environments through voice, gestures, and contextual understanding.

---

<div align="center">

### Technology should adapt to humans, not the other way around.

**Built with ❤️ by Ayush Gupta**

⭐ Star this repository to support Revaa.

</div>
