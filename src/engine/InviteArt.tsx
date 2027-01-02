import React from "react";
import type { EventIcon, ThemeId } from "../../shared/schema";

export const FiligreeCorner: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    className={className}
    viewBox="0 0 64 64"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M4 4H58M4 4V58M10 10H44M10 10V44"
      stroke="currentColor"
      strokeWidth="1.2"
      opacity="0.85"
    />
    <path
      d="M14 14C22 14 28 20 28 28C20 28 14 22 14 14Z"
      stroke="currentColor"
      strokeWidth="1.1"
      fill="none"
    />
    <path
      d="M10 26C18 26 24 20 26 10M26 10C28 16 34 18 40 16M10 26C16 28 18 34 16 40"
      stroke="currentColor"
      strokeWidth="1"
      strokeLinecap="round"
    />
    <circle cx="18" cy="18" r="1.8" fill="currentColor" />
  </svg>
);

export const LaurelCrest: React.FC<{ monogram: string; className?: string }> = ({
  monogram,
  className,
}) => (
  <div className={`ic-laurel-crest ${className ?? ""}`}>
    <svg viewBox="0 0 140 140" fill="none" aria-hidden="true" className="ic-laurel-svg">
      <circle cx="70" cy="70" r="52" stroke="currentColor" strokeWidth="1" strokeDasharray="2 3" opacity="0.55" />
      <circle cx="70" cy="70" r="44" stroke="currentColor" strokeWidth="1.3" opacity="0.9" />
      {/* Left laurel branch */}
      <path
        d="M54 114C28 102 18 76 26 48C32 30 46 20 62 17"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path
        d="M28 74C21 70 18 62 21 56C27 60 30 66 28 74ZM32 90C24 88 20 82 22 75C29 78 33 83 32 90ZM34 54C28 48 28 40 33 35C38 40 39 47 34 54ZM46 36C42 29 44 22 50 19C53 25 52 32 46 36Z"
        fill="currentColor"
        opacity="0.72"
      />
      {/* Right laurel branch */}
      <path
        d="M86 114C112 102 122 76 114 48C108 30 94 20 78 17"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path
        d="M112 74C119 70 122 62 119 56C113 60 110 66 112 74ZM108 90C116 88 120 82 118 75C111 78 107 83 108 90ZM106 54C112 48 112 40 107 35C102 40 101 47 106 54ZM94 36C98 29 96 22 90 19C87 25 88 32 94 36Z"
        fill="currentColor"
        opacity="0.72"
      />
      <path d="M70 12L73 18L70 22L67 18L70 12Z" fill="currentColor" />
    </svg>
    <span className="ic-laurel-monogram">{monogram}</span>
  </div>
);

export const IslamicArchSvg: React.FC = () => (
  <svg viewBox="0 0 360 620" preserveAspectRatio="none" className="ic-arch-overlay-svg" aria-hidden="true">
    <defs>
      <pattern id="ic-lattice" width="24" height="24" patternUnits="userSpaceOnUse">
        <path
          d="M12 0L24 12L12 24L0 12Z M12 4L20 12L12 20L4 12Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="0.7"
          opacity="0.34"
        />
      </pattern>
    </defs>
    <rect x="0" y="0" width="360" height="118" fill="url(#ic-lattice)" />
    <path
      d="M22 600V220C22 145 78 126 122 96C150 76 168 58 180 42C192 58 210 76 238 96C282 126 338 145 338 220V600"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
    />
    <path
      d="M32 590V224C32 154 84 136 126 107C152 89 169 72 180 57C191 72 208 89 234 107C276 136 328 154 328 224V590"
      fill="none"
      stroke="currentColor"
      strokeWidth="0.9"
      opacity="0.7"
    />
    {/* Hanging lanterns */}
    <g className="ic-lantern-left">
      <line x1="48" y1="158" x2="48" y2="230" stroke="currentColor" strokeWidth="1" />
      <path d="M40 236L48 226L56 236L54 256L48 264L42 256Z" fill="rgba(255,214,120,0.32)" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="48" cy="246" r="5" fill="#FFE6A3" opacity="0.85" />
    </g>
    <g className="ic-lantern-right">
      <line x1="312" y1="158" x2="312" y2="230" stroke="currentColor" strokeWidth="1" />
      <path d="M304 236L312 226L320 236L318 256L312 264L306 256Z" fill="rgba(255,214,120,0.32)" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="312" cy="246" r="5" fill="#FFE6A3" opacity="0.85" />
    </g>
  </svg>
);

export const ArtDecoFrameSvg: React.FC = () => (
  <svg viewBox="0 0 360 620" preserveAspectRatio="none" className="ic-deco-svg" aria-hidden="true">
    <rect x="18" y="18" width="324" height="584" fill="none" stroke="currentColor" strokeWidth="1.6" />
    <rect x="26" y="26" width="308" height="568" fill="none" stroke="currentColor" strokeWidth="0.9" opacity="0.7" />
    {/* Top sunburst */}
    <path
      d="M180 26L146 72M180 26L164 76M180 26L180 80M180 26L196 76M180 26L214 72M118 26L180 80L242 26"
      stroke="currentColor"
      strokeWidth="1.1"
      opacity="0.85"
    />
    {/* Bottom sunburst */}
    <path
      d="M180 594L146 548M180 594L164 544M180 594L180 540M180 594L196 544M180 594L214 548M118 594L180 540L242 594"
      stroke="currentColor"
      strokeWidth="1.1"
      opacity="0.85"
    />
    {/* Side chevrons */}
    <path d="M18 260L54 310L18 360M342 260L306 310L342 360" fill="none" stroke="currentColor" strokeWidth="1.2" opacity="0.65" />
  </svg>
);

export const BotanicalCornerSvg: React.FC<{ flip?: boolean }> = ({ flip }) => (
  <svg
    viewBox="0 0 180 180"
    fill="none"
    aria-hidden="true"
    className={`ic-botanical-corner ${flip ? "is-flipped" : ""}`}
  >
    <path d="M10 14C46 24 88 52 126 106" stroke="#6B8E76" strokeWidth="1.8" strokeLinecap="round" />
    <ellipse cx="42" cy="36" rx="18" ry="9" transform="rotate(-24 42 36)" fill="#88A992" opacity="0.55" />
    <ellipse cx="74" cy="54" rx="20" ry="10" transform="rotate(22 74 54)" fill="#6B8E76" opacity="0.48" />
    <ellipse cx="98" cy="84" rx="17" ry="8.5" transform="rotate(-32 98 84)" fill="#9CB9A4" opacity="0.55" />
    <circle cx="132" cy="48" r="24" fill="#F2C6B8" opacity="0.55" />
    <circle cx="132" cy="48" r="15" fill="#E6A593" opacity="0.55" />
    <circle cx="132" cy="48" r="6" fill="#C97D63" opacity="0.7" />
    <circle cx="56" cy="96" r="16" fill="#F5D3C7" opacity="0.52" />
    <circle cx="56" cy="96" r="7" fill="#D58D75" opacity="0.6" />
  </svg>
);

export const RouteMapIllustration: React.FC<{
  venueName: string;
  accent: string;
  isDark: boolean;
}> = ({ venueName, accent, isDark }) => (
  <svg viewBox="0 0 360 175" className="ic-map-svg" role="img" aria-label={`Illustrated map route to ${venueName}`}>
    <rect
      x="0"
      y="0"
      width="360"
      height="175"
      rx="14"
      fill={isDark ? "#0F1D36" : "#F3ECE3"}
    />
    {/* Stylized roads */}
    <path
      d="M-10 46H370M-10 124H370M74 -10V185M182 -10V185M286 -10V185"
      stroke={isDark ? "rgba(255,255,255,0.08)" : "#FFFFFF"}
      strokeWidth="9"
    />
    <path
      d="M16 168L130 62L240 128L344 26"
      stroke={isDark ? "rgba(255,255,255,0.06)" : "#FFFFFF"}
      strokeWidth="5"
      fill="none"
    />
    {/* Park blocks */}
    <rect
      x="94"
      y="56"
      width="68"
      height="52"
      rx="8"
      fill={isDark ? "rgba(52,211,153,0.12)" : "rgba(134,173,144,0.22)"}
    />
    <rect
      x="202"
      y="14"
      width="66"
      height="24"
      rx="6"
      fill={isDark ? "rgba(56,189,248,0.12)" : "rgba(162,193,211,0.25)"}
    />
    {/* Animated dashed route line */}
    <path
      d="M58 134 C 96 128, 134 114, 168 88 C 202 64, 224 94, 266 64"
      fill="none"
      stroke={accent}
      strokeWidth="3"
      strokeDasharray="6 6"
      strokeLinecap="round"
      className="ic-map-route"
    />
    {/* Origin dot */}
    <circle cx="58" cy="134" r="6" fill={accent} opacity="0.28" />
    <circle cx="58" cy="134" r="3.5" fill={accent} />
    {/* Venue pin */}
    <g transform="translate(266, 62)">
      <circle cx="0" cy="0" r="16" fill={accent} opacity="0.18" className="ic-pin-pulse" />
      <path
        d="M0 -24 C-9 -24 -15 -17 -15 -9 C-15 2 0 14 0 14 C0 14 15 2 15 -9 C15 -17 9 -24 0 -24 Z"
        fill={accent}
      />
      <circle cx="0" cy="-10" r="4.5" fill="#FFFFFF" />
    </g>
    {/* Venue tag */}
    <g transform="translate(20, 18)">
      <rect
        x="0"
        y="0"
        width="174"
        height="34"
        rx="10"
        fill={isDark ? "rgba(11, 21, 40, 0.92)" : "rgba(255, 255, 255, 0.94)"}
        stroke={isDark ? "rgba(223,186,105,0.35)" : "rgba(0,0,0,0.08)"}
      />
      <text
        x="12"
        y="21"
        fill={isDark ? "#F5EFE6" : "#2D1E22"}
        fontSize="11.5"
        fontWeight="600"
        fontFamily="Inter, system-ui, sans-serif"
      >
        {venueName.length > 22 ? `${venueName.slice(0, 21)}…` : venueName}
      </text>
    </g>
  </svg>
);

export const EventIconGlyph: React.FC<{ icon: EventIcon }> = ({ icon }) => {
  switch (icon) {
    case "sun":
      return <span aria-hidden="true">☀</span>;
    case "leaf":
      return <span aria-hidden="true">🌿</span>;
    case "music":
      return <span aria-hidden="true">♪</span>;
    case "rings":
      return <span aria-hidden="true">◎</span>;
    case "champagne":
      return <span aria-hidden="true">✦</span>;
    case "lantern":
      return <span aria-hidden="true">◈</span>;
    case "cake":
      return <span aria-hidden="true">✧</span>;
    case "baby":
      return <span aria-hidden="true">✿</span>;
    case "crown":
      return <span aria-hidden="true">♔</span>;
    case "sparkles":
    default:
      return <span aria-hidden="true">✦</span>;
  }
};

export const DefaultStoryBackdrop: React.FC<{ themeId: ThemeId; index: number }> = ({
  themeId,
  index,
}) => {
  const palettes: Record<ThemeId, [string, string, string][]> = {
    "crimson-folio": [
      ["#5D1022", "#B57363", "#F6D9B8"],
      ["#41132A", "#9E4F5E", "#F5C9B0"],
      ["#6A1D2B", "#C69553", "#FBE9C9"],
    ],
    "ivory-wax": [
      ["#8E7F72", "#C9BCAD", "#F7F3EC"],
      ["#6D6258", "#B5A594", "#EFE9DF"],
      ["#7A6F66", "#D2C4B4", "#FAF7F2"],
    ],
    "emerald-arch": [
      ["#083629", "#1E6F58", "#E6C77D"],
      ["#0D4A3A", "#3D7E69", "#F2DDB0"],
      ["#062B21", "#2B6B56", "#DFB86B"],
    ],
    "botanical-garden": [
      ["#6B8E76", "#C8D8CC", "#F8E5DC"],
      ["#B86B52", "#E6B8A6", "#FCF5EE"],
      ["#587A64", "#A9C1B0", "#F7ECE1"],
    ],
    "midnight-deco": [
      ["#091428", "#1F3966", "#DFBA69"],
      ["#121D38", "#324A7A", "#EBD08D"],
      ["#080E1D", "#283B63", "#CFA44E"],
    ],
    "cathedral-gold": [
      ["#3D2B1F", "#8A6234", "#F6E2B3"],
      ["#2E1E14", "#A67C3E", "#FBF0D3"],
      ["#4B3423", "#C89B3C", "#FCF9F2"],
    ],
    "sapphire-silver": [
      ["#12264A", "#2C528F", "#E6EEF8"],
      ["#0E1F3D", "#4670B0", "#F0F5FC"],
      ["#17376E", "#6488C4", "#FFFFFF"],
    ],
    "saffron-royal": [
      ["#9A3412", "#D97706", "#FDE8BA"],
      ["#7C2D12", "#EA580C", "#FEF3C7"],
      ["#641F09", "#B45309", "#FFFBF2"],
    ],
    "kyoto-cedar": [
      ["#7C3B48", "#C88B97", "#FBF8F5"],
      ["#5E2B38", "#B06D78", "#F8E8EB"],
      ["#362B38", "#9E6370", "#F9F3EE"],
    ],
    "hacienda-terracotta": [
      ["#7E1D42", "#C95A6E", "#FCE3C2"],
      ["#621431", "#D98A4E", "#FFF1E6"],
      ["#4D0F27", "#9D2452", "#FCEBE3"],
    ],
    "anime-sakura-cel": [
      ["#DB2777", "#F472B6", "#FFF5F7"],
      ["#0284C7", "#7DD3FC", "#FCE7F3"],
      ["#9D174D", "#F9A8D4", "#FFF9FB"],
    ],
    "shonen-cyber-neon": [
      ["#120B29", "#EC4899", "#22D3EE"],
      ["#0B081B", "#7C3AED", "#38BDF8"],
      ["#1E1138", "#DB2777", "#67E8F9"],
    ],
    "shoujo-starlight": [
      ["#2E1A47", "#A855F7", "#FCE7F3"],
      ["#4C1D95", "#EC4899", "#F3E8FF"],
      ["#1B0F2E", "#7E22CE", "#FDF9FF"],
    ],
    "manga-ink-vermilion": [
      ["#171717", "#DC2626", "#F7F4EC"],
      ["#262626", "#991B1B", "#FAF8F3"],
      ["#404040", "#EF4444", "#FEE2E2"],
    ],
    "swiss-editorial": [
      ["#111111", "#EA580C", "#F5F4F0"],
      ["#27272A", "#F97316", "#F8F7F4"],
      ["#18181B", "#C2410C", "#FFEDD5"],
    ],
    "founder-obsidian": [
      ["#0B0F19", "#6366F1", "#38BDF8"],
      ["#05070D", "#4F46E5", "#E0E7FF"],
      ["#121829", "#818CF8", "#7DD3FC"],
    ],
    "boardroom-frost": [
      ["#0F172A", "#1D4ED8", "#EFF6FF"],
      ["#1E293B", "#0284C7", "#F8FAFC"],
      ["#172554", "#3B82F6", "#E2E8F0"],
    ],
    "hackathon-matrix": [
      ["#07130F", "#10B981", "#34D399"],
      ["#030A08", "#059669", "#D1FAE5"],
      ["#0E1F18", "#34D399", "#ECFDF5"],
    ],
    "academic-oxford": [
      ["#143024", "#B88A38", "#FBF9F4"],
      ["#0B1D15", "#1E4635", "#F3E2B8"],
      ["#1E4635", "#D4A64E", "#F4ECE0"],
    ],
    "lofi-matcha-cafe": [
      ["#2F221A", "#4D7C4D", "#FAF6EE"],
      ["#4D7C4D", "#A16207", "#F3EAD8"],
      ["#1D140F", "#6B8E6B", "#ECF3EA"],
    ],
    "amalfi-citrus": [
      ["#1E3A8A", "#1D4ED8", "#FEF9C3"],
      ["#172554", "#CA8A04", "#FEFCF5"],
      ["#1D4ED8", "#EAB308", "#EFF6FF"],
    ],
    "synthwave-arcade": [
      ["#1E1038", "#F43F5E", "#2DD4BF"],
      ["#0F071F", "#A855F7", "#F472B6"],
      ["#120924", "#E11D48", "#5EEAD4"],
    ],
    "varsity-stadium": [
      ["#064E3B", "#047857", "#FEF08A"],
      ["#022C22", "#D97706", "#F6FBF8"],
      ["#047857", "#F59E0B", "#FEF3C7"],
    ],
    "velvet-speakeasy": [
      ["#23120B", "#7C2D12", "#F6D9A8"],
      ["#140905", "#D97706", "#FBF7F2"],
      ["#451A03", "#B45309", "#FEF3C7"],
    ],
    "autumn-harvest": [
      ["#7C2D12", "#9A3412", "#FDE8C8"],
      ["#451A03", "#657B5D", "#FCF8F2"],
      ["#9A3412", "#D97706", "#F5ECE3"],
    ],
    "pastel-cloud-nursery": [
      ["#3B82F6", "#93C5FD", "#FCECF2"],
      ["#EC4899", "#F9A8D4", "#F0F7FF"],
      ["#60A5FA", "#FBCFE8", "#FCFDFE"],
    ],
    "nordic-birch": [
      ["#3F5E56", "#A67C52", "#F3EFE9"],
      ["#27312E", "#64748B", "#FAF8F4"],
      ["#52756C", "#C4A484", "#ECE8E0"],
    ],
    "watercolor-storybook": [
      ["#B45B6E", "#6B8E78", "#FBF5F3"],
      ["#6B8E78", "#D98FA0", "#FDF9F7"],
      ["#8F4354", "#9DC0A8", "#F8E9EC"],
    ],
    "desert-terracotta": [
      ["#9A3412", "#C2410C", "#FEF3C7"],
      ["#66200A", "#0D9488", "#FDF8F3"],
      ["#C2410C", "#14B8A6", "#FFEDD5"],
    ],
    "tropical-sunset-cove": [
      ["#0F4C5C", "#0E7490", "#FFF7ED"],
      ["#082F3A", "#EA580C", "#F6FCFD"],
      ["#0E7490", "#F97316", "#ECFEFF"],
    ],
  };

  const stops = palettes[themeId][index % 3] ?? ["#6B1226", "#C99A49", "#FBF5F0"];
  return (
    <div
      className="ic-story-art-fallback"
      style={{
        background: `radial-gradient(circle at 50% 34%, ${stops[2]}55 0%, ${stops[1]} 54%, ${stops[0]} 100%)`,
      }}
    >
      <svg viewBox="0 0 180 220" className="ic-story-silhouette" aria-hidden="true">
        <circle cx="90" cy="74" r="38" fill="rgba(255,255,255,0.16)" />
        <path
          d="M52 178 C58 134, 72 114, 90 114 C108 114, 122 134, 128 178 Z"
          fill="rgba(255,255,255,0.16)"
        />
        <circle cx="90" cy="96" r="14" fill="rgba(255,255,255,0.22)" />
        <path
          d="M32 204 H148"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="1"
          strokeDasharray="3 4"
        />
      </svg>
    </div>
  );
};
