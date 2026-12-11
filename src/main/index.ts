import { app, BrowserWindow } from "electron";
import { join } from "node:path";
import { FloatingTimerWindowManager } from "../systems/floating-timer/FloatingTimerWindowManager";

let mainWindow: BrowserWindow | null = null;
let floatingTimerManager: FloatingTimerWindowManager | null = null;

function createMainWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1000,
    minHeight: 650,
    backgroundColor: "#111827",
    show: false,
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Der Timer muss auch dann zuverlässig weiterlaufen, wenn ein anderes
      // Programm im Vordergrund ist und das Hauptfenster verdeckt wird.
      backgroundThrottling: false,
    },
  });

  floatingTimerManager?.attachToMainWindow(mainWindow);

  mainWindow.once("ready-to-show", () => {
    mainWindow?.show();
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
    // Unter Windows/Linux beendet das Schließen des Hauptfensters auch den Desktop-Timer.
    // Unter macOS darf die App geöffnet bleiben und das Hauptfenster später neu entstehen.
    if (process.platform !== "darwin") app.quit();
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void mainWindow.loadFile(join(__dirname, "../renderer/index.html"));
  }
}

app.whenReady().then(() => {
  floatingTimerManager = new FloatingTimerWindowManager();
  floatingTimerManager.createWindow();
  createMainWindow();

  app.on("activate", () => {
    if (!mainWindow || mainWindow.isDestroyed()) createMainWindow();
  });
});

app.on("before-quit", () => {
  floatingTimerManager?.dispose();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
