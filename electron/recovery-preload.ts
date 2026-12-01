import { ipcRenderer } from "electron";

window.addEventListener("DOMContentLoaded", () => {
  const choose = document.querySelector<HTMLButtonElement>("#choose")!;
  const restore = document.querySelector<HTMLButtonElement>("#restore")!;
  const quit = document.querySelector<HTMLButtonElement>("#quit")!;
  const passphrase = document.querySelector<HTMLInputElement>("#passphrase")!;
  const status = document.querySelector("#status")!;
  choose.addEventListener("click", async () => {
    choose.disabled = true;
    try {
      const backup = await ipcRenderer.invoke("recovery:choose");
      if (!backup) return;
      document.querySelector("#file")!.textContent = backup.name;
      document.querySelector<HTMLElement>("#encrypted")!.hidden = !backup.encrypted;
      passphrase.required = backup.encrypted;
      passphrase.value = "";
      status.textContent = "";
      restore.disabled = false;
      (backup.encrypted ? passphrase : restore).focus();
    } catch {
      status.textContent = "Could not open the backup picker.";
    } finally {
      choose.disabled = false;
    }
  });
  document.querySelector("form")!.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (restore.disabled || choose.disabled) return;
    choose.disabled = true;
    restore.disabled = true;
    quit.disabled = true;
    status.textContent = "Restoring backup…";
    try {
      status.textContent = await ipcRenderer.invoke("recovery:restore", passphrase.value) || "";
    } catch {
      status.textContent = "BillFlow could not complete the restore.";
    } finally {
      choose.disabled = false;
      restore.disabled = false;
      quit.disabled = false;
    }
  });
  quit.addEventListener("click", () => ipcRenderer.send("recovery:quit"));
});
