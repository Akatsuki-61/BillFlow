import fs from "node:fs";
import path from "node:path";
import { BrowserWindow, dialog } from "electron";
import { restoreBackupArchive } from "./backup-archive";
import { restoreEncryptedBackupFile } from "./encrypted-backup";
import {
  closeAllDatabases,
  getRootDatabasePath,
  initDatabase,
  WorkspaceDatabaseOpenError,
} from "./db";
import { atomicWrite } from "./managed-files";

export function recoverWorkspace(
  databasePath: string,
  backupPath: string,
  passphrase?: string,
) {
  closeAllDatabases();
  const directory = path.dirname(databasePath);
  const staging = fs.mkdtempSync(path.join(directory, ".billflow-restore-"));
  const stagedDb = path.join(staging, "billflow.db");
  try {
    initDatabase(stagedDb);
    if (passphrase !== undefined) {
      restoreEncryptedBackupFile(backupPath, passphrase, "replace", { recovery: true });
    } else {
      restoreBackupArchive(backupPath, "replace", { recovery: true });
    }
    closeAllDatabases();

    const preserved = fs.mkdtempSync(path.join(directory, "before-startup-restore-"));
    const stagedAttachments = path.join(staging, "attachments");
    // Verify the staged database can open before touching the broken workspace.
    initDatabase(stagedDb);
    closeAllDatabases();
    if (fs.existsSync(stagedAttachments)) {
      const attachments = path.join(directory, "attachments");
      fs.mkdirSync(attachments, { recursive: true, mode: 0o700 });
      if (!fs.lstatSync(attachments).isDirectory()) throw new Error("Invalid receipt storage folder.");
      for (const name of fs.readdirSync(stagedAttachments)) {
        const destination = path.join(attachments, name);
        const bytes = fs.readFileSync(path.join(stagedAttachments, name));
        const existing = fs.lstatSync(destination, { throwIfNoEntry: false });
        if (existing && !existing.isFile()) throw new Error("Invalid receipt storage file.");
        if (existing?.size === bytes.length && fs.readFileSync(destination).equals(bytes)) continue;
        if (existing) fs.copyFileSync(destination, path.join(preserved, name));
        atomicWrite(destination, bytes);
      }
    }

    const moved: [string, string][] = [];
    try {
      if (fs.existsSync(databasePath)) {
        fs.copyFileSync(databasePath, path.join(preserved, "billflow.db"));
      }
      for (const suffix of ["-wal", "-shm", "-journal"]) {
        const source = databasePath + suffix;
        if (!fs.existsSync(source)) continue;
        const saved = path.join(preserved, "billflow.db" + suffix);
        fs.renameSync(source, saved);
        moved.push([source, saved]);
      }
      fs.renameSync(stagedDb, databasePath);
    } catch (error) {
      for (const [source, saved] of moved.reverse()) fs.renameSync(saved, source);
      throw error;
    }
    return preserved;
  } finally {
    closeAllDatabases();
    fs.rmSync(staging, { recursive: true, force: true });
  }
}

const page = `<!doctype html><html lang="en">
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Recover BillFlow</title>
<style>
  :root { color-scheme: light dark; font: 16px system-ui; }
  body { margin: 2rem; line-height: 1.5; }
  h1 { margin-top: 0; font-size: 1.5rem; }
  input, button { font: inherit; padding: .4rem .6rem; }
  label { display: block; margin-top: 1rem; }
  p[role=status] { min-height: 1.5rem; }
</style>
<h1>Restore from a BillFlow backup</h1>
<p>BillFlow couldn’t open the workspace. Restoring replaces its records with the selected backup and keeps a copy of the previous database.</p>
<form>
  <button id="choose" type="button">Choose Backup</button>
  <p id="file" role="status">No backup selected.</p>
  <div id="encrypted" hidden>
    <label for="passphrase">Backup passphrase</label>
    <input id="passphrase" type="password" autocomplete="current-password" maxlength="256">
  </div>
  <p id="status" role="status"></p>
  <button id="restore" type="submit" disabled>Restore and Restart</button>
  <button id="quit" type="button">Quit BillFlow</button>
</form>
</html>`;

export async function offerStartupRecovery(error: unknown) {
  const databasePath = error instanceof WorkspaceDatabaseOpenError
    ? error.databasePath : getRootDatabasePath();
  const choice = await dialog.showMessageBox({
    type: "error",
    title: "BillFlow couldn’t open the workspace",
    message: "Restore from a backup to recover this workspace.",
    detail: error instanceof Error ? error.message : undefined,
    buttons: ["Restore from Backup", "Quit"],
    defaultId: 0,
    cancelId: 1,
  });
  if (choice.response !== 0) return false;

  const window = new BrowserWindow({
    width: 560, height: 440, autoHideMenuBar: true, resizable: false,
    webPreferences: {
      sandbox: true, contextIsolation: true, nodeIntegration: false,
      preload: path.join(__dirname, "recovery-preload.js"),
    },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  const ipc = window.webContents.ipc;
  let selected: string | undefined;
  let restored = false;
  ipc.handle("recovery:choose", async () => {
    const choice = await dialog.showOpenDialog(window, {
      title: "Choose BillFlow Backup",
      properties: ["openFile"],
      filters: [{ name: "BillFlow Backups", extensions: ["billflowbak", "bfbackup", "json"] }],
    });
    if (choice.canceled || !choice.filePaths[0]) return null;
    selected = choice.filePaths[0];
    return { name: path.basename(selected), encrypted: /\.bfbackup$/i.test(selected) };
  });
  ipc.handle("recovery:restore", async (_event, passphrase: unknown) => {
    if (!selected) return "Choose a backup first.";
    if (typeof passphrase !== "string" || passphrase.length > 256) return "Enter a valid backup passphrase.";
    try {
      recoverWorkspace(databasePath, selected, /\.bfbackup$/i.test(selected) ? passphrase : undefined);
      restored = true;
      window.close();
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "Could not restore this backup.";
    }
  });
  ipc.on("recovery:quit", () => window.close());
  const closed = new Promise<boolean>((resolve) => window.once("closed", () => resolve(restored)));
  try {
    await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(page)}`);
  } catch {
    if (!window.isDestroyed()) window.close();
  }
  return closed;
}
