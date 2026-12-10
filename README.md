# QiQi Pomodoro

A Windows desktop focus companion built with Electron, React, TypeScript and Vite.

## Requirements

- Node.js 22 (LTS)
- npm
- Windows is recommended for producing the Windows installer locally.

## Development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

## Create Windows installer

```bash
npm run dist
```

The installer is written to `release/`.

## GitHub Actions

Every push and pull request starts the Windows build workflow in
`.github/workflows/windows-build.yml`.

After a successful run:
1. Open the repository on GitHub.
2. Select **Actions**.
3. Open the latest **Build Windows app** run.
4. Download the `QiQi-Pomodoro-Windows-...` artifact.

The workflow currently creates an unsigned Windows NSIS installer. Windows
SmartScreen may show a warning because the installer is not code-signed.

## Project principles

- UI, application logic and platform integration stay separated.
- Systems communicate through typed events and service contracts.
- Character rendering is replaceable: 2D first, with 2.5D and 3D planned.
- User-created rooms, character artwork and nature backgrounds are assets,
  not hard-coded application logic.
