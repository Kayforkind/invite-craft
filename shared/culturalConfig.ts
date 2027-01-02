export const COVER_TRANSITION_IDS = [
  "book",
  "wax-seal",
  "arch-slide",
  "botanical-fold",
  "deco-pass",
  "cathedral-doors",
  "torah-curtain",
  "crescent-lantern",
  "mandap-toran",
  "shoji-screen",
  "holo-prism",
  "curtain-stage",
] as const;

export type CoverTransitionId = (typeof COVER_TRANSITION_IDS)[number];

export const CARD_FORMAT_IDS = [
  "cathedral-arch",
  "royal-parchment",
  "muqarnas-dome",
  "temple-mandap",
  "zen-shoji",
  "mediterranean-frame",
  "art-deco-prism",
  "kinetic-glass",
] as const;

export type CardFormatId = (typeof CARD_FORMAT_IDS)[number];

export const RITUAL_TYPE_IDS = [
  "ramadan-iftar-sunset",
  "eid-crescent-sighting",
  "nikah-covenant-seal",
  "cathedral-unity-candle",
  "orthodox-stefana-crowns",
  "hanukkah-menorah-light",
  "chuppah-mazel-glass",
  "bar-bat-torah",
  "passover-seder-plate",
  "hindu-diya-agni",
  "sikh-anand-laavan",
  "persian-sofreh-sugar",
  "east-asian-tea-pour",
  "buddhist-jain-lotus",
  "mediterranean-ribbon",
  "fiesta-owambe-spark",
  "future-hologram-pulse",
  "anime-sakura-stamp",
  "announcement-envelope-unseal",
] as const;

export type RitualTypeId = (typeof RITUAL_TYPE_IDS)[number];

export const MOTION_STYLE_IDS = [
  "cathedral-sunbeams",
  "ramadan-lanterns",
  "menorah-sparks",
  "marigold-agni",
  "sakura-drift",
  "gold-dust",
  "rose-petals",
  "eucalyptus-leaves",
  "snow-candlelight",
  "fiesta-confetti",
  "lotus-ripples",
  "holo-aurora",
  "anime-speed-sparkles",
  "keynote-grid-pulse",
  "none",
] as const;

export type MotionStyleId = (typeof MOTION_STYLE_IDS)[number];

export interface OptionMeta<T extends string> {
  id: T;
  label: string;
  cultureHint: string;
}

export const COVER_TRANSITION_META: OptionMeta<CoverTransitionId>[] = [
  { id: "cathedral-doors", label: "Twin Gothic Cathedral Doors", cultureHint: "Christian · Abbey · Orthodox" },
  { id: "torah-curtain", label: "Royal Velvet Parochet Curtain", cultureHint: "Jewish Chuppah · Mitzvah · Seder" },
  { id: "crescent-lantern", label: "Crescent & Fanous Dusk Gate", cultureHint: "Ramadan Iftar · Eid · Majlis" },
  { id: "arch-slide", label: "Andalusian Emerald Arch (Slide)", cultureHint: "Nikah · Walima · Sofreh Aghd" },
  { id: "mandap-toran", label: "Royal Marigold Toran & Jharokha", cultureHint: "Hindu Wedding · Diwali · Anand Karaj" },
  { id: "shoji-screen", label: "Kyoto Cedar Shoji Sliding Doors", cultureHint: "Buddhist · Shinto · Tea · Hanok" },
  { id: "book", label: "Illuminated Leather Folio (3D Swing)", cultureHint: "Royal Heritage · Anniversaries" },
  { id: "wax-seal", label: "Sculpted Heirloom Wax Seal", cultureHint: "Lake Como · Château · Christening" },
  { id: "botanical-fold", label: "Conservatory Botanical Gatefold", cultureHint: "Easter · Baby Shower · Garden" },
  { id: "curtain-stage", label: "Grand Velvet Ballroom Curtain", cultureHint: "Quinceañera · Owambe · Jubilee" },
  { id: "deco-pass", label: "Art Deco Gold VIP Pass", cultureHint: "Black-Tie Galas · Bat Mitzvah" },
  { id: "holo-prism", label: "Spatial Holographic Prism (Future)", cultureHint: "Summits · Museum Galas · Futuristic" },
];

export const CARD_FORMAT_META: OptionMeta<CardFormatId>[] = [
  { id: "cathedral-arch", label: "Gothic Cathedral Arch", cultureHint: "Pointed limestone tracery & stained-glass aura" },
  { id: "royal-parchment", label: "Illuminated Royal Folio", cultureHint: "Double-ruled gold parchment & corner crests" },
  { id: "muqarnas-dome", label: "Islamic Ogee Dome & Lanterns", cultureHint: "Scalloped arch, crescent finial & arabesque border" },
  { id: "temple-mandap", label: "Palace Mandap & Garland", cultureHint: "Lotus arch crown & auspicious marigold trim" },
  { id: "zen-shoji", label: "East Asian Cedar & Hanko Seal", cultureHint: "Minimalist cedar lattice & vermilion stamp" },
  { id: "mediterranean-frame", label: "Mediterranean Villa Linen", cultureHint: "Sunlit coastal arch & delicate botanical lines" },
  { id: "art-deco-prism", label: "Octagonal Art Deco Gala", cultureHint: "Stepped Gatsby brass frame & obsidian contrast" },
  { id: "kinetic-glass", label: "Spatial Holographic Glass (Future)", cultureHint: "Refractive prism glass & interactive 3D tilt" },
];

export const RITUAL_META: OptionMeta<RitualTypeId>[] = [
  { id: "ramadan-iftar-sunset", label: "Ramadan Maghrib Sunset & Fanous", cultureHint: "Drag sun to sunset to light lanterns & break fast with dates" },
  { id: "eid-crescent-sighting", label: "Eid Hilal Crescent Sighting", cultureHint: "Part twilight clouds to sight the crescent & launch Eid glow" },
  { id: "nikah-covenant-seal", label: "Nikah Covenant & Rosewater Seal", cultureHint: "Unseal the emerald medallion & shower rosewater petals" },
  { id: "cathedral-unity-candle", label: "Sanctuary Unity & Paschal Candles", cultureHint: "Tap to kindle family tapers into the glowing sanctuary candle" },
  { id: "orthodox-stefana-crowns", label: "Orthodox Twin Stefana Crowns (3×)", cultureHint: "Tap 3 times to glide & unite the ribbon-bound wedding crowns" },
  { id: "hanukkah-menorah-light", label: "Hanukkiah Menorah & Dreidel", cultureHint: "Kindle all 8 branches with the Shamash & spin the dreidel" },
  { id: "chuppah-mazel-glass", label: "Chuppah Glass & Mazel Tov!", cultureHint: "Tap the silk-wrapped glass for a radiant Mazel Tov burst" },
  { id: "bar-bat-torah", label: "Unroll the Torah Scroll", cultureHint: "Slide open the silver-crowned Torah scroll to reveal the Parsha" },
  { id: "passover-seder-plate", label: "Interactive Passover Seder Plate", cultureHint: "Tap symbolic Seder foods & raise the cup to unveil the feast" },
  { id: "hindu-diya-agni", label: "Kindle Brass Diyas & Sacred Agni", cultureHint: "Light the lotus rangoli oil lamps amid marigold showers" },
  { id: "sikh-anand-laavan", label: "Complete the 4 Sacred Laavan", cultureHint: "Tap the 4 Laavan hymns around the golden emblem" },
  { id: "persian-sofreh-sugar", label: "Rub Sofreh Sugar Cones (Kaleh Ghand)", cultureHint: "Swipe sugar cones over the canopy to shower eternal sweetness" },
  { id: "east-asian-tea-pour", label: "Ceremonial Tea / Sake Pour", cultureHint: "Hold to pour steaming lotus tea / San-san-kudo unity cups" },
  { id: "buddhist-jain-lotus", label: "Unfold the Sacred Lotus", cultureHint: "Tap layered petals to bloom pure radiance & serene ripples" },
  { id: "mediterranean-ribbon", label: "Untie Heirloom Silk Tassel", cultureHint: "Pull the gilded silk tassel to unfurl the keepsake scroll" },
  { id: "fiesta-owambe-spark", label: "Fiesta / Owambe Celebration Burst", cultureHint: "Tap to shower bougainvillea, gold ribbons & joyous sparks" },
  { id: "future-hologram-pulse", label: "Spatial Hologram Pass Scan (Future)", cultureHint: "Press & hold biometric light ring to unlock holographic date" },
  { id: "anime-sakura-stamp", label: "Anime Sakura Hanko Stamp & Burst", cultureHint: "Tap the vermilion guild hanko seal to stamp & launch anime sparkles" },
  { id: "announcement-envelope-unseal", label: "Keynote / Heirloom Envelope Unseal", cultureHint: "Tap the embossed monogram seal to unseal the announcement card" },
];

export const MOTION_STYLE_META: OptionMeta<MotionStyleId>[] = [
  { id: "cathedral-sunbeams", label: "Stained-Glass Cathedral Sunbeams", cultureHint: "Warm golden amber rays & dust motes" },
  { id: "ramadan-lanterns", label: "Glowing Fanous Lanterns & Crescent", cultureHint: "Rising golden lanterns & starry shimmer" },
  { id: "menorah-sparks", label: "Sapphire Starlight & Candle Sparks", cultureHint: "Crystalline silver stars & warm candle glow" },
  { id: "marigold-agni", label: "Marigold Petals & Sacred Agni Sparks", cultureHint: "Saffron blossoms & rising brass embers" },
  { id: "sakura-drift", label: "Drifting Kyoto Sakura Blossoms", cultureHint: "Soft pink cherry petals swaying in breeze" },
  { id: "gold-dust", label: "Antique Gold Leaf Shimmer", cultureHint: "Floating champagne metallic glints" },
  { id: "rose-petals", label: "Velvet Rose & Jasmine Petals", cultureHint: "Romantic drifting floral petals" },
  { id: "eucalyptus-leaves", label: "Botanical Eucalyptus & Peony Mist", cultureHint: "Sunlit conservatory foliage drift" },
  { id: "snow-candlelight", label: "Winter Snowfall & Candlelight Bokeh", cultureHint: "Gentle abbey snow & warm golden orbs" },
  { id: "fiesta-confetti", label: "Fiesta Bougainvillea & Gold Ribbons", cultureHint: "Joyful shimmering celebration ribbons" },
  { id: "lotus-ripples", label: "Tranquil Lotus & Sanctuary Ripples", cultureHint: "Expanding peaceful water halos & white petals" },
  { id: "holo-aurora", label: "Futuristic Holographic Aurora (2030)", cultureHint: "Refractive prism particles & kinetic aura" },
  { id: "anime-speed-sparkles", label: "Anime Cel Sparkles & Sakura Wind", cultureHint: "Vibrant cel-shaded four-point anime stars & pink petals" },
  { id: "keynote-grid-pulse", label: "Keynote Light-Grid Motes", cultureHint: "Crisp architectural studio nodes & subtle light pulses" },
  { id: "none", label: "Still / Minimal Motion", cultureHint: "No ambient motion particles" },
];
