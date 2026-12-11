QiQi Pomodoro – Floating Timer
================================

Dieses Paket ergänzt ein separates, schwebendes Desktop-Fenster für den bestehenden Pomodoro-Timer.

Enthaltene vollständige Dateien:
- src/main/index.ts
- src/preload/index.ts
- electron.vite.config.ts
- src/renderer/src/ui/App.tsx
- src/renderer/src/types/electron.d.ts
- src/renderer/src/floating.tsx
- src/renderer/floating.html
- src/renderer/src/ui/floating/FloatingTimer.tsx
- src/renderer/src/ui/floating/floating-timer.css
- src/systems/floating-timer/types.ts
- src/systems/floating-timer/FloatingTimerWindowManager.ts

Einbau über GitHub:
1. Im Branch feature/ui-overlay-system bleiben.
2. Jede enthaltene Datei im Repository am angegebenen Pfad vollständig ersetzen bzw. neu erstellen.
3. Alle Änderungen gemeinsam committen.
4. Den GitHub-Actions-Build abwarten und den erzeugten Windows-Build installieren.

Verhalten:
- Das Fenster ist ein eigenständiges, rahmenloses Electron-Fenster.
- Es wird nur angezeigt, wenn QiQi Pomodoro nicht im Vordergrund ist.
- Es bleibt über anderen Fenstern und kann per Drag-Region verschoben werden.
- Die Position wird unter Electron userData gespeichert.
- Der Zeitwert stammt ausschließlich aus dem Pomodoro-System der Hauptansicht.
- Fokuszeit zählt aufwärts; Pausen zählen abwärts, identisch zur Hauptansicht.
- Windows 11 verwendet das native Acrylic-Backdrop; CSS ergänzt die Glasoberfläche.

Hinweis zur Prüfung:
Die TypeScript/TSX-Dateien wurden auf Syntaxfehler geprüft. Ein vollständiger Electron-/Windows-Build
konnte in dieser Umgebung nicht ausgeführt werden, da die Projektabhängigkeiten (node_modules)
nicht installiert waren. Der Build muss daher durch GitHub Actions bestätigt werden.
