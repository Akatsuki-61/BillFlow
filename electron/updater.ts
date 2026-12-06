import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import https from "node:https";
import crypto from "node:crypto";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { app, BrowserWindow, shell } from "electron";
import { version as packageVersion } from "../package.json";
import { atomicWrite } from "./atomic-write";
import { ipcMain } from "./security";
import {
  formatDisplayVersion,
  isDevVersion,
  parseDevVersionParts,
} from "../src/lib/version";
import type {
  AppUpdateAsset,
  AppUpdateChannel,
  AppUpdateStatus,
} from "../src/types/updates";

export const GITHUB_REPO_OWNER = "Akatsuki-61";
export const GITHUB_REPO_NAME = "BillFlow";
export const GITHUB_RELEASES_PAGE_URL = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases`;
export const GITHUB_LATEST_RELEASE_API_URL = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/latest`;
export const GITHUB_RELEASES_LIST_API_URL = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases?per_page=20`;

const ALLOWED_DOWNLOAD_HOST_SUFFIXES = [
  "github.com",
  "githubusercontent.com",
] as const;

export interface GitHubReleaseAssetPayload {
  name?: string;
  browser_download_url?: string;
  size?: number;
  digest?: string | null;
}

export function parseGitHubSha256Digest(digest: unknown): string | null {
  if (typeof digest !== "string") return null;
  const match = digest.trim().match(/^sha256:([a-fA-F0-9]{64})$/);
  return match ? match[1].toLowerCase() : null;
}

export interface GitHubReleasePayload {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  published_at?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GitHubReleaseAssetPayload[];
}

export function getInstalledVersion(): string {
  try {
    if (app && typeof app.getVersion === "function" && app.isPackaged) {
      return app.getVersion();
    }
  } catch {
    // Fallback for tests or dev runs
  }
  return packageVersion;
}

export function normalizeVersion(raw: string): string {
  const trimmed = raw.trim().replace(/^v/i, "");
  const parsedDev = parseDevVersionParts(trimmed);
  if (parsedDev.devNumber !== null) {
    return `${parsedDev.base}-dev.${parsedDev.devNumber}`;
  }
  return trimmed;
}

export function getDefaultUpdateChannel(
  version: string = getInstalledVersion(),
): AppUpdateChannel {
  return isDevVersion(version) ? "dev" : "stable";
}

export function normalizeUpdateChannel(raw: unknown): AppUpdateChannel | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === "stable" || cleaned === "dev") return cleaned;
  return null;
}

function getUpdateChannelConfigPath(): string {
  let root = os.tmpdir();
  try {
    if (app && typeof app.getPath === "function") {
      root = app.getPath("userData");
    }
  } catch {
    // Fallback for test environments without Electron app.getPath
  }
  return path.join(root, "update-channel.json");
}

function readSavedUpdateChannel(): AppUpdateChannel | null {
  try {
    const filePath = getUpdateChannelConfigPath();
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as { channel?: unknown };
    return normalizeUpdateChannel(parsed?.channel);
  } catch {
    return null;
  }
}

function persistUpdateChannel(channel: AppUpdateChannel): void {
  try {
    const filePath = getUpdateChannelConfigPath();
    atomicWrite(filePath, JSON.stringify({ channel }), 0o600);
  } catch {
    // Non-fatal in test or read-only sandboxes
  }
}

function parseSemver(raw: string): {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
} | null {
  const cleaned = normalizeVersion(raw);
  const match = cleaned.match(
    /^(\d+)\.(\d+)(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/,
  );
  if (!match) return null;
  return {
    major: Number.parseInt(match[1], 10),
    minor: Number.parseInt(match[2], 10),
    patch: match[3] ? Number.parseInt(match[3], 10) : 0,
    prerelease: match[4] ? match[4].split(".") : [],
  };
}

/**
 * Compares two semver strings.
 * Returns > 0 if `a > b`, < 0 if `a < b`, and 0 if equal.
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) {
    return normalizeVersion(a).localeCompare(normalizeVersion(b), undefined, {
      numeric: true,
    });
  }
  if (pa.major !== pb.major) return pa.major - pb.major;
  if (pa.minor !== pb.minor) return pa.minor - pb.minor;
  if (pa.patch !== pb.patch) return pa.patch - pb.patch;

  // Release without prerelease tag is newer than prerelease (1.0.0 > 1.0.0-beta.1)
  if (pa.prerelease.length === 0 && pb.prerelease.length > 0) return 1;
  if (pa.prerelease.length > 0 && pb.prerelease.length === 0) return -1;

  const maxLen = Math.max(pa.prerelease.length, pb.prerelease.length);
  for (let i = 0; i < maxLen; i += 1) {
    const segA = pa.prerelease[i];
    const segB = pb.prerelease[i];
    if (segA === undefined) return -1;
    if (segB === undefined) return 1;
    const numA = /^\d+$/.test(segA) ? Number.parseInt(segA, 10) : null;
    const numB = /^\d+$/.test(segB) ? Number.parseInt(segB, 10) : null;
    if (numA !== null && numB !== null) {
      if (numA !== numB) return numA - numB;
    } else if (segA !== segB) {
      return segA < segB ? -1 : 1;
    }
  }
  return 0;
}

export function validateGitHubAssetUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid update download URL.");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("Update downloads must use HTTPS.");
  }
  const host = parsed.hostname.toLowerCase();
  const allowed = ALLOWED_DOWNLOAD_HOST_SUFFIXES.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`),
  );
  if (!allowed) {
    throw new Error(
      `Refusing to download update from untrusted host: ${host}.`,
    );
  }
  return parsed.toString();
}

export function selectReleaseAsset(
  assets: readonly GitHubReleaseAssetPayload[],
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch,
): AppUpdateAsset | null {
  const valid = assets
    .filter(
      (a): a is Required<Pick<GitHubReleaseAssetPayload, "name" | "browser_download_url">> & {
        size?: number;
        digest?: string | null;
      } =>
        typeof a.name === "string" &&
        a.name.trim().length > 0 &&
        typeof a.browser_download_url === "string" &&
        a.browser_download_url.startsWith("https://"),
    )
    .map((a) => ({
      name: a.name.trim(),
      lower: a.name.trim().toLowerCase(),
      downloadUrl: a.browser_download_url,
      sizeBytes: typeof a.size === "number" && a.size > 0 ? a.size : 0,
      sha256: parseGitHubSha256Digest(a.digest),
    }))
    .filter((a) => !a.lower.endsWith(".blockmap") && !a.lower.endsWith(".sha256"));

  const toPublicAsset = (a: {
    name: string;
    downloadUrl: string;
    sizeBytes: number;
    sha256: string | null;
  }): AppUpdateAsset => ({
    name: a.name,
    downloadUrl: a.downloadUrl,
    sizeBytes: a.sizeBytes,
    ...(a.sha256 ? { sha256: a.sha256 } : {}),
  });

  const isArm = (name: string) => /(?:^|[-_. ])(?:arm64|aarch64|apple)(?:[-_. ]|$)/.test(name);
  const isIntel = (name: string) => /(?:^|[-_. ])(?:x64|x86_64|intel|amd64)(?:[-_. ]|$)/.test(name);
  const isUniversal = (name: string) => /(?:^|[-_. ])universal(?:[-_. ]|$)/.test(name);
  if (platform === "darwin" && (arch === "arm64" || arch === "x64")) {
    const dmgs = valid.filter((a) => a.lower.endsWith(".dmg"));
    const matches = arch === "arm64" ? isArm : isIntel;
    const wrongArch = arch === "arm64" ? isIntel : isArm;
    const picked =
      dmgs.find((a) => matches(a.lower) && !wrongArch(a.lower)) ??
      dmgs.find((a) => isUniversal(a.lower)) ??
      null;
    return picked ? toPublicAsset(picked) : null;
  }
  if (platform === "win32" && arch === "x64") {
    // BillFlow publishes Windows installers for x64 only. Legacy x64 assets
    // may omit their architecture, but an explicitly different build never qualifies.
    const exes = valid.filter((a) => a.lower.endsWith(".exe") &&
      !isArm(a.lower) && !/(?:^|[-_. ])(?:ia32|x86|armv7)(?:[-_. ]|$)/.test(a.lower));
    const picked =
      exes.find((a) => isIntel(a.lower)) ??
      exes.find((a) => a.lower.includes("setup")) ??
      null;
    return picked ? toPublicAsset(picked) : null;
  }
  return null;
}

function getUpdatesDirectory(): string {
  let root = os.tmpdir();
  try {
    if (app && typeof app.getPath === "function") {
      root = app.getPath("userData");
    }
  } catch {
    // fallback to tmpdir
  }
  return path.join(root, "updates");
}

function getCurrentMacAppBundlePath(): string | null {
  if (process.platform !== "darwin") return null;
  try {
    if (!app?.isPackaged) return null;
  } catch {
    return null;
  }
  // Typical path: /Applications/BillFlow.app/Contents/MacOS/BillFlow
  const bundlePath = path.resolve(process.execPath, "..", "..", "..");
  if (!bundlePath.endsWith(".app") || !fs.existsSync(bundlePath)) {
    return null;
  }
  return bundlePath;
}

function canInstallInPlaceNow(): boolean {
  if (process.platform === "win32") {
    return true;
  }
  if (process.platform === "darwin") {
    const bundlePath = getCurrentMacAppBundlePath();
    if (!bundlePath) return false;
    try {
      fs.accessSync(path.dirname(bundlePath), fs.constants.W_OK);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/**
 * Generates a self-cleaning macOS updater script that waits for the current
 * BillFlow PID to exit, swaps the mounted .app bundle atomically (with backup
 * rollback on copy or launch failure), preserves macOS safety checks, and
 * relaunches the updated BillFlow.app.
 */
export function buildMacUpdateScript(options: {
  pid: number;
  sourceAppPath: string;
  targetAppPath: string;
  mountPoint: string;
  dmgPath: string;
  scriptPath: string;
}): string {
  const backupPath = options.targetAppPath.replace(/\.app$/, ".previous.app");
  return `#!/bin/sh
set -e
PID=${options.pid}
SRC=${shellQuote(options.sourceAppPath)}
TARGET=${shellQuote(options.targetAppPath)}
BACKUP=${shellQuote(backupPath)}
MOUNT=${shellQuote(options.mountPoint)}
DMG=${shellQuote(options.dmgPath)}
SELF=${shellQuote(options.scriptPath)}

cleanup() {
  /usr/bin/hdiutil detach "$MOUNT" -quiet 2>/dev/null || true
  rmdir "$MOUNT" 2>/dev/null || true
  rm -f "$SELF" 2>/dev/null || true
}
trap cleanup EXIT

# Wait up to 20 seconds for BillFlow to quit cleanly
i=0
while kill -0 "$PID" 2>/dev/null; do
  i=$((i + 1))
  if [ "$i" -ge 40 ]; then
    exit 1
  fi
  sleep 0.5
done

rm -rf "$BACKUP"
mv "$TARGET" "$BACKUP"

if /usr/bin/ditto "$SRC" "$TARGET" && /usr/bin/open -n "$TARGET"; then
  # Retain the previous app in case the new app fails after macOS opens it.
  rm -f "$DMG" 2>/dev/null || true
else
  rm -rf "$TARGET"
  mv "$BACKUP" "$TARGET"
  /usr/bin/open -n "$TARGET"
  exit 1
fi
`;
}

let updateStatus: AppUpdateStatus = {
  state: "idle",
  channel: readSavedUpdateChannel() ?? getDefaultUpdateChannel(),
  isChannelSwitch: false,
  currentVersion: getInstalledVersion(),
  latestVersion: null,
  releaseName: null,
  releaseNotes: null,
  releaseUrl: GITHUB_RELEASES_PAGE_URL,
  publishedAt: null,
  asset: null,
  downloadedFilePath: null,
  downloadProgress: 0,
  downloadedBytes: 0,
  totalBytes: 0,
  message: "",
  error: null,
  lastCheckedAt: null,
  canInstallInPlace: canInstallInPlaceNow(),
};

let activeDownloadAbort: AbortController | null = null;
let broadcastFn: ((status: AppUpdateStatus) => void) | null = null;

function setStatus(patch: Partial<AppUpdateStatus>): AppUpdateStatus {
  updateStatus = {
    ...updateStatus,
    currentVersion: getInstalledVersion(),
    canInstallInPlace: canInstallInPlaceNow(),
    ...patch,
  };
  broadcastFn?.(updateStatus);
  return updateStatus;
}

export function getUpdateStatus(): AppUpdateStatus {
  return {
    ...updateStatus,
    currentVersion: getInstalledVersion(),
    canInstallInPlace: canInstallInPlaceNow(),
  };
}

export function setUpdateChannel(rawChannel: AppUpdateChannel): AppUpdateStatus {
  const channel = normalizeUpdateChannel(rawChannel);
  if (!channel) {
    throw new Error("Invalid update channel. Expected 'stable' or 'dev'.");
  }
  if (
    updateStatus.state === "downloading" ||
    updateStatus.state === "installing"
  ) {
    return getUpdateStatus();
  }
  persistUpdateChannel(channel);
  if (updateStatus.channel === channel) {
    return getUpdateStatus();
  }
  return setStatus({
    state: "idle",
    channel,
    isChannelSwitch: false,
    latestVersion: null,
    releaseName: null,
    releaseNotes: null,
    releaseUrl: GITHUB_RELEASES_PAGE_URL,
    publishedAt: null,
    asset: null,
    downloadedFilePath: null,
    downloadProgress: 0,
    downloadedBytes: 0,
    totalBytes: 0,
    message: "",
    error: null,
  });
}

function selectTargetRelease(
  channel: AppUpdateChannel,
  releases: readonly GitHubReleasePayload[],
): GitHubReleasePayload | null {
  const published = releases.filter((release) => !release.draft);
  if (channel === "dev") {
    const devReleases = published.filter((release) => {
      const tag = normalizeVersion(release.tag_name || release.name || "");
      return Boolean(release.prerelease) || isDevVersion(tag);
    });
    if (devReleases.length === 0) return null;
    return [...devReleases].sort((a, b) => {
      const va = normalizeVersion(a.tag_name || a.name || "");
      const vb = normalizeVersion(b.tag_name || b.name || "");
      const semverDiff = compareSemver(vb, va);
      if (semverDiff !== 0) return semverDiff;
      const ta = Date.parse(a.published_at || "") || 0;
      const tb = Date.parse(b.published_at || "") || 0;
      return tb - ta;
    })[0];
  }

  return published.find((release) => !release.prerelease) ?? null;
}

export async function checkForUpdates(
  requestedChannel?: AppUpdateChannel,
): Promise<AppUpdateStatus> {
  if (
    updateStatus.state === "downloading" ||
    updateStatus.state === "installing"
  ) {
    return getUpdateStatus();
  }

  const parsedOverride =
    requestedChannel !== undefined
      ? normalizeUpdateChannel(requestedChannel)
      : null;
  if (requestedChannel !== undefined && !parsedOverride) {
    throw new Error("Invalid update channel. Expected 'stable' or 'dev'.");
  }

  const previousChannel = updateStatus.channel;
  const channel =
    parsedOverride ??
    updateStatus.channel ??
    readSavedUpdateChannel() ??
    getDefaultUpdateChannel();
  if (parsedOverride) {
    persistUpdateChannel(parsedOverride);
  }

  const currentVersion = getInstalledVersion();
  setStatus({
    state: "checking",
    channel,
    isChannelSwitch: false,
    error: null,
    message:
      channel === "dev"
        ? "Checking GitHub Releases for UI-Rework Dev builds…"
        : "Checking GitHub Releases for updates…",
  });

  try {
    const endpoint =
      channel === "dev"
        ? GITHUB_RELEASES_LIST_API_URL
        : GITHUB_LATEST_RELEASE_API_URL;
    const response = await fetch(endpoint, {
      method: "GET",
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": `BillFlow-Desktop/${currentVersion}`,
      },
      signal: AbortSignal.timeout(15_000),
    });

    const checkedAt = new Date().toISOString();

    if (response.status === 404) {
      // Repository has no published (non-draft) GitHub release yet
      return setStatus({
        state: "up-to-date",
        channel,
        isChannelSwitch: false,
        latestVersion: currentVersion,
        releaseName: null,
        releaseNotes: null,
        releaseUrl: GITHUB_RELEASES_PAGE_URL,
        publishedAt: null,
        asset: null,
        downloadedFilePath: null,
        downloadProgress: 0,
        downloadedBytes: 0,
        totalBytes: 0,
        message: "Your application is up to date.",
        error: null,
        lastCheckedAt: checkedAt,
      });
    }

    if (!response.ok) {
      throw new Error(
        response.status === 403
          ? "GitHub rate limit reached. Try again in a few minutes."
          : `Could not check GitHub Releases (HTTP ${response.status}).`,
      );
    }

    const payload = (await response.json()) as
      | GitHubReleasePayload
      | GitHubReleasePayload[];
    const release = Array.isArray(payload)
      ? selectTargetRelease(channel, payload)
      : payload;

    if (!release) {
      return setStatus({
        state: "up-to-date",
        channel,
        isChannelSwitch: false,
        latestVersion: currentVersion,
        releaseName: null,
        releaseNotes: null,
        releaseUrl: GITHUB_RELEASES_PAGE_URL,
        publishedAt: null,
        asset: null,
        downloadedFilePath: null,
        downloadProgress: 0,
        downloadedBytes: 0,
        totalBytes: 0,
        message:
          channel === "dev"
            ? "No UI-Rework Dev builds published yet — you are up to date."
            : "Your application is up to date.",
        error: null,
        lastCheckedAt: checkedAt,
      });
    }

    const rawTag = release.tag_name || release.name || "";
    const latestVersion = normalizeVersion(rawTag);
    const displayLatest = latestVersion
      ? formatDisplayVersion(latestVersion)
      : formatDisplayVersion(currentVersion);
    const releaseUrl = release.html_url || GITHUB_RELEASES_PAGE_URL;
    const isChannelSwitch = isDevVersion(currentVersion) !== (channel === "dev");
    const isUpdateAvailable = Boolean(
      latestVersion &&
        (isChannelSwitch || compareSemver(latestVersion, currentVersion) > 0),
    );

    if (!isUpdateAvailable) {
      return setStatus({
        state: "up-to-date",
        channel,
        isChannelSwitch: false,
        latestVersion: latestVersion || currentVersion,
        releaseName: release.name || null,
        releaseNotes: release.body || null,
        releaseUrl,
        publishedAt: release.published_at || null,
        asset: null,
        downloadedFilePath: null,
        downloadProgress: 0,
        downloadedBytes: 0,
        totalBytes: 0,
        message: "Your application is up to date.",
        error: null,
        lastCheckedAt: checkedAt,
      });
    }

    const asset = selectReleaseAsset(release.assets || []);
    const sameChannelAsCache = previousChannel === channel;
    const existingDownloaded =
      sameChannelAsCache &&
      asset &&
      updateStatus.downloadedFilePath &&
      fs.existsSync(updateStatus.downloadedFilePath) &&
      path.basename(updateStatus.downloadedFilePath) ===
        path.basename(asset.name) &&
      (asset.sizeBytes === 0 ||
        fs.statSync(updateStatus.downloadedFilePath).size === asset.sizeBytes)
        ? updateStatus.downloadedFilePath
        : null;

    if (existingDownloaded) {
      return setStatus({
        state: "downloaded",
        channel,
        isChannelSwitch,
        latestVersion,
        releaseName: release.name || `BillFlow v${displayLatest}`,
        releaseNotes: release.body || null,
        releaseUrl,
        publishedAt: release.published_at || null,
        asset,
        downloadedFilePath: existingDownloaded,
        downloadProgress: 100,
        downloadedBytes: asset?.sizeBytes ?? 0,
        totalBytes: asset?.sizeBytes ?? 0,
        message: `BillFlow v${displayLatest} is downloaded and ready to install.`,
        error: null,
        lastCheckedAt: checkedAt,
      });
    }

    const availabilityMessage = isChannelSwitch
      ? `Switch to ${channel === "dev" ? "UI-Rework Dev" : "Stable"} channel: BillFlow v${displayLatest}`
      : asset
        ? `BillFlow v${displayLatest} is available.`
        : `BillFlow v${displayLatest} is available on GitHub Releases.`;

    return setStatus({
      state: "update-available",
      channel,
      isChannelSwitch,
      latestVersion,
      releaseName: release.name || `BillFlow v${displayLatest}`,
      releaseNotes: release.body || null,
      releaseUrl,
      publishedAt: release.published_at || null,
      asset,
      downloadedFilePath: null,
      downloadProgress: 0,
      downloadedBytes: 0,
      totalBytes: asset?.sizeBytes ?? 0,
      message: availabilityMessage,
      error: null,
      lastCheckedAt: checkedAt,
    });
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : "Could not check for updates. Verify your internet connection.";
    return setStatus({
      state: "error",
      channel,
      error: msg,
      message: "Update check failed.",
      lastCheckedAt: new Date().toISOString(),
    });
  }
}

function streamHttpsDownload(
  url: string,
  destination: string,
  signal: AbortSignal,
  onChunk: (bytes: number, totalBytes: number | null) => void,
  redirects = 0,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error("Download canceled."));
      return;
    }
    if (redirects > 6) {
      reject(new Error("Too many redirects while downloading update."));
      return;
    }

    let safeUrl: string;
    try {
      safeUrl = validateGitHubAssetUrl(url);
    } catch (err) {
      reject(err);
      return;
    }

    const req = https.get(
      safeUrl,
      { headers: { "User-Agent": `BillFlow-Desktop/${getInstalledVersion()}` } },
      (res) => {
        if (
          res.statusCode &&
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location
        ) {
          res.resume();
          const nextUrl = new URL(res.headers.location, safeUrl).toString();
          resolve(
            streamHttpsDownload(nextUrl, destination, signal, onChunk, redirects + 1),
          );
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          reject(
            new Error(
              `Update server returned HTTP ${res.statusCode ?? "error"}. Please try again.`,
            ),
          );
          return;
        }

        const totalBytes = res.headers["content-length"]
          ? Number.parseInt(res.headers["content-length"], 10)
          : null;

        fs.mkdirSync(path.dirname(destination), { recursive: true });
        const tempPath = `${destination}.tmp-${process.pid}`;
        const out = fs.createWriteStream(tempPath);

        const cleanupTemp = () => {
          try {
            if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
          } catch {
            // ignore
          }
        };

        const onAbort = () => {
          req.destroy();
          out.close(() => {
            cleanupTemp();
            reject(new Error("Download canceled."));
          });
        };
        signal.addEventListener("abort", onAbort, { once: true });

        res.on("data", (chunk: Buffer) => {
          onChunk(chunk.length, totalBytes);
        });
        res.pipe(out);

        out.on("finish", () => {
          signal.removeEventListener("abort", onAbort);
          out.close(() => {
            if (signal.aborted) {
              cleanupTemp();
              reject(new Error("Download canceled."));
              return;
            }
            try {
              fs.renameSync(tempPath, destination);
              resolve();
            } catch (err) {
              cleanupTemp();
              reject(err);
            }
          });
        });

        const fail = (err: Error) => {
          signal.removeEventListener("abort", onAbort);
          out.close(() => {
            cleanupTemp();
            reject(err);
          });
        };

        res.on("error", fail);
        out.on("error", fail);
      },
    );

    req.setTimeout(120_000, () => {
      req.destroy(
        new Error("Update download timed out. Check your internet connection."),
      );
    });
    req.on("error", (err) => {
      if (signal.aborted) {
        reject(new Error("Download canceled."));
      } else {
        reject(err);
      }
    });
  });
}

export async function downloadUpdate(): Promise<AppUpdateStatus> {
  if (updateStatus.state === "downloading" && activeDownloadAbort) {
    return getUpdateStatus();
  }
  const asset = updateStatus.asset;
  if (!asset) {
    throw new Error(
      "No compatible installer asset was found in the latest GitHub release for this platform.",
    );
  }

  const safeName = path.basename(asset.name).replace(/[^A-Za-z0-9._ -]/g, "_");
  const destination = path.join(getUpdatesDirectory(), safeName);

  // Reuse a complete download. The publisher is verified again at install time.
  if (
    fs.existsSync(destination) &&
    asset.sizeBytes > 0 &&
    fs.statSync(destination).size === asset.sizeBytes
  ) {
    return setStatus({
      state: "downloaded",
      downloadedFilePath: destination,
      downloadProgress: 100,
      downloadedBytes: asset.sizeBytes,
      totalBytes: asset.sizeBytes,
      message: `BillFlow v${updateStatus.latestVersion} is ready to install.`,
      error: null,
    });
  }

  const controller = new AbortController();
  activeDownloadAbort = controller;

  let downloadedBytes = 0;
  let totalBytes = asset.sizeBytes;
  let lastEmitAt = 0;

  setStatus({
    state: "downloading",
    downloadedFilePath: null,
    downloadProgress: 0,
    downloadedBytes: 0,
    totalBytes,
    message: `Downloading ${asset.name}…`,
    error: null,
  });

  try {
    await streamHttpsDownload(
      asset.downloadUrl,
      destination,
      controller.signal,
      (chunkLen, contentLength) => {
        downloadedBytes += chunkLen;
        if (contentLength && contentLength > 0) {
          totalBytes = contentLength;
        }
        const now = Date.now();
        if (now - lastEmitAt < 180) return;
        lastEmitAt = now;
        const pct =
          totalBytes > 0
            ? Math.min(99, Math.round((downloadedBytes / totalBytes) * 100))
            : 0;
        const mbDone = (downloadedBytes / (1024 * 1024)).toFixed(1);
        const mbTotal =
          totalBytes > 0 ? (totalBytes / (1024 * 1024)).toFixed(1) : "?";
        setStatus({
          state: "downloading",
          downloadProgress: pct,
          downloadedBytes,
          totalBytes,
          message: `Downloading update (${mbDone} / ${mbTotal} MB)…`,
        });
      },
    );

    const finalSize = fs.statSync(destination).size;
    if (asset.sizeBytes > 0 && finalSize !== asset.sizeBytes) {
      fs.unlinkSync(destination);
      throw new Error("Downloaded installer was incomplete. Please try again.");
    }
    if (asset.sha256) {
      const actualHash = await computeFileSha256(destination);
      if (actualHash !== asset.sha256) {
        fs.unlinkSync(destination);
        throw new Error(
          "Downloaded installer failed integrity verification. Please try downloading again.",
        );
      }
    }

    return setStatus({
      state: "downloaded",
      downloadedFilePath: destination,
      downloadProgress: 100,
      downloadedBytes: finalSize,
      totalBytes: totalBytes || finalSize,
      message: `BillFlow v${updateStatus.latestVersion} is ready to install.`,
      error: null,
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to download update.";
    const canceled = msg.toLowerCase().includes("canceled");
    if (canceled) {
      return setStatus({
        state: "update-available",
        downloadedFilePath: null,
        downloadProgress: 0,
        downloadedBytes: 0,
        message: `BillFlow v${updateStatus.latestVersion} is available.`,
        error: null,
      });
    }
    return setStatus({
      state: "error",
      downloadedFilePath: null,
      downloadProgress: 0,
      error: msg,
      message: "Update download failed.",
    });
  } finally {
    activeDownloadAbort = null;
  }
}

export function cancelUpdateDownload(): AppUpdateStatus {
  if (activeDownloadAbort) {
    activeDownloadAbort.abort();
  }
  return getUpdateStatus();
}

let quitAppFn: () => void = () => app.quit();

export function setQuitAppForTesting(fn: () => void): void {
  quitAppFn = fn;
}

const runVerifier = promisify(execFile);
const unverifiedMessage =
  "BillFlow could not verify this installer’s publisher. Open the GitHub release page to update manually.";

class UserFacingUpdateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserFacingUpdateError";
  }
}

export function computeFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex").toLowerCase()));
    stream.on("error", reject);
  });
}

export async function verifyDownloadedAssetIntegrity(
  filePath: string,
  asset: AppUpdateAsset | null,
): Promise<void> {
  const stat = fs.lstatSync(filePath, { throwIfNoEntry: false });
  if (!stat?.isFile()) {
    throw new UserFacingUpdateError("Download the update before installing.");
  }
  if (asset?.sizeBytes && asset.sizeBytes > 0 && stat.size !== asset.sizeBytes) {
    throw new UserFacingUpdateError(
      "Downloaded installer appears incomplete. Please download the update again.",
    );
  }
  if (asset?.sha256) {
    const actualHash = await computeFileSha256(filePath);
    if (actualHash !== asset.sha256.toLowerCase()) {
      throw new UserFacingUpdateError(
        "Downloaded installer failed integrity verification. Please download the update again.",
      );
    }
  }
}

export function hasWindowsPeHeader(filePath: string): boolean {
  let fd: number | undefined;
  try {
    fd = fs.openSync(filePath, "r");
    const buf = Buffer.alloc(2);
    const bytesRead = fs.readSync(fd, buf, 0, 2, 0);
    return bytesRead === 2 && buf[0] === 0x4d && buf[1] === 0x5a;
  } catch {
    return false;
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore close errors
      }
    }
  }
}

async function getMacTeamIdentifier(bundle: string): Promise<string | null> {
  try {
    const { stderr } = await runVerifier("/usr/bin/codesign", [
      "-d",
      "--verbose=4",
      bundle,
    ]);
    return /^TeamIdentifier=([A-Z0-9]{10})$/m.exec(stderr)?.[1] ?? null;
  } catch {
    return null;
  }
}

async function verifyMacSignature(filePath: string, requirement?: string) {
  const args = ["--verify", "--deep", "--strict"];
  if (requirement) {
    args.push("-R", requirement);
  }
  args.push(filePath);
  await runVerifier("/usr/bin/codesign", args, { timeout: 30_000 });
}

async function readMacBundleIdentifier(appBundlePath: string): Promise<string> {
  const plistPath = path.join(appBundlePath, "Contents", "Info.plist");
  const { stdout } = await runVerifier(
    "/usr/libexec/PlistBuddy",
    ["-c", "Print :CFBundleIdentifier", plistPath],
    { timeout: 10_000 },
  );
  return stdout.trim();
}

async function verifyWindowsInstaller(filePath: string) {
  if (!hasWindowsPeHeader(filePath)) {
    throw new UserFacingUpdateError(
      "The downloaded file is not a valid Windows installer. Open the GitHub release page to update manually.",
    );
  }

  const powershell = path.join(
    process.env.SystemRoot || "C:\\Windows",
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
  // If the installed BillFlow.exe is Authenticode-signed, require the update
  // installer to carry a valid signature from the exact same certificate.
  // Unsigned community/free builds skip publisher cert matching and rely on
  // HTTPS GitHub origin + SHA-256 digest verification above.
  const script = `
$ErrorActionPreference = 'Stop'
$current = Get-AuthenticodeSignature -LiteralPath $env:BILLFLOW_INSTALLED_EXE
if ($current.Status -ne 'Valid' -or !$current.SignerCertificate) { exit 0 }
$download = Get-AuthenticodeSignature -LiteralPath $env:BILLFLOW_UPDATE_EXE
if ($download.Status -ne 'Valid' -or !$download.SignerCertificate -or
    [Convert]::ToBase64String($current.SignerCertificate.RawData) -cne
      [Convert]::ToBase64String($download.SignerCertificate.RawData)) { exit 1 }
`;
  await runVerifier(
    powershell,
    ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", script],
    {
      timeout: 45_000,
      windowsHide: true,
      env: {
        ...process.env,
        BILLFLOW_INSTALLED_EXE: process.execPath,
        BILLFLOW_UPDATE_EXE: filePath,
      },
    },
  );
}

export async function installDownloadedUpdate(): Promise<{
  started: boolean;
  mode: "in-place" | "installer" | "opened-dmg";
}> {
  const filePath = updateStatus.downloadedFilePath;
  if (updateStatus.state === "installing")
    throw new Error("An update is already being installed.");
  if (!filePath || !fs.lstatSync(filePath, { throwIfNoEntry: false })?.isFile()) {
    throw new Error("Download the update before installing.");
  }

  setStatus({
    state: "installing",
    message: "Verifying the BillFlow installer…",
    error: null,
  });
  let mountPoint: string | undefined;
  let scriptPath: string | undefined;
  try {
    await verifyDownloadedAssetIntegrity(filePath, updateStatus.asset);

    if (process.platform === "win32") {
      await verifyWindowsInstaller(filePath);
      const child = spawn(filePath, [], {
        detached: true,
        stdio: "ignore",
        windowsHide: false,
      });
      await new Promise<void>((resolve, reject) =>
        child.once("spawn", resolve).once("error", reject),
      );
      child.unref();
      setTimeout(() => quitAppFn(), 400);
      return { started: true, mode: "installer" };
    }

    if (process.platform !== "darwin") {
      throw new UserFacingUpdateError(
        "Automatic installation is not supported on this platform. Open the GitHub release page to update manually.",
      );
    }
    if (!filePath.toLowerCase().endsWith(".dmg")) {
      throw new UserFacingUpdateError(
        "Expected a macOS disk image (.dmg). Open the GitHub release page to update manually.",
      );
    }

    const targetAppPath = getCurrentMacAppBundlePath();
    const team = targetAppPath
      ? await getMacTeamIdentifier(targetAppPath)
      : null;

    if (team && targetAppPath) {
      const requirement = `anchor apple generic and certificate leaf[subject.OU] = "${team}" and certificate leaf[field.1.2.840.113635.100.6.1.13] exists`;
      await verifyMacSignature(targetAppPath, requirement);
      await verifyMacSignature(filePath, requirement);
    }

    mountPoint = fs.mkdtempSync(path.join(os.tmpdir(), "billflow-update-mnt-"));
    await runVerifier(
      "/usr/bin/hdiutil",
      ["attach", "-nobrowse", "-readonly", "-mountpoint", mountPoint, filePath],
      { timeout: 45_000 },
    );
    const sourceAppPath = path.join(mountPoint, "BillFlow.app");
    if (!fs.lstatSync(sourceAppPath, { throwIfNoEntry: false })?.isDirectory()) {
      throw new UserFacingUpdateError(
        "The downloaded disk image does not contain BillFlow.app. Open the GitHub release page to update manually.",
      );
    }

    const bundleId = await readMacBundleIdentifier(sourceAppPath);
    if (bundleId !== "com.billflow.desktop") {
      throw new UserFacingUpdateError(unverifiedMessage);
    }

    if (team) {
      const requirement = `anchor apple generic and certificate leaf[subject.OU] = "${team}" and certificate leaf[field.1.2.840.113635.100.6.1.13] exists`;
      await verifyMacSignature(
        sourceAppPath,
        `${requirement} and identifier "com.billflow.desktop"`,
      );
      await runVerifier(
        "/usr/sbin/spctl",
        ["--assess", "--type", "execute", sourceAppPath],
        { timeout: 45_000 },
      );
    } else {
      // Ad-hoc signed community/free build: verify deep bundle code signature
      // integrity without requiring a paid Apple Developer ID or notarization.
      await verifyMacSignature(sourceAppPath);
    }

    try {
      await runVerifier(
        "/usr/bin/lipo",
        [
          "-verify_arch",
          process.arch === "arm64" ? "arm64" : "x86_64",
          path.join(sourceAppPath, "Contents", "MacOS", "BillFlow"),
        ],
        { timeout: 15_000 },
      );
    } catch {
      throw new UserFacingUpdateError(
        "The downloaded update does not match this Mac’s processor architecture. Open the GitHub release page to download the matching build.",
      );
    }

    if (!targetAppPath || !canInstallInPlaceNow()) {
      await runVerifier("/usr/bin/hdiutil", ["detach", mountPoint], {
        timeout: 20_000,
      });
      fs.rmdirSync(mountPoint);
      mountPoint = undefined;
      const error = await shell.openPath(filePath);
      if (error) throw new UserFacingUpdateError(error);
      setStatus({
        state: "downloaded",
        message:
          "Opened the verified disk image. Drag BillFlow into Applications.",
      });
      return { started: true, mode: "opened-dmg" };
    }

    scriptPath = path.join(
      os.tmpdir(),
      `billflow-apply-update-${process.pid}-${Date.now()}.sh`,
    );
    fs.writeFileSync(
      scriptPath,
      buildMacUpdateScript({
        pid: process.pid,
        sourceAppPath,
        targetAppPath,
        mountPoint,
        dmgPath: filePath,
        scriptPath,
      }),
      { mode: 0o700, flag: "wx" },
    );
    const helper = spawn("/bin/sh", [scriptPath], {
      detached: true,
      stdio: "ignore",
    });
    await new Promise<void>((resolve, reject) =>
      helper.once("spawn", resolve).once("error", reject),
    );
    helper.unref();
    setTimeout(() => quitAppFn(), 400);
    return { started: true, mode: "in-place" };
  } catch (error) {
    if (mountPoint) {
      await runVerifier("/usr/bin/hdiutil", ["detach", mountPoint], {
        timeout: 20_000,
      }).catch(() => {});
      try {
        fs.rmdirSync(mountPoint);
      } catch {
        /* Already detached or in use. */
      }
    }
    if (scriptPath) fs.rmSync(scriptPath, { force: true });
    console.warn("[updater] Installer could not be verified or opened:", error);
    const displayMessage =
      error instanceof UserFacingUpdateError ? error.message : unverifiedMessage;
    setStatus({
      state: "error",
      message: "Update installation failed.",
      error: displayMessage,
    });
    throw new Error(displayMessage);
  }
}

export function registerUpdateHandlers(
  getMainWindow: () => BrowserWindow | null,
  quitApp: () => void = () => app.quit(),
): void {
  quitAppFn = quitApp;
  broadcastFn = (status) => {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send("updates:status-changed", status);
    }
  };

  ipcMain.handle("updates:status", (): AppUpdateStatus => getUpdateStatus());
  ipcMain.handle(
    "updates:check",
    async (_event, channel?: AppUpdateChannel): Promise<AppUpdateStatus> =>
      checkForUpdates(channel),
  );
  ipcMain.handle(
    "updates:setChannel",
    (_event, channel: AppUpdateChannel): AppUpdateStatus =>
      setUpdateChannel(channel),
  );
  ipcMain.handle(
    "updates:download",
    async (): Promise<AppUpdateStatus> => downloadUpdate(),
  );
  ipcMain.handle(
    "updates:cancel",
    (): AppUpdateStatus => cancelUpdateDownload(),
  );
  ipcMain.handle("updates:install", async () => installDownloadedUpdate());
  ipcMain.handle("updates:openReleasePage", async () => {
    const targetUrl = validateGitHubAssetUrl(
      updateStatus.releaseUrl || GITHUB_RELEASES_PAGE_URL,
    );
    await shell.openExternal(targetUrl);
    return { opened: true };
  });
}
