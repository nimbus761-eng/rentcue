import { createHmac } from "node:crypto";

if (typeof window !== "undefined") {
  throw new Error(
    "Passcode hashing helper cannot be imported or used on the client."
  );
}

export function hashTenantPasscode(passcode: string): string {
  if (typeof window !== "undefined") {
    throw new Error("Passcode hashing helper cannot be used on the client.");
  }

  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) {
    throw new Error(
      "Missing SUPABASE_SERVICE_ROLE_KEY environment variable for passcode hashing."
    );
  }

  return createHmac("sha256", secret).update(passcode.trim()).digest("hex");
}
