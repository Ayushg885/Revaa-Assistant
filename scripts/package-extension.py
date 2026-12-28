#!/usr/bin/env python3
"""Build a fresh archive, so removed speech models do not linger in old ZIPs."""
from pathlib import Path
import os, tempfile, zipfile
root = Path(__file__).resolve().parent.parent
assets = ['manifest.json', 'pdf', 'feedback-widget.js', 'feedback-worker.js', 'feedback', 'gestures', 'local-speech', 'local-speech-router.js', 'local-command-receiver.js', 'service-worker.js', 'fullscreen-input.js', 'popup.html', 'popup.js', 'manual.html', 'command-parser.js', 'command-learning-worker.js', 'video-indexer.js', 'ad-skipper.js', 'playback-history.js', 'player-dom.js', 'player-engine.js', 'youtube-adapter.js', 'generic-media.js', 'audio-capture.js', 'page-interaction.js', 'browser-actions.js', 'session-manager.js', 'icons', 'README.md', 'COMMANDS_HINGLISH.md']
fd, name = tempfile.mkstemp(prefix='.revaa-package-', suffix='.zip', dir=root)
os.close(fd)
try:
    with zipfile.ZipFile(name, 'w', zipfile.ZIP_DEFLATED) as archive:
        for asset in assets:
            source = root / asset
            if not source.exists(): raise FileNotFoundError(source)
            for file in sorted(source.rglob('*')) if source.is_dir() else [source]:
                if file.is_file(): archive.write(file, file.relative_to(root))
    os.replace(name, root / 'revaa-extension.zip')
finally:
    if os.path.exists(name): os.unlink(name)
print('Built revaa-extension.zip')
