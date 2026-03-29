export async function hashPasscode(passcode: string): Promise<string> {
  const normalized = passcode.trim();
  const encoded = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function verifyPasscode(passcode: string, existingHash?: string): Promise<boolean> {
  if (!existingHash) {
    return false;
  }

  return (await hashPasscode(passcode)) === existingHash;
}
