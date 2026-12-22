import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { shell } from "electron";
import { eq } from "drizzle-orm";
import type { AnySQLiteColumn, AnySQLiteTable } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { getDb, getSqlite } from "../db";
import { clients } from "../db/schema";
import { atomicWrite } from "../managed-files";
import { captureWorkspace } from "../workspace-session";
import { recordId } from "../workflow-validation";
import { AppError } from "./errors";
import type { AppSettings } from "../../src/types/settings";

export type DbTx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

export function chunkArray<T>(items: readonly T[], size = 500): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export interface StagedTokenEntry {
  sender: Electron.WebContents;
  workspace: ReturnType<typeof captureWorkspace>;
  expires: number;
}

export function createSenderTokenStore<T extends object>(options: {
  maxSize: number;
  ttlMs: number;
  expiredMessage: string;
  maxTotalBytes?: number;
  getBytes?: (payload: T) => number;
}) {
  const store = new Map<string, StagedTokenEntry & T>();
  const observed = new WeakSet<Electron.WebContents>();
  let totalBytes = 0;

  const entryBytes = (entry: StagedTokenEntry & T): number =>
    options.getBytes ? Math.max(0, options.getBytes(entry)) : 0;

  const deleteEntry = (token: string) => {
    const existing = store.get(token);
    if (!existing) return;
    totalBytes = Math.max(0, totalBytes - entryBytes(existing));
    store.delete(token);
  };

  const observe = (sender: Electron.WebContents) => {
    if (observed.has(sender)) return;
    observed.add(sender);
    const revoke = () => {
      for (const [token, entry] of store) {
        if (entry.sender === sender) deleteEntry(token);
      }
    };
    sender.on("did-start-navigation", (event) => {
      if (event.isMainFrame) revoke();
    });
    sender.once("destroyed", revoke);
  };

  return {
    observe,
    put(
      sender: Electron.WebContents,
      workspace: ReturnType<typeof captureWorkspace>,
      payload: T,
    ): string {
      const now = Date.now();
      for (const [id, entry] of store) {
        if (entry.expires < now) deleteEntry(id);
      }
      const nextBytes = options.getBytes ? Math.max(0, options.getBytes(payload)) : 0;
      while (
        store.size > 0 &&
        (store.size >= options.maxSize ||
          (options.maxTotalBytes !== undefined &&
            totalBytes + nextBytes > options.maxTotalBytes))
      ) {
        deleteEntry(store.keys().next().value!);
      }
      const token = randomUUID();
      store.set(token, {
        sender,
        workspace,
        ...payload,
        expires: now + options.ttlMs,
      });
      totalBytes += nextBytes;
      return token;
    },
    resolve(
      sender: Electron.WebContents,
      tokenInput: string,
      opts?: { validateUuid?: boolean; consume?: boolean },
    ): StagedTokenEntry & T {
      const token = opts?.validateUuid
        ? z.string().uuid().parse(tokenInput)
        : tokenInput;
      const entry = store.get(token);
      if (!entry || entry.sender !== sender || entry.expires < Date.now()) {
        if (entry && entry.expires < Date.now()) deleteEntry(token);
        throw new Error(options.expiredMessage);
      }
      entry.workspace.assertCurrent();
      if (opts?.consume) deleteEntry(token);
      return entry;
    },
    peek(
      sender: Electron.WebContents,
      token: string,
      expiredMessage = options.expiredMessage,
    ): StagedTokenEntry & T {
      const entry = store.get(token);
      if (!entry || entry.sender !== sender || entry.expires < Date.now()) {
        if (entry && entry.expires < Date.now()) deleteEntry(token);
        throw new Error(expiredMessage);
      }
      entry.workspace.assertCurrent();
      return entry;
    },
    delete(token: string) {
      deleteEntry(token);
    },
  };
}

export function recordWorkspaceBackupRevision(
  revision: number,
  atIso = new Date().toISOString(),
) {
  getSqlite()
    .prepare(
      "UPDATE workspace_backup_state SET backup_revision = ?, last_backup_at = ? WHERE id = 1",
    )
    .run(revision, atIso);
}

export interface ParsedClientSnapshot {
  name?: string;
  email?: string;
  contactPerson?: string;
  phone?: string;
  whatsappPhone?: string | null;
  billingAddress?: string | null;
  driveUrl?: string | null;
  category?: string;
  currency?: string;
}

export function parseClientSnapshot(
  raw: string | null | undefined,
): ParsedClientSnapshot | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as ParsedClientSnapshot)
      : null;
  } catch {
    return null;
  }
}

export function buildClientSnapshot(
  client: Pick<
    typeof clients.$inferSelect,
    | "name"
    | "email"
    | "contactPerson"
    | "phone"
    | "whatsappPhone"
    | "billingAddress"
    | "driveUrl"
    | "category"
    | "currency"
  >,
): string {
  return JSON.stringify({
    name: client.name,
    email: client.email,
    contactPerson: client.contactPerson,
    phone: client.phone,
    whatsappPhone: client.whatsappPhone,
    billingAddress: client.billingAddress,
    driveUrl: client.driveUrl,
    category: client.category,
    currency: client.currency,
  });
}

export function resolveOrCreateClientInTx(
  tx: DbTx,
  input: {
    clientId?: string | null;
    newClient?: Omit<typeof clients.$inferInsert, "id"> | null;
    saveAsPermanentClient?: boolean;
    currency: string;
    requireClient?: boolean;
    messages: {
      notFound: string;
      trashed: string;
      archived: string;
    };
  },
): {
  clientId: string | undefined;
  client: typeof clients.$inferSelect | undefined;
  clientSnapshotStr: string | null;
} {
  let clientId = input.clientId ?? undefined;
  let client: typeof clients.$inferSelect | undefined;
  let clientSnapshotStr: string | null = null;

  if (input.newClient) {
    if (input.saveAsPermanentClient !== false) {
      clientId = randomUUID();
      tx.insert(clients)
        .values({ id: clientId, ...input.newClient })
        .run();
      client = tx
        .select()
        .from(clients)
        .where(eq(clients.id, clientId))
        .get();
      clientSnapshotStr = client ? buildClientSnapshot(client) : null;
    } else {
      clientId = undefined;
      clientSnapshotStr = JSON.stringify({
        name: input.newClient.name,
        email: input.newClient.email,
        contactPerson: input.newClient.contactPerson || input.newClient.name,
        phone: input.newClient.phone || null,
        whatsappPhone: input.newClient.whatsappPhone,
        billingAddress: input.newClient.billingAddress,
        driveUrl: input.newClient.driveUrl || null,
        category: input.newClient.category || "Enterprise",
        currency: input.newClient.currency || input.currency,
      });
    }
  } else if (clientId) {
    client = tx.select().from(clients).where(eq(clients.id, clientId)).get();
    if (!client) {
      throw new AppError("CLIENT_NOT_FOUND", input.messages.notFound);
    }
    clientSnapshotStr = buildClientSnapshot(client);
  } else if (input.requireClient) {
    throw new AppError("CLIENT_NOT_FOUND", input.messages.notFound);
  }

  if (client?.trashedAt) {
    throw new AppError("CLIENT_TRASHED", input.messages.trashed);
  }
  if (client?.archivedAt) {
    throw new AppError("CLIENT_ARCHIVED", input.messages.archived);
  }

  return { clientId, client, clientSnapshotStr };
}

export function parseBusinessSnapshot(
  raw: string | null | undefined,
  fallback: AppSettings,
): AppSettings {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      return {
        ...parsed,
        signatureData: fallback.signatureData,
      } as AppSettings;
    }
  } catch {
    // Fall back to live profile if legacy business snapshot JSON is malformed.
  }
  return fallback;
}

export function toPdfBusinessInfo(business: AppSettings) {
  return {
    businessName: business.businessName,
    professionalTitle: business.professionalTitle,
    email: business.email,
    phone: business.phone,
    website: business.website,
    address: business.address,
    taxId: business.taxId,
    paymentDetails: business.paymentDetails,
    signatureData: business.signatureData,
  };
}

export function assertRegularPdfFile(
  filePath: string,
  invalidFileMessage: string,
  invalidPathMessage: string,
) {
  const stats = fs.lstatSync(filePath);
  if (stats.isSymbolicLink() || !stats.isFile()) {
    throw new Error(invalidFileMessage);
  }
  if (path.extname(filePath).toLowerCase() !== ".pdf") {
    throw new Error(invalidPathMessage);
  }
  const handle = fs.openSync(filePath, "r");
  try {
    const header = Buffer.alloc(5);
    if (
      fs.readSync(handle, header, 0, 5, 0) !== 5 ||
      header.toString() !== "%PDF-"
    ) {
      throw new Error(invalidFileMessage);
    }
  } finally {
    fs.closeSync(handle);
  }
}

export function writePdfBufferAtomically(
  filePath: string,
  bytes: Buffer,
  invalidPdfMessage: string,
) {
  if (bytes.subarray(0, 5).toString() !== "%PDF-") {
    throw new Error(invalidPdfMessage);
  }
  if (fs.existsSync(filePath) && fs.lstatSync(filePath).isSymbolicLink()) {
    throw new Error("Cannot overwrite a symbolic link when exporting PDF.");
  }
  atomicWrite(filePath, bytes);
}

export async function openOrRevealFile(filePath: string, reveal: boolean) {
  if (reveal) {
    shell.showItemInFolder(filePath);
    return;
  }
  const error = await shell.openPath(filePath);
  if (error) throw new Error(error);
}

type TrashableTable = AnySQLiteTable & {
  id: AnySQLiteColumn;
  trashedAt: AnySQLiteColumn;
  updatedAt?: AnySQLiteColumn;
};

export function setTableTrash(
  table: TrashableTable,
  idsInput: string[],
  trash: boolean,
  notFoundMessage: string,
): { success: boolean } {
  const ids = [...new Set(z.array(recordId).min(1).parse(idsInput))];
  return getDb().transaction((tx) => {
    const now = new Date().toISOString();
    for (const id of ids) {
      const existing = tx
        .select({ trashedAt: table.trashedAt })
        .from(table)
        .where(eq(table.id, id))
        .get();
      if (!existing) throw new AppError("NOT_FOUND", notFoundMessage);
      if (Boolean(existing.trashedAt) === trash) continue;
      const patch: Record<string, unknown> = { trashedAt: trash ? now : null };
      if (table.updatedAt) patch.updatedAt = now;
      tx.update(table).set(patch).where(eq(table.id, id)).run();
    }
    return { success: true };
  });
}

export function purgeTableTrash<TRow extends { trashedAt: string | null }>(
  table: TrashableTable,
  idsInput: string[],
  options: {
    notFoundMessage: string;
    notTrashedMessage: string;
    deleteInTx: (tx: DbTx, id: string, row: TRow) => void;
    afterCommit?: () => void;
  },
): { success: boolean; deletedCount: number } {
  const ids = [...new Set(z.array(recordId).min(1).parse(idsInput))];
  const result = getDb().transaction((tx) => {
    for (const id of ids) {
      const existing = tx
        .select()
        .from(table)
        .where(eq(table.id, id))
        .get() as TRow | undefined;
      if (!existing) throw new AppError("NOT_FOUND", options.notFoundMessage);
      if (!existing.trashedAt) {
        throw new AppError("NOT_TRASHED", options.notTrashedMessage);
      }
      options.deleteInTx(tx, id, existing);
    }
    return { success: true, deletedCount: ids.length };
  });
  options.afterCommit?.();
  return result;
}
