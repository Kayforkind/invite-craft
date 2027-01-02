import React, { useRef, useState } from "react";
import type { InviteConfig } from "../../shared/schema";
import { resolveShowcaseUrl } from "../../shared/assetUrls";
import {
  ArtDecoFrameSvg,
  BotanicalCornerSvg,
  FiligreeCorner,
  IslamicArchSvg,
  LaurelCrest,
} from "./InviteArt";

export interface CoverTransitionsProps {
  config: InviteConfig;
  coverState: "closed" | "opening" | "open";
  embedded: boolean;
  guestLabel: string;
  bilingualFont: string;
  ctaLabel?: string;
  onOpen: () => void;
}

export const CoverTransitions: React.FC<CoverTransitionsProps> = ({
  config,
  coverState,
  embedded,
  guestLabel,
  bilingualFont,
  ctaLabel,
  onOpen,
}) => {
  const [slidePct, setSlidePct] = useState(0);
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const slideTrackRef = useRef<HTMLDivElement | null>(null);
  const isSlidingRef = useRef(false);

  if (!config.features.coverReveal || coverState === "open") return null;

  const heroArt = resolveShowcaseUrl(config.heroPhotoUrl);
  const greetingLine = config.greetingBadge?.trim() || "";
  const resolveCta = (fallback: string): string => {
    if (ctaLabel) return ctaLabel;
    return config.coverCta || fallback;
  };

  const handleTiltMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: Math.round(-ny * 10), ry: Math.round(nx * 10) });
  };
  const resetTilt = () => setTilt({ rx: 0, ry: 0 });

  const updateSlideFromClientX = (clientX: number) => {
    const track = slideTrackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left - 22) / (rect.width - 46)));
    setSlidePct(ratio);
    if (ratio >= 0.85) {
      isSlidingRef.current = false;
      onOpen();
    }
  };

  const handleSlidePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    isSlidingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateSlideFromClientX(e.clientX);
  };
  const handleSlidePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isSlidingRef.current) return;
    updateSlideFromClientX(e.clientX);
  };
  const handleSlidePointerUp = () => {
    isSlidingRef.current = false;
    if (slidePct >= 0.65) {
      setSlidePct(1);
      onOpen();
    } else {
      setSlidePct(0);
    }
  };

  const renderSharedHeader = (lightMode = false) => (
    <>
      {guestLabel && (
        <div className={`ic-guest-banner ${lightMode ? "is-light" : ""}`}>
          Prepared for {guestLabel}
        </div>
      )}
      {greetingLine && (
        <div className={`ic-greeting-pill ${lightMode ? "is-light" : ""}`}>{greetingLine}</div>
      )}
      {config.bilingual?.enabled && config.bilingual.secondaryHeader && (
        <div
          className="ic-bilingual-cover"
          dir={config.bilingual.dir}
          style={{ fontFamily: bilingualFont }}
        >
          {config.bilingual.secondaryHeader}
        </div>
      )}
    </>
  );

  const keyActivate = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onOpen();
    }
  };

  const cover = config.coverStyle;

  return (
    <div
      className={`ic-cover-gate is-style-${cover} ${coverState === "opening" ? "is-opening" : ""}`}
      role="dialog"
      aria-modal={!embedded}
      aria-label={`${config.headline} invitation cover`}
    >
      {/* Subtle consistent WebP editorial backdrop vignette behind every cover style */}
      {heroArt && (
        <div
          className="ic-cover-art-backdrop"
          style={{ backgroundImage: `url("${heroArt}")` }}
          aria-hidden="true"
        />
      )}

      {/* 1. Twin Gothic Cathedral Stained-Glass Doors */}
      {cover === "cathedral-doors" && (
        <div
          className="ic-cover-card-frame ic-doors-wrap"
          role="button"
          tabIndex={0}
          onClick={onOpen}
          onKeyDown={keyActivate}
        >
          <div className="ic-door-panel is-left" aria-hidden="true">
            <svg viewBox="0 0 120 340" className="ic-door-tracery">
              <path d="M10 330 V80 Q60 12 118 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.45" />
              <circle cx="118" cy="95" r="32" fill="none" stroke="currentColor" strokeWidth="1.3" strokeOpacity="0.35" />
              <path d="M22 315 V140 H108 V315 Z" fill="none" stroke="currentColor" strokeWidth="1" strokeOpacity="0.28" />
            </svg>
          </div>
          <div className="ic-door-panel is-right" aria-hidden="true">
            <svg viewBox="0 0 120 340" className="ic-door-tracery">
              <path d="M110 330 V80 Q60 12 2 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.45" />
              <circle cx="2" cy="95" r="32" fill="none" stroke="currentColor" strokeWidth="1.3" strokeOpacity="0.35" />
              <path d="M12 315 V140 H98 V315 Z" fill="none" stroke="currentColor" strokeWidth="1" strokeOpacity="0.28" />
            </svg>
          </div>
          <div className="ic-cover-center-overlay">
            <LaurelCrest monogram={config.monogram || "✦"} />
            <div>
              {renderSharedHeader()}
              <h1 className="ic-cover-title">{config.headline}</h1>
              <div className="ic-cover-sub">{config.coverSubtitle}</div>
            </div>
            <span className="ic-tap-cta">{resolveCta("OPEN CATHEDRAL DOORS")}</span>
          </div>
        </div>
      )}

      {/* 2. Royal Velvet Parochet / Torah & Chuppah Curtain */}
      {cover === "torah-curtain" && (
        <div
          className="ic-cover-card-frame ic-curtain-wrap is-sapphire"
          role="button"
          tabIndex={0}
          onClick={onOpen}
          onKeyDown={keyActivate}
        >
          <div className="ic-curtain-valance" aria-hidden="true">
            <span>✦ ✦ ✦</span>
          </div>
          <div className="ic-curtain-drape is-left" aria-hidden="true" />
          <div className="ic-curtain-drape is-right" aria-hidden="true" />
          <div className="ic-cover-center-overlay">
            <div className="ic-silver-crown" aria-hidden="true">♛</div>
            <div>
              {renderSharedHeader()}
              <div className="ic-cover-sub" style={{ marginBottom: "6px" }}>{config.occasion}</div>
              <h1 className="ic-cover-title">{config.headline}</h1>
              <div className="ic-cover-sub">{config.coverSubtitle}</div>
            </div>
            <span className="ic-tap-cta">{resolveCta("PART THE VELVET CURTAIN")}</span>
          </div>
        </div>
      )}

      {/* 3. Ramadan Crescent & Fanous Dusk Gate */}
      {cover === "crescent-lantern" && (
        <div
          className="ic-cover-card-frame ic-crescent-wrap"
          role="button"
          tabIndex={0}
          onClick={onOpen}
          onKeyDown={keyActivate}
        >
          <svg className="ic-crescent-svg" viewBox="0 0 320 150" aria-hidden="true">
            <line x1="64" y1="0" x2="64" y2="54" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.6" />
            <polygon points="64,54 74,66 71,86 64,94 57,86 54,66" fill="#FCD34D" fillOpacity="0.88" />
            <line x1="256" y1="0" x2="256" y2="54" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.6" />
            <polygon points="256,54 266,66 263,86 256,94 249,86 246,66" fill="#FCD34D" fillOpacity="0.88" />
            <path d="M174 28 A34 34 0 1 0 174 96 A26 26 0 1 1 174 28 Z" fill="#FDE68A" />
            <circle cx="192" cy="52" r="3" fill="#FEF08A" />
          </svg>
          <div className="ic-cover-center-overlay" style={{ paddingTop: "86px" }}>
            <div>
              {renderSharedHeader()}
              <div className="ic-cover-sub" style={{ marginBottom: "6px" }}>{config.occasion}</div>
              <h1 className="ic-cover-title">{config.headline}</h1>
              <div className="ic-cover-sub">{config.coverSubtitle}</div>
            </div>
            <div
              ref={slideTrackRef}
              className="ic-slide-track"
              onClick={(e) => {
                e.stopPropagation();
                onOpen();
              }}
              onPointerDown={handleSlidePointerDown}
              onPointerMove={handleSlidePointerMove}
              onPointerUp={handleSlidePointerUp}
            >
              <div
                className="ic-slide-thumb"
                style={{ transform: `translateX(${Math.round(slidePct * 182)}px)` }}
              >
                ☾
              </div>
              <span className="ic-slide-label">{resolveCta("SLIDE TO LIGHT LANTERNS")}</span>
            </div>
          </div>
        </div>
      )}

      {/* 4. Royal Marigold Toran & Palace Jharokha Shutters */}
      {cover === "mandap-toran" && (
        <div
          className="ic-cover-card-frame ic-mandap-wrap"
          role="button"
          tabIndex={0}
          onClick={onOpen}
          onKeyDown={keyActivate}
        >
          <svg className="ic-toran-garland" viewBox="0 0 360 72" aria-hidden="true">
            <path d="M0 10 Q45 58 90 14 Q135 60 180 14 Q225 60 270 14 Q315 58 360 10" fill="none" stroke="#F59E0B" strokeWidth="7" strokeLinecap="round" strokeDasharray="3 11" />
            <path d="M0 12 Q45 56 90 16 Q135 58 180 16 Q225 58 270 16 Q315 56 360 12" fill="none" stroke="#EF4444" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="2 16" />
          </svg>
          <div className="ic-shutter-panel is-left" aria-hidden="true" />
          <div className="ic-shutter-panel is-right" aria-hidden="true" />
          <div className="ic-cover-center-overlay" style={{ paddingTop: "52px" }}>
            <LaurelCrest monogram={config.monogram || "ॐ"} />
            <div>
              {renderSharedHeader()}
              <h1 className="ic-cover-title">{config.headline}</h1>
              <div className="ic-cover-sub">{config.coverSubtitle}</div>
            </div>
            <span className="ic-tap-cta">{resolveCta("OPEN PALACE JHAROKHA")}</span>
          </div>
        </div>
      )}

      {/* 5. Kyoto Cedar Shoji Sliding Doors */}
      {cover === "shoji-screen" && (
        <div
          className="ic-cover-card-frame ic-shoji-wrap"
          role="button"
          tabIndex={0}
          onClick={onOpen}
          onKeyDown={keyActivate}
        >
          <div className="ic-shoji-panel is-left" aria-hidden="true" />
          <div className="ic-shoji-panel is-right" aria-hidden="true" />
          <div className="ic-cover-center-overlay is-shoji-ink">
            <div className="ic-hanko-stamp">{config.monogram || "花"}</div>
            <div>
              {renderSharedHeader(true)}
              <div className="ic-cover-sub" style={{ color: "#7C2D12", marginBottom: "6px" }}>
                {config.occasion}
              </div>
              <h1 className="ic-cover-title" style={{ color: "#2D221C" }}>{config.headline}</h1>
              <div className="ic-cover-sub" style={{ color: "#6E5A4F" }}>{config.coverSubtitle}</div>
            </div>
            <span
              className="ic-tap-cta"
              style={{ color: "#7C2D12", borderColor: "rgba(124,45,18,0.45)" }}
            >
              {resolveCta("SLIDE SHOJI DOORS")}
            </span>
          </div>
        </div>
      )}

      {/* 6. Grand Velvet Ballroom Curtain */}
      {cover === "curtain-stage" && (
        <div
          className="ic-cover-card-frame ic-curtain-wrap is-crimson"
          role="button"
          tabIndex={0}
          onClick={onOpen}
          onKeyDown={keyActivate}
        >
          <div className="ic-curtain-drape is-left" aria-hidden="true" />
          <div className="ic-curtain-drape is-right" aria-hidden="true" />
          <div className="ic-cover-center-overlay">
            <LaurelCrest monogram={config.monogram || "XV"} />
            <div>
              {renderSharedHeader()}
              <div className="ic-cover-sub" style={{ marginBottom: "6px" }}>{config.occasion}</div>
              <h1 className="ic-cover-title">{config.headline}</h1>
              <div className="ic-cover-sub">{config.coverSubtitle}</div>
            </div>
            <span className="ic-tap-cta">{resolveCta("RAISE THE CURTAIN")}</span>
          </div>
        </div>
      )}

      {/* 7. Futuristic 2030 Spatial Holographic Glass Prism */}
      {cover === "holo-prism" && (
        <div
          className="ic-cover-card-frame ic-holo-wrap"
          role="button"
          tabIndex={0}
          onClick={onOpen}
          onKeyDown={keyActivate}
          onPointerMove={handleTiltMove}
          onPointerLeave={resetTilt}
          style={{
            transform: `perspective(1000px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          }}
        >
          <div className="ic-holo-ring" aria-hidden="true" />
          <div className="ic-holo-sheen" aria-hidden="true" />
          <div className="ic-cover-center-overlay">
            <div className="ic-holo-badge">{config.monogram || "◈"}</div>
            <div>
              {renderSharedHeader()}
              <div className="ic-cover-sub" style={{ marginBottom: "6px" }}>{config.occasion}</div>
              <h1 className="ic-cover-title">{config.headline}</h1>
              <div className="ic-cover-sub">{config.coverSubtitle}</div>
            </div>
            <span className="ic-deco-pass-btn">{resolveCta("ACTIVATE INVITE PASS")}</span>
          </div>
        </div>
      )}

      {/* 8. Hardbound Book (3D Swing) */}
      {cover === "book" && (
        <div
          className="ic-cover-book"
          role="button"
          tabIndex={0}
          onClick={onOpen}
          onKeyDown={keyActivate}
          onPointerMove={handleTiltMove}
          onPointerLeave={resetTilt}
          style={{
            transform:
              coverState === "opening"
                ? undefined
                : `rotateX(${tilt.rx * 0.5}deg) rotateY(${tilt.ry * 0.5}deg)`,
          }}
        >
          <div className="ic-cover-spine" aria-hidden="true" />
          <FiligreeCorner className="ic-corner tl" />
          <FiligreeCorner className="ic-corner tr" />
          <FiligreeCorner className="ic-corner bl" />
          <FiligreeCorner className="ic-corner br" />
          <LaurelCrest monogram={config.monogram || "A & A"} />
          <div>
            {renderSharedHeader()}
            <h1 className="ic-cover-title">{config.headline}</h1>
            <div className="ic-cover-sub">{config.coverSubtitle}</div>
          </div>
          <span className="ic-tap-cta">{resolveCta("TAP TO OPEN")}</span>
        </div>
      )}

      {/* 9. Heirloom Wax-Seal Envelope */}
      {cover === "wax-seal" && (
        <div
          className="ic-cover-envelope"
          role="button"
          tabIndex={0}
          onClick={onOpen}
          onKeyDown={keyActivate}
        >
          <div className="ic-envelope-pocket">
            <div className="ic-envelope-flap" />
            <div className="ic-satin-ribbon" />
            <div style={{ position: "relative", zIndex: 4, marginTop: "6px" }}>
              {renderSharedHeader(true)}
              <h1 className="ic-cover-title" style={{ color: "#3C342D" }}>
                {config.headline}
              </h1>
              <div className="ic-cover-sub" style={{ color: "#766A60" }}>
                {config.occasion}
              </div>
            </div>
            <div className="ic-wax-seal" aria-hidden="true">
              {config.monogram || "C & J"}
            </div>
            <span
              className="ic-tap-cta"
              style={{ color: "#4A4038", borderColor: "rgba(90,77,67,0.45)", zIndex: 4 }}
            >
              {resolveCta("TAP SEAL TO OPEN")}
            </span>
          </div>
        </div>
      )}

      {/* 10. Andalusian Arch (Slide to Unseal) */}
      {cover === "arch-slide" && (
        <div className="ic-cover-arch">
          <IslamicArchSvg />
          <div style={{ position: "relative", zIndex: 3, marginTop: "42px" }}>
            {renderSharedHeader()}
            <div className="ic-cover-sub" style={{ marginBottom: "10px" }}>
              {config.occasion}
            </div>
            <h1 className="ic-cover-title">{config.headline}</h1>
            <div className="ic-cover-sub" style={{ marginTop: "10px" }}>
              {config.coverSubtitle}
            </div>
          </div>
          <div
            ref={slideTrackRef}
            className="ic-slide-track"
            role="button"
            tabIndex={0}
            aria-label={config.coverCta || "Slide to unseal"}
            onClick={onOpen}
            onPointerDown={handleSlidePointerDown}
            onPointerMove={handleSlidePointerMove}
            onPointerUp={handleSlidePointerUp}
            onKeyDown={keyActivate}
          >
            <div
              className="ic-slide-thumb"
              style={{ transform: `translateX(${Math.round(slidePct * 182)}px)` }}
            >
              →
            </div>
            <span className="ic-slide-label">{resolveCta("SLIDE TO UNSEAL")}</span>
          </div>
        </div>
      )}

      {/* 11. Conservatory Botanical Gatefold */}
      {cover === "botanical-fold" && (
        <div
          className="ic-cover-botanical"
          role="button"
          tabIndex={0}
          onClick={onOpen}
          onKeyDown={keyActivate}
        >
          <BotanicalCornerSvg />
          <BotanicalCornerSvg flip />
          <div style={{ zIndex: 2 }}>{renderSharedHeader(true)}</div>
          <div className="ic-cover-sub" style={{ color: "#6B8E76", zIndex: 2 }}>
            {config.monogram || config.occasion}
          </div>
          <h1 className="ic-cover-title" style={{ color: "#9E5840", zIndex: 2 }}>
            {config.headline}
          </h1>
          <div className="ic-cover-sub" style={{ color: "#6F6861", zIndex: 2 }}>
            {config.coverSubtitle}
          </div>
          <span
            className="ic-tap-cta"
            style={{ color: "#9E5840", borderColor: "rgba(158,88,64,0.45)", zIndex: 2, marginTop: "14px" }}
          >
            {resolveCta("OPEN BOTANICAL GATE")}
          </span>
        </div>
      )}

      {/* 12. Art Deco Gold VIP Pass */}
      {cover === "deco-pass" && (
        <div
          className="ic-cover-deco"
          role="button"
          tabIndex={0}
          onClick={onOpen}
          onKeyDown={keyActivate}
          onPointerMove={handleTiltMove}
          onPointerLeave={resetTilt}
          style={{
            transform: `perspective(900px) rotateX(${tilt.rx * 0.6}deg) rotateY(${tilt.ry * 0.6}deg)`,
          }}
        >
          <ArtDecoFrameSvg />
          <div style={{ zIndex: 2 }}>{renderSharedHeader()}</div>
          <div className="ic-cover-sub" style={{ zIndex: 2 }}>
            {config.eyebrow}
          </div>
          <h1 className="ic-cover-title" style={{ zIndex: 2 }}>
            {config.headline}
          </h1>
          <div className="ic-cover-sub" style={{ zIndex: 2 }}>
            {config.coverSubtitle}
          </div>
          <button type="button" className="ic-deco-pass-btn" onClick={onOpen}>
            {resolveCta("REVEAL PASS")}
          </button>
        </div>
      )}
    </div>
  );
};
