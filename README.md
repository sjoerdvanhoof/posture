# Houding

Houding is a private, local-first desktop posture companion. It learns a user's desk setup in under a minute, checks posture through the webcam, and reports a calm green/red/gray state from the menu bar. The first polished target is macOS; the Electron architecture and packaging configuration also support Windows.

## Privacy model

- Webcam frames are processed in renderer memory and are never written to disk.
- Calibration stores only normalized numeric pose features in Electron's per-user application-data directory.
- MoveNet Lightning and TensorFlow.js are bundled with the application; no model or runtime is downloaded after installation.
- Production sessions block HTTP, HTTPS, and WebSocket requests.
- There are no accounts, analytics, remote logs, crash uploads, ads, or cloud APIs.
- Pausing or quitting stops all camera tracks.
- External cameras are selected through the operating system's standard video-input list. This includes USB webcams, iPhone Continuity Camera, and Android or virtual cameras that the OS exposes as webcams.
- Houding does not install phone software or stream phone video through a Houding service. Camera preferences contain only the OS device identifier and label.

The files at the repository root named `index.html`, `index_3.html`, `webcam.html`, plus `webcam-capture/`, `webcam-tensorflow-app/`, `Pose Model/`, and `tfjs-examples/` are historical prototypes. Some of those prototypes use CDNs or a hosted Teachable Machine model and must not be treated as private/offline production code. They are excluded from application packaging.

## Development

Prerequisites: Bun 1.3+ and the platform tooling required by Electron Builder.

```bash
bun install
bun run dev
```

Useful checks:

```bash
bun run typecheck
bun test
bun run build
```

The development renderer is served at `http://localhost:3000`; the Electron main process permits that origin only when `HOUDING_DEV_URL` is set.

## Packaging

Build an unsigned local macOS package on macOS:

```bash
bun run package:mac
```

Build the Windows NSIS target on a Windows machine or Windows CI runner:

```bash
bun run package:win
```

Public distribution still requires Apple Developer ID signing/notarization and a Windows code-signing certificate. Auto-update networking is deliberately outside the MVP.

## Architecture

- `electron/main.ts` — window/tray lifecycle, native notifications, permission policy, local persistence, launch-at-login, and IPC validation.
- `electron/preload.ts` — narrow typed renderer bridge.
- `src/App.tsx` — onboarding, calibration, status dashboard, and settings.
- `src/camera/use-camera.ts` — camera permission, enumeration, selection, disconnect handling, and stream lifecycle.
- `src/ml/pose-engine.ts` — bundled MoveNet inference at a low posture-appropriate cadence.
- `src/ml/features.ts` — normalized pose feature extraction; raw images never enter the calibration profile.
- `src/ml/classifier.ts` — local per-user classifier.
- `src/ml/monitor.ts` — prediction smoothing, 20-second sustained-poor threshold, recovery, and notification cooldown.
- `src/models/movenet/` — bundled model graph and weights.

## Monitoring semantics

- Green: good posture.
- Red: slouching, leaning, or sitting too close has remained dominant for 20 seconds.
- Gray: paused, away, uncertain, or not calibrated.
- Amber: initializing or camera error.

Unknown/missing-person predictions are neutral and never create a posture warning. Notifications have a ten-minute cooldown and reset after a sustained recovery.

Houding is a posture-awareness tool, not medical advice or a diagnostic device.
