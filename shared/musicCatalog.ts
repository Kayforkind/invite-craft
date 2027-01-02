import type { MusicPreset } from "./schema";

export type LyriaGenre =
  | "Sacred & Heritage"
  | "Anime & J-Pop"
  | "Modern Keynote & Tech"
  | "Social & Get-Togethers"
  | "Announcements & Milestones"
  | "Global Weddings & Galas";

export const LYRIA_GENRES: readonly LyriaGenre[] = [
  "Sacred & Heritage",
  "Anime & J-Pop",
  "Modern Keynote & Tech",
  "Social & Get-Togethers",
  "Announcements & Milestones",
  "Global Weddings & Galas",
] as const;

export interface LyriaTrackMeta {
  id: Exclude<MusicPreset, "none" | "royal-harp" | "sitar-glow" | "piano-box" | "gala-chimes">;
  title: string;
  genre: LyriaGenre;
  mood: string;
  instruments: string;
  src: string;
}

export const LYRIA_TRACKS: LyriaTrackMeta[] = [
  // =========================================================================
  // 1. SACRED & HERITAGE (10 Tracks)
  // =========================================================================
  {
    id: "cathedral-strings",
    title: "Cathedral Organ & Strings",
    genre: "Sacred & Heritage",
    mood: "Christian Weddings · Baptisms · Christmas",
    instruments: "Chamber Strings, Harp & Cathedral Organ",
    src: "/music/cathedral-strings.mp3",
  },
  {
    id: "jerusalem-klezmer-harp",
    title: "Jerusalem Harp & Strings",
    genre: "Sacred & Heritage",
    mood: "Jewish Chuppah · Mitzvah · Seder & Hanukkah",
    instruments: "Solo Violin, Concert Harp & Warm Cello",
    src: "/music/jerusalem-klezmer-harp.mp3",
  },
  {
    id: "andalusian-oud-nay",
    title: "Andalusian Oud & Ney Flute",
    genre: "Sacred & Heritage",
    mood: "Islamic Nikah · Walima · Eid & Ramadan",
    instruments: "Acoustic Oud, Ney Flute & Qanun",
    src: "/music/andalusian-oud-nay.mp3",
  },
  {
    id: "royal-sitar-shehnai",
    title: "Royal Palace Sitar & Santoor",
    genre: "Sacred & Heritage",
    mood: "Hindu Weddings · Diwali · Sikh Anand Karaj",
    instruments: "Raag Yaman Sitar, Santoor & Soft Tabla",
    src: "/music/royal-sitar-shehnai.mp3",
  },
  {
    id: "kyoto-zen-koto",
    title: "Kyoto Lotus Koto & Bamboo",
    genre: "Sacred & Heritage",
    mood: "Buddhist · Shinto · Chinese Tea · Korean Paebaek",
    instruments: "Silk Koto, Guzheng & Shakuhachi Flute",
    src: "/music/kyoto-zen-koto.mp3",
  },
  {
    id: "abbey-bell-harp",
    title: "Sunlit Abbey Bells & Harp",
    genre: "Sacred & Heritage",
    mood: "Cathedral Chapels · Communions · Easter Dawn",
    instruments: "Concert Harp, Cathedral Handbells & Strings",
    src: "/music/abbey-bell-harp.mp3",
  },
  {
    id: "klezmer-clarinet-joy",
    title: "Simcha Klezmer Clarinet",
    genre: "Sacred & Heritage",
    mood: "Bar/Bat Mitzvah · Joyful Chuppah · Hanukkah",
    instruments: "Wooden Clarinet, Violin & Accordion",
    src: "/music/klezmer-clarinet-joy.mp3",
  },
  {
    id: "desert-qanun-lute",
    title: "Moonlit Oasis Qanun & Oud",
    genre: "Sacred & Heritage",
    mood: "Ramadan Majlis · Eid Courtyard · Aqiqah",
    instruments: "Sparkling Qanun, Acoustic Oud & Soft Frame Drum",
    src: "/music/desert-qanun-lute.mp3",
  },
  {
    id: "temple-bansuri-tanpura",
    title: "Dawn Temple Bansuri Flute",
    genre: "Sacred & Heritage",
    mood: "Temple Muhurtham · Jain & Sikh Blessings",
    instruments: "Bamboo Bansuri, Velvety Tanpura & Bells",
    src: "/music/temple-bansuri-tanpura.mp3",
  },
  {
    id: "zen-shakuhachi-rain",
    title: "Kyoto Moss Garden Shakuhachi",
    genre: "Sacred & Heritage",
    mood: "Zen Tea Ceremony · Meditation · Quiet Tributes",
    instruments: "Shakuhachi Flute & Soft Koto Drops",
    src: "/music/zen-shakuhachi-rain.mp3",
  },

  // =========================================================================
  // 2. ANIME & J-POP INSTRUMENTAL (10 Tracks)
  // =========================================================================
  {
    id: "anime-sakura-orchestra",
    title: "Sakura Meadow Studio Waltz",
    genre: "Anime & J-Pop",
    mood: "Anime Watch Party · Ghibli Tribute · Spring",
    instruments: "Lush Anime Strings, Harp & Soaring Flute",
    src: "/music/anime-sakura-orchestra.mp3",
  },
  {
    id: "shinkai-sky-piano",
    title: "Golden Sky Grand Piano",
    genre: "Anime & J-Pop",
    mood: "Anime Cinema Night · Emotional Milestones",
    instruments: "Glistening Grand Piano & Shimmering Strings",
    src: "/music/shinkai-sky-piano.mp3",
  },
  {
    id: "shonen-battle-strings",
    title: "Shonen Heroic Strings",
    genre: "Anime & J-Pop",
    mood: "Tournament Finals · Anime Conventions · Action",
    instruments: "Staccato Strings, French Horns & Taiko",
    src: "/music/shonen-battle-strings.mp3",
  },
  {
    id: "cyber-tokyo-synth",
    title: "Neo-Tokyo Midnight Synth",
    genre: "Anime & J-Pop",
    mood: "Cosplay Meet-Up · Cyberpunk Rooftop · Indie Games",
    instruments: "Analog Synthwave Arps & Nocturnal Bass",
    src: "/music/cyber-tokyo-synth.mp3",
  },
  {
    id: "lofi-anime-rain",
    title: "Midnight Anime Window Lo-Fi",
    genre: "Anime & J-Pop",
    mood: "Manga Sketch Jam · Study Club · Late-Night Hangout",
    instruments: "Fender Rhodes, Muted Jazz Guitar & Soft Snare",
    src: "/music/lofi-anime-rain.mp3",
  },
  {
    id: "shamisen-matsuri-beat",
    title: "Matsuri Shamisen Festival",
    genre: "Anime & J-Pop",
    mood: "Ramen Matsuri · Cosplay Parade · Street Festival",
    instruments: "Tsugaru Shamisen, Shinobue Flute & Taiko",
    src: "/music/shamisen-matsuri-beat.mp3",
  },
  {
    id: "shoujo-starlight-celesta",
    title: "Starlight Shoujo Celesta",
    genre: "Anime & J-Pop",
    mood: "Stargazing Rooftop · Magical Tea Party",
    instruments: "Music-Box Celesta, Harp & Pastel Glockenspiel",
    src: "/music/shoujo-starlight-celesta.mp3",
  },
  {
    id: "arcade-chiptune-guild",
    title: "16-Bit Retro Guild Arcade",
    genre: "Anime & J-Pop",
    mood: "Retro Arcade Night · LAN Party · Boss Rush",
    instruments: "16-Bit Chiptune Bells & Bouncy Synth Bass",
    src: "/music/arcade-chiptune-guild.mp3",
  },
  {
    id: "mecha-horizon-brass",
    title: "Mecha Horizon Brass Fanfare",
    genre: "Anime & J-Pop",
    mood: "Sci-Fi Premieres · Game Reveals · Esports",
    instruments: "Soaring French Horns, Brass & Snare Cadence",
    src: "/music/mecha-horizon-brass.mp3",
  },
  {
    id: "slice-of-life-ukulele",
    title: "Sunlit Cafe Ukulele Morning",
    genre: "Anime & J-Pop",
    mood: "Casual Brunch · Art Club · Cozy Meet-Ups",
    instruments: "Ukulele, Acoustic Guitar & Playful Flute",
    src: "/music/slice-of-life-ukulele.mp3",
  },

  // =========================================================================
  // 3. MODERN KEYNOTE & TECH (10 Tracks)
  // =========================================================================
  {
    id: "keynote-minimal-pulse",
    title: "Keynote Minimalist Pulse",
    genre: "Modern Keynote & Tech",
    mood: "AI Product Launches · Live Demos · Conferences",
    instruments: "Crisp Minimal Synth Pulse & Clean Sub-Bass",
    src: "/music/keynote-minimal-pulse.mp3",
  },
  {
    id: "founder-glass-ambient",
    title: "Founder Glass Salon Ambient",
    genre: "Modern Keynote & Tech",
    mood: "Founder Dinners · Investor Salons · Firesides",
    instruments: "Architectural Glass Pads & Muted Felt Piano",
    src: "/music/founder-glass-ambient.mp3",
  },
  {
    id: "hackathon-deep-focus",
    title: "Builder Hackathon Deep Flow",
    genre: "Modern Keynote & Tech",
    mood: "48-Hour Hackathons · Engineering Offsites",
    instruments: "Modular Synth Plucks & Steady Electronic Groove",
    src: "/music/hackathon-deep-focus.mp3",
  },
  {
    id: "swiss-marimba-grid",
    title: "Swiss Editorial Marimba Grid",
    genre: "Modern Keynote & Tech",
    mood: "Design Critiques · Architecture Salons · Exhibits",
    instruments: "Wooden Marimba, Vibraphone & Crisp Percussion",
    src: "/music/swiss-marimba-grid.mp3",
  },
  {
    id: "product-reveal-swell",
    title: "Product Launch Reveal Swell",
    genre: "Modern Keynote & Tech",
    mood: "Seed Announcements · Public Launch Events",
    instruments: "Driving Piano Ostinato & Soaring Synth Strings",
    src: "/music/product-reveal-swell.mp3",
  },
  {
    id: "ai-horizon-arp",
    title: "AI Horizon Crystalline Arp",
    genre: "Modern Keynote & Tech",
    mood: "Research Summits · Developer Meet-Ups · Tech Talks",
    instruments: "Crystalline Synth Arps & Airy Atmospheric Pads",
    src: "/music/ai-horizon-arp.mp3",
  },
  {
    id: "boardroom-felt-rhodes",
    title: "Executive Boardroom Rhodes",
    genre: "Modern Keynote & Tech",
    mood: "Advisory Boards · Q3 Briefings · Executive Retreats",
    instruments: "Felt Fender Rhodes, Upright Bass & Soft Brush",
    src: "/music/boardroom-felt-rhodes.mp3",
  },
  {
    id: "startup-launch-uplift",
    title: "Demo Day Launch Uplift",
    genre: "Modern Keynote & Tech",
    mood: "Demo Days · Pitch Nights · Accelerator Mixers",
    instruments: "Bright Piano Chords, Muted Guitar & Crisp Drums",
    src: "/music/startup-launch-uplift.mp3",
  },
  {
    id: "design-studio-plucks",
    title: "Design Workshop Plucks",
    genre: "Modern Keynote & Tech",
    mood: "UX Sprints · Creative Workshops · Open Studios",
    instruments: "Kalimba, Synth Marimba & Light Snap Groove",
    src: "/music/design-studio-plucks.mp3",
  },
  {
    id: "townhall-warm-groove",
    title: "All-Hands Town Hall Groove",
    genre: "Modern Keynote & Tech",
    mood: "Company All-Hands · Team Retreats · Kickoffs",
    instruments: "Warm Electric Piano, Buoyant Bass & Studio Drums",
    src: "/music/townhall-warm-groove.mp3",
  },

  // =========================================================================
  // 4. SOCIAL, CAFE & GET-TOGETHERS (10 Tracks)
  // =========================================================================
  {
    id: "matcha-lofi-vinyl",
    title: "Ceremonial Matcha Vinyl Lo-Fi",
    genre: "Social & Get-Togethers",
    mood: "Matcha Salons · Book Clubs · Coffee Catch-Ups",
    instruments: "Upright Bass, Dusty Rhodes & Acoustic Guitar",
    src: "/music/matcha-lofi-vinyl.mp3",
  },
  {
    id: "rooftop-sunset-house",
    title: "Golden-Hour Rooftop House",
    genre: "Social & Get-Togethers",
    mood: "Housewarmings · Rooftop Mixers · Summer Soirées",
    instruments: "Sunlit Synth Chords & Nu-Disco Groove",
    src: "/music/rooftop-sunset-house.mp3",
  },
  {
    id: "amalfi-mandolin-breeze",
    title: "Amalfi Terrace Mandolin",
    genre: "Social & Get-Togethers",
    mood: "Aperitivo Supper Clubs · Summer Dinner Parties",
    instruments: "Italian Mandolin, Nylon Guitar & Accordion",
    src: "/music/amalfi-mandolin-breeze.mp3",
  },
  {
    id: "friendsgiving-folk-guitar",
    title: "Friendsgiving Harvest Folk",
    genre: "Social & Get-Togethers",
    mood: "Friendsgiving · Autumn Potlucks · Cabin Weekends",
    instruments: "Fingerpicked Folk Guitar, Cello & Mandolin",
    src: "/music/friendsgiving-folk-guitar.mp3",
  },
  {
    id: "speakeasy-velvet-sax",
    title: "Velvet Speakeasy Tenor Sax",
    genre: "Social & Get-Togethers",
    mood: "Cocktail Lounges · Supper Clubs · Vinyl Nights",
    instruments: "Smoky Tenor Sax, Double Bass & Grand Piano",
    src: "/music/speakeasy-velvet-sax.mp3",
  },
  {
    id: "stadium-brass-fanfare",
    title: "Championship Game-Day Brass",
    genre: "Social & Get-Togethers",
    mood: "Finals Watch Parties · Tailgates · Sports Socials",
    instruments: "Punchy Trumpets, Trombones & Marching Snare",
    src: "/music/stadium-brass-fanfare.mp3",
  },
  {
    id: "run-club-morning-funk",
    title: "Sunrise Run-Club Espresso Funk",
    genre: "Social & Get-Togethers",
    mood: "5K Run Clubs · Pickleball Socials · Morning Mixers",
    instruments: "Clean Funk Guitar, Slap Bass & Clavinet",
    src: "/music/run-club-morning-funk.mp3",
  },
  {
    id: "backyard-indie-strum",
    title: "Backyard String-Lights Indie",
    genre: "Social & Get-Togethers",
    mood: "Pizza & Vinyl Nights · Neighborhood Block Parties",
    instruments: "Acoustic Guitar Strums, Glockenspiel & Bass",
    src: "/music/backyard-indie-strum.mp3",
  },
  {
    id: "book-club-cello-tea",
    title: "Fireside Book Club Cello",
    genre: "Social & Get-Togethers",
    mood: "Book Clubs · Poetry Readings · Cozy Tea Salons",
    instruments: "Warm Solo Cello & Intimate Felt Piano",
    src: "/music/book-club-cello-tea.mp3",
  },
  {
    id: "patio-bossa-nova",
    title: "Sunlit Patio Bossa Nova",
    genre: "Social & Get-Togethers",
    mood: "Garden Brunches · Cocktail Hours · Patio Dinners",
    instruments: "Nylon Bossa Guitar, Jazz Flute & Soft Shaker",
    src: "/music/patio-bossa-nova.mp3",
  },

  // =========================================================================
  // 5. ANNOUNCEMENTS & MILESTONES (8 Tracks)
  // =========================================================================
  {
    id: "nursery-lullaby-musicbox",
    title: "Heirloom Nursery Music Box",
    genre: "Announcements & Milestones",
    mood: "Birth Announcements · Baby Showers · Naming Days",
    instruments: "Crystalline Music Box, Harp & Felt Piano",
    src: "/music/nursery-lullaby-musicbox.mp3",
  },
  {
    id: "new-home-morning-acoustic",
    title: "New Home Morning Acoustic",
    genre: "Announcements & Milestones",
    mood: "We Moved! Cards · Open Houses · Life Updates",
    instruments: "Sunlit Fingerpicked Guitar, Cello & Bells",
    src: "/music/new-home-morning-acoustic.mp3",
  },
  {
    id: "champagne-toast-sparkle",
    title: "Champagne Announcement Sparkle",
    genre: "Announcements & Milestones",
    mood: "Engagement News · Anniversaries · Promotions",
    instruments: "Harp Glissandos, Vibraphone & Light Strings",
    src: "/music/champagne-toast-sparkle.mp3",
  },
  {
    id: "oxford-baroque-strings",
    title: "Oxford Academic Baroque",
    genre: "Announcements & Milestones",
    mood: "Doctoral Defenses · Fellowships · Honors Graduations",
    instruments: "Baroque String Orchestra & Harpsichord",
    src: "/music/oxford-baroque-strings.mp3",
  },
  {
    id: "save-the-date-waltz",
    title: "Heirloom Save-the-Date Waltz",
    genre: "Announcements & Milestones",
    mood: "Save-the-Date Cards · Destination Weddings",
    instruments: "Lyrical 3/4 Violins & Concert Harp",
    src: "/music/save-the-date-waltz.mp3",
  },
  {
    id: "studio-opening-fanfare",
    title: "Gallery & Studio Opening",
    genre: "Announcements & Milestones",
    mood: "Studio Launches · Practice Openings · Art Shows",
    instruments: "Bright Modern Horns & Pizzicato Strings",
    src: "/music/studio-opening-fanfare.mp3",
  },
  {
    id: "indie-trailer-epic",
    title: "Indie Reveal Trailer Epic",
    genre: "Announcements & Milestones",
    mood: "Game Reveals · Book Launches · Film Premieres",
    instruments: "Heroic Strings, Sparkling Synth Arps & Drums",
    src: "/music/indie-trailer-epic.mp3",
  },
  {
    id: "pastel-flute-harp",
    title: "Watercolor Storybook Flute",
    genre: "Announcements & Milestones",
    mood: "Storybook Announcements · Spring Showers",
    instruments: "Concert Flute, Harp Arpeggios & Celesta",
    src: "/music/pastel-flute-harp.mp3",
  },

  // =========================================================================
  // 6. GLOBAL WEDDINGS & GALAS (12 Tracks)
  // =========================================================================
  {
    id: "italian-villa-harp",
    title: "Mediterranean Villa Harp",
    genre: "Global Weddings & Galas",
    mood: "Lake Como · Santorini · French Château · Anniversaries",
    instruments: "Concert Harp, Nylon Guitar & Romantic Cello",
    src: "/music/italian-villa-harp.mp3",
  },
  {
    id: "hacienda-classical-guitar",
    title: "Hacienda Classical Guitar",
    genre: "Global Weddings & Galas",
    mood: "Quinceañera · Royal Owambe · Fiesta Galas",
    instruments: "Virtuoso Nylon Guitar, Violin & Acoustic Bass",
    src: "/music/hacienda-classical-guitar.mp3",
  },
  {
    id: "botanical-piano-celesta",
    title: "Conservatory Felt Piano",
    genre: "Global Weddings & Galas",
    mood: "Baby Showers · Christenings · Spring Brunches",
    instruments: "Felt Grand Piano, Celesta & Soft Strings",
    src: "/music/botanical-piano-celesta.mp3",
  },
  {
    id: "midnight-jazz-lounge",
    title: "Manhattan Midnight Jazz",
    genre: "Global Weddings & Galas",
    mood: "Black-Tie Galas · Summits · Honors Graduations",
    instruments: "Upright Bass, Fender Rhodes & Muted Trumpet",
    src: "/music/midnight-jazz-lounge.mp3",
  },
  {
    id: "sanctuary-peace-strings",
    title: "Sanctuary Peace Strings",
    genre: "Global Weddings & Galas",
    mood: "Celebration of Life · Memorial Tributes",
    instruments: "Solo Cello, Reverent Piano & Warm Strings",
    src: "/music/sanctuary-peace-strings.mp3",
  },
  {
    id: "persian-santur-garden",
    title: "Persian Rose-Garden Santur",
    genre: "Global Weddings & Galas",
    mood: "Persian Sofreh Aghd · Nowruz · Rose Courtyards",
    instruments: "Hammered Santur, Bowed Kamancheh & Tombak",
    src: "/music/persian-santur-garden.mp3",
  },
  {
    id: "afrobeats-highlife-gold",
    title: "Royal Owambe Highlife Gold",
    genre: "Global Weddings & Galas",
    mood: "Nigerian Owambe · Royal Banquets · Jubilee Parties",
    instruments: "Highlife Electric Guitar, Brass & Percussion",
    src: "/music/afrobeats-highlife-gold.mp3",
  },
  {
    id: "korean-gayageum-silk",
    title: "Hanok Silk Gayageum Breeze",
    genre: "Global Weddings & Galas",
    mood: "Korean Paebaek · Doljanchi · Courtyard Tea",
    instruments: "Silk-String Gayageum & Daegeum Bamboo Flute",
    src: "/music/korean-gayageum-silk.mp3",
  },
  {
    id: "celtic-highland-harp",
    title: "Highland Estate Celtic Harp",
    genre: "Global Weddings & Galas",
    mood: "Scottish & Irish Castles · Woodland Weddings",
    instruments: "Wire-Strung Celtic Harp, Tin Whistle & Strings",
    src: "/music/celtic-highland-harp.mp3",
  },
  {
    id: "parisian-musette-strings",
    title: "Loire Château Musette",
    genre: "Global Weddings & Galas",
    mood: "French Château · Parisian Salons · Wine Dinners",
    instruments: "French Accordion Musette, Acoustic Guitar & Violins",
    src: "/music/parisian-musette-strings.mp3",
  },
  {
    id: "caribbean-steelpan-cove",
    title: "Lagoon Sunset Steelpan",
    genre: "Global Weddings & Galas",
    mood: "Island Destination Weddings · Tropical Parties",
    instruments: "Caribbean Steelpan, Acoustic Guitar & Island Pulse",
    src: "/music/caribbean-steelpan-cove.mp3",
  },
  {
    id: "viennese-ballroom-waltz",
    title: "Imperial Viennese Ballroom Waltz",
    genre: "Global Weddings & Galas",
    mood: "Golden Jubilees · Charity Balls · Estate Galas",
    instruments: "Lush Ballroom Strings & Radiant Brass",
    src: "/music/viennese-ballroom-waltz.mp3",
  },
];

const LEGACY_TO_LYRIA: Record<string, LyriaTrackMeta["id"]> = {
  "royal-harp": "italian-villa-harp",
  "sitar-glow": "royal-sitar-shehnai",
  "piano-box": "botanical-piano-celesta",
  "gala-chimes": "midnight-jazz-lounge",
};

export function resolveMusicTrack(preset: MusicPreset): LyriaTrackMeta | null {
  if (preset === "none") return null;
  const canonicalId = LEGACY_TO_LYRIA[preset] ?? preset;
  return LYRIA_TRACKS.find((t) => t.id === canonicalId) ?? LYRIA_TRACKS[0] ?? null;
}

export function resolveMusicUrl(src: string): string {
  if (!src) return "";
  const pathname = (globalThis as { location?: { pathname?: string } }).location?.pathname ?? "";
  const isSubpath = pathname === "/invite" || pathname.startsWith("/invite/");
  if (isSubpath && src.startsWith("/music/")) {
    return `/invite${src}`;
  }
  return src;
}
