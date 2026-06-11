/**
 * MetaMask signature verification utilities.
 * Uses viem's verifyMessage to recover signer and check against claimed address.
 */
import { verifyMessage, getAddress } from "viem";

/**
 * Verifies a personal_sign (EIP-191) signature from MetaMask.
 * Returns true if the recovered address matches the claimed signer.
 */
export async function verifyMetaMaskSignature(
  message: string,
  signature: `0x${string}`,
  claimedSigner: string
): Promise<boolean> {
  try {
    const normalizedSigner = getAddress(claimedSigner); // checksum
    const valid = await verifyMessage({
      address: normalizedSigner,
      message,
      signature,
    });
    return valid;
  } catch (err: any) {
    console.error("[signature] verification failed:", err?.message || err);
    return false;
  }
}

/**
 * Builds the canonical acknowledgment message for a given announcement id.
 * Must match exactly what the frontend signs.
 */
export function buildAckMessage(announcementId: number): string {
  return `I acknowledge announcement ${announcementId}`;
}
