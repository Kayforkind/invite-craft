import LZString from "lz-string";
import { inviteConfigSchema, type InviteConfig } from "./schema";

export interface EncodeHashResult {
  hash: string;
  strippedInlinePhotos: boolean;
  byteLength: number;
}

/**
 * Encodes an InviteConfig into a compact URL hash (#d=...) for zero-backend sharing.
 * Strips inline base64 data-URI images automatically while preserving lightweight /showcase/*.webp paths.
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

  const compact: InviteConfig = {
    ...config,
    heroPhotoUrl: stripInline(config.heroPhotoUrl),
    highlightImageUrl: stripInline(config.highlightImageUrl),
    events: config.events.map((ev) => ({
      ...ev,
      imageUrl: stripInline(ev.imageUrl),
    })),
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
