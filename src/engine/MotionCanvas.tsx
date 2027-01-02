import React, { useEffect, useRef } from "react";
import type { MotionStyleId } from "../../shared/schema";

interface MotionCanvasProps {
  styleId: MotionStyleId;
  accentColor: string;
  primaryColor: string;
  isDark: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  alpha: number;
  phase: number;
  color: string;
}

function paletteForMotion(
  styleId: MotionStyleId,
  accent: string,
  primary: string
): string[] {
  switch (styleId) {
    case "cathedral-sunbeams":
      return ["#FDE68A", "#F59E0B", accent, "#FFF7DC"];
    case "ramadan-lanterns":
      return ["#FCD34D", "#F59E0B", "#FEF08A", "#34D399"];
    case "menorah-sparks":
      return ["#DBEAFE", "#93C5FD", "#FDE68A", "#FFFFFF"];
    case "marigold-agni":
      return ["#F97316", "#F59E0B", "#FACC15", "#EF4444"];
    case "sakura-drift":
      return ["#FBCFE8", "#F9A8D4", "#FCE7F3", "#FDA4AF"];
    case "rose-petals":
      return ["#FDA4AF", "#FB7185", "#FECDD3", accent];
    case "eucalyptus-leaves":
      return ["#86EFAC", "#6EE7B7", "#A7F3D0", "#6B8E76"];
    case "snow-candlelight":
      return ["#FFFFFF", "#E0F2FE", "#FDE68A", "#F8FAFC"];
    case "fiesta-confetti":
      return ["#EC4899", "#F59E0B", "#10B981", "#F43F5E", "#38BDF8"];
    case "lotus-ripples":
      return ["#FDE68A", "#FBCFE8", "#E2E8F0", accent];
    case "holo-aurora":
      return ["#38BDF8", "#A78BFA", "#2DD4BF", "#F472B6", "#FDE68A"];
    case "anime-speed-sparkles":
      return ["#FF6B9D", "#38BDF8", "#FDE047", "#F472B6", "#FFFFFF"];
    case "keynote-grid-pulse":
      return [accent, "#6366F1", "#38BDF8", "#94A3B8"];
    case "gold-dust":
    default:
      return [accent, "#FDE68A", "#EAB308", primary];
  }
}

export const MotionCanvas: React.FC<MotionCanvasProps> = ({
  styleId,
  accentColor,
  primaryColor,
  isDark,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (styleId === "none" || typeof window === "undefined") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const colors = paletteForMotion(styleId, accentColor, primaryColor);

    let width = canvas.clientWidth || 400;
    let height = canvas.clientHeight || 700;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = canvas.clientWidth || 400;
      height = canvas.clientHeight || 700;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    const rising =
      styleId === "ramadan-lanterns" ||
      styleId === "menorah-sparks" ||
      styleId === "gold-dust" ||
      styleId === "holo-aurora" ||
      styleId === "keynote-grid-pulse";

    const count =
      styleId === "ramadan-lanterns" || styleId === "lotus-ripples"
        ? 14
        : styleId === "cathedral-sunbeams"
        ? 22
        : 28;

    const particles: Particle[] = Array.from({ length: count }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * (styleId === "sakura-drift" ? 0.85 : 0.45),
      vy: rising
        ? -(0.22 + Math.random() * 0.45)
        : 0.28 + Math.random() * (styleId === "fiesta-confetti" ? 0.9 : 0.55),
      size:
        styleId === "ramadan-lanterns"
          ? 9 + Math.random() * 7
          : styleId === "lotus-ripples"
          ? 16 + Math.random() * 28
          : 4 + Math.random() * 6.5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.025,
      alpha: 0.28 + Math.random() * 0.46,
      phase: idx * 0.63,
      color: colors[idx % colors.length] ?? accentColor,
    }));

    let rafId = 0;
    let tick = 0;

    const drawFrame = () => {
      tick += 0.016;
      ctx.clearRect(0, 0, width, height);

      // Ambient atmospheric backdrop shafts for Cathedral Sunbeams & Holo Aurora
      if (styleId === "cathedral-sunbeams") {
        ctx.save();
        for (let i = 0; i < 3; i += 1) {
          const beamX = width * (0.18 + i * 0.32) + Math.sin(tick * 0.35 + i) * 28;
          const grad = ctx.createLinearGradient(beamX, 0, beamX + 120, height * 0.72);
          grad.addColorStop(0, isDark ? "rgba(253,230,138,0.14)" : "rgba(217,176,97,0.16)");
          grad.addColorStop(1, "rgba(253,230,138,0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(beamX - 28, 0);
          ctx.lineTo(beamX + 46, 0);
          ctx.lineTo(beamX + 190, height * 0.75);
          ctx.lineTo(beamX + 40, height * 0.75);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      } else if (styleId === "holo-aurora") {
        ctx.save();
        const waveGrad = ctx.createLinearGradient(0, 0, width, height * 0.55);
        waveGrad.addColorStop(0, "rgba(56,189,248,0.09)");
        waveGrad.addColorStop(0.5, "rgba(167,139,250,0.09)");
        waveGrad.addColorStop(1, "rgba(45,212,191,0.07)");
        ctx.fillStyle = waveGrad;
        ctx.beginPath();
        ctx.moveTo(0, height * 0.12);
        for (let x = 0; x <= width; x += 36) {
          const y = height * 0.16 + Math.sin(x * 0.012 + tick * 0.9) * 26;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(width, 0);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      for (const p of particles) {
        if (!prefersReduced) {
          p.x += p.vx + Math.sin(tick * 1.1 + p.phase) * 0.25;
          p.y += p.vy;
          p.rot += p.vrot;

          if (rising && p.y < -30) {
            p.y = height + 24;
            p.x = Math.random() * width;
          } else if (!rising && p.y > height + 30) {
            p.y = -24;
            p.x = Math.random() * width;
          }
          if (p.x < -30) p.x = width + 20;
          if (p.x > width + 30) p.x = -20;
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = p.alpha * (0.72 + 0.28 * Math.sin(tick * 2 + p.phase));

        if (styleId === "ramadan-lanterns") {
          // Miniature glowing brass Fanous lantern
          const r = p.size;
          const halo = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 1.9);
          halo.addColorStop(0, "rgba(252,211,77,0.55)");
          halo.addColorStop(1, "rgba(252,211,77,0)");
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, -r);
          ctx.lineTo(r * 0.55, -r * 0.3);
          ctx.lineTo(r * 0.42, r * 0.72);
          ctx.lineTo(0, r);
          ctx.lineTo(-r * 0.42, r * 0.72);
          ctx.lineTo(-r * 0.55, -r * 0.3);
          ctx.closePath();
          ctx.fill();
        } else if (styleId === "menorah-sparks" || styleId === "gold-dust") {
          // 4-point diamond starlight spark
          const s = p.size;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, -s);
          ctx.quadraticCurveTo(s * 0.18, -s * 0.18, s, 0);
          ctx.quadraticCurveTo(s * 0.18, s * 0.18, 0, s);
          ctx.quadraticCurveTo(-s * 0.18, s * 0.18, -s, 0);
          ctx.quadraticCurveTo(-s * 0.18, -s * 0.18, 0, -s);
          ctx.closePath();
          ctx.fill();
        } else if (styleId === "sakura-drift" || styleId === "rose-petals") {
          // Organic notched cherry blossom / rose petal
          const s = p.size * 1.25;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, -s * 0.6);
          ctx.bezierCurveTo(s, -s * 1.1, s * 1.1, s * 0.6, 0, s);
          ctx.bezierCurveTo(-s * 1.1, s * 0.6, -s, -s * 1.1, 0, -s * 0.6);
          ctx.fill();
        } else if (styleId === "marigold-agni") {
          // Scalloped marigold bloom or glowing Agni ember
          const s = p.size;
          ctx.fillStyle = p.color;
          for (let k = 0; k < 6; k += 1) {
            const ang = (k / 6) * Math.PI * 2;
            ctx.beginPath();
            ctx.arc(Math.cos(ang) * s * 0.48, Math.sin(ang) * s * 0.48, s * 0.42, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (styleId === "eucalyptus-leaves") {
          const s = p.size * 1.3;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, s * 0.52, s, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (styleId === "lotus-ripples") {
          const pulse = ((tick * 12 + p.phase * 14) % p.size) + 6;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.2;
          ctx.globalAlpha = Math.max(0.05, 0.35 * (1 - pulse / (p.size + 8)));
          ctx.beginPath();
          ctx.arc(0, 0, pulse, 0, Math.PI * 2);
          ctx.stroke();
        } else if (styleId === "fiesta-confetti") {
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size * 0.8, -p.size * 0.36, p.size * 1.6, p.size * 0.72);
        } else if (styleId === "snow-candlelight") {
          const halo = ctx.createRadialGradient(0, 0, 0.5, 0, 0, p.size * 1.5);
          halo.addColorStop(0, p.color);
          halo.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 1.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (styleId === "anime-speed-sparkles") {
          // Bold cel-shaded 4-point anime star sparkle paired with pink petal glints
          const s = p.size * 1.35;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, -s);
          ctx.quadraticCurveTo(s * 0.22, -s * 0.22, s, 0);
          ctx.quadraticCurveTo(s * 0.22, s * 0.22, 0, s);
          ctx.quadraticCurveTo(-s * 0.22, s * 0.22, -s, 0);
          ctx.quadraticCurveTo(-s * 0.22, -s * 0.22, 0, -s);
          ctx.closePath();
          ctx.fill();
        } else if (styleId === "keynote-grid-pulse") {
          // Crisp minimalist studio light-grid node + faint crosshair
          const s = p.size * 0.85;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(-s, 0);
          ctx.lineTo(s, 0);
          ctx.moveTo(0, -s);
          ctx.lineTo(0, s);
          ctx.stroke();
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, s * 0.36, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // holo-aurora / cathedral-sunbeams motes
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [styleId, accentColor, primaryColor, isDark]);

  if (styleId === "none") return null;

  return (
    <canvas
      ref={canvasRef}
      className="ic-motion-canvas"
      aria-hidden="true"
    />
  );
};
