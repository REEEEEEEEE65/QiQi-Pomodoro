import { contextBridge } from "electron";

// Keep the renderer isolated. Add narrowly scoped APIs here when a subsystem needs them.
contextBridge.exposeInMainWorld("qiqi", {
  appVersion: () => process.env.npm_package_version ?? "0.1.0"
});
