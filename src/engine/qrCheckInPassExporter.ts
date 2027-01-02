import type { InviteConfig } from "../../shared/schema";
import { THEMES } from "../../shared/themes";
import { formatReadableDateParts } from "../../shared/calendar";

export interface GuestCheckInPassDetails {
  guestName: string;
  guestCount: number;
  dietary?: string;
  tableLabel?: string;
  checkInUrl: string;
  checkInCode: string;
}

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

function drawWrappedCenter(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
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
    ctx.fillText(l, cx, y);
    y += lineHeight;
  }
  return y;
}

/**
 * Generates a high-resolution 1080×1920 themed Guest QR Check-In Pass PNG
 * directly in the guest's browser after RSVP acceptance — ready to save to
 * Apple Photos / Android Gallery and show at the celebration entrance.
 */
export async function generateGuestCheckInPassBlob(
  config: InviteConfig,
  details: GuestCheckInPassDetails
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

  // 1. Luxury vertical gradient background
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, bg1);
  grad.addColorStop(1, bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // 2. Boarding Pass Card Shell with subtle side notches
  const cardX = 68;
  const cardY = 82;
  const cardW = W - 136;
  const cardH = H - 164;
  const perfY = 1160;

  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 44);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // Ticket perforation divider + side semi-circle cutouts
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([14, 14]);
  ctx.beginPath();
  ctx.moveTo(cardX + 36, perfY);
  ctx.lineTo(cardX + cardW - 36, perfY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = bg2;
  ctx.beginPath();
  ctx.arc(cardX, perfY, 32, 0, Math.PI * 2);
  ctx.arc(cardX + cardW, perfY, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 3. Top Header & Monogram Medallion
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = accent;
  ctx.font = "700 24px Inter, system-ui, sans-serif";
  ctx.fillText("CONFIRMED GUEST ENTRY PASS", W / 2, 168);

  const crestY = 278;
  ctx.save();
  ctx.beginPath();
  ctx.arc(W / 2, crestY, 68, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.font = "600 42px 'Cormorant Garamond', Georgia, serif";
  ctx.textBaseline = "middle";
  ctx.fillText(config.monogram || "✦", W / 2, crestY + 2);
  ctx.restore();

  let y = 412;
  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.8;
  ctx.font = "600 24px Inter, system-ui, sans-serif";
  ctx.fillText(config.occasion.toUpperCase(), W / 2, y);
  ctx.globalAlpha = 1;
  y += 84;

  ctx.fillStyle = ink;
  ctx.font = "600 76px 'Cormorant Garamond', Georgia, serif";
  y = drawWrappedCenter(ctx, config.headline, W / 2, y, cardW - 110, 84, 2);
  y += 18;

  ctx.fillStyle = accent;
  ctx.font = "600 30px Inter, system-ui, sans-serif";
  ctx.fillText(`${dateParts.fullLine} · ${dateParts.time}`, W / 2, y);
  y += 44;

  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.86;
  ctx.font = "500 26px Inter, system-ui, sans-serif";
  y = drawWrappedCenter(ctx, config.venueName, W / 2, y, cardW - 120, 34, 2);
  ctx.globalAlpha = 1;

  // 4. Guest Details Panel (Name, Party Size, Table, Meal)
  const boxX = cardX + 54;
  const boxW = cardW - 108;
  const boxY = 740;
  const boxH = 350;

  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.09)";
  drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 28);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = accent;
  ctx.font = "700 22px Inter, system-ui, sans-serif";
  ctx.fillText("ADMITTING GUEST / PARTY", W / 2, boxY + 56);

  ctx.fillStyle = ink;
  ctx.font = "600 56px 'Cormorant Garamond', Georgia, serif";
  drawWrappedCenter(ctx, details.guestName, W / 2, boxY + 132, boxW - 60, 62, 2);

  // Pills row inside Guest Details Panel
  const badges: string[] = [
    `ADMIT ${details.guestCount} ${details.guestCount === 1 ? "GUEST" : "GUESTS"}`,
  ];
  if (details.tableLabel?.trim()) {
    badges.push(`TABLE ${details.tableLabel.trim().toUpperCase()}`);
  }
  if (details.dietary?.trim()) {
    badges.push(`MEAL: ${details.dietary.trim().toUpperCase()}`);
  }

  ctx.font = "700 23px Inter, system-ui, sans-serif";
  const pillGap = 16;
  const pillWidths = badges.map((b) => ctx.measureText(b).width + 40);
  const totalPillsW = pillWidths.reduce((a, b) => a + b, 0) + pillGap * Math.max(0, badges.length - 1);
  let pillCursorX = (W - Math.min(boxW - 40, totalPillsW)) / 2;
  const pillY = boxY + 258;

  badges.forEach((label, idx) => {
    const pw = pillWidths[idx] ?? 180;
    ctx.save();
    ctx.fillStyle = idx === 0 ? accent : "rgba(255,255,255,0.16)";
    drawRoundedRect(ctx, pillCursorX, pillY, pw, 52, 26);
    ctx.fill();
    ctx.fillStyle = idx === 0 ? "#0f172a" : ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, pillCursorX + pw / 2, pillY + 27);
    ctx.restore();
    pillCursorX += pw + pillGap;
  });

  // 5. Lower Ticket Half — Scannable Door Check-In QR Code
  const QRCode = (await import("qrcode")).default;
  const qrDataUrl = await QRCode.toDataURL(details.checkInUrl || details.checkInCode, {
    width: 420,
    margin: 2,
    color: { dark: "#0f172a", light: "#ffffff" },
  });
  const qrImg = await loadImage(qrDataUrl);

  const qrBoxSize = 400;
  const qrBoxX = (W - qrBoxSize) / 2;
  const qrBoxY = perfY + 62;

  ctx.save();
  ctx.fillStyle = "#ffffff";
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 28);
  ctx.fill();
  if (qrImg) {
    ctx.drawImage(qrImg, qrBoxX + 18, qrBoxY + 18, qrBoxSize - 36, qrBoxSize - 36);
  }
  ctx.restore();

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = ink;
  ctx.font = "700 28px Inter, system-ui, sans-serif";
  ctx.fillText("Show at Celebration Entrance for 1-Tap Check-In", W / 2, qrBoxY + qrBoxSize + 64);

  ctx.fillStyle = accent;
  ctx.font = "600 22px 'JetBrains Mono', ui-monospace, monospace";
  const shortCode = details.checkInCode.slice(0, 44);
  ctx.fillText(shortCode, W / 2, qrBoxY + qrBoxSize + 108);

  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.6;
  ctx.font = "500 21px Inter, system-ui, sans-serif";
  ctx.fillText("Verified HMAC Entry Pass · InviteCraft by NavigatorsLab", W / 2, H - 118);
  ctx.globalAlpha = 1;

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not encode Guest Entry Pass PNG."));
      },
      "image/png",
      0.95
    );
  });
}
