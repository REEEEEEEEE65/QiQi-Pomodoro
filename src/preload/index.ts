import { contextBridge, ipcRenderer } from "electron";
import {
  FLOATING_TIMER_STATE_CHANNEL,
  FLOATING_TIMER_ENABLED_CHANNEL,
  FLOATING_TIMER_UPDATE_CHANNEL,
  type FloatingTimerState,
} from "../systems/floating-timer/types";

// Renderer erhalten ausschließlich eng begrenzte Funktionen statt direkten IPC-Zugriff.
contextBridge.exposeInMainWorld("qiqi", {
  appVersion: () => process.env.npm_package_version ?? "0.1.0",
  floatingTimer: {
    // Die Hauptansicht veröffentlicht den bereits berechneten Wert des Pomodoro-Timers.
    update: (state: FloatingTimerState) => {
      ipcRenderer.send(FLOATING_TIMER_UPDATE_CHANNEL, state);
    },
    // Aktiviert oder deaktiviert das separate Desktop-Fenster.
    setEnabled: (enabled: boolean) => {
      ipcRenderer.send(FLOATING_TIMER_ENABLED_CHANNEL, enabled);
    },
    // Das separate Fenster abonniert ausschließlich die vom Hauptprozess gelieferten Werte.
    onState: (callback: (state: FloatingTimerState) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, state: FloatingTimerState) => {
        callback(state);
      };

      ipcRenderer.on(FLOATING_TIMER_STATE_CHANNEL, listener);
      return () => ipcRenderer.removeListener(FLOATING_TIMER_STATE_CHANNEL, listener);
    },
  },
});
