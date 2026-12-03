import { z } from "zod";

const blankEmailMessage = "Email cannot be blank or whitespace only";
const missingAtMessage = "Email must contain an '@' sign";
const invalidEmailMessage = "Please provide a valid email address";

export const clientEmailSchema = z
  .string()
  .trim()
  .min(1, blankEmailMessage)
  .refine((value) => value.includes("@"), missingAtMessage)
  .pipe(z.email(invalidEmailMessage));

export function validateClientEmail(value: string): string | undefined {
  if (!value.trim()) return "Email is required";
  if (!clientEmailSchema.safeParse(value).success) return invalidEmailMessage;
}

export function getClientEmailError(message: string): string | undefined {
  if (message === blankEmailMessage) return "Email is required";
  if (message === missingAtMessage || message === invalidEmailMessage)
    return invalidEmailMessage;
}
