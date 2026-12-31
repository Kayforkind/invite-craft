import LZString from "lz-string";
import { hashPinOffline, isValidPin } from "./pinCrypto";
import { inviteConfigSchema, type InviteConfig } from "./schema";

export interface EncodeHashResult {
  hash: string;
  strippedInlinePhotos: boolean;
  byteLength: number;
}

/**
 * Encodes an InviteConfig into a compact URL hash (#d=...) for zero-backend sharing.
 * - Strips inline base64 data-URI images while preserving lightweight /showcase/*.webp paths.
 * - NEVER embeds plaintext PINs or creator recovery passphrases in the URL hash;
 *   converts active PINs into salted SHA-256 verification hashes for offline unlocking.
 */
export function encodeConfigToHash(config: InviteConfig): EncodeHashResult {
  let strippedInlinePhotos = false;
  const stripInline = (url: string): string => {
    if (url.startsWith("data:")) {
      strippedInlinePhotos = true;
      return "";
    }
    return url;
  };

  const invitePinHash =
    config.accessControl.invitePinEnabled && isValidPin(config.accessControl.invitePin)
      ? hashPinOffline(config.accessControl.invitePin)
      : config.accessControl.invitePinEnabled
      ? config.accessControl.invitePinHash
      : "";

  const compact: InviteConfig = {
    ...config,
    heroPhotoUrl: stripInline(config.heroPhotoUrl),
    highlightImageUrl: stripInline(config.highlightImageUrl),
    accessControl: {
      invitePinEnabled: config.accessControl.invitePinEnabled && Boolean(invitePinHash),
      invitePin: "",
      invitePinHash,
      invitePinHint: config.accessControl.invitePinHint,
      recoveryPassphrase: "",
      recoveryHint: "",
    },
    events: config.events.map((ev) => {
      const evHash =
        ev.pinEnabled && isValidPin(ev.pin)
          ? hashPinOffline(ev.pin)
          : ev.pinEnabled
          ? ev.pinHash
          : "";
      return {
        ...ev,
        imageUrl: stripInline(ev.imageUrl),
        pinEnabled: ev.pinEnabled && Boolean(evHash),
        pin: "",
        pinHash: evHash,
        isLocked: ev.pinEnabled && Boolean(evHash) ? true : undefined,
      };
    }),
    storyPhotos: config.storyPhotos.map((p) => ({
      ...p,
      imageUrl: stripInline(p.imageUrl),
    })),
  };

  const json = JSON.stringify(compact);
  const compressed = LZString.compressToEncodedURIComponent(json);
  const hash = `#d=${compressed}`;
  return {
    hash,
    strippedInlinePhotos,
    byteLength: hash.length,
  };
}

/**
 * Decodes and strictly validates an InviteConfig from a URL hash (#d=...).
 */
export function decodeConfigFromHash(hash: string): InviteConfig | null {
  const match = /(?:^|#|&)d=([A-Za-z0-9+$\-_.!*()]+)/.exec(hash);
  if (!match?.[1]) return null;
  try {
    const raw = LZString.decompressFromEncodedURIComponent(match[1]);
    if (!raw || raw.length > 100_000) return null;
    const parsed: unknown = JSON.parse(raw);
    const result = inviteConfigSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
