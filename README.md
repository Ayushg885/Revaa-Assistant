# Revaa browser extension

Control websites and media using voice or gestures in Chrome or Brave.

## Install

1. Open `chrome://extensions` or `brave://extensions` and enable Developer mode.
2. Choose **Load unpacked** and select this `extension` folder.
3. Open a regular website, select Revaa, and start a command session. Allow microphone access. In Brave, keep the extension voice-engine tab open.
4. Press Stop or say cancel to stop listening. For command examples open the extension manual.

Enable trusted player controls in the popup for fullscreen or Skip Ad when needed. These controls use the browser debugger permission. Gesture controls require camera access.

## Development

Run `npm run check` for tests and command audit. Run `npm run package` to verify the bundled speech model and create an extension ZIP. Reload the extension and refresh open pages after changes.
