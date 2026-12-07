const IPC_INVOCATION_PREFIX =
  /^(?:(?:AppError|TypeError|RangeError|Error):\s*)*Error invoking remote method '[^']+':\s*/i;
const ERROR_TYPE_PREFIX = /^(?:AppError|TypeError|RangeError|Error):\s*/;
const INTERNAL_CODE_PREFIX =
  /^(?:WORKSPACE_CHANGED|WORKSPACE_LOCKED|UNTRUSTED_SENDER|INTERNAL_ERROR|VALIDATION_ERROR|APP_ERROR):\s*/;

/**
 * Removes Electron's IPC wrapper (`Error invoking remote method '<channel>':`)
 * and leading `AppError:` / `Error:` prefixes while preserving domain codes
 * such as `WORKSPACE_CHANGED:` for callers that inspect them.
 */
export function stripElectronIpcPrefix(raw: string): string {
  let current = raw.trim();
  let previous = "";
  while (current !== previous) {
    previous = current;
    current = current
      .replace(IPC_INVOCATION_PREFIX, "")
      .replace(ERROR_TYPE_PREFIX, "")
      .trim();
  }
  return current;
}

/**
 * Extracts a clean, human-readable message from any thrown value or error string,
 * stripping Electron IPC prefixes, `AppError:`/`Error:` labels, and internal error codes.
 */
export function formatUserErrorMessage(
  input: unknown,
  fallback = "Something went wrong. Please try again.",
): string {
  let raw = "";
  if (typeof input === "string") {
    raw = input;
  } else if (input instanceof Error) {
    raw = input.message || "";
  } else if (
    input &&
    typeof input === "object" &&
    "message" in input &&
    typeof (input as { message?: unknown }).message === "string"
  ) {
    raw = (input as { message: string }).message;
  } else if (input != null) {
    raw = String(input);
  }

  let cleaned = stripElectronIpcPrefix(raw);
  cleaned = cleaned.replace(INTERNAL_CODE_PREFIX, "").trim();
  cleaned = stripElectronIpcPrefix(cleaned);
  return cleaned || fallback;
}

/**
 * Returns true if a string contains a technical Electron IPC or AppError wrapper
 * prefix that should never be displayed directly to users.
 */
export function hasTechnicalErrorPrefix(message: string): boolean {
  return (
    IPC_INVOCATION_PREFIX.test(message.trim()) ||
    ERROR_TYPE_PREFIX.test(message.trim()) ||
    INTERNAL_CODE_PREFIX.test(message.trim())
  );
}
