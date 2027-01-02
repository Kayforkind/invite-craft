import type { InviteConfig } from "../../shared/schema";
import { THEMES } from "../../shared/themes";
import { formatReadableDateParts } from "../../shared/calendar";
import { resolveShowcaseUrl } from "../../shared/assetUrls";

const OG_WIDTH = 1200;
const OG_HEIGHT = 630;
const TARGET_MAX_BYTES = 240_000;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawWrappedLeftText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 2
): number {
  const words = text.trim().split(/\s+/);
  if (!words.length || !text.trim()) return startY;
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
      if (lines.length >= maxLines - 1) break;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);

  let y = startY;
  for (const l of lines.slice(0, maxLines)) {
    ctx.fillText(l, x, y);
    y += lineHeight;
  }
  return y;
}

function canvasToWebpBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not encode WebP OG card."));
      },
      "image/webp",
      quality
    );
  });
}

/**
 * Renders a personalized 1200×630 WebP Open Graph / WhatsApp preview card directly
 * in the browser Canvas (zero server CPU/Wasm cost). Strictly honors PIN privacy:
 * when `invitePinEnabled` is true, private hero photos, venue names, and exact dates
 * are never drawn onto the public preview image.
 */
export async function generateOgCardWebpBlob(config: InviteConfig): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = OG_WIDTH;
  canvas.height = OG_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context unavailable.");
  }

  const theme = THEMES[config.themeId];
  const bg1 = config.customPalette.primary ?? theme.palette.coverBg;
  const bg2 = theme.palette.coverBgAlt;
  const accent = config.customPalette.accent ?? theme.palette.accent;
  const ink = theme.palette.coverInk;
  const isLocked = Boolean(config.accessControl.invitePinEnabled);
  const dateParts = formatReadableDateParts(config.eventDateIso);

  // 1. Rich diagonal background
  const grad = ctx.createLinearGradient(0, 0, OG_WIDTH, OG_HEIGHT);
  grad.addColorStop(0, bg1);
  grad.addColorStop(1, bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, OG_WIDTH, OG_HEIGHT);

  // Subtle radial glow
  const glow = ctx.createRadialGradient(260, 315, 20, 260, 315, 420);
  glow.addColorStop(0, "rgba(255,255,255,0.12)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, OG_WIDTH, OG_HEIGHT);

  // 2. Outer gilded double border
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 24, 24, OG_WIDTH - 48, OG_HEIGHT - 48, 26);
  ctx.stroke();
  ctx.strokeStyle = ink;
  ctx.globalAlpha = 0.2;
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, 38, 38, OG_WIDTH - 76, OG_HEIGHT - 76, 18);
  ctx.stroke();
  ctx.restore();

  // 3. Left Arch Panel (Hero Artwork if unlocked; Private Crest Medallion if PIN-locked)
  const archX = 72;
  const archY = 74;
  const archW = 360;
  const archH = 482;
  const archR = archW / 2;

  const heroSrc = !isLocked && config.heroPhotoUrl ? resolveShowcaseUrl(config.heroPhotoUrl) : "";
  const heroImg = heroSrc ? await loadImage(heroSrc) : null;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(archX, archY + archH);
  ctx.lineTo(archX, archY + archR);
  ctx.arc(archX + archR, archY + archR, archR, Math.PI, 0, false);
  ctx.lineTo(archX + archW, archY + archH);
  ctx.closePath();

  if (heroImg) {
    ctx.save();
    ctx.clip();
    const imgRatio = heroImg.width / heroImg.height;
    const boxRatio = archW / archH;
    let dw = archW;
    let dh = archH;
    let dx = archX;
    let dy = archY;
    if (imgRatio > boxRatio) {
      dw = archH * imgRatio;
      dx = archX - (dw - archW) / 2;
    } else {
      dh = archW / imgRatio;
      dy = archY - (dh - archH) / 2;
    }
    ctx.drawImage(heroImg, dx, dy, dw, dh);
    const vig = ctx.createLinearGradient(0, archY + archH * 0.55, 0, archY + archH);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(0,0,0,0.48)");
    ctx.fillStyle = vig;
    ctx.fillRect(archX, archY, archW, archH);
    ctx.restore();
  } else {
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fill();
    // Centered Monogram Seal inside arch
    const cx = archX + archW / 2;
    const cy = archY + archH / 2 - 12;
    ctx.beginPath();
    ctx.arc(cx, cy, 84, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = ink;
    ctx.font = "600 54px 'Cormorant Garamond', Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(config.monogram || "✦", cx, cy + 2);

    ctx.fillStyle = accent;
    ctx.font = "700 18px Inter, system-ui, sans-serif";
    ctx.fillText(isLocked ? "PIN-PROTECTED" : "INTERACTIVE CARD", cx, cy + 124);
  }

  // Arch golden rim
  ctx.beginPath();
  ctx.moveTo(archX, archY + archH);
  ctx.lineTo(archX, archY + archR);
  ctx.arc(archX + archR, archY + archR, archR, Math.PI, 0, false);
  ctx.lineTo(archX + archW, archY + archH);
  ctx.closePath();
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.72;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // 4. Right Editorial Typography Column
  const textX = 482;
  const maxTextW = OG_WIDTH - textX - 72;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  let cursorY = 128;

  // Occasion Badge Pill
  const badgeText = isLocked
    ? `${config.occasion.toUpperCase()} · PRIVATE PIN`
    : config.occasion.toUpperCase();
  ctx.font = "700 18px Inter, system-ui, sans-serif";
  const badgeW = Math.min(maxTextW, ctx.measureText(badgeText).width + 36);
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  drawRoundedRect(ctx, textX, cursorY - 28, badgeW, 40, 20);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = accent;
  ctx.fillText(badgeText.slice(0, 44), textX + 18, cursorY - 1);
  cursorY += 56;

  // Optional Bilingual Secondary Header (when unlocked)
  if (!isLocked && config.bilingual?.enabled && config.bilingual.secondaryHeader.trim()) {
    ctx.fillStyle = accent;
    ctx.font = "600 32px 'Amiri', 'Frank Ruhl Libre', 'Noto Serif Devanagari', Georgia, serif";
    cursorY = drawWrappedLeftText(ctx, config.bilingual.secondaryHeader, textX, cursorY, maxTextW, 40, 1);
    cursorY += 16;
  }

  // Headline
  ctx.fillStyle = ink;
  ctx.font = "600 68px 'Cormorant Garamond', Georgia, serif";
  cursorY = drawWrappedLeftText(ctx, config.headline, textX, cursorY, maxTextW, 74, 2);
  cursorY += 14;

  // Divider accent bar
  ctx.fillStyle = accent;
  ctx.globalAlpha = 0.75;
  ctx.fillRect(textX, cursorY - 22, 110, 3);
  ctx.globalAlpha = 1;
  cursorY += 20;

  if (isLocked) {
    ctx.fillStyle = ink;
    ctx.font = "600 28px Inter, system-ui, sans-serif";
    cursorY = drawWrappedLeftText(
      ctx,
      "Private Interactive Invitation",
      textX,
      cursorY,
      maxTextW,
      38,
      1
    );
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.82;
    ctx.font = "400 22px Inter, system-ui, sans-serif";
    drawWrappedLeftText(
      ctx,
      "Tap to open and enter your guest PIN to unveil venue details, maps, and RSVP.",
      textX,
      cursorY + 6,
      maxTextW,
      32,
      2
    );
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = accent;
    ctx.font = "600 28px Inter, system-ui, sans-serif";
    ctx.fillText(`${dateParts.fullLine} · ${dateParts.time}`, textX, cursorY);
    cursorY += 44;

    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.9;
    ctx.font = "500 25px Inter, system-ui, sans-serif";
    drawWrappedLeftText(ctx, config.venueName, textX, cursorY, maxTextW, 34, 2);
    ctx.globalAlpha = 1;
  }

  // Bottom Metadata Ribbon
  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.65;
  ctx.font = "600 18px Inter, system-ui, sans-serif";
  ctx.fillText(
    "Interactive Cultural Ritual · Maps · Calendar · RSVP   ·   InviteCraft by NavigatorsLab",
    textX,
    OG_HEIGHT - 68
  );
  ctx.globalAlpha = 1;

  let quality = 0.82;
  let blob = await canvasToWebpBlob(canvas, quality);
  while (blob.size > TARGET_MAX_BYTES && quality > 0.45) {
    quality = Math.max(0.42, quality - 0.1);
    blob = await canvasToWebpBlob(canvas, quality);
  }
  return blob;
}
