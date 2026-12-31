import {
  escapeHtml,
  escapeJsonForHtmlScript,
  type InviteConfig,
} from "../../shared/schema";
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
 * or on any static host (GitHub Pages, Netlify, Cloudflare Pages, local file)
 * with tactile cover reveal, pull-to-reveal silk tassel, swipeable festivities,
 * countdown, .ics download, route map, and auto-responsive Mobile + Desktop layouts.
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

  const safeData = escapeJsonForHtmlScript({
    eventDateIso: config.eventDateIso,
    icsRaw,
    venueCopy: [config.venueName, config.venueAddress].filter(Boolean).join(", "),
    headline: config.headline,
    musicPreset: config.features.ambientMusic ? config.musicPreset : "none",
    rsvpEmail: config.rsvpEmailFallback,
    layoutTarget: config.layoutTarget,
    eventsCount: config.events.length,
  });

  const eventsHtml = config.events
    .map(
      (ev, i) => `
      <article class="deck-card" data-idx="${i}" style="background:${escapeHtml(ev.cardBg)};color:${escapeHtml(ev.cardInk)}">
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
        </div>
      </article>`
    )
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
<meta name="description" content="${escapeHtml(config.invitationLine)} · ${escapeHtml(dateParts.fullLine)} at ${escapeHtml(config.venueName)}" />
<style>
:root{--cover-bg:${escapeHtml(coverBg)};--cover-alt:${escapeHtml(p.coverBgAlt)};--cover-ink:${escapeHtml(p.coverInk)};--primary:${escapeHtml(primary)};--accent:${escapeHtml(accent)};--accent-soft:${escapeHtml(p.accentSoft)};--surface:${escapeHtml(surface)};--card:${escapeHtml(p.surfaceCard)};--ink:${escapeHtml(ink)};--muted:${escapeHtml(p.inkMuted)};--border:${escapeHtml(p.border)};--display:Georgia,'Times New Roman',serif;--body:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;}
*{box-sizing:border-box}html,body{margin:0;padding:0;background:var(--surface);color:var(--ink);font-family:var(--body);-webkit-font-smoothing:antialiased}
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
.deck-wrap{position:relative;height:256px;margin:12px 0;user-select:none}
.deck-card{position:absolute;top:6px;left:50%;width:min(264px,80%);min-height:228px;padding:20px 16px;border-radius:20px;box-shadow:0 16px 32px rgba(0,0,0,.14);display:flex;flex-direction:column;align-items:center;justify-content:space-between;transition:transform .4s ease,opacity .35s ease;cursor:pointer}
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
.fab{position:fixed;right:16px;bottom:18px;z-index:40;width:46px;height:46px;border-radius:999px;border:1px solid var(--border);background:var(--card);color:var(--primary);box-shadow:0 10px 24px rgba(0,0,0,.16);cursor:pointer;font-weight:700}
footer{text-align:center;font-size:.76rem;color:var(--muted)}footer a{color:var(--primary);font-weight:600;text-decoration:none}
</style>
</head>
<body class="${layoutClass}">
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
    <button type="button" class="cta-pill">${escapeHtml(config.coverCta || "TAP TO OPEN")}</button>
  </div>
</div>`
    : ""
}

<main class="shell">
  <div class="hero-col">
    <section class="arch-hero">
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

${config.features.ambientMusic && config.musicPreset !== "none" ? `<button type="button" class="fab" id="audioBtn" aria-label="Toggle music">♪</button>` : ""}

<script>
(function(){
  const DATA = ${safeData};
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
  if (audioBtn && DATA.musicPreset !== 'none') {
    let ctx = null, iv = null, step = 0;
    const notes = [293.66, 369.99, 440, 587.33, 659.25, 587.33, 440, 329.63];
    const play = () => {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = notes[step++ % notes.length];
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.4);
      o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 1.45);
    };
    audioBtn.addEventListener('click', () => {
      if (iv) { clearInterval(iv); iv = null; audioBtn.textContent = '♪'; }
      else { play(); iv = setInterval(play, 720); audioBtn.textContent = '❚❚'; }
    });
  }
})();
</script>
</body>
</html>`;
}
