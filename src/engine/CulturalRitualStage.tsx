import React, { useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import type { RitualTypeId } from "../../shared/schema";

export interface CulturalRitualStageProps {
  ritualType: RitualTypeId;
  ritualPrompt?: string;
  revealed: boolean;
  onComplete: () => void;
  resetKey: number;
  dateParts: {
    weekday: string;
    day: string;
    month: string;
    year: string;
    time: string;
  };
  ceremonyNote: string;
  venueName: string;
}

const BURST_DOTS = Array.from({ length: 18 }, (_, i) => {
  const angle = (i / 18) * Math.PI * 2;
  const radius = 58 + (i % 3) * 32;
  const colors = ["#E11D48", "#D9B061", "#F59E0B", "#EC4899", "#10B981", "#38BDF8"];
  return {
    id: i,
    bx: `${Math.round(Math.cos(angle) * radius)}px`,
    by: `${Math.round(Math.sin(angle) * radius - 22)}px`,
    bg: colors[i % colors.length] ?? "#D9B061",
  };
});

const SEDER_ITEMS = [
  { id: "karpas", hebrew: "כרפס", label: "Karpas", meaning: "Spring rebirth & hope" },
  { id: "charoset", hebrew: "חרוסת", label: "Charoset", meaning: "Sweetness of freedom" },
  { id: "maror", hebrew: "מרור", label: "Maror", meaning: "Remembrance & resilience" },
  { id: "matzah", hebrew: "מצה", label: "Matzah", meaning: "Bread of swift liberation" },
];

const LAAVAN_STEPS = [
  { num: 1, title: "1st Laav", theme: "Dharma & Righteousness" },
  { num: 2, title: "2nd Laav", theme: "Devotion & Reverence" },
  { num: 3, title: "3rd Laav", theme: "Detachment & Love" },
  { num: 4, title: "4th Laav", theme: "Eternal Spiritual Union" },
];

const DREIDEL_FACES = [
  { letter: "נ", name: "Nun — Miracle" },
  { letter: "ג", name: "Gimel — Great" },
  { letter: "ה", name: "Hei — Happened" },
  { letter: "ש", name: "Shin — There" },
];

export const CulturalRitualStage: React.FC<CulturalRitualStageProps> = ({
  ritualType,
  ritualPrompt,
  revealed,
  onComplete,
  resetKey,
  dateParts,
  ceremonyNote,
  venueName,
}) => {
  const [progress, setProgress] = useState(revealed ? 1 : 0);
  const [showBurst, setShowBurst] = useState(false);

  // Per-ritual interactive states
  const [sunsetPct, setSunsetPct] = useState(revealed ? 100 : 12);
  const [clearedClouds, setClearedClouds] = useState<number[]>(revealed ? [0, 1, 2] : []);
  const [litCandles, setLitCandles] = useState<number[]>(revealed ? [0, 1, 2] : []);
  const [stefanaStep, setStefanaStep] = useState(revealed ? 3 : 0);
  const [menorahLit, setMenorahLit] = useState<number[]>(revealed ? [0, 1, 2, 3, 4, 5, 6, 7] : []);
  const [dreidelIdx, setDreidelIdx] = useState(0);
  const [sederExplored, setSederExplored] = useState<string[]>(revealed ? ["karpas", "charoset", "maror"] : []);
  const [activeSederNote, setActiveSederNote] = useState("");
  const [diyasLit, setDiyasLit] = useState<number[]>(revealed ? [0, 1, 2, 3, 4] : []);
  const [laavanDone, setLaavanDone] = useState<number[]>(revealed ? [1, 2, 3, 4] : []);
  const [sugarRubs, setSugarRubs] = useState(revealed ? 4 : 0);
  const [teaFill, setTeaFill] = useState(revealed ? 100 : 0);
  const [lotusStage, setLotusStage] = useState(revealed ? 3 : 0);
  const [fiestaTaps, setFiestaTaps] = useState(revealed ? 3 : 0);
  const [holoCharge, setHoloCharge] = useState(revealed ? 100 : 0);
  const [torahOpen, setTorahOpen] = useState(revealed ? 100 : 10);
  const [animeStamped, setAnimeStamped] = useState(revealed);
  const [envelopeUnsealed, setEnvelopeUnsealed] = useState(revealed);

  const tasselStartY = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (resetKey > 0) {
      setProgress(0);
      setSunsetPct(12);
      setClearedClouds([]);
      setLitCandles([]);
      setStefanaStep(0);
      setMenorahLit([]);
      setSederExplored([]);
      setActiveSederNote("");
      setDiyasLit([]);
      setLaavanDone([]);
      setSugarRubs(0);
      setTeaFill(0);
      setLotusStage(0);
      setFiestaTaps(0);
      setHoloCharge(0);
      setTorahOpen(10);
      setAnimeStamped(false);
      setEnvelopeUnsealed(false);
    }
  }, [resetKey, ritualType]);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current !== null) window.clearInterval(holdTimerRef.current);
    };
  }, []);

  const triggerComplete = () => {
    setProgress(1);
    if (!revealed) {
      onComplete();
      setShowBurst(true);
      window.setTimeout(() => setShowBurst(false), 1400);
    }
  };

  const renderDateRevealCard = (blessingLine?: string) => (
    <div className={`ic-ritual-reveal-box ${revealed ? "is-open" : ""}`}>
      {blessingLine && <div className="ic-ritual-blessing">{blessingLine}</div>}
      <div className="ic-section-kicker">{dateParts.weekday}</div>
      <div className="ic-scroll-date-day">{dateParts.day}</div>
      <div className="ic-scroll-date-month">
        {dateParts.month} {dateParts.year}
      </div>
      <div className="ic-scroll-ceremony">
        {ceremonyNote || `${dateParts.time} · ${venueName}`}
      </div>
    </div>
  );

  // 1. RAMADAN IFTAR SUNSET & FANOUS LANTERNS
  if (ritualType === "ramadan-iftar-sunset") {
    const duskRatio = sunsetPct / 100;
    const isMaghrib = sunsetPct >= 86 || revealed;
    return (
      <div className="ic-ritual-stage">
        <div
          className="ic-ritual-scene ic-ramadan-sky"
          style={{
            background: `linear-gradient(180deg, rgba(${Math.round(45 - duskRatio * 34)},${Math.round(35 - duskRatio * 18)},${Math.round(78 - duskRatio * 14)},1) 0%, rgba(${Math.round(217 - duskRatio * 180)},${Math.round(119 - duskRatio * 74)},${Math.round(46 + duskRatio * 38)},1) 100%)`,
          }}
        >
          <svg viewBox="0 0 320 140" className="ic-ritual-svg" aria-hidden="true">
            {/* Setting Sun descending behind mosque dome */}
            <circle cx="160" cy={28 + duskRatio * 92} r="22" fill="#FDE047" opacity={Math.max(0.12, 1 - duskRatio * 0.8)} />
            {/* Hilal Crescent & Stars emerging at Maghrib */}
            <g opacity={Math.max(0, (duskRatio - 0.35) * 1.6)}>
              <path d="M258 20 A16 16 0 1 0 258 50 A12 12 0 1 1 258 20 Z" fill="#FEF08A" />
              <circle cx="62" cy="24" r="1.8" fill="#FEF9C3" />
              <circle cx="105" cy="16" r="1.5" fill="#FEF9C3" />
              <circle cx="218" cy="28" r="1.6" fill="#FEF9C3" />
            </g>
            {/* Glowing Fanous Lanterns igniting at sunset */}
            {[64, 160, 256].map((lx, idx) => (
              <g key={lx} opacity={isMaghrib ? 1 : 0.32 + duskRatio * 0.55}>
                <line x1={lx} y1="0" x2={lx} y2={idx === 1 ? 26 : 18} stroke="#FDE68A" strokeWidth="1.2" />
                {isMaghrib && <circle cx={lx} cy={idx === 1 ? 42 : 34} r="18" fill="#FDE047" opacity="0.28" />}
                <polygon
                  points={`${lx},${idx === 1 ? 26 : 18} ${lx + 9},${idx === 1 ? 37 : 29} ${lx + 6},${idx === 1 ? 52 : 44} ${lx},${idx === 1 ? 58 : 50} ${lx - 6},${idx === 1 ? 52 : 44} ${lx - 9},${idx === 1 ? 37 : 29}`}
                  fill={isMaghrib ? "#FCD34D" : "#92400E"}
                  stroke="#FEF08A"
                  strokeWidth="1"
                />
              </g>
            ))}
            {/* Mosque Dome Horizon Silhouette */}
            <path d="M0 140 V110 H52 Q72 86 92 110 H122 Q160 66 198 110 H228 Q248 86 268 110 H320 V140 Z" fill="#06211A" />
          </svg>
          <div className="ic-ramadan-status">
            {isMaghrib
              ? "☾ Maghrib Time · Dates, Water & Warm Fanous Glow"
              : `Fast Progress · ${sunsetPct}% toward Maghrib Sunset`}
          </div>
        </div>
        <label className="ic-ritual-slider-wrap">
          <span>{ritualPrompt || "Slide the sun to Maghrib sunset to light the lanterns & break the fast"}</span>
          <input
            type="range"
            min={0}
            max={100}
            value={isMaghrib ? 100 : sunsetPct}
            onChange={(e) => {
              const v = Number(e.target.value);
              setSunsetPct(v);
              if (v >= 86) triggerComplete();
            }}
          />
        </label>
        {isMaghrib && renderDateRevealCard("Ramadan Kareem · Break the Fast with Dates & Fellowship")}
        {showBurst && <BurstOverlay />}
      </div>
    );
  }

  // 2. EID HILAL CRESCENT SIGHTING
  if (ritualType === "eid-crescent-sighting") {
    const done = clearedClouds.length >= 3 || revealed;
    return (
      <div className="ic-ritual-stage">
        <div className="ic-ritual-scene ic-eid-sky">
          <div className={`ic-eid-moon ${done ? "is-sighted" : ""}`}>☾</div>
          {!done && (
            <div className="ic-cloud-row">
              {[0, 1, 2].map((idx) => {
                const gone = clearedClouds.includes(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    className={`ic-cloud-btn ${gone ? "is-cleared" : ""}`}
                    onClick={() => {
                      const next = Array.from(new Set([...clearedClouds, idx]));
                      setClearedClouds(next);
                      if (next.length >= 3) triggerComplete();
                    }}
                  >
                    ☁
                  </button>
                );
              })}
            </div>
          )}
          <div className="ic-ritual-hint-inline">
            {done
              ? "✦ The New Hilal Crescent Is Sighted — Eid Mubarak!"
              : ritualPrompt || `Tap the twilight clouds (${clearedClouds.length}/3) to sight the Eid crescent`}
          </div>
        </div>
        {done && renderDateRevealCard("Eid Mubarak · TaqabbalAllahu Minna Wa Minkum")}
        {showBurst && <BurstOverlay />}
      </div>
    );
  }

  // 3. NIKAH COVENANT SEAL & ROSEWATER
  if (ritualType === "nikah-covenant-seal") {
    const done = progress >= 1 || revealed;
    return (
      <div className="ic-ritual-stage">
        <div className="ic-ritual-interactive-row">
          <button
            type="button"
            className={`ic-medallion-btn ${done ? "is-done" : ""}`}
            onClick={triggerComplete}
          >
            <span className="ic-medallion-ring" />
            <span className="ic-medallion-core">{done ? "✦" : "بِسْمِ اللَّهِ"}</span>
          </button>
          <p className="ic-ritual-caption">
            {done
              ? "Covenant Unsealed · Showered with Rosewater & Jasmine"
              : ritualPrompt || "Tap the Emerald Covenant Seal to unveil the Nikah & Walima date"}
          </p>
        </div>
        {done && renderDateRevealCard("BarakAllahu Lakuma · Blessings Upon This Union")}
        {showBurst && <BurstOverlay />}
      </div>
    );
  }

  // 4. CATHEDRAL SANCTUARY UNITY / PASCHAL CANDLES
  if (ritualType === "cathedral-unity-candle") {
    const done = litCandles.length >= 3 || revealed;
    const candleLabels = ["Family Taper", "Unity Candle", "Family Taper"];
    return (
      <div className="ic-ritual-stage">
        <div className={`ic-ritual-scene ic-candles-stage ${done ? "is-radiant" : ""}`}>
          <div className="ic-candles-row">
            {[0, 1, 2].map((idx) => {
              const isLit = litCandles.includes(idx) || done;
              return (
                <button
                  key={idx}
                  type="button"
                  className={`ic-candle-btn ${idx === 1 ? "is-center" : ""} ${isLit ? "is-lit" : ""}`}
                  onClick={() => {
                    const next = Array.from(new Set([...litCandles, idx]));
                    setLitCandles(next);
                    if (next.length >= 3) triggerComplete();
                  }}
                >
                  <span className="ic-flame" aria-hidden="true" />
                  <span className="ic-wax-pillar" />
                  <span className="ic-candle-lbl">{candleLabels[idx]}</span>
                </button>
              );
            })}
          </div>
          <div className="ic-ritual-hint-inline">
            {done
              ? "✦ Sanctuary Candles Lit in Grace & Fellowship"
              : ritualPrompt || `Tap each candle (${litCandles.length}/3) to kindle the sanctuary light`}
          </div>
        </div>
        {done && renderDateRevealCard("May Light & Blessing Guide This Sacred Day")}
        {showBurst && <BurstOverlay />}
      </div>
    );
  }

  // 5. ORTHODOX TWIN STEFANA CROWNS (3× CEREMONIAL EXCHANGE)
  if (ritualType === "orthodox-stefana-crowns") {
    const done = stefanaStep >= 3 || revealed;
    return (
      <div className="ic-ritual-stage">
        <div className="ic-ritual-scene ic-stefana-scene">
          <div className={`ic-stefana-pair step-${done ? 3 : stefanaStep}`}>
            <span className="ic-stefana-crown is-left">♛</span>
            <span className="ic-stefana-ribbon" />
            <span className="ic-stefana-crown is-right">♛</span>
          </div>
          <button
            type="button"
            className="ic-btn-primary"
            style={{ marginTop: "8px" }}
            onClick={() => {
              const next = Math.min(3, stefanaStep + 1);
              setStefanaStep(next);
              if (next >= 3) triggerComplete();
            }}
          >
            {done ? "✦ Crowns United (3/3)" : `Unite the Stefana Crowns (${stefanaStep}/3)`}
          </button>
          <div className="ic-ritual-hint-inline">
            {ritualPrompt || "Tap 3 times to honor the thrice-blessed Orthodox crowning exchange"}
          </div>
        </div>
        {done && renderDateRevealCard("Kala Stefana! · Crowned in Glory & Honor")}
        {showBurst && <BurstOverlay />}
      </div>
    );
  }

  // 6. HANUKKAH 9-BRANCH HANUKKIAH MENORAH + INTERACTIVE DREIDEL
  if (ritualType === "hanukkah-menorah-light") {
    const done = menorahLit.length >= 8 || revealed;
    return (
      <div className="ic-ritual-stage">
        <div className="ic-ritual-scene ic-menorah-scene">
          <div className="ic-menorah-branches">
            {[0, 1, 2, 3, -1, 4, 5, 6, 7].map((branchIdx) => {
              const isShamash = branchIdx === -1;
              const lit = isShamash || menorahLit.includes(branchIdx) || done;
              return (
                <button
                  key={branchIdx}
                  type="button"
                  title={isShamash ? "Shamash — Kindle All 8 Nights" : `Night ${branchIdx + 1}`}
                  className={`ic-menorah-candle ${isShamash ? "is-shamash" : ""} ${lit ? "is-lit" : ""}`}
                  onClick={() => {
                    if (isShamash) {
                      setMenorahLit([0, 1, 2, 3, 4, 5, 6, 7]);
                      triggerComplete();
                    } else {
                      const next = Array.from(new Set([...menorahLit, branchIdx]));
                      setMenorahLit(next);
                      if (next.length >= 8) triggerComplete();
                    }
                  }}
                >
                  <span className="ic-flame" />
                  <span className="ic-menorah-stem" />
                </button>
              );
            })}
          </div>
          <div style={{ display: "flex", gap: "8px", justifyContent: "center", flexWrap: "wrap", marginTop: "10px" }}>
            {!done && (
              <button
                type="button"
                className="ic-btn-primary"
                onClick={() => {
                  setMenorahLit([0, 1, 2, 3, 4, 5, 6, 7]);
                  triggerComplete();
                }}
              >
                Kindle All 8 Nights ({menorahLit.length}/8)
              </button>
            )}
            <button
              type="button"
              className="ic-btn-outline"
              onClick={() => setDreidelIdx((prev) => (prev + 1 + Math.floor(Math.random() * 3)) % 4)}
            >
              Spin Dreidel: {DREIDEL_FACES[dreidelIdx]?.letter} ({DREIDEL_FACES[dreidelIdx]?.name})
            </button>
          </div>
        </div>
        {done && renderDateRevealCard("Chag Hanukkah Sameach · A Great Miracle Happened")}
        {showBurst && <BurstOverlay />}
      </div>
    );
  }

  // 7. CHUPPAH SILK-WRAPPED GLASS & MAZEL TOV!
  if (ritualType === "chuppah-mazel-glass") {
    const done = progress >= 1 || revealed;
    return (
      <div className="ic-ritual-stage">
        <div className="ic-ritual-scene ic-chuppah-scene">
          <div className="ic-chuppah-canopy" aria-hidden="true">
            ✦ CHUPPAH CANOPY ✦
          </div>
          <button
            type="button"
            className={`ic-glass-btn ${done ? "is-broken" : ""}`}
            onClick={triggerComplete}
          >
            {done ? "✦ MAZEL TOV! ✦" : "Tap the Silk-Wrapped Glass"}
          </button>
          <div className="ic-ritual-hint-inline">
            {done
              ? "Shouts of Joy Beneath the Chuppah!"
              : ritualPrompt || "Tap the wrapped glass to celebrate with 'Mazel Tov!' & unveil the date"}
          </div>
        </div>
        {done && renderDateRevealCard("Mazel Tov! · Ani L'Dodi V'Dodi Li")}
        {showBurst && <BurstOverlay />}
      </div>
    );
  }

  // 8. BAR / BAT MITZVAH TORAH SCROLL UNROLL
  if (ritualType === "bar-bat-torah") {
    const done = torahOpen >= 85 || revealed;
    return (
      <div className="ic-ritual-stage">
        <div className="ic-torah-wrap">
          <div className="ic-torah-roller" aria-hidden="true" />
          <div
            className="ic-torah-parchment"
            style={{ width: `${Math.max(24, done ? 100 : torahOpen)}%` }}
          >
            {done ? (
              <span>מַזָּל טוֹב · Shabbat Parsha &amp; Kiddush</span>
            ) : (
              <span>Torah Scroll</span>
            )}
          </div>
          <div className="ic-torah-roller" aria-hidden="true" />
        </div>
        <label className="ic-ritual-slider-wrap">
          <span>{ritualPrompt || "Slide open the silver-crowned Torah scroll to unveil the celebration"}</span>
          <input
            type="range"
            min={10}
            max={100}
            value={done ? 100 : torahOpen}
            onChange={(e) => {
              const v = Number(e.target.value);
              setTorahOpen(v);
              if (v >= 85) triggerComplete();
            }}
          />
        </label>
        {done && renderDateRevealCard("Mazel Tov! · Called to the Torah")}
        {showBurst && <BurstOverlay />}
      </div>
    );
  }

  // 9. INTERACTIVE PASSOVER SEDER PLATE
  if (ritualType === "passover-seder-plate") {
    const done = sederExplored.length >= 3 || revealed;
    return (
      <div className="ic-ritual-stage">
        <div className="ic-ritual-scene ic-seder-plate">
          <div className="ic-seder-grid">
            {SEDER_ITEMS.map((item) => {
              const picked = sederExplored.includes(item.id) || done;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`ic-seder-dish ${picked ? "is-picked" : ""}`}
                  onClick={() => {
                    const next = Array.from(new Set([...sederExplored, item.id]));
                    setSederExplored(next);
                    setActiveSederNote(`${item.label} (${item.hebrew}): ${item.meaning}`);
                    if (next.length >= 3) triggerComplete();
                  }}
                >
                  <span className="ic-seder-heb">{item.hebrew}</span>
                  <strong>{item.label}</strong>
                </button>
              );
            })}
          </div>
          <div className="ic-ritual-hint-inline">
            {activeSederNote ||
              (done
                ? "All 4 Cups & Seder Blessings Ready!"
                : ritualPrompt || `Tap 3 symbolic Seder dishes (${sederExplored.length}/3) to reveal the feast date`)}
          </div>
        </div>
        {done && renderDateRevealCard("Chag Pesach Sameach · Next Year in Peace")}
        {showBurst && <BurstOverlay />}
      </div>
    );
  }

  // 10. HINDU BRASS DIYAS & SACRED AGNI
  if (ritualType === "hindu-diya-agni") {
    const done = diyasLit.length >= 5 || revealed;
    return (
      <div className="ic-ritual-stage">
        <div className={`ic-ritual-scene ic-diya-scene ${done ? "is-radiant" : ""}`}>
          <div className="ic-diya-row">
            {[0, 1, 2, 3, 4].map((idx) => {
              const lit = diyasLit.includes(idx) || done;
              return (
                <button
                  key={idx}
                  type="button"
                  className={`ic-diya-btn ${lit ? "is-lit" : ""}`}
                  onClick={() => {
                    const next = Array.from(new Set([...diyasLit, idx]));
                    setDiyasLit(next);
                    if (next.length >= 5) triggerComplete();
                  }}
                >
                  <span className="ic-flame" />
                  <span className="ic-diya-bowl" />
                </button>
              );
            })}
          </div>
          {!done && (
            <button
              type="button"
              className="ic-btn-outline"
              style={{ marginTop: "8px", fontSize: "0.7rem" }}
              onClick={() => {
                setDiyasLit([0, 1, 2, 3, 4]);
                triggerComplete();
              }}
            >
              Light All 5 Brass Diyas ({diyasLit.length}/5)
            </button>
          )}
          <div className="ic-ritual-hint-inline">
            {done
              ? "✦ Auspicious Diyas Lit — May Radiance & Prosperity Fill Every Step"
              : ritualPrompt || "Tap each carved brass Diya lamp to kindle the auspicious glow"}
          </div>
        </div>
        {done && renderDateRevealCard("Shubh Aarambh · Blessed by Sacred Light")}
        {showBurst && <BurstOverlay />}
      </div>
    );
  }

  // 11. SIKH 4 SACRED LAAVAN (ANAND KARAJ)
  if (ritualType === "sikh-anand-laavan") {
    const done = laavanDone.length >= 4 || revealed;
    return (
      <div className="ic-ritual-stage">
        <div className="ic-ritual-scene ic-laavan-scene">
          <div className="ic-laavan-grid">
            {LAAVAN_STEPS.map((step) => {
              const active = laavanDone.includes(step.num) || done;
              return (
                <button
                  key={step.num}
                  type="button"
                  className={`ic-laavan-petal ${active ? "is-done" : ""}`}
                  onClick={() => {
                    const next = Array.from(new Set([...laavanDone, step.num]));
                    setLaavanDone(next);
                    if (next.length >= 4) triggerComplete();
                  }}
                >
                  <strong>{step.title}</strong>
                  <span>{step.theme}</span>
                </button>
              );
            })}
          </div>
          <div className="ic-ritual-hint-inline">
            {done
              ? "ੴ All Four Laavan Completed in Blissful Union"
              : ritualPrompt || `Tap each of the 4 Sacred Laavan (${laavanDone.length}/4) to unveil the Anand Karaj`}
          </div>
        </div>
        {done && renderDateRevealCard("Sat Sri Akal · Anand Karaj Blissful Union")}
        {showBurst && <BurstOverlay />}
      </div>
    );
  }

  // 12. PERSIAN SOFREH AGHD SUGAR CONES (KALEH GHAND)
  if (ritualType === "persian-sofreh-sugar") {
    const done = sugarRubs >= 4 || revealed;
    return (
      <div className="ic-ritual-stage">
        <div className="ic-ritual-scene ic-sofreh-scene">
          <div className={`ic-sugar-cones ${done ? "is-showering" : ""}`}>
            <span className="ic-cone is-left">▲</span>
            <span className="ic-cone is-right">▲</span>
          </div>
          <button
            type="button"
            className="ic-btn-primary"
            onClick={() => {
              const next = Math.min(4, sugarRubs + 1);
              setSugarRubs(next);
              if (next >= 4) triggerComplete();
            }}
          >
            {done ? "✦ Sweetness Showered Over the Sofreh!" : `Rub Sugar Cones (${sugarRubs}/4)`}
          </button>
          <div className="ic-ritual-hint-inline">
            {ritualPrompt || "Tap to rub the twin Kaleh Ghand sugar cones above the Aineh mirror"}
          </div>
        </div>
        {done && renderDateRevealCard("Mobarak Bad! · A Life Steeped in Sweetness")}
        {showBurst && <BurstOverlay />}
      </div>
    );
  }

  // 13. EAST ASIAN CEREMONIAL TEA / SAN-SAN-KUDO POUR
  if (ritualType === "east-asian-tea-pour") {
    const done = teaFill >= 100 || revealed;
    const startPour = () => {
      if (done) return;
      if (holdTimerRef.current !== null) window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = window.setInterval(() => {
        setTeaFill((prev) => {
          const next = Math.min(100, prev + 16);
          if (next >= 100) {
            if (holdTimerRef.current !== null) window.clearInterval(holdTimerRef.current);
            triggerComplete();
          }
          return next;
        });
      }, 90);
    };
    const stopPour = () => {
      if (holdTimerRef.current !== null) {
        window.clearInterval(holdTimerRef.current);
        holdTimerRef.current = null;
      }
    };
    return (
      <div className="ic-ritual-stage">
        <div className="ic-ritual-scene ic-tea-scene">
          <div className="ic-teacups-row">
            <div className="ic-teacup">
              <div className="ic-tea-liquid" style={{ height: `${done ? 100 : teaFill}%` }} />
              <span>囍</span>
            </div>
            <div className="ic-teacup">
              <div className="ic-tea-liquid" style={{ height: `${done ? 100 : teaFill}%` }} />
              <span>和</span>
            </div>
          </div>
          <button
            type="button"
            className="ic-btn-primary"
            onPointerDown={startPour}
            onPointerUp={stopPour}
            onPointerLeave={stopPour}
            onClick={() => {
              const next = Math.min(100, teaFill + 35);
              setTeaFill(next);
              if (next >= 100) triggerComplete();
            }}
          >
            {done ? "✦ Ceremonial Cups Filled" : `Hold or Tap to Pour (${teaFill}%)`}
          </button>
          <div className="ic-ritual-hint-inline">
            {ritualPrompt || "Hold to pour the ceremonial tea / sake cups honoring elders & unity"}
          </div>
        </div>
        {done && renderDateRevealCard("Harmony, Gratitude & Ancestral Blessing")}
        {showBurst && <BurstOverlay />}
      </div>
    );
  }

  // 14. BUDDHIST / JAIN / PARSI SACRED LOTUS UNFOLD
  if (ritualType === "buddhist-jain-lotus") {
    const done = lotusStage >= 3 || revealed;
    return (
      <div className="ic-ritual-stage">
        <div className="ic-ritual-scene ic-lotus-scene">
          <button
            type="button"
            className={`ic-lotus-btn stage-${done ? 3 : lotusStage}`}
            onClick={() => {
              const next = Math.min(3, lotusStage + 1);
              setLotusStage(next);
              if (next >= 3) triggerComplete();
            }}
          >
            <svg viewBox="0 0 160 110" width="140" height="96" aria-hidden="true">
              <ellipse cx="80" cy="96" rx={32 + (done ? 3 : lotusStage) * 14} ry="8" fill="none" stroke="currentColor" strokeOpacity="0.35" />
              <path d="M80 90 C55 72 45 42 80 18 C115 42 105 72 80 90 Z" fill="currentColor" fillOpacity="0.28" stroke="currentColor" />
              {(lotusStage >= 1 || done) && (
                <>
                  <path d="M80 90 C44 82 24 58 46 30 C64 46 72 68 80 90 Z" fill="currentColor" fillOpacity="0.22" stroke="currentColor" />
                  <path d="M80 90 C116 82 136 58 114 30 C96 46 88 68 80 90 Z" fill="currentColor" fillOpacity="0.22" stroke="currentColor" />
                </>
              )}
              {(lotusStage >= 2 || done) && (
                <>
                  <path d="M80 90 C32 92 10 76 22 50 C44 58 62 74 80 90 Z" fill="currentColor" fillOpacity="0.16" stroke="currentColor" />
                  <path d="M80 90 C128 92 150 76 138 50 C116 58 98 74 80 90 Z" fill="currentColor" fillOpacity="0.16" stroke="currentColor" />
                </>
              )}
            </svg>
          </button>
          <div className="ic-ritual-hint-inline">
            {done
              ? "✦ The Sacred Lotus Has Bloomed in Stillness & Peace"
              : ritualPrompt || `Tap the lotus (${lotusStage}/3) to unfold its petals & unveil the blessing`}
          </div>
        </div>
        {done && renderDateRevealCard("Good Thoughts · Good Words · Serene Harmony")}
        {showBurst && <BurstOverlay />}
      </div>
    );
  }

  // 15. FIESTA / QUINCEAÑERA / NIGERIAN OWAMBE CELEBRATION SHOWER
  if (ritualType === "fiesta-owambe-spark") {
    const done = fiestaTaps >= 3 || revealed;
    return (
      <div className="ic-ritual-stage">
        <div className="ic-ritual-scene ic-fiesta-scene">
          <button
            type="button"
            className={`ic-medallion-btn is-fiesta ${done ? "is-done" : ""}`}
            onClick={() => {
              const next = Math.min(3, fiestaTaps + 1);
              setFiestaTaps(next);
              if (next >= 3) triggerComplete();
            }}
          >
            <span className="ic-medallion-ring" />
            <span className="ic-medallion-core">{done ? "✦" : `${fiestaTaps}/3`}</span>
          </button>
          <div className="ic-ritual-hint-inline">
            {done
              ? "✦ Let the Music, Dance & Celebration Begin!"
              : ritualPrompt || "Tap 3 times to build the rhythm & launch the celebration shower"}
          </div>
        </div>
        {done && renderDateRevealCard("Joyous Rhythm · Unforgettable Celebration")}
        {showBurst && <BurstOverlay />}
      </div>
    );
  }

  // 16. FUTURISTIC 2030 SPATIAL HOLOGRAM SCANNER
  if (ritualType === "future-hologram-pulse") {
    const done = holoCharge >= 100 || revealed;
    const startScan = () => {
      if (done) return;
      if (holdTimerRef.current !== null) window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = window.setInterval(() => {
        setHoloCharge((prev) => {
          const next = Math.min(100, prev + 18);
          if (next >= 100) {
            if (holdTimerRef.current !== null) window.clearInterval(holdTimerRef.current);
            triggerComplete();
          }
          return next;
        });
      }, 75);
    };
    const stopScan = () => {
      if (holdTimerRef.current !== null) {
        window.clearInterval(holdTimerRef.current);
        holdTimerRef.current = null;
      }
    };
    return (
      <div className="ic-ritual-stage">
        <div className="ic-ritual-scene ic-holo-ritual">
          <button
            type="button"
            className={`ic-holo-scanner ${done ? "is-unlocked" : ""}`}
            onPointerDown={startScan}
            onPointerUp={stopScan}
            onPointerLeave={stopScan}
            onClick={() => {
              const next = Math.min(100, holoCharge + 35);
              setHoloCharge(next);
              if (next >= 100) triggerComplete();
            }}
          >
            <Sparkles size={22} />
            <span>{done ? "ACCESS GRANTED" : `SCAN ${holoCharge}%`}</span>
          </button>
          <div className="ic-ritual-hint-inline">
            {done
              ? "◈ Spatial Event Coordinates Decrypted"
              : ritualPrompt || "Hold or tap the holographic prism ring to unlock the event coordinates"}
          </div>
        </div>
        {done && renderDateRevealCard("Verified Spatial Invitation · VIP Access")}
        {showBurst && <BurstOverlay />}
      </div>
    );
  }

  // 17. ANIME SAKURA HANKO STAMP & CEL SPARKLE BURST
  if (ritualType === "anime-sakura-stamp") {
    const done = animeStamped || revealed;
    return (
      <div className="ic-ritual-stage">
        <div className="ic-ritual-scene">
          <button
            type="button"
            className={`ic-medallion-btn ${done ? "is-done" : ""}`}
            style={{
              background: done
                ? "linear-gradient(135deg, #DC2626, #E11D48)"
                : "linear-gradient(135deg, #F43F5E, #BE123C)",
              color: "#FFF7ED",
              borderColor: "#FDE68A",
            }}
            onClick={() => {
              setAnimeStamped(true);
              triggerComplete();
            }}
          >
            <span className="ic-medallion-core">{done ? "印 ✦" : "STAMP"}</span>
          </button>
          <div className="ic-ritual-hint-inline">
            {done
              ? "✦ Guild Hanko Stamped — Episode & Event Details Unlocked!"
              : ritualPrompt || "Tap the vermilion hanko stamp to seal your spot & unveil the date"}
          </div>
        </div>
        {done && renderDateRevealCard("Stamped & Confirmed · Official Watch-Party Pass")}
        {showBurst && <BurstOverlay />}
      </div>
    );
  }

  // 18. KEYNOTE / HEIRLOOM ANNOUNCEMENT ENVELOPE UNSEAL
  if (ritualType === "announcement-envelope-unseal") {
    const done = envelopeUnsealed || revealed;
    return (
      <div className="ic-ritual-stage">
        <div className="ic-ritual-scene">
          <button
            type="button"
            className={`ic-medallion-btn ${done ? "is-done" : ""}`}
            onClick={() => {
              setEnvelopeUnsealed(true);
              triggerComplete();
            }}
          >
            <span className="ic-medallion-core">{done ? "OPEN" : "UNSEAL"}</span>
          </button>
          <div className="ic-ritual-hint-inline">
            {done
              ? "✦ Official Announcement & Schedule Unsealed"
              : ritualPrompt || "Tap the embossed monogram seal to unseal the announcement card"}
          </div>
        </div>
        {done && renderDateRevealCard("Official Announcement · Save the Date")}
        {showBurst && <BurstOverlay />}
      </div>
    );
  }

  // 19. DEFAULT: MEDITERRANEAN HEIRLOOM SILK TASSEL & SCROLL PULL
  return (
    <div className="ic-tassel-stage">
      <div className="ic-scroll-rod" aria-hidden="true" />
      <div
        className="ic-scroll-parchment"
        style={{
          maxHeight: revealed ? "260px" : `${Math.round(28 + progress * 170)}px`,
          padding: revealed || progress > 0.2 ? "20px 14px" : "8px 14px",
        }}
      >
        <div className="ic-section-kicker">{dateParts.weekday}</div>
        <div className="ic-scroll-date-day">{dateParts.day}</div>
        <div className="ic-scroll-date-month">
          {dateParts.month} {dateParts.year}
        </div>
        <div className="ic-scroll-ceremony">
          {ceremonyNote || `${dateParts.time} · ${venueName}`}
        </div>
      </div>

      <div>
        <button
          type="button"
          className="ic-tassel-handle"
          aria-label={revealed ? "Date revealed" : "Pull or click tassel to reveal date"}
          onClick={triggerComplete}
          onPointerDown={(e) => {
            if (revealed) return;
            tasselStartY.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (tasselStartY.current === null || revealed) return;
            const dy = Math.max(0, e.clientY - tasselStartY.current);
            const pct = Math.min(1, dy / 95);
            setProgress(pct);
            if (pct >= 0.72) {
              tasselStartY.current = null;
              triggerComplete();
            }
          }}
          onPointerUp={() => {
            if (tasselStartY.current === null) return;
            tasselStartY.current = null;
            if (progress >= 0.45) triggerComplete();
            else setProgress(0);
          }}
        >
          <span className="ic-tassel-cord" />
          <span className="ic-tassel-knot" />
          <span className="ic-tassel-skirt" />
        </button>
        {!revealed && (
          <div className="ic-tassel-hint">
            {ritualPrompt || "Drag the silk tassel down (or tap) to unveil the date"}
          </div>
        )}
      </div>

      {showBurst && <BurstOverlay />}
    </div>
  );
};

const BurstOverlay: React.FC = () => (
  <div className="ic-burst-layer" aria-hidden="true">
    {BURST_DOTS.map((d) => (
      <span
        key={d.id}
        className="ic-burst-dot"
        style={
          {
            background: d.bg,
            "--bx": d.bx,
            "--by": d.by,
          } as React.CSSProperties
        }
      />
    ))}
  </div>
);
