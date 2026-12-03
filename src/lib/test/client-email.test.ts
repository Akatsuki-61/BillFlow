import { expect, it } from "vitest";
import { getClientEmailError, validateClientEmail } from "../client-email";
import { clientPatchSchema, newClientSchema } from "../../../electron/validation";

it.each([
  ["billing@", "Please provide a valid email address"],
  ["billing@localhost", "Please provide a valid email address"],
  ["billing..team@example.com", "Please provide a valid email address"],
  ["billing.example.com", "Please provide a valid email address"],
  ["  ", "Email is required"],
])("maps invalid client email %j to the same inline message before and after IPC", (email, message) => {
  expect(validateClientEmail(email)).toBe(message);
  for (const result of [
    newClientSchema.safeParse({ name: "Example", email }),
    clientPatchSchema.safeParse({ email }),
  ]) {
    expect(result.success).toBe(false);
    if (!result.success) expect(getClientEmailError(result.error.issues[0].message)).toBe(message);
  }
});

it("accepts trimmed valid addresses and leaves other backend errors for the toast", () => {
  const email = "  billing+qa@example.com  ";
  expect(validateClientEmail(email)).toBeUndefined();
  expect(newClientSchema.parse({ name: "Example", email }).email).toBe(email.trim());
  expect(clientPatchSchema.parse({ email }).email).toBe(email.trim());
  expect(getClientEmailError("Unable to save a duplicate client.")).toBeUndefined();
});
