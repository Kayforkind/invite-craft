import type { InviteConfig } from "../../shared/schema";
import { THEMES } from "../../shared/themes";
import { formatReadableDateParts } from "../../shared/calendar";
import { resolveShowcaseUrl } from "../../shared/assetUrls";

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

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 3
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
    ctx.fillText(l, centerX, y);
    y += lineHeight;
  }
  return y;
}

/**
 * Generates a print- and Story-ready 1080×1920 (9:16) vertical Save-the-Date card
 * directly in the browser for WhatsApp Status & Instagram Stories — zero server cost.
 * Automatically respects PIN privacy (never prints street address when PIN-locked).
 */
export async function generateStoryCardBlob(
  config: InviteConfig,
  shareUrl: string,
  personalizedTo?: string
): Promise<Blob> {
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context unavailable.");
  }

  const theme = THEMES[config.themeId];
  const bg1 = config.customPalette.primary ?? theme.palette.coverBg;
  const bg2 = theme.palette.coverBgAlt;
  const accent = config.customPalette.accent ?? theme.palette.accent;
  const ink = theme.palette.coverInk;
  const dateParts = formatReadableDateParts(config.eventDateIso);

  // 1. Luxury Vertical Background Gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, bg1);
  grad.addColorStop(1, bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // 2. Top Editorial Hero Artwork Inside Arched Frame
  const heroSrc = config.heroPhotoUrl ? resolveShowcaseUrl(config.heroPhotoUrl) : "";
  const heroImg = await loadImage(heroSrc);
  if (heroImg) {
    ctx.save();
    const archX = 96;
    const archY = 96;
    const archW = W - 192;
    const archH = 740;
    const radius = archW / 2;
    ctx.beginPath();
    ctx.moveTo(archX, archY + archH);
    ctx.lineTo(archX, archY + radius);
    ctx.arc(archX + radius, archY + radius, radius, Math.PI, 0, false);
    ctx.lineTo(archX + archW, archY + archH);
    ctx.closePath();
    ctx.clip();

    // Cover-crop editorial image into the arch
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

    // Subtle bottom vignette blending artwork into cover card
    const vig = ctx.createLinearGradient(0, archY + archH * 0.45, 0, archY + archH);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, bg2);
    ctx.fillStyle = vig;
    ctx.fillRect(archX, archY, archW, archH);
    ctx.restore();

    // Arch gilded rim stroke
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(archX, archY + archH);
    ctx.lineTo(archX, archY + radius);
    ctx.arc(archX + radius, archY + radius, radius, Math.PI, 0, false);
    ctx.lineTo(archX + archW, archY + archH);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  // 3. Outer & Inner Foil Filigree Frame
  ctx.save();
  ctx.strokeStyle = ink;
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 42, 42, W - 84, H - 84, 34);
  ctx.stroke();
  ctx.globalAlpha = 0.2;
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, 60, 60, W - 120, H - 120, 24);
  ctx.stroke();
  ctx.restore();

  // 4. Monogram Medallion overlapping Arch Base
  const crestY = heroImg ? 836 : 320;
  ctx.save();
  ctx.fillStyle = bg2;
  ctx.beginPath();
  ctx.arc(W / 2, crestY, 68, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.font = "600 40px 'Cormorant Garamond', Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(config.monogram || "✦", W / 2, crestY + 2);
  ctx.restore();

  // 5. Typography Block (Optional Bilingual Header, Personalization, Occasion, Headline, Date, Venue)
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  let cursorY = crestY + 126;

  if (personalizedTo?.trim()) {
    ctx.save();
    ctx.fillStyle = accent;
    ctx.font = "600 26px Inter, system-ui, sans-serif";
    ctx.fillText(`PREPARED FOR ${personalizedTo.trim().toUpperCase()}`, W / 2, cursorY);
    ctx.restore();
    cursorY += 54;
  }

  if (config.bilingual?.enabled && config.bilingual.secondaryHeader.trim()) {
    ctx.save();
    ctx.fillStyle = accent;
    ctx.font = "600 40px 'Amiri', 'Frank Ruhl Libre', 'Noto Serif Devanagari', Georgia, serif";
    cursorY = drawWrappedText(ctx, config.bilingual.secondaryHeader, W / 2, cursorY, W - 180, 52, 2);
    cursorY += 16;
    ctx.restore();
  }

  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.84;
  ctx.font = "600 24px Inter, system-ui, sans-serif";
  ctx.fillText(config.occasion.toUpperCase(), W / 2, cursorY);
  ctx.globalAlpha = 1;
  cursorY += 96;

  ctx.fillStyle = ink;
  ctx.font = "600 84px 'Cormorant Garamond', Georgia, serif";
  cursorY = drawWrappedText(ctx, config.headline, W / 2, cursorY, W - 160, 92, 2);
  cursorY += 24;

  // Date & Privacy-Aware Venue Line
  ctx.fillStyle = accent;
  ctx.font = "600 34px Inter, system-ui, sans-serif";
  ctx.fillText(`${dateParts.fullLine} · ${dateParts.time}`, W / 2, cursorY);
  cursorY += 52;

  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.88;
  ctx.font = "500 28px Inter, system-ui, sans-serif";
  const venueLine = config.accessControl.invitePinEnabled
    ? "Private Venue & Schedule · PIN Required"
    : config.venueName;
  cursorY = drawWrappedText(ctx, venueLine, W / 2, cursorY, W - 180, 38, 2);
  ctx.globalAlpha = 1;

  // 6. Scannable QR Code Card at Bottom
  const QRCode = (await import("qrcode")).default;
  const qrDataUrl = await QRCode.toDataURL(shareUrl, {
    width: 240,
    margin: 1,
    color: { dark: "#0f172a", light: "#ffffff" },
  });
  const qrImg = await loadImage(qrDataUrl);

  const boxW = 680;
  const boxH = 260;
  const boxX = (W - boxW) / 2;
  const boxY = H - 370;

  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.1)";
  drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 28);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  if (qrImg) {
    ctx.save();
    ctx.fillStyle = "#ffffff";
    drawRoundedRect(ctx, boxX + 26, boxY + 26, 208, 208, 18);
    ctx.fill();
    ctx.drawImage(qrImg, boxX + 34, boxY + 34, 192, 192);
    ctx.restore();
  }

  ctx.save();
  ctx.textAlign = "left";
  ctx.fillStyle = ink;
  ctx.font = "700 32px Inter, system-ui, sans-serif";
  ctx.fillText("Scan to Open Invite", boxX + 264, boxY + 92);

  ctx.globalAlpha = 0.86;
  ctx.font = "400 24px Inter, system-ui, sans-serif";
  ctx.fillText("Interactive Maps · Calendar · RSVP", boxX + 264, boxY + 136);
  ctx.fillText(
    config.accessControl.invitePinEnabled ? "Protected by Guest PIN" : "Google Lyria Soundtrack Inside",
    boxX + 264,
    boxY + 174
  );

  ctx.fillStyle = accent;
  ctx.font = "600 21px 'JetBrains Mono', monospace";
  const cleanUrl = shareUrl.replace(/^https?:\/\//, "").slice(0, 34);
  ctx.fillText(cleanUrl, boxX + 264, boxY + 218);
  ctx.restore();

  // Footer attribution
  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.58;
  ctx.textAlign = "center";
  ctx.font = "500 22px Inter, system-ui, sans-serif";
  ctx.fillText("Crafted with InviteCraft · navigatorslab.com/invite", W / 2, H - 72);
  ctx.globalAlpha = 1;

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not encode Save-the-Date story card."));
      },
      "image/png",
      0.95
    );
  });
}
