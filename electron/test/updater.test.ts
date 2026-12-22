import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { describe, expect, it, vi, afterEach } from "vitest";
import {
  buildMacUpdateScript,
  checkForUpdates,
  compareSemver,
  computeFileSha256,
  getDefaultUpdateChannel,
  getInstalledVersion,
  hasWindowsPeHeader,
  normalizeVersion,
  parseGitHubSha256Digest,
  selectReleaseAsset,
  setUpdateChannel,
  validateGitHubAssetUrl,
  verifyDownloadedAssetIntegrity,
  type GitHubReleaseAssetPayload,
} from "../updater";
import { formatDisplayVersion, isDevVersion } from "../../src/lib/version";

vi.mock("electron", () => ({
  app: {
    isPackaged: false,
    getVersion: () => "0.3.0",
    getPath: () => "/tmp",
    quit: vi.fn(),
  },
  BrowserWindow: vi.fn(),
  ipcMain: { handle: vi.fn(), on: vi.fn() },
  shell: { openExternal: vi.fn(), openPath: vi.fn() },
}));

const SAMPLE_ASSETS: GitHubReleaseAssetPayload[] = [
  {
    name: "BillFlow-0.4.0-arm64.dmg",
    browser_download_url:
      "https://github.com/Akatsuki-61/BillFlow/releases/download/v0.4.0/BillFlow-0.4.0-arm64.dmg",
    size: 165_000_000,
  },
  {
    name: "BillFlow-0.4.0-x64.dmg",
    browser_download_url:
      "https://github.com/Akatsuki-61/BillFlow/releases/download/v0.4.0/BillFlow-0.4.0-x64.dmg",
    size: 170_000_000,
  },
  {
    name: "BillFlow.Setup.0.4.0.exe",
    browser_download_url:
      "https://github.com/Akatsuki-61/BillFlow/releases/download/v0.4.0/BillFlow.Setup.0.4.0.exe",
    size: 158_000_000,
  },
  {
    name: "BillFlow.Setup.0.4.0.exe.blockmap",
    browser_download_url:
      "https://github.com/Akatsuki-61/BillFlow/releases/download/v0.4.0/BillFlow.Setup.0.4.0.exe.blockmap",
    size: 180_000,
  },
];

describe("GitHub Releases App Updater", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    fs.rmSync("/tmp/update-channel.json", { force: true });
    setUpdateChannel(getDefaultUpdateChannel());
  });

  it("compares semantic versions accurately across tags, prereleases, and dev labels", () => {
    expect(normalizeVersion("v0.3.0")).toBe("0.3.0");
    expect(normalizeVersion("0.4.0 (dev 1)")).toBe("0.4.0-dev.1");
    expect(formatDisplayVersion("0.4.0-dev.1")).toBe("0.4.0 (dev 1)");
    expect(compareSemver("0.3.1", "0.3.0")).toBeGreaterThan(0);
    expect(compareSemver("v1.0.0", "0.9.9")).toBeGreaterThan(0);
    expect(compareSemver("0.3.0", "v0.3.0")).toBe(0);
    expect(compareSemver("0.3.0", "0.3.1")).toBeLessThan(0);
    expect(compareSemver("0.4.0", "0.4.0-beta.1")).toBeGreaterThan(0);
    expect(compareSemver("0.4.0-beta.2", "0.4.0-beta.1")).toBeGreaterThan(0);
    expect(compareSemver("0.4.0 (dev 2)", "0.4.0-dev.1")).toBeGreaterThan(0);
    expect(compareSemver("0.4.0 (dev 1)", "0.4.0-dev.1")).toBe(0);
  });

  it("selects the right GitHub release installer asset per platform and CPU arch", () => {
    expect(selectReleaseAsset(SAMPLE_ASSETS, "darwin", "arm64")?.name).toBe(
      "BillFlow-0.4.0-arm64.dmg",
    );
    expect(selectReleaseAsset(SAMPLE_ASSETS, "darwin", "x64")?.name).toBe(
      "BillFlow-0.4.0-x64.dmg",
    );
    expect(selectReleaseAsset(SAMPLE_ASSETS, "win32", "x64")?.name).toBe(
      "BillFlow.Setup.0.4.0.exe",
    );
  });

  it("restricts update downloads strictly to HTTPS GitHub hosts", () => {
    expect(
      validateGitHubAssetUrl(
        "https://github.com/Akatsuki-61/BillFlow/releases/download/v0.4.0/BillFlow.dmg",
      ),
    ).toContain("github.com");
    expect(
      validateGitHubAssetUrl(
        "https://objects.githubusercontent.com/github-production-release-asset/foo.dmg",
      ),
    ).toContain("githubusercontent.com");
    expect(() =>
      validateGitHubAssetUrl("http://github.com/Akatsuki-61/BillFlow/releases"),
    ).toThrow(/HTTPS/i);
    expect(() =>
      validateGitHubAssetUrl("https://evil.example.com/BillFlow.dmg"),
    ).toThrow(/untrusted/i);
  });

  it("reports up-to-date cleanly when GitHub has no published release yet (404) or matching version", async () => {
    const installed = getInstalledVersion();
    const activeChannel = getDefaultUpdateChannel(installed);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("Not Found", { status: 404 })),
    );
    const noRelease = await checkForUpdates(activeChannel);
    expect(noRelease.state).toBe("up-to-date");
    expect(noRelease.message).toMatch(/up to date/i);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        const currentRelease = {
          tag_name: `v${normalizeVersion(installed)}`,
          name: `BillFlow v${formatDisplayVersion(installed)}`,
          body: "Current release",
          html_url: `https://github.com/Akatsuki-61/BillFlow/releases/tag/v${normalizeVersion(installed)}`,
          prerelease: isDevVersion(installed),
          assets: SAMPLE_ASSETS,
        };
        return new Response(
          JSON.stringify(
            activeChannel === "dev" ? [currentRelease] : currentRelease,
          ),
          { status: 200 },
        );
      }),
    );
    const sameVersion = await checkForUpdates(activeChannel);
    expect(sameVersion.state).toBe("up-to-date");
    expect(sameVersion.message).toMatch(/up to date/i);
  });

  it("detects newer GitHub Releases with notes and platform asset", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            tag_name: "v0.5.0",
            name: "BillFlow v0.5.0",
            body: "- Faster AI\n- In-app updater",
            html_url: "https://github.com/Akatsuki-61/BillFlow/releases/tag/v0.5.0",
            published_at: "2026-12-01T00:00:00Z",
            assets: SAMPLE_ASSETS,
          }),
          { status: 200 },
        ),
      ),
    );
    const res = await checkForUpdates("stable");
    expect(res.state).toBe("update-available");
    expect(res.latestVersion).toBe("0.5.0");
    expect(res.releaseNotes).toContain("In-app updater");
    expect(res.asset).not.toBeNull();
  });

  it("supports switching between Stable and Dev update channels", async () => {
    const installed = getInstalledVersion();
    const targetChannel = isDevVersion(installed) ? "stable" : "dev";

    const switched = setUpdateChannel(targetChannel);
    expect(switched.channel).toBe(targetChannel);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify(
            targetChannel === "dev"
              ? [
                  {
                    tag_name: "v0.4.0-dev.9",
                    name: "Draft Dev Build",
                    draft: true,
                    prerelease: true,
                    assets: SAMPLE_ASSETS,
                  },
                  {
                    tag_name: "v0.4.0-dev.1",
                    name: "BillFlow 0.4.0 (dev 1)",
                    body: "UI-Rework preview build",
                    html_url:
                      "https://github.com/Akatsuki-61/BillFlow/releases/tag/v0.4.0-dev.1",
                    published_at: "2026-12-02T00:00:00Z",
                    prerelease: true,
                    assets: [
                      {
                        name: "BillFlow-0.4.0 (dev 1)-arm64.dmg",
                        browser_download_url:
                          "https://github.com/Akatsuki-61/BillFlow/releases/download/v0.4.0-dev.1/BillFlow-0.4.0%20(dev%201)-arm64.dmg",
                        size: 165_000_000,
                      },
                      {
                        name: "BillFlow-Setup-0.4.0 (dev 1)-x64.exe",
                        browser_download_url:
                          "https://github.com/Akatsuki-61/BillFlow/releases/download/v0.4.0-dev.1/BillFlow-Setup-0.4.0%20(dev%201)-x64.exe",
                        size: 179_000_000,
                      },
                    ],
                  },
                ]
              : {
                  tag_name: "v0.4.0",
                  name: "BillFlow v0.4.0",
                  body: "Stable production release",
                  html_url:
                    "https://github.com/Akatsuki-61/BillFlow/releases/tag/v0.4.0",
                  published_at: "2026-12-02T00:00:00Z",
                  assets: SAMPLE_ASSETS,
                },
          ),
          { status: 200 },
        ),
      ),
    );

    const res = await checkForUpdates();
    expect(res.channel).toBe(targetChannel);
    expect(res.state).toBe("update-available");
    expect(res.isChannelSwitch).toBe(true);
    expect(res.asset).not.toBeNull();
  });

  it("does not offer an installer for another architecture", () => {
    const intelMac = SAMPLE_ASSETS.filter((asset) => asset.name?.endsWith("x64.dmg"));
    expect(selectReleaseAsset(intelMac, "darwin", "arm64")).toBeNull();
    expect(selectReleaseAsset(SAMPLE_ASSETS, "win32", "arm64")).toBeNull();
    expect(selectReleaseAsset(SAMPLE_ASSETS, "linux", "x64")).toBeNull();
  });

  it("generates a safe quoted macOS in-place swap script with rollback", () => {
    const script = buildMacUpdateScript({
      pid: 12345,
      sourceAppPath: "/tmp/mnt/BillFlow.app",
      targetAppPath: "/Applications/BillFlow.app",
      mountPoint: "/tmp/mnt",
      dmgPath: "/tmp/BillFlow-0.4.0-arm64.dmg",
      scriptPath: "/tmp/apply.sh",
    });
    expect(script).toContain("ditto");
    expect(script).not.toContain("xattr");
    expect(script).toContain("hdiutil detach");
    expect(script).toContain("open -n");
    expect(script).toContain("/Applications/BillFlow.previous.app");
  });

  it("parses GitHub sha256 asset digests and verifies downloaded file integrity", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "billflow-upd-test-"));
    try {
      const sampleFile = path.join(tmpDir, "BillFlow-Setup.exe");
      const content = Buffer.from("MZ-fake-windows-installer-payload");
      fs.writeFileSync(sampleFile, content);

      const expectedHash = crypto
        .createHash("sha256")
        .update(content)
        .digest("hex");

      expect(parseGitHubSha256Digest(`sha256:${expectedHash.toUpperCase()}`)).toBe(
        expectedHash,
      );
      expect(parseGitHubSha256Digest("md5:1234")).toBeNull();
      expect(await computeFileSha256(sampleFile)).toBe(expectedHash);

      const picked = selectReleaseAsset(
        [
          {
            name: "BillFlow-Setup-0.5.0-x64.exe",
            browser_download_url:
              "https://github.com/Akatsuki-61/BillFlow/releases/download/v0.5.0/BillFlow-Setup-0.5.0-x64.exe",
            size: content.length,
            digest: `sha256:${expectedHash}`,
          },
        ],
        "win32",
        "x64",
      );
      expect(picked?.sha256).toBe(expectedHash);

      await expect(
        verifyDownloadedAssetIntegrity(sampleFile, picked),
      ).resolves.toBeUndefined();

      await expect(
        verifyDownloadedAssetIntegrity(sampleFile, {
          ...picked!,
          sha256: "0".repeat(64),
        }),
      ).rejects.toThrow(/integrity verification/i);

      await expect(
        verifyDownloadedAssetIntegrity(sampleFile, {
          ...picked!,
          sizeBytes: content.length + 10,
        }),
      ).rejects.toThrow(/incomplete/i);

      expect(hasWindowsPeHeader(sampleFile)).toBe(true);
      const nonPeFile = path.join(tmpDir, "not-an-exe.bin");
      fs.writeFileSync(nonPeFile, Buffer.from("PK\x03\x04"));
      expect(hasWindowsPeHeader(nonPeFile)).toBe(false);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("discards stale concurrent update checks so the newer check wins", async () => {
    let resolveFirst!: (res: Response) => void;
    let call = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        call += 1;
        if (call === 1) {
          return new Promise<Response>((resolve) => {
            resolveFirst = resolve;
          });
        }
        return new Response(
          JSON.stringify({
            tag_name: "v0.9.0",
            name: "BillFlow v0.9.0",
            body: "Newer check",
            html_url: "https://github.com/Akatsuki-61/BillFlow/releases/tag/v0.9.0",
            published_at: "2026-12-03T00:00:00Z",
            assets: SAMPLE_ASSETS,
          }),
          { status: 200 },
        );
      }),
    );

    const firstPromise = checkForUpdates("stable");
    const secondPromise = checkForUpdates("stable");
    const second = await secondPromise;
    expect(second.latestVersion).toBe("0.9.0");

    resolveFirst(
      new Response(
        JSON.stringify({
          tag_name: "v0.5.0",
          name: "BillFlow v0.5.0",
          body: "Stale check",
          html_url: "https://github.com/Akatsuki-61/BillFlow/releases/tag/v0.5.0",
          published_at: "2026-12-01T00:00:00Z",
          assets: SAMPLE_ASSETS,
        }),
        { status: 200 },
      ),
    );
    const first = await firstPromise;
    expect(first.latestVersion).toBe("0.9.0");
  });
});
