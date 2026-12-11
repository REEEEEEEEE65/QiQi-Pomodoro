import { app, BrowserWindow, ipcMain, screen, type IpcMainEvent } from "electron";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  FLOATING_TIMER_STATE_CHANNEL,
  FLOATING_TIMER_ENABLED_CHANNEL,
  FLOATING_TIMER_UPDATE_CHANNEL,
  type FloatingTimerState,
} from "./types";

type SavedWindowPosition = {
  x: number;
  y: number;
};

const WINDOW_SIZE = 164;
const WINDOW_MARGIN = 28;
const ENABLED_FILE_NAME = "floating-timer-enabled.json";

/**
 * Verwaltet das separate, schwebende Timerfenster.
 * Die Klasse zeigt ausschließlich den Zeitwert an, der vom Pomodoro-System kommt.
 */
export class FloatingTimerWindowManager {
  private floatingWindow: BrowserWindow | null = null;
  private mainWindow: BrowserWindow | null = null;
  // Der Schalter wird separat gespeichert und über Neustarts hinweg beibehalten.
  private enabled = true;

  // Das Floating Window erhält beim Start einen sicheren Standardzustand.
  private latestState: FloatingTimerState = {
    time: "00:00",
    phase: "focus",
  };

  constructor() {
    // Der IPC-Empfänger wird einmal registriert und akzeptiert nur Nachrichten
    // vom aktuell verbundenen Hauptfenster.
    this.enabled = this.readEnabledPreference();

    ipcMain.on(FLOATING_TIMER_UPDATE_CHANNEL, (event, payload: unknown) => {
      this.handleTimerUpdate(event, payload);
    });

    // Nur das Hauptfenster darf den Sichtbarkeitsschalter verändern.
    ipcMain.on(FLOATING_TIMER_ENABLED_CHANNEL, (event, payload: unknown) => {
      if (!this.mainWindow || event.sender !== this.mainWindow.webContents) return;
      if (typeof payload !== "boolean") return;
      this.setEnabled(payload);
    });
  }

  /** Erstellt das Desktop-Fenster zunächst unsichtbar. */
  createWindow(): void {
    if (this.floatingWindow && !this.floatingWindow.isDestroyed()) return;

    this.floatingWindow = new BrowserWindow({
      ...this.getInitialBounds(),
      title: "QiQi Floating Timer",
      frame: false,
      transparent: true,
      backgroundColor: "#00000000",
      // Windows nutzt Acrylic, sofern die jeweilige Windows-Version es unterstützt.
      // Auf anderen Plattformen übernimmt CSS den transparenten Glas-Fallback.
      backgroundMaterial: process.platform === "win32" ? "acrylic" : "none",
      hasShadow: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      movable: true,
      focusable: false,
      skipTaskbar: true,
      show: false,
      alwaysOnTop: true,
      webPreferences: {
        preload: join(__dirname, "../preload/index.js"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    this.floatingWindow.setAlwaysOnTop(true, "floating");
    this.floatingWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

    // Die native Drag-Region verschiebt das gesamte rahmenlose Fenster.
    this.floatingWindow.on("moved", () => this.savePosition());
    this.floatingWindow.on("closed", () => {
      this.floatingWindow = null;
    });
    this.floatingWindow.webContents.on("did-finish-load", () => {
      this.sendLatestState();
      // Bei aktiviertem Schalter wird das Fenster erst beim Verlassen der App sichtbar.
      if (this.enabled && this.mainWindow && !this.mainWindow.isFocused()) this.show();
    });

    if (process.env.ELECTRON_RENDERER_URL) {
      void this.floatingWindow.loadURL(`${process.env.ELECTRON_RENDERER_URL}/floating.html`);
    } else {
      void this.floatingWindow.loadFile(join(__dirname, "../renderer/floating.html"));
    }
  }

  /** Verknüpft Sichtbarkeit und IPC mit dem Hauptfenster. */
  attachToMainWindow(window: BrowserWindow): void {
    this.mainWindow = window;

    // QiQi Pomodoro im Vordergrund: Floating Timer verbergen.
    window.on("focus", () => this.hide());

    // Beim Verlassen der Haupt-App wird das Fenster nur angezeigt,
    // wenn der Benutzer den Floating Timer aktiviert hat.
    window.on("blur", () => this.showIfEnabled());

    // Direkt nach dem Verknüpfen den gespeicherten Schalterzustand anwenden.
    if (!this.enabled) this.hide();
  }

  /** Sichert die Fensterposition vor dem Beenden der Anwendung. */
  dispose(): void {
    this.savePosition();
  }

  private handleTimerUpdate(event: IpcMainEvent, payload: unknown): void {
    // Nur Nachrichten des verbundenen Hauptfensters werden akzeptiert.
    if (!this.mainWindow || event.sender !== this.mainWindow.webContents) return;
    if (!payload || typeof payload !== "object") return;

    const candidate = payload as Partial<FloatingTimerState>;

    // Werte zuerst in lokale Variablen übernehmen. TypeScript kann deren Typen
    // nach den folgenden Prüfungen zuverlässig eingrenzen.
    const time = candidate.time;
    const phase = candidate.phase;

    const validTime =
      typeof time === "string" && /^\d{2,}:\d{2}$/.test(time);

    const validPhase =
      phase === "focus" ||
      phase === "shortBreak" ||
      phase === "longBreak";

    if (!validTime || !validPhase) return;

    // Ab hier sind time und phase nachweislich vollständig und korrekt typisiert.
    this.latestState = {
      time,
      phase,
    };

    this.sendLatestState();
  }

  /** Ändert den Schalterzustand und speichert ihn dauerhaft. */
  private setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.writeEnabledPreference();

    if (!enabled) {
      this.hide();
      return;
    }

    // Ist die Haupt-App gerade nicht im Vordergrund, erscheint das Fenster sofort.
    if (this.mainWindow && !this.mainWindow.isFocused()) this.show();
  }

  private showIfEnabled(): void {
    if (this.enabled) this.show();
  }

  private readEnabledPreference(): boolean {
    try {
      const filePath = this.getEnabledFilePath();
      if (!existsSync(filePath)) return true;
      const parsed: unknown = JSON.parse(readFileSync(filePath, "utf-8"));
      return typeof parsed === "boolean" ? parsed : true;
    } catch {
      return true;
    }
  }

  private writeEnabledPreference(): void {
    try {
      writeFileSync(this.getEnabledFilePath(), JSON.stringify(this.enabled), "utf-8");
    } catch (error) {
      console.error("Floating-Timer-Einstellung konnte nicht gespeichert werden:", error);
    }
  }

  private getEnabledFilePath(): string {
    return join(app.getPath("userData"), ENABLED_FILE_NAME);
  }

  private show(): void {
    if (!this.enabled) return;
    if (!this.floatingWindow || this.floatingWindow.isDestroyed()) return;
    if (!this.floatingWindow.isVisible()) this.floatingWindow.showInactive();
    this.sendLatestState();
  }

  private hide(): void {
    if (this.floatingWindow && !this.floatingWindow.isDestroyed()) {
      this.floatingWindow.hide();
    }
  }

  private sendLatestState(): void {
    if (this.floatingWindow && !this.floatingWindow.isDestroyed()) {
      this.floatingWindow.webContents.send(FLOATING_TIMER_STATE_CHANNEL, this.latestState);
    }
  }

  private getPositionFilePath(): string {
    return join(app.getPath("userData"), "floating-timer-position.json");
  }

  // Liest die letzte Position. Fehlerhafte lokale Daten werden ignoriert.
  private readSavedPosition(): SavedWindowPosition | null {
    const filePath = this.getPositionFilePath();
    if (!existsSync(filePath)) return null;

    try {
      const parsed: unknown = JSON.parse(readFileSync(filePath, "utf-8"));

      if (
        parsed &&
        typeof parsed === "object" &&
        Number.isFinite((parsed as SavedWindowPosition).x) &&
        Number.isFinite((parsed as SavedWindowPosition).y)
      ) {
        return {
          x: (parsed as SavedWindowPosition).x,
          y: (parsed as SavedWindowPosition).y,
        };
      }
    } catch {
      // Eine beschädigte Datei darf den Programmstart nicht verhindern.
    }

    return null;
  }

  // Setzt das Fenster beim ersten Start unten rechts und stellt sonst seine Position wieder her.
  private getInitialBounds(): { x: number; y: number; width: number; height: number } {
    const area = screen.getPrimaryDisplay().workArea;
    const saved = this.readSavedPosition();
    const defaultX = area.x + area.width - WINDOW_SIZE - WINDOW_MARGIN;
    const defaultY = area.y + area.height - WINDOW_SIZE - WINDOW_MARGIN;
    const maxX = area.x + area.width - WINDOW_SIZE;
    const maxY = area.y + area.height - WINDOW_SIZE;

    return {
      x: Math.min(maxX, Math.max(area.x, saved?.x ?? defaultX)),
      y: Math.min(maxY, Math.max(area.y, saved?.y ?? defaultY)),
      width: WINDOW_SIZE,
      height: WINDOW_SIZE,
    };
  }

  private savePosition(): void {
    if (!this.floatingWindow || this.floatingWindow.isDestroyed()) return;

    try {
      const [x, y] = this.floatingWindow.getPosition();

      writeFileSync(
        this.getPositionFilePath(),
        JSON.stringify({ x, y } satisfies SavedWindowPosition),
        "utf-8"
      );
    } catch (error) {
      console.error("Floating-Timer-Position konnte nicht gespeichert werden:", error);
    }
  }
}
