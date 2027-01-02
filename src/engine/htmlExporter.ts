import {
  escapeHtml,
  escapeJsonForHtmlScript,
  type InviteConfig,
} from "../../shared/schema";
import { hashPinOffline, isValidPin } from "../../shared/pinCrypto";
import { resolveMusicTrack } from "../../shared/musicCatalog";
import { THEMES } from "../../shared/themes";
import {
  buildAppleMapsUrl,
  buildEventMapsUrl,
  buildGoogleCalendarUrl,
  buildGoogleMapsEmbedUrl,
  buildIcsContent,
  buildMapsDirectionsUrl,
  formatReadableDateParts,
} from "../../shared/calendar";

/**
 * Generates a 100% self-contained single-file HTML invitation that runs offline
 * or on any static host (GitHub Pages, Netlify, Cloudflare Pages, local file://)
 * with tactile cover reveal, Invitation PIN gate, Per-Event PIN locks (never storing
 * plaintext PINs), pull-to-reveal silk tassel, swipeable festivities, countdown,
 * .ics with VALARM reminders, Google Maps, and auto-responsive Mobile + Desktop layouts.
 */
export function generateStandaloneHtml(config: InviteConfig): string {
  const theme = THEMES[config.themeId];
  const p = theme.palette;
  const primary = config.customPalette.primary ?? p.primary;
  const coverBg = config.customPalette.primary ?? p.coverBg;
  const accent = config.customPalette.accent ?? p.accent;
  const surface = config.customPalette.surface ?? p.surface;
  const ink = config.customPalette.ink ?? p.ink;

  const dateParts = formatReadableDateParts(config.eventDateIso);
  const mapsUrl = buildMapsDirectionsUrl(config);
  const appleMapsUrl = buildAppleMapsUrl(config.venueName, config.venueAddress);
  const mapsEmbedUrl = buildGoogleMapsEmbedUrl(config.venueName, config.venueAddress);
  const googleCalUrl = buildGoogleCalendarUrl(config);
  const icsRaw = buildIcsContent(config);

  const absAsset = (u: string): string =>
    u.startsWith("/showcase/") ? `https://navigatorslab.com/invite${u}` : u;

  // Compute salted offline SHA-256 verification hashes — NEVER embed plaintext PINs!
  const invitePinHash =
    config.accessControl.invitePinEnabled && isValidPin(config.accessControl.invitePin)
      ? hashPinOffline(config.accessControl.invitePin)
      : config.accessControl.invitePinEnabled && config.accessControl.invitePinHash
      ? config.accessControl.invitePinHash
      : "";

  const eventPinMap: Record<string, string> = {};
  for (const ev of config.events) {
    if (ev.pinEnabled && isValidPin(ev.pin)) {
      eventPinMap[ev.id] = hashPinOffline(ev.pin);
    } else if (ev.pinEnabled && ev.pinHash) {
      eventPinMap[ev.id] = ev.pinHash;
    }
  }

  const lyriaTrack = config.features.ambientMusic ? resolveMusicTrack(config.musicPreset) : null;
  const lyriaAudioUrl = config.customMusicUrl?.trim()
    ? config.customMusicUrl.startsWith("/invite/")
      ? `https://navigatorslab.com${config.customMusicUrl}`
      : `https://navigatorslab.com/invite${config.customMusicUrl}`
    : lyriaTrack
    ? `https://navigatorslab.com/invite${lyriaTrack.src}`
    : "";

  const safeData = escapeJsonForHtmlScript({
    eventDateIso: config.eventDateIso,
    icsRaw,
    venueCopy: [config.venueName, config.venueAddress].filter(Boolean).join(", "),
    headline: config.headline,
    musicPreset: config.features.ambientMusic ? config.musicPreset : "none",
    musicUrl: lyriaAudioUrl,
    musicVolume: config.musicVolume ?? 0.68,
    musicStartMuted: Boolean(config.musicStartMuted),
    musicTitle: config.customMusicUrl?.trim() ? "Custom Soundtrack" : lyriaTrack?.title ?? "",
    rsvpEmail: config.rsvpEmailFallback,
    layoutTarget: config.layoutTarget,
    eventsCount: config.events.length,
    invitePinHash,
    eventPinMap,
  });

  const eventsHtml = config.events
    .map((ev, i) => {
      const hasEvPin = Boolean(eventPinMap[ev.id]);
      const unlockedInner = `
        ${ev.imageUrl ? `<img src="${escapeHtml(absAsset(ev.imageUrl))}" alt="${escapeHtml(ev.title)}" style="width:calc(100% + 32px);margin:-20px -16px 8px;height:96px;object-fit:cover;border-radius:18px 18px 0 0" loading="lazy" />` : ""}
        <div class="deck-meta">${escapeHtml(ev.dateLabel)}${ev.timeLabel ? ` · ${escapeHtml(ev.timeLabel)}` : ""}</div>
        <h4>${escapeHtml(ev.title)}</h4>
        ${ev.venue ? `<div class="deck-venue">${escapeHtml(ev.venue)}</div>` : ""}
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-top:6px">
          ${
            ev.dressCode
              ? `<div class="dress-pill"><span class="dress-dot" style="background:${escapeHtml(ev.dressColor)}"></span><span>${escapeHtml(ev.dressCode)}</span></div>`
              : ""
          }
          <a class="dress-pill" style="text-decoration:none;background:#0f172a;color:#fff" href="${escapeHtml(buildEventMapsUrl(ev.venue || config.venueName, config.venueAddress, ev.mapsUrl))}" target="_blank" rel="nofollow noopener noreferrer">Map ↗</a>
        </div>`;

      return `
      <article class="deck-card" data-idx="${i}" data-ev-id="${escapeHtml(ev.id)}" style="background:${escapeHtml(ev.cardBg)};color:${escapeHtml(ev.cardInk)}">
        ${
          hasEvPin
            ? `<div class="ev-lock-box" data-ev-lock="${escapeHtml(ev.id)}">
                <div class="deck-meta">${escapeHtml(ev.dateLabel)} · PIN REQUIRED</div>
                <h4>${escapeHtml(ev.title)}</h4>
                <div class="deck-venue">${escapeHtml(ev.pinHint || "Enter this event's PIN to reveal details")}</div>
                <form class="ev-pin-form" data-ev-form="${escapeHtml(ev.id)}">
                  <input class="ev-pin-in" type="password" maxlength="12" placeholder="EVENT PIN" aria-label="PIN for ${escapeHtml(ev.title)}" />
                  <button type="submit" class="ev-pin-btn">Unlock</button>
                </form>
                <div class="ev-pin-err" data-ev-err="${escapeHtml(ev.id)}"></div>
              </div>
              <div class="ev-secret-body" data-ev-body="${escapeHtml(ev.id)}" style="display:none;width:100%">${unlockedInner}</div>`
            : unlockedInner
        }
      </article>`;
    })
    .join("");

  const photosHtml = config.storyPhotos
    .map(
      (photo, idx) => `
      <figure class="story-arch">
        ${
          photo.imageUrl
            ? `<img src="${escapeHtml(absAsset(photo.imageUrl))}" alt="${escapeHtml(photo.caption || `Story ${idx + 1}`)}" loading="lazy" />`
            : `<div class="story-fallback"></div>`
        }
        ${
          photo.caption || photo.subtitle
            ? `<figcaption><strong>${escapeHtml(photo.caption)}</strong><span>${escapeHtml(photo.subtitle)}</span></figcaption>`
            : ""
        }
      </figure>`
    )
    .join("");

  const layoutClass =
    config.layoutTarget === "mobile"
      ? "layout-mobile"
      : config.layoutTarget === "desktop"
      ? "layout-desktop"
      : "layout-auto";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>${escapeHtml(config.headline)} — ${escapeHtml(config.occasion)}</title>
<meta name="description" content="${escapeHtml(invitePinHash ? "Private PIN-protected invitation" : `${config.invitationLine} · ${dateParts.fullLine} at ${config.venueName}`)}" />
<style>
:root{--cover-bg:${escapeHtml(coverBg)};--cover-alt:${escapeHtml(p.coverBgAlt)};--cover-ink:${escapeHtml(p.coverInk)};--primary:${escapeHtml(primary)};--accent:${escapeHtml(accent)};--accent-soft:${escapeHtml(p.accentSoft)};--surface:${escapeHtml(surface)};--card:${escapeHtml(p.surfaceCard)};--ink:${escapeHtml(ink)};--muted:${escapeHtml(p.inkMuted)};--border:${escapeHtml(p.border)};--display:Georgia,'Times New Roman',serif;--body:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;}
*{box-sizing:border-box}html,body{margin:0;padding:0;background:var(--surface);color:var(--ink);font-family:var(--body);-webkit-font-smoothing:antialiased}
.pin-gate{position:fixed;inset:0;z-index:70;display:flex;align-items:center;justify-content:center;padding:20px;background:radial-gradient(circle at 50% 30%,var(--cover-bg),var(--cover-alt));color:var(--cover-ink)}
.pin-gate.is-hidden{display:none}
.pin-card{width:min(380px,100%);border-radius:22px;padding:30px 24px;border:1.5px solid rgba(255,255,255,.26);background:rgba(0,0,0,.22);text-align:center;box-shadow:0 28px 60px rgba(0,0,0,.45)}
.pin-card h1{font-family:var(--display);font-size:2rem;margin:8px 0}
.pin-input{width:100%;padding:12px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.94);color:#0f172a;font:700 1.05rem ui-monospace,monospace;letter-spacing:.22em;text-align:center;text-transform:uppercase;margin:12px 0 8px}
.pin-btn{width:100%;padding:12px;border-radius:999px;border:none;background:linear-gradient(135deg,#f7e2aa,#cfa049);color:#0f172a;font-weight:700;letter-spacing:.14em;text-transform:uppercase;cursor:pointer}
.pin-err{color:#fecaca;font-size:.78rem;min-height:18px;margin-bottom:6px;font-weight:600}
.ev-lock-box{width:100%;display:flex;flex-direction:column;align-items:center;gap:8px;justify-content:center;margin:auto 0}
.ev-pin-form{display:flex;gap:6px;width:100%;margin-top:4px}
.ev-pin-in{flex:1;min-width:0;padding:7px 8px;border-radius:9px;border:1px solid rgba(15,23,42,.22);background:rgba(255,255,255,.94);color:#0f172a;font:700 .8rem ui-monospace,monospace;text-align:center;text-transform:uppercase}
.ev-pin-btn{padding:7px 11px;border-radius:9px;border:none;background:#0f172a;color:#fff;font-size:.72rem;font-weight:700;cursor:pointer}
.ev-pin-err{font-size:.7rem;color:#b91c1c;font-weight:600}
.cover{position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;padding:20px;background:radial-gradient(circle at 50% 30%,var(--cover-bg),var(--cover-alt));color:var(--cover-ink);transition:opacity .7s ease,transform .8s ease;perspective:1200px}
.cover.is-open{opacity:0;pointer-events:none;transform:scale(1.06)}
.cover-card{width:min(350px,92%);aspect-ratio:9/14;border-radius:18px;border:1.5px solid rgba(255,255,255,.28);background:linear-gradient(155deg,var(--cover-bg),var(--cover-alt));box-shadow:0 28px 60px rgba(0,0,0,.44);padding:34px 24px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;text-align:center;cursor:pointer;transform-origin:left center;transition:transform .85s cubic-bezier(.22,1,.36,1)}
.cover.is-opening .cover-card{transform:rotateY(-105deg)}
.crest{width:96px;height:96px;border-radius:999px;border:1.4px solid currentColor;display:grid;place-items:center;font-family:var(--display);font-size:1.4rem;letter-spacing:.08em}
.cover h1{font-family:var(--display);font-size:2.1rem;font-weight:600;margin:8px 0}
.kicker{font-size:.7rem;letter-spacing:.22em;text-transform:uppercase;opacity:.82}
.cta-pill{padding:11px 22px;border-radius:999px;border:1px solid currentColor;background:rgba(255,255,255,.08);color:inherit;font-size:.74rem;letter-spacing:.2em;text-transform:uppercase;cursor:pointer}
main.shell{width:100%;max-width:470px;margin:0 auto;padding:20px 16px 80px;display:flex;flex-direction:column;gap:24px}
@media (min-width:900px){body.layout-auto main.shell,body.layout-desktop main.shell{max-width:1100px;display:grid;grid-template-columns:minmax(340px,420px) minmax(0,1fr);gap:34px;padding:36px 28px 84px;align-items:start}body.layout-auto .hero-col,body.layout-desktop .hero-col{position:sticky;top:28px}}
.sections-col{display:flex;flex-direction:column;gap:24px}
.arch-hero{border-radius:210px 210px 24px 24px;padding:44px 24px 32px;background:var(--card);border:1.5px solid var(--border);text-align:center;box-shadow:0 16px 40px rgba(0,0,0,.07);position:relative;overflow:hidden}
.arch-hero h2{font-family:var(--display);font-size:2.35rem;color:var(--primary);margin:8px 0;line-height:1.1}
.arch-hero .amp{font-family:var(--display);font-style:italic;font-size:1.5rem;color:var(--accent);display:block}
.muted{font-size:.82rem;color:var(--muted);line-height:1.5}
.card{background:var(--card);border:1px solid var(--border);border-radius:22px;padding:24px 20px;text-align:center;box-shadow:0 12px 30px rgba(0,0,0,.06);position:relative}
.card h3{font-family:var(--display);font-size:1.8rem;color:var(--primary);margin:4px 0 12px}
.rod{width:88%;height:14px;margin:0 auto;border-radius:999px;background:linear-gradient(180deg,#fae8b8,#c8963e,#8f641e)}
.scroll-body{width:82%;margin:0 auto;overflow:hidden;border:1px solid var(--border);border-top:none;border-radius:0 0 16px 16px;background:var(--surface);transition:max-height .45s ease,padding .4s ease}
.scroll-day{font-family:var(--display);font-size:3rem;font-weight:700;color:var(--primary);line-height:1}
.tassel-btn{border:none;background:transparent;cursor:grab;display:inline-flex;flex-direction:column;align-items:center;padding:0 18px 6px;touch-action:none}
.tassel-cord{width:3px;height:26px;background:var(--primary)}.tassel-knot{width:15px;height:15px;border-radius:999px;background:#cfa049}.tassel-skirt{width:24px;height:40px;background:var(--primary);clip-path:polygon(22% 0,78% 0,100% 100%,0 100%)}
.cd-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:16px 0}
.cd-cell{padding:10px 6px;border-radius:12px;background:var(--surface);border:1px solid var(--border)}
.cd-cell b{display:block;font-family:var(--display);font-size:1.5rem;color:var(--primary)}.cd-cell span{font-size:.62rem;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
.btn-row{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin-top:10px}
.btn-p,.btn-o{padding:11px 18px;border-radius:999px;font-size:.76rem;font-weight:600;letter-spacing:.08em;text-transform:uppercase;text-decoration:none;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
.btn-p{background:var(--primary);color:${theme.isDarkBody ? "#0B1528" : "#FFFFFF"};border:none}
.btn-o{background:transparent;color:var(--ink);border:1px solid var(--border)}
.deck-wrap{position:relative;height:292px;margin:12px 0;user-select:none}
.deck-card{position:absolute;top:6px;left:50%;width:min(276px,82%);min-height:264px;padding:20px 16px;border-radius:20px;box-shadow:0 16px 32px rgba(0,0,0,.14);display:flex;flex-direction:column;align-items:center;justify-content:space-between;transition:transform .4s ease,opacity .35s ease;cursor:pointer;overflow:hidden}
.deck-card h4{font-family:var(--display);font-size:1.6rem;margin:6px 0}.deck-meta{font-size:.75rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase}.deck-venue{font-size:.8rem;opacity:.85}
.dress-pill{display:inline-flex;align-items:center;gap:7px;padding:6px 12px;border-radius:999px;background:rgba(255,255,255,.85);color:#1f2937;font-size:.74rem;font-weight:600}
.dress-dot{width:12px;height:12px;border-radius:999px}
.story-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:12px}
.story-arch{margin:0;position:relative;border-radius:999px 999px 14px 14px;overflow:hidden;aspect-ratio:3/4;border:1.5px solid var(--border);background:var(--surface)}
.story-arch img,.story-fallback{width:100%;height:100%;object-fit:cover;display:block}
.story-fallback{background:linear-gradient(155deg,var(--cover-bg),var(--accent))}
.story-arch figcaption{position:absolute;inset:auto 0 0 0;padding:18px 8px 10px;background:linear-gradient(180deg,transparent,rgba(0,0,0,.72));color:#fff;font-size:.74rem}
.story-arch figcaption strong{display:block;font-family:var(--display);font-size:1rem}
.highlight{border-radius:22px;padding:28px 22px;background:linear-gradient(145deg,var(--cover-bg),var(--cover-alt));color:var(--cover-ink);text-align:center}
.highlight h3{font-family:var(--display);font-size:1.95rem;margin:6px 0}
.input{width:100%;padding:11px 14px;border-radius:12px;border:1px solid var(--border);background:var(--surface);color:var(--ink);font:inherit;font-size:.88rem;margin-bottom:10px}
.fab{position:fixed;right:16px;bottom:18px;z-index:40;height:42px;padding:0 14px;border-radius:999px;border:1px solid var(--border);background:var(--card);color:var(--primary);box-shadow:0 10px 24px rgba(0,0,0,.16);cursor:pointer;font-weight:600;font-size:.74rem}
footer{text-align:center;font-size:.76rem;color:var(--muted)}footer a{color:var(--primary);font-weight:600;text-decoration:none}
</style>
</head>
<body class="${layoutClass}">
${
  invitePinHash
    ? `<div class="pin-gate" id="pinGate">
  <div class="pin-card">
    <div class="kicker">${escapeHtml(config.occasion)} · PIN REQUIRED</div>
    <h1>${escapeHtml(config.headline)}</h1>
    ${config.accessControl.invitePinHint ? `<p style="font-size:.8rem;opacity:.88">Hint: ${escapeHtml(config.accessControl.invitePinHint)}</p>` : ""}
    <form id="invitePinForm">
      <input class="pin-input" id="invitePinInput" type="password" maxlength="12" placeholder="ENTER PIN" required />
      <div class="pin-err" id="invitePinErr"></div>
      <button type="submit" class="pin-btn">Unlock Invitation</button>
    </form>
  </div>
</div>`
    : ""
}
${
  config.features.coverReveal
    ? `<div class="cover" id="coverGate">
  <div class="cover-card" id="openCoverBtn" role="button" tabindex="0">
    <div class="crest">${escapeHtml(config.monogram || "✦")}</div>
    <div>
      <div class="kicker">${escapeHtml(config.occasion)}</div>
      <h1>${escapeHtml(config.headline)}</h1>
      <div class="kicker">${escapeHtml(config.coverSubtitle)}</div>
    </div>
    <span class="cta-pill">${escapeHtml(config.coverCta || "TAP TO OPEN")}</span>
  </div>
</div>`
    : ""
}

<main class="shell">
  <div class="hero-col">
    <section class="arch-hero">
      ${
        config.bilingual?.enabled && config.bilingual.secondaryHeader
          ? `<div dir="${escapeHtml(config.bilingual.dir)}" style="font-size:1.25rem;font-weight:700;color:var(--primary);margin-bottom:8px">${escapeHtml(config.bilingual.secondaryHeader)}</div>`
          : ""
      }
      <div class="kicker">${escapeHtml(config.eyebrow)}</div>
      ${
        config.partnerOne && config.partnerTwo
          ? `<h2>${escapeHtml(config.partnerOne)}</h2><p class="muted">${escapeHtml(config.partnerOneParents)}</p><span class="amp">&amp;</span><h2>${escapeHtml(config.partnerTwo)}</h2><p class="muted">${escapeHtml(config.partnerTwoParents)}</p>`
          : `<h2>${escapeHtml(config.headline)}</h2>`
      }
      <p style="font-family:var(--display);font-style:italic;font-size:1.1rem">${escapeHtml(config.invitationLine)}</p>
      <div class="kicker" style="margin-top:16px">${escapeHtml(dateParts.fullLine)} · ${escapeHtml(config.venueName)}</div>
    </section>
  </div>

  <div class="sections-col">
    <section class="card">
      <div class="kicker">SAVE THE DATE</div>
      <h3>${escapeHtml(config.revealTitle)}</h3>
      <div class="rod"></div>
      <div class="scroll-body" id="scrollBody" style="max-height:${config.features.tasselPull ? "34px;padding:8px 14px" : "240px;padding:20px 14px"}">
        <div class="kicker">${escapeHtml(dateParts.weekday)}</div>
        <div class="scroll-day">${escapeHtml(dateParts.day)}</div>
        <div style="font-family:var(--display);font-size:1.45rem">${escapeHtml(dateParts.month)} ${escapeHtml(dateParts.year)}</div>
        <div class="muted" style="margin-top:6px">${escapeHtml(config.ceremonyNote || `${dateParts.time} · ${config.venueName}`)}</div>
      </div>
      ${
        config.features.tasselPull
          ? `<button type="button" class="tassel-btn" id="tasselBtn" aria-label="Pull or tap tassel to reveal date"><span class="tassel-cord"></span><span class="tassel-knot"></span><span class="tassel-skirt"></span></button><div class="muted" id="tasselHint">${escapeHtml(config.revealSubtitle)}</div>`
          : ""
      }
      ${
        config.features.countdown
          ? `<div class="cd-grid"><div class="cd-cell"><b id="cdD">0</b><span>Days</span></div><div class="cd-cell"><b id="cdH">00</b><span>Hrs</span></div><div class="cd-cell"><b id="cdM">00</b><span>Min</span></div><div class="cd-cell"><b id="cdS">00</b><span>Sec</span></div></div>`
          : ""
      }
      ${
        config.features.addToCalendar
          ? `<div class="btn-row"><button type="button" class="btn-p" id="icsBtn">Add to Calendar (.ics)</button><a class="btn-o" href="${escapeHtml(googleCalUrl)}" target="_blank" rel="noopener noreferrer">Google Calendar</a></div>`
          : ""
      }
    </section>

    ${
      config.features.eventsDeck && config.events.length > 0
        ? `<section class="card">
      <div class="kicker">SWIPE THROUGH THE CELEBRATIONS</div>
      <h3>${escapeHtml(config.eventsHeading)}</h3>
      <div class="deck-wrap" id="deckWrap">${eventsHtml}</div>
      ${config.events.length > 1 ? `<div class="btn-row"><button type="button" class="btn-o" id="prevEv">← Prev</button><button type="button" class="btn-o" id="nextEv">Next →</button></div>` : ""}
    </section>`
        : ""
    }

    ${
      config.features.photoStory && config.storyPhotos.length > 0
        ? `<section class="card"><div class="kicker">MOMENTS</div><h3>${escapeHtml(config.storyHeading)}</h3><div class="story-grid">${photosHtml}</div></section>`
        : ""
    }

    ${
      config.features.highlightCard && config.highlightTitle
        ? `<section class="highlight"><div class="kicker">${escapeHtml(config.highlightEyebrow)}</div><h3>${escapeHtml(config.highlightTitle)}</h3><p>${escapeHtml(config.highlightDate)}</p><p style="font-size:.86rem;opacity:.88">${escapeHtml(config.highlightDetails)}</p>${config.highlightDressCode ? `<div class="kicker" style="margin-top:12px">Dress Code: ${escapeHtml(config.highlightDressCode)}</div>` : ""}</section>`
        : ""
    }

    ${
      config.features.venueMap
        ? `<section class="card">
      <div class="kicker">LOCATION &amp; DIRECTIONS</div>
      <h3>How to Reach</h3>
      ${
        config.mapDisplayMode === "embed"
          ? `<div style="width:100%;height:200px;border-radius:14px;overflow:hidden;border:1px solid var(--border);margin-bottom:12px"><iframe title="Google Maps" src="${escapeHtml(mapsEmbedUrl)}" style="width:100%;height:100%;border:0" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div>`
          : ""
      }
      <div style="font-family:var(--display);font-size:1.45rem;font-weight:600">${escapeHtml(config.venueName)}</div>
      <p class="muted">${escapeHtml(config.venueAddress)}</p>
      ${config.venueArrivalNote ? `<p class="muted" style="font-size:.76rem">${escapeHtml(config.venueArrivalNote)}</p>` : ""}
      <div class="btn-row">
        <a class="btn-p" href="${escapeHtml(mapsUrl)}" target="_blank" rel="nofollow noopener noreferrer">Google Maps</a>
        <a class="btn-o" href="${escapeHtml(appleMapsUrl)}" target="_blank" rel="nofollow noopener noreferrer">Apple Maps</a>
        <button type="button" class="btn-o" id="copyAddrBtn">Copy Address</button>
      </div>
    </section>`
        : ""
    }

    ${
      config.features.rsvpForm
        ? `<section class="card">
      <div class="kicker">RSVP</div>
      <h3>${escapeHtml(config.rsvpHeading)}</h3>
      <p class="muted">${escapeHtml(config.rsvpPrompt)}</p>
      <form id="rsvpForm">
        <input class="input" id="rsvpName" placeholder="Your full name" required maxlength="80" />
        <select class="input" id="rsvpStatus"><option value="accept">Joyfully Accepts</option><option value="decline">Regretfully Declines</option></select>
        <input class="input" id="rsvpNote" placeholder="Guests count & note (optional)" maxlength="240" />
        <button type="submit" class="btn-p">Send RSVP</button>
      </form>
      <div id="rsvpDone" class="muted" style="margin-top:10px;font-weight:600"></div>
    </section>`
        : ""
    }

    ${
      config.features.showBrandingFooter
        ? `<footer>Crafted with <a href="https://navigatorslab.com/invite/" target="_blank" rel="noopener noreferrer">InviteCraft · NavigatorsLab</a> — Open-Source Invitation Studio</footer>`
        : ""
    }
  </div>
</main>

${lyriaAudioUrl ? `<button type="button" class="fab" id="audioBtn" aria-label="Toggle soundtrack">♪ ${escapeHtml(config.customMusicUrl?.trim() ? "Custom Soundtrack" : lyriaTrack?.title || "Lyria Music")}</button>` : ""}

<script>
(function(){
  const DATA = ${safeData};
  const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  const rotr=(x,n)=>(x>>>n)|(x<<(32-n));
  function sha256(str){
    const b=new TextEncoder().encode(str),bl=b.length*8,tl=Math.ceil((b.length+9)/64)*64,p=new Uint8Array(tl);
    p.set(b);p[b.length]=0x80;const v=new DataView(p.buffer);v.setUint32(tl-8,Math.floor(bl/0x100000000),false);v.setUint32(tl-4,bl>>>0,false);
    let h0=0x6a09e667,h1=0xbb67ae85,h2=0x3c6ef372,h3=0xa54ff53a,h4=0x510e527f,h5=0x9b05688c,h6=0x1f83d9ab,h7=0x5be0cd19;
    const w=new Uint32Array(64);
    for(let o=0;o<tl;o+=64){
      for(let i=0;i<16;i++)w[i]=v.getUint32(o+i*4,false);
      for(let i=16;i<64;i++)w[i]=(w[i-16]+(rotr(w[i-15],7)^rotr(w[i-15],18)^(w[i-15]>>>3))+w[i-7]+(rotr(w[i-2],17)^rotr(w[i-2],19)^(w[i-2]>>>10)))>>>0;
      let a=h0,b0=h1,c=h2,d=h3,e=h4,f=h5,g=h6,h=h7;
      for(let i=0;i<64;i++){
        const t1=(h+(rotr(e,6)^rotr(e,11)^rotr(e,25))+((e&f)^(~e&g))+K[i]+w[i])>>>0;
        const t2=((rotr(a,2)^rotr(a,13)^rotr(a,22))+((a&b0)^(a&c)^(b0&c)))>>>0;
        h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b0;b0=a;a=(t1+t2)>>>0;
      }
      h0=(h0+a)>>>0;h1=(h1+b0)>>>0;h2=(h2+c)>>>0;h3=(h3+d)>>>0;h4=(h4+e)>>>0;h5=(h5+f)>>>0;h6=(h6+g)>>>0;h7=(h7+h)>>>0;
    }
    return [h0,h1,h2,h3,h4,h5,h6,h7].map(x=>x.toString(16).padStart(8,'0')).join('');
  }
  function verifyPin(pin, stored){
    const parts=(stored||'').split('$');
    if(parts.length!==3||parts[0]!=='sha256_v1')return false;
    return sha256('ic_pin_v1:'+parts[1]+':'+pin.trim().toUpperCase())===parts[2];
  }
  const pinForm=document.getElementById('invitePinForm');
  const pinGate=document.getElementById('pinGate');
  if(pinForm&&pinGate&&DATA.invitePinHash){
    pinForm.addEventListener('submit',(e)=>{
      e.preventDefault();
      const val=document.getElementById('invitePinInput').value;
      const err=document.getElementById('invitePinErr');
      if(verifyPin(val,DATA.invitePinHash)){ pinGate.classList.add('is-hidden'); }
      else if(err){ err.textContent='Incorrect PIN. Please check with the host.'; }
    });
  }
  document.querySelectorAll('.ev-pin-form').forEach((f)=>{
    f.addEventListener('click',(e)=>e.stopPropagation());
    f.addEventListener('submit',(e)=>{
      e.preventDefault();e.stopPropagation();
      const id=f.getAttribute('data-ev-form');
      const input=f.querySelector('input');
      const err=document.querySelector('[data-ev-err="'+id+'"]');
      const expected=DATA.eventPinMap&&DATA.eventPinMap[id];
      if(expected&&verifyPin(input.value,expected)){
        const lock=document.querySelector('[data-ev-lock="'+id+'"]');
        const body=document.querySelector('[data-ev-body="'+id+'"]');
        if(lock)lock.style.display='none';
        if(body)body.style.display='block';
      }else if(err){
        err.textContent='Incorrect event PIN';
      }
    });
  });
  const gate = document.getElementById('coverGate');
  const openBtn = document.getElementById('openCoverBtn');
  if (gate && openBtn) {
    const open = () => {
      gate.classList.add('is-opening');
      setTimeout(() => gate.classList.add('is-open'), 650);
    };
    openBtn.addEventListener('click', open);
    openBtn.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  }
  const tassel = document.getElementById('tasselBtn');
  const scrollBody = document.getElementById('scrollBody');
  const tasselHint = document.getElementById('tasselHint');
  if (tassel && scrollBody) {
    let startY = null, revealed = false;
    const reveal = () => {
      revealed = true;
      scrollBody.style.maxHeight = '250px';
      scrollBody.style.padding = '20px 14px';
      if (tasselHint) tasselHint.style.display = 'none';
    };
    tassel.addEventListener('click', reveal);
    tassel.addEventListener('pointerdown', (e) => { if (!revealed) { startY = e.clientY; tassel.setPointerCapture(e.pointerId); } });
    tassel.addEventListener('pointermove', (e) => { if (startY === null || revealed) return; const dy = Math.max(0, e.clientY - startY); if (dy > 60) reveal(); });
    tassel.addEventListener('pointerup', () => { startY = null; });
  }
  const cdD = document.getElementById('cdD');
  if (cdD) {
    const m = /^(\\d{4})-(\\d{2})-(\\d{2})T(\\d{2}):(\\d{2})$/.exec(DATA.eventDateIso);
    const target = m ? new Date(+m[1], +m[2]-1, +m[3], +m[4], +m[5]).getTime() : Date.now() + 86400000;
    const tick = () => {
      const d = Math.max(0, target - Date.now());
      cdD.textContent = String(Math.floor(d / 86400000));
      document.getElementById('cdH').textContent = String(Math.floor((d % 86400000) / 3600000)).padStart(2, '0');
      document.getElementById('cdM').textContent = String(Math.floor((d % 3600000) / 60000)).padStart(2, '0');
      document.getElementById('cdS').textContent = String(Math.floor((d % 60000) / 1000)).padStart(2, '0');
    };
    tick(); setInterval(tick, 1000);
  }
  const icsBtn = document.getElementById('icsBtn');
  if (icsBtn) {
    icsBtn.addEventListener('click', () => {
      const b = new Blob([DATA.icsRaw], { type: 'text/calendar;charset=utf-8' });
      const u = URL.createObjectURL(b); const a = document.createElement('a');
      a.href = u; a.download = 'invitation.ics'; a.click(); URL.revokeObjectURL(u);
    });
  }
  const copyBtn = document.getElementById('copyAddrBtn');
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      navigator.clipboard && navigator.clipboard.writeText(DATA.venueCopy).then(() => { copyBtn.textContent = 'Address Copied'; });
    });
  }
  const cards = Array.from(document.querySelectorAll('.deck-card'));
  let active = 0;
  const renderDeck = () => {
    const n = cards.length;
    cards.forEach((c, i) => {
      let off = i - active;
      if (off > n / 2) off -= n;
      if (off < -n / 2) off += n;
      const vis = Math.abs(off) <= 1;
      c.style.transform = 'translateX(calc(-50% + ' + (off * 112) + 'px)) scale(' + (off === 0 ? 1 : 0.86) + ') rotate(' + (off * 6) + 'deg)';
      c.style.opacity = vis ? (off === 0 ? '1' : '0.78') : '0';
      c.style.zIndex = off === 0 ? '10' : '5';
      c.style.pointerEvents = vis ? 'auto' : 'none';
    });
  };
  if (cards.length) {
    renderDeck();
    cards.forEach((c, i) => c.addEventListener('click', () => { active = i; renderDeck(); }));
    const prev = document.getElementById('prevEv'), next = document.getElementById('nextEv');
    if (prev) prev.addEventListener('click', () => { active = (active - 1 + cards.length) % cards.length; renderDeck(); });
    if (next) next.addEventListener('click', () => { active = (active + 1) % cards.length; renderDeck(); });
  }
  const form = document.getElementById('rsvpForm');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('rsvpName').value.trim();
      const st = document.getElementById('rsvpStatus').value;
      const note = document.getElementById('rsvpNote').value.trim();
      const done = document.getElementById('rsvpDone');
      if (DATA.rsvpEmail) {
        location.href = 'mailto:' + encodeURIComponent(DATA.rsvpEmail) + '?subject=' + encodeURIComponent('RSVP: ' + DATA.headline) + '&body=' + encodeURIComponent(name + ' — ' + st + (note ? '\\n' + note : ''));
      }
      if (done) done.textContent = 'Thank you, ' + name + '! Your response (' + (st === 'accept' ? 'Joyfully Accepts' : 'Declines') + ') has been noted.';
    });
  }
  const audioBtn = document.getElementById('audioBtn');
  if (audioBtn && DATA.musicUrl) {
    const audio = new Audio(DATA.musicUrl);
    audio.loop = true;
    audio.volume = typeof DATA.musicVolume === 'number' ? Math.max(0, Math.min(1, DATA.musicVolume)) : 0.68;
    let playing = false;
    const syncBtn = () => {
      audioBtn.textContent = (playing ? '❚❚ ' : '♪ ') + (DATA.musicTitle || 'Lyria Music');
    };
    audioBtn.addEventListener('click', () => {
      if (playing) { audio.pause(); playing = false; syncBtn(); }
      else { audio.play().then(() => { playing = true; syncBtn(); }).catch(() => { playing = false; syncBtn(); }); }
    });
  }
})();
</script>
</body>
</html>`;
}
