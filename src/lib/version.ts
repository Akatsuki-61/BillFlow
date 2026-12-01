const DEV_VERSION_PATTERN =
  /^(\d+\.\d+\.\d+)(?:-dev\.(\d+)|\s*\(dev\s+(\d+)\))$/i;

/**
 * Formats an internal SemVer or packaged macOS short version string for UI display.
 * Examples:
 * - `"0.3.1-dev.1"` -> `"0.3.1 (dev 1)"`
 * - `"0.3.1 (dev 1)"` -> `"0.3.1 (dev 1)"`
 * - `"0.3.1"` -> `"0.3.1"`
 */
export function formatDisplayVersion(rawVersion: string): string {
  const cleaned = rawVersion.trim().replace(/^v/i, "");
  const match = cleaned.match(DEV_VERSION_PATTERN);
  if (!match) return cleaned;
  const num = match[2] ?? match[3];
  return `${match[1]} (dev ${num})`;
}

/**
 * Splits a version string into base version, optional dev tag (`"dev 1"`),
 * and full display version (`"0.3.1 (dev 1)"`).
 */
export function parseDevVersionParts(rawVersion: string): {
  baseVersion: string;
  devLabel: string | null;
  displayVersion: string;
} {
  const cleaned = rawVersion.trim().replace(/^v/i, "");
  const match = cleaned.match(DEV_VERSION_PATTERN);
  if (!match) {
    return {
      baseVersion: cleaned,
      devLabel: null,
      displayVersion: cleaned,
    };
  }
  const devLabel = `dev ${match[2] ?? match[3]}`;
  return {
    baseVersion: match[1],
    devLabel,
    displayVersion: `${match[1]} (${devLabel})`,
  };
}
