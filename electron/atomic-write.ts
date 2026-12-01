import fs from "node:fs";
import { randomUUID } from "node:crypto";

export function atomicWrite(
  destination: string,
  bytes: Buffer | string,
  mode = 0o600,
) {
  atomicWriteWith(destination, (handle) => fs.writeFileSync(handle, bytes), mode);
}

export function atomicWriteWith(
  destination: string,
  write: (handle: number) => void,
  mode = 0o600,
) {
  const temporary = `${destination}.${randomUUID()}.tmp`;
  let handle: number | undefined;
  try {
    handle = fs.openSync(temporary, "wx", mode);
    if (process.platform !== "win32") fs.fchmodSync(handle, mode);
    write(handle);
    fs.fsyncSync(handle);
    fs.closeSync(handle);
    handle = undefined;
    fs.renameSync(temporary, destination);
  } finally {
    if (handle !== undefined) fs.closeSync(handle);
    fs.rmSync(temporary, { force: true });
  }
}
