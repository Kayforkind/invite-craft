import LZString from "lz-string";
import { inviteConfigSchema, type InviteConfig } from "./schema";

export interface EncodeHashResult {
  hash: string;
  strippedInlinePhotos: boolean;
  byteLength: number;
}

/**
 * Encodes an InviteConfig into a compact URL hash (#d=...) for zero-backend sharing.
 * Strips oversized inline data-URI images automatically so URLs stay WhatsApp/SMS friendly.
 */
export function encodeConfigToHash(config: InviteConfig): EncodeHashResult {
  let strippedInlinePhotos = false;
  const compact: InviteConfig = {
    ...config,
    heroPhotoUrl:
      config.heroPhotoUrl.startsWith("data:") ? ((strippedInlinePhotos = true), "") : config.heroPhotoUrl,
    storyPhotos: config.storyPhotos.map((p) => {
      if (p.imageUrl.startsWith("data:")) {
        strippedInlinePhotos = true;
        return { ...p, imageUrl: "" };
      }
      return p;
    }),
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
