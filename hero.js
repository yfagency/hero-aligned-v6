// ---------------------------------------------------------------------------
// YF hero — V6, built on V5. Three changes only:
//   1. BACKGROUND — a real animated mesh/blob gradient (approximating the
//      juangarcia.ch generator: c1..c5 white/FBF400, amount 0.18, speed 0.09,
//      fx 1.8, fy 6), rendered into a tiny offscreen buffer and upscaled with
//      image smoothing (cheap fake blur → soft moving blob mesh).
//   2. CAPSULES — the tactic name-pills now smooth-track their dot (no jitter),
//      resolve overlaps with a continuous soft relaxation (no stark snapping),
//      and use hysteresis on which side they sit (no side-flip flicker).
//   3. HELIX STRANDS — instead of a plain line, each strand is a small elegant
//      chain of token glyphs (a "ribbon"), linked by a thin connecting thread.
// Everything else (camera, scene timeline, copy, logo) is unchanged from V5.
// ---------------------------------------------------------------------------

(function () {
  "use strict";

  const GRY = "rgba(20,18,14,";
  // V6.4: ONE token pigment shared by GRAIN (the always-on ambient field) and
  // the STRAND (the assembled helix rope) — same colour, same drawTok/tokens
  // set, so the two read as one continuous material, not two different effects.
  const TOKGRY = "rgba(140,140,140,";
  const TOKGRY_RGB = [140, 140, 140], TOK_DARK_RGB = [78, 74, 66];   // close STRAND tokens richen toward this, so they still pop against the lighter bg
  const TOK_BACK_RGB = [230, 40, 30];   // TEMP DEBUG — loud red to confirm the face split is actually firing before tuning the real colour
  const INK = [20, 18, 14], BG = [242, 240, 234];
  // V6.9 tried swapping this structural accent to an off-white — reverted,
  // Brano wants the yellow spine/rungs back as they were.
  function yel(al) { return "rgba(235,178,12," + al + ")"; }
  const REST_LIGHT = [228, 226, 219], REST_DARK = [172, 168, 158];
  const YELLOW = [235, 178, 12];
  const TAU = Math.PI * 2, D2R = Math.PI / 180;
  function rgb(c) { return `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`; }
  function rgba(c, a) { return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`; }
  function mixColor(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function clamp(x, lo, hi) { return x < lo ? lo : x > hi ? hi : x; }
  function seg(p, a, b) { return clamp01((p - a) / (b - a)); }
  function smooth(x) { x = clamp01(x); return x * x * (3 - 2 * x); }
  function outBack(x) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }
  function hash01(a, b) { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); }
  function rand(s) { const x = Math.sin(s * 12.9898) * 43758.5453; return x - Math.floor(x); }

  // ---- token-chrome display (always on) -------------------------------------
  const AMBIENT = 0.4, GAIN = 1.5, TMAX = 0.7;
  const LX = 0.436, LY = 0.727, LZ = 0.530, SLOPE = 4.2, TIME_SPEED = 0.0026;
  const PEAK_THRESH = 0.68, PEAK_MAX = 0.88, PEAK_MIX = 0.6, SPARKLE_CUT = 0.82;
  const PAL_YEL = [245, 232, 0], PAL_GOLD = [245, 198, 4], PAL_BLUE = [0, 10, 255];
  const WV_FX = 3.4, WV_FY = 6.0, WV_SPEED = 0.05, WV_AMT = 0.31;
  function colorWave(x, y, t) {
    const a = Math.sin((x * WV_FX + y * 1.3) * Math.PI + t * WV_SPEED);
    const b = Math.sin((y * WV_FY - x * 0.8) * Math.PI - t * WV_SPEED * 0.72);
    return a * 0.6 + b * 0.4;
  }
  const WAVES = [[0.070, 1.00, 0.35, 1.00, 0.14], [0.050, -0.50, 1.00, 0.90, 0.10], [0.130, 0.80, -0.50, 0.45, 0.20], [0.095, 0.25, 0.95, 0.60, 0.17]];
  function surfaceLuma(x, y, t) {
    let dhx = 0, dhy = 0;
    for (let i = 0; i < WAVES.length; i++) { const w = WAVES[i]; const phase = (x * w[1] + y * w[2]) * w[0] + t * w[4]; const c = Math.cos(phase) * w[3] * w[0]; dhx += c * w[1]; dhy += c * w[2]; }
    let nx = -dhx * SLOPE, ny = -dhy * SLOPE, nz = 1; const il = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz); nx *= il; ny *= il; nz *= il;
    const ndl = nx * LX + ny * LY + nz * LZ; return AMBIENT + (1 - AMBIENT) * (ndl > 0 ? ndl : 0);
  }
  const tokenNames = Object.keys(TOKENS_DATA);
  const tokens = tokenNames.map((n) => { const p = new Path2D(); for (const d of TOKENS_DATA[n]) p.addPath(new Path2D(d)); return p; });
  const NT = tokens.length;
  const CW = [[0.017, 1.0, 0.24], [0.011, -0.55, 1.0], [0.026, 0.62, -0.71]];
  function clusterField(x, y) { let v = 0; for (const [f, ax, ay] of CW) v += Math.sin(x * f * ax + y * f * ay + f * 91.7); return v / CW.length; }

  // ---- solutions → tactics (serialized as the umbrella) ----------------------
  const SOLS = ["BRANDING", "CROSS-BORDER", "CONTENT", "DIGITAL", "CAMPAIGN", "EVENTS", "OPERATIONS"];
  const GROUPS = [
    ["Brand positioning", "Visual identity", "Messaging framework", "Naming", "Brand OS foundation"],
    ["Market entry", "Localization", "Bilingual system", "Go-to-market", "Cultural adaptation"],
    ["Content strategy", "Editorial framework", "Film & video", "Thought leadership", "Social programming"],
    ["Website & IA", "UX/UI design", "Webflow build", "Conversion", "Analytics"],
    ["Campaign strategy", "Creative concept", "Media planning", "Cross-channel", "Measurement"],
    ["Event strategy", "Spatial design", "Production", "XR experience", "Post-event residue"],
    ["Governance", "Brand OS docs", "Playbooks", "SOPs", "Change management"],
  ];
  const NS = SOLS.length, SPIN = 0.00058;   // TURNS moved to PARAMS.turns (V6.16, live-tunable "strand length")
  const beads = []; const solCenterU = []; let gi = 0;
  for (let s = 0; s < NS; s++) {
    const g = GROUPS[s], c = g.length; solCenterU[s] = (s + 0.5) / NS;
    for (let j = 0; j < c; j++) {
      const u = (s + (j + 0.5) / c) / NS;
      beads.push({ i: gi, s, j, u, strand: gi % 2, name: g[j], sx: 0, sy: 0, bz: 0.72 + 0.56 * hash01(gi + 1, gi * 2 + 3), pop: hash01(gi + 5, gi + 9), period: 950 + 1500 * hash01(gi + 11, gi + 4),
        // V6: persistent capsule state (smoothed anchor, separation offset, side hysteresis)
        capCX: undefined, capCY: undefined, capOX: 0, capOY: 0, side: undefined, capFresh: true,
        // V6.1: alive idle life-cycle (appear → lead → leave → reappear elsewhere)
        cycleLen: 3600 + 4800 * hash01(gi + 31, gi * 5 + 13), lastCycle: -1,
        mouseOX: 0, mouseOY: 0 });
      gi++;
    }
  }
  const NB = beads.length;

  const canvas = document.getElementById("field");
  const ctx = canvas.getContext("2d");

  // ---- V6.13 · LIVE TUNING PANEL ---------------------------------------------
  // A small on-page control panel so Brano can gauge/tune the things we keep
  // going back and forth on (screenshots can't show motion or let him try
  // values himself) directly, live, without a code-edit round trip each time.
  // Toggle with the "⚙" button (bottom-left) or the ` key. Everything here
  // reads from PARAMS every frame — nothing is cached at load.
  const PARAMS = {
    tokBaseScale: 0.34,   // STRAND/GRAIN token base size, as a fraction of the grid cell
    // V6.15: closeExp/closeCap now drive a camU-PROXIMITY spike (see STRAND
    // loop), not the old raw-`pf` boost — that was self-cancelling (it
    // spiked exactly where depthVis's near-camera fog cut hardest, both keyed
    // off the same shrinking `den`). New cap is a direct size multiplier at
    // the closest point, not an exponent base, so the default is much bigger.
    closeExp: 2.4,         // spike sharpness — higher = more sudden "flash", lower = more gradual grow-in
    // V6.26 TONE-DOWN: applying the boost to EVERY token uniformly (correct,
    // per Brano — no more sparse "eligible" trick) means when the camera is
    // close to a broad facing arc of the coil, the WHOLE arc grows together,
    // not just one or two points. At the old cap (16x) that read as a dense
    // overwhelming wall, not "impressive." Cap brought down hard so the WHOLE
    // surface can grow close-up without turning into clutter.
    closeCap: 4,           // direct size multiplier at the exact closest point of the flyby
    // V6.23 REBUILD: the camU-proximity spike (gated by a scroll-phase flag,
    // `flightActive`) still read as "random" — a token could balloon while the
    // camera was just calmly holding still in the aligned view, because the
    // phase flag stayed on for the whole ride/aligned window, not just real
    // motion. Replaced with the ACTUAL camera-space depth (`cur.den`, already
    // computed by proj() every token draw) — literally "closer to the camera
    // = bigger," always on, no phase gating at all. `closeNear`/`closeFar` are
    // fractions of `focal` (which scales with spineLen) marking the depth
    // range the boost ramps across; clamped to stay outside the near-fog
    // cutoff (den < focal*0.14) so it can't self-cancel against depthVis the
    // way the old raw-pf version did.
    // V6.24 RECALIBRATION: the first guess (0.32/1.05) was measured against
    // nothing — live instrumentation of the ACTUAL `cur.den/focal` values hit
    // during the tunnel scene showed a real range of ~0.64 (closest ever) to
    // ~3.1 (farthest), median ~1.5. 0.32/1.05 meant almost nothing ever
    // reached the "close" end of the ramp at all — hence "restrained."
    // Recalibrated directly off the measured distribution: closeFar near the
    // ~75th percentile (roughly half of all tokens get SOME lift), closeNear
    // near the ~5th percentile (the genuinely closest few reach full boost).
    closeNear: 0.78,       // depth (× focal) at full boost — measured ~p5 of real closest-approach distances
    // V6.26: narrowed from 1.85 (~p75, over half the surface) to ~p25 — only
    // the nearer quarter of the range ramps up at all now, so growth stays
    // concentrated near the actual closest approach instead of lifting most
    // of the visible coil at once.
    closeFar: 1.15,        // depth (× focal) at no boost — narrowed to ~p25 of real distances
    ribbonFaceMix: 1.0,    // TEMP DEBUG (normally 0.7) · how strongly the ribbon's back face reads as a different tone from its front face (0 = one flat colour, 1 = fully distinct)
    tokAlphaMax: 0.72,     // STRAND token opacity ceiling
    meshWarmth: 0.0,      // 0 = off-white background, 1 = original YF yellow background
    strokeOnly: false,    // draw tokens as outline-only instead of filled
    revealWidth: 0.55,    // per-story reveal transition width (bigger = slower/softer build)
    burstOn: true,        // "suck the grain in" — grain leads into the spiral + gradually depletes near it
    grainDepleteMax: 0.78, // how much a grain cell fades once it's been fully "sucked" into the build (never quite to 0 — reads as thinned, not a hard hole)
    // V6.26: bumped 1.0→1.4 default — Brano wants the strand to read as a
    // continuous RIBBON of closely-placed ornament tokens, not a row of
    // separated dots with visible gaps between them.
    arrayDensity: 1.4,    // token spacing along the strand — lower = gaps, higher = overlap
    // V6.20 BUGFIX: this darkening, combined with heavy overlap at the old
    // wider closeWindow, is what read as an ugly solid dark mass ("fat gut
    // intestine" — Brano hated it, correctly). Defaulted off; size alone
    // (now with less overlap) carries the "impressive" read.
    closeContrast: 0,     // how much darker/richer close tokens get, so they still pop against the lighter bg
    buildOrder: 1.0,      // 0 = fully random build order, 1 = fully organized (the TURNS-phase "stories" wave)
    // V6.16 · structure controls
    spineLenMul: 1.0,     // overall SPINE (central axis) length multiplier
    turns: 2.6,           // STRAND tightness — how many times the helix winds per unit of span (more turns = tighter coil, NOT longer — see strandSpan for actual physical reach)
    // V6.23: independent from `turns`. `turns` controls winding TIGHTNESS;
    // this controls how much of the spine's u-range (0..1) the coil actually
    // occupies, centred at the middle. 1.0 = full spine (current/original
    // behaviour, unchanged default). Tokens, rungs and the grain-suck
    // attractors are all clipped to the same span so nothing floats past it.
    strandSpan: 1.0,       // STRAND length — fraction of the spine the coil physically reaches (1.0 = full spine)
    rungStep: 5,          // ladder-rung spacing along the double-helix (lower = more rungs, denser ladder)
    // V6.22 · CAMERA controls — pure viewing-transform multipliers (distance,
    // yaw, pitch, roll). These only change the vantage point the fixed,
    // already-modeled scene is viewed from — they can't warp/distort
    // anything, unlike a world-geometry control (spine length, turns, amp).
    camZoom: 1.0,   // camera distance/dolly — >1 pulls back (smaller, more of the scene visible), <1 pushes in (bigger, tighter)
    camYaw: 1.0,    // how sharply the camera turns through the flight
    camPitch: 1.0,  // how much the camera tips up/down through the flight
    camRoll: 1.0,   // how much the camera banks (including the base tilt)
    // V6.16 · background — layers + swappable gradient form, for "total control"
    // of the mesh (independent of meshWarmth, which only controls the colour
    // endpoint). "organic" is the current multi-lobe interference field (3
    // summed sine terms, individually toggleable as layer 1/2/3); the other
    // presets are alternate forms in the spirit of the juangarcia.ch generator
    // this was modeled on.
    meshPreset: "organic", // "organic" | "diagonal" | "radial" | "bands"
    meshLayer1: true,      // organic preset only: layer 1 (main diagonal wave)
    meshLayer2: true,      // organic preset only: layer 2
    meshLayer3: true,      // organic preset only: layer 3
    meshFreq: 1.8,         // gradient frequency (was the hardcoded MESH_F)
    meshEdge: 0.20,        // feathered-boundary width (was the hardcoded MESH_EDGE)
    meshSpeed: 0.09,       // drift speed
  };
  (function buildDebugPanel() {
    const wrap = document.createElement("div");
    wrap.id = "v6-debug";
    wrap.style.cssText = "position:fixed;left:14px;bottom:14px;z-index:80;font:11px/1.4 'SF Mono',ui-monospace,Menlo,monospace;";
    const toggle = document.createElement("button");
    toggle.textContent = "⚙";
    toggle.style.cssText = "width:30px;height:30px;border-radius:999px;border:1px solid rgba(0,0,0,0.15);background:rgba(255,255,255,0.85);backdrop-filter:blur(6px);cursor:pointer;font-size:14px;";
    const panel = document.createElement("div");
    // BUGFIX: the panel grew tall enough (Structure/Background sections) to
    // overflow ABOVE the viewport — since `wrap` is anchored by `bottom`, a
    // tall panel pushed the toggle button itself off-screen, making it
    // unclickable to close. Capped height + internal scroll fixes it.
    panel.style.cssText = "display:none;margin-top:8px;padding:12px 14px;width:240px;max-height:min(72vh,560px);overflow-y:auto;background:rgba(255,255,255,0.92);backdrop-filter:blur(8px);border:1px solid rgba(0,0,0,0.12);border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,0.12);color:#222;";
    function row(label, key, min, max, step) {
      const r = document.createElement("div"); r.style.cssText = "margin-bottom:9px;";
      const l = document.createElement("div"); l.style.cssText = "display:flex;justify-content:space-between;margin-bottom:2px;opacity:0.75;";
      const lname = document.createElement("span"); lname.textContent = label;
      const lval = document.createElement("span"); lval.textContent = PARAMS[key];
      l.appendChild(lname); l.appendChild(lval);
      const inp = document.createElement("input");
      inp.type = "range"; inp.min = min; inp.max = max; inp.step = step; inp.value = PARAMS[key];
      inp.style.cssText = "width:100%;";
      inp.addEventListener("input", () => { PARAMS[key] = parseFloat(inp.value); lval.textContent = inp.value; });
      r.appendChild(l); r.appendChild(inp);
      return r;
    }
    function toggleRow(label, key) {
      const r = document.createElement("label"); r.style.cssText = "display:flex;align-items:center;gap:7px;margin-bottom:9px;cursor:pointer;";
      const inp = document.createElement("input"); inp.type = "checkbox"; inp.checked = PARAMS[key];
      inp.addEventListener("change", () => { PARAMS[key] = inp.checked; });
      const span = document.createElement("span"); span.textContent = label;
      r.appendChild(inp); r.appendChild(span);
      return r;
    }
    function selectRow(label, key, options) {
      const r = document.createElement("div"); r.style.cssText = "margin-bottom:9px;";
      const l = document.createElement("div"); l.style.cssText = "margin-bottom:2px;opacity:0.75;"; l.textContent = label;
      const sel = document.createElement("select");
      sel.style.cssText = "width:100%;font:11px 'SF Mono',ui-monospace,Menlo,monospace;padding:3px;border-radius:5px;border:1px solid rgba(0,0,0,0.15);background:#fff;";
      options.forEach((o) => { const op = document.createElement("option"); op.value = o; op.textContent = o; if (PARAMS[key] === o) op.selected = true; sel.appendChild(op); });
      sel.addEventListener("change", () => { PARAMS[key] = sel.value; });
      r.appendChild(l); r.appendChild(sel);
      return r;
    }
    function subhead(label) {
      const d = document.createElement("div");
      d.textContent = label;
      d.style.cssText = "font-weight:600;margin:12px 0 8px;opacity:0.6;font-size:10px;letter-spacing:0.04em;text-transform:uppercase;border-top:1px solid rgba(0,0,0,0.08);padding-top:10px;";
      return d;
    }
    const title = document.createElement("div");
    title.textContent = "V6 — live tuning";
    title.style.cssText = "font-weight:600;margin-bottom:10px;opacity:0.85;";
    panel.appendChild(title);
    panel.appendChild(row("token base size", "tokBaseScale", 0.15, 0.6, 0.01));
    panel.appendChild(row("close-up growth (exponent)", "closeExp", 1.0, 4.0, 0.1));
    panel.appendChild(row("close-up growth (cap)", "closeCap", 1.5, 30, 0.5));
    panel.appendChild(row("close range — near (full boost)", "closeNear", 0.3, 1.3, 0.02));
    panel.appendChild(row("close range — far (baseline)", "closeFar", 0.8, 2.6, 0.02));
    panel.appendChild(row("ribbon front/back contrast", "ribbonFaceMix", 0, 1, 0.02));
    panel.appendChild(row("token opacity", "tokAlphaMax", 0.2, 1.0, 0.02));
    panel.appendChild(row("build speed (story width)", "revealWidth", 0.2, 1.0, 0.02));
    panel.appendChild(row("token spacing (gaps↔overlap)", "arrayDensity", 0.3, 3.0, 0.05));
    panel.appendChild(row("close-up contrast (pop vs bg)", "closeContrast", 0, 1, 0.02));
    panel.appendChild(row("build form (random↔organized)", "buildOrder", 0, 1, 0.02));
    panel.appendChild(toggleRow("stroke only (no fill)", "strokeOnly"));
    panel.appendChild(toggleRow("grain-suck burst", "burstOn"));
    panel.appendChild(row("grain-suck depth (0=none, 1=full)", "grainDepleteMax", 0, 0.95, 0.02));

    panel.appendChild(subhead("Camera"));
    panel.appendChild(row("zoom (distance)", "camZoom", 0.6, 1.5, 0.02));
    panel.appendChild(row("yaw (turn amount)", "camYaw", 0.5, 1.4, 0.02));
    panel.appendChild(row("pitch (tip amount)", "camPitch", 0.5, 1.4, 0.02));
    panel.appendChild(row("roll (bank amount)", "camRoll", 0.5, 1.4, 0.02));

    panel.appendChild(subhead("Structure"));
    panel.appendChild(row("spine length", "spineLenMul", 0.6, 1.8, 0.02));
    panel.appendChild(row("strand tightness (turns)", "turns", 1.2, 5.0, 0.1));
    panel.appendChild(row("strand length (span)", "strandSpan", 0.2, 1.0, 0.02));
    panel.appendChild(row("rungs (spacing, lower = more)", "rungStep", 1, 12, 1));

    panel.appendChild(subhead("Background"));
    panel.appendChild(selectRow("gradient form", "meshPreset", ["organic", "diagonal", "radial", "bands"]));
    panel.appendChild(row("bg warmth (off-white→yellow)", "meshWarmth", 0, 1, 0.02));
    panel.appendChild(row("bg frequency", "meshFreq", 0.4, 4.0, 0.1));
    panel.appendChild(row("bg edge feather", "meshEdge", 0.05, 0.6, 0.01));
    panel.appendChild(row("bg drift speed", "meshSpeed", 0.02, 0.3, 0.01));
    panel.appendChild(toggleRow("bg layer 1 (organic only)", "meshLayer1"));
    panel.appendChild(toggleRow("bg layer 2 (organic only)", "meshLayer2"));
    panel.appendChild(toggleRow("bg layer 3 (organic only)", "meshLayer3"));
    const bgBtn = document.createElement("button");
    bgBtn.textContent = "🎲 randomize bg tint";
    bgBtn.style.cssText = "width:100%;margin-top:2px;padding:7px;border-radius:7px;border:1px solid rgba(0,0,0,0.15);background:#fff;cursor:pointer;font:11px/1 'SF Mono',ui-monospace,Menlo,monospace;";
    bgBtn.addEventListener("click", () => { MESH_OFFWHITE = hsl2rgb(Math.random() * 360, 0.35 + Math.random() * 0.25, 0.90); });
    panel.appendChild(bgBtn);

    // V6.23 · feedback loop — a real upload-into-chat button isn't possible
    // from a static page, but a one-click frame capture + download is the
    // practical equivalent: grab it, drag it into chat.
    panel.appendChild(subhead("Feedback"));
    const shotBtn = document.createElement("button");
    shotBtn.textContent = "📸 save screenshot";
    shotBtn.style.cssText = "width:100%;margin-top:2px;padding:7px;border-radius:7px;border:1px solid rgba(0,0,0,0.15);background:#fff;cursor:pointer;font:11px/1 'SF Mono',ui-monospace,Menlo,monospace;";
    shotBtn.addEventListener("click", () => {
      const ts = new Date().toISOString().replace(/[:.]/g, "-");
      const a = document.createElement("a");
      a.download = `hero-v6-${ts}.png`;
      a.href = canvas.toDataURL("image/png");
      a.click();
    });
    panel.appendChild(shotBtn);
    toggle.addEventListener("click", () => { panel.style.display = panel.style.display === "none" ? "block" : "none"; });
    window.addEventListener("keydown", (e) => { if (e.key === "`") toggle.click(); });
    wrap.appendChild(toggle); wrap.appendChild(panel);
    document.body.appendChild(wrap);
  })();
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let W = 0, H = 0, lastW = -1, lastH = -1, cx = 0;
  let midY = 0, baseMidY = 0, amp = 0, spineLen = 0, focal = 0, D0 = 0, S = 1, baseSpineLen = 0, baseAmp = 0;
  let mcols = 0, mrows = 0, mcell = 0, seed = null, grainDep = null;
  let grainA = 0.46, tierM = false, tierT = false;
  let START = 0, scatterLo = 0, scatterSpan = 1;
  const RMOTION = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  // V6.1: the idle scatter zone bounds (set in resize()), reused when a tactic
  // "leaves" and reappears elsewhere, and by the mouse-repulsion field.
  let zoneX0 = 0.05, zoneX1 = 0.965, zoneY0 = 0.10, zoneY1 = 0.92;
  // V6.1: mouse repulsion — tactics behave like particles near the cursor.
  let mouseX = -9999, mouseY = -9999, mouseActive = false;

  const stageEl = document.querySelector(".hero-stage");
  const cueEl = document.getElementById("scroll-cue");
  let alignedClass = null;
  function setAligned(on) { if (alignedClass === on) return; alignedClass = on; if (stageEl) stageEl.classList.toggle("is-aligned", on); }

  const hlines = Array.prototype.slice.call(document.querySelectorAll(".hl"));
  const secTxt = document.querySelector(".secondary .m-txt");
  const COPY_STAGES = [0.0, 0.30, 0.50, 0.70, 0.85];
  const SWITCH_AT = 0.80;
  let curStage = -1, morphState = -1;
  function updateCopy(p) {
    if (hlines.length) {
      let s = 0;
      for (let i = 0; i < COPY_STAGES.length; i++) if (p >= COPY_STAGES[i]) s = i;
      if (s !== curStage) { curStage = s; for (let i = 0; i < hlines.length; i++) hlines[i].classList.toggle("on", i === s); }
    }
    if (secTxt) {
      secTxt.style.opacity = clamp01(Math.abs(p - SWITCH_AT) / 0.022).toFixed(3);
      const want = p >= SWITCH_AT ? 1 : 0;
      if (want !== morphState) { morphState = want; secTxt.textContent = want ? "one" : "every"; }
    }
  }

  function resize() {
    const w = Math.max(1, canvas.clientWidth || (canvas.parentElement && canvas.parentElement.clientWidth) || 0);
    const h = Math.max(1, canvas.clientHeight || (canvas.parentElement && canvas.parentElement.clientHeight) || 0);
    if (Math.abs(w - lastW) < 0.5 && Math.abs(h - lastH) < 0.5) return;
    lastW = w; lastH = h;
    W = w; H = h; dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + "px"; canvas.style.height = h + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    tierM = W < 640; tierT = W >= 640 && W < 1024;
    const cell = tierM ? 18 : tierT ? 14 : 11;
    grainA = tierM ? 0.24 : tierT ? 0.34 : 0.42;
    const splitV4 = !tierM;
    const rightFrac = 0.42;
    cx = splitV4 ? W * (rightFrac + (1 - rightFrac) * 0.5) : W * 0.5;
    midY = H * (tierM ? 0.40 : 0.5); baseMidY = midY;
    // V6.19 BUGFIX: `amp` (helix radius) used to stay FIXED while `spineLen`
    // (the axial length) scaled with `spineLenMul` — that mismatch is what
    // caused "spine length" to visibly WARP the coil (radius:length ratio
    // skewing) instead of cleanly resizing it: shrinking the spine made the
    // fixed radius relatively huge (a much tighter, denser-looking coil,
    // rings piling up), and stretching it did the opposite in an equally
    // unpredictable way. `baseAmp` is the reference; the live `amp` is
    // rescaled by the SAME `spineLenMul` every frame (see frame()), keeping
    // radius:length proportions constant so the whole helix scales as one
    // consistent shape — a clean bigger/smaller copy, not a distortion.
    // V6.21 REVERT: the V6.20 "grand scale" bump (roughly 2x these numbers)
    // was a mistake — it was tuned by comparing screenshots taken in two
    // DIFFERENT-sized browser windows (my narrower automated test viewport
    // vs. Brano's actual, wider window), not an actual formula difference.
    // hero_v5.js has this EXACT same formula, unchanged, and Brano confirms
    // v2–v5 were "elegant and grand" — so the original numbers were already
    // correct; bumping them just overflowed/cropped awkwardly in his real
    // window ("squeezed"). Reverted verbatim. Camera framing/zoom should be
    // controlled by the new PARAMS.camZoom camera control (pure viewing
    // transform), not by warping the modeled radius — see setCamera below.
    baseAmp = tierM ? Math.min(H * 0.19, W * 0.33) : Math.min(H * 0.26, W * 0.11);
    // V6.16: base length only — the live `spineLenMul` slider scales this to
    // the working `spineLen` every frame (see top of frame()), so it can be
    // tuned without a resize.
    baseSpineLen = W * (tierM ? 1.06 : 0.52);
    spineLen = baseSpineLen * PARAMS.spineLenMul; focal = spineLen; D0 = spineLen * 0.62; S = (focal + D0) / focal;
    mcols = Math.max(1, Math.round(W / cell)); mrows = Math.max(1, Math.round(H / cell)); mcell = W / mcols;
    seed = new Int32Array(mcols * mrows);
    grainDep = new Float32Array(mcols * mrows);   // V6.15 · per-cell gradual "sucked into the spine" depletion
    for (let ry = 0; ry < mrows; ry++) for (let rx = 0; rx < mcols; rx++) { const v = (clusterField(rx, ry) + 1) / 2; let idx = Math.floor(v * NT); if (idx >= NT) idx = NT - 1; if (idx < 0) idx = 0; seed[ry * mcols + rx] = idx; }
    // NOTE: an earlier pass (V6.7) had the STRAND literally claim/relocate a
    // subset of GRAIN cells, which visibly thinned the ambient field where
    // tokens were "pulled" from — reverted per Brano: GRAIN must stay whole,
    // undepleted, everywhere, at all times. GRAIN and STRAND are drawn as
    // two independent passes again, unified only by sharing the same
    // tokens[] set, the same TOKGRY pigment, and the same baseline size —
    // see the STRAND block below (search `V6.8`).
    const zx0 = splitV4 ? rightFrac + 0.05 : 0.05, zx1 = 0.965;
    const zy0 = 0.10, zy1 = 0.92;
    zoneX0 = zx0; zoneX1 = zx1; zoneY0 = zy0; zoneY1 = zy1;
    const GCOLS = splitV4 ? 4 : 5, GROWS = Math.ceil(NB / GCOLS);
    const order = beads.map((_, i) => i).sort((a, c) => (rand(a * 2.7 + 5) - rand(c * 2.7 + 5)));
    beads.forEach((b, idx) => {
      const cellIx = order[idx];
      const col = cellIx % GCOLS, row = Math.floor(cellIx / GCOLS);
      const jx = (rand(idx * 3.1 + 1) - 0.5) * 0.34, jy = (rand(idx * 5.3 + 2) - 0.5) * 0.34;
      b.sx = (zx0 + (zx1 - zx0) * ((col + 0.5 + jx) / GCOLS)) * W;
      b.sy = (zy0 + (zy1 - zy0) * ((row + 0.5 + jy) / GROWS)) * H;
    });
  }
  window.addEventListener("resize", resize);
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => requestAnimationFrame(resize)); ro.observe(canvas.parentElement || canvas); }

  // ---- 3D camera: yaw/pitch + radial OFFSET (fly inside, off the spine) ------
  let cosY = 1, sinY = 0, cosP = 1, sinP = 0, travel = 0, cosR = 1, sinR = 0;
  let offY = 0, offZ = 0;
  let dolly = 0;
  function setCamera(yaw, pitch, roll) {
    cosY = Math.cos(yaw); sinY = Math.sin(yaw); cosP = Math.cos(pitch); sinP = Math.sin(pitch);
    cosR = Math.cos(roll); sinR = Math.sin(roll);
  }
  function proj(Xw, Yw, Zw) {
    const X = Xw - travel, Y = Yw - offY, Z = Zw - offZ;
    const x1 = X * cosY + Z * sinY;
    const z1 = -X * sinY + Z * cosY;
    const y2 = Y * cosP - z1 * sinP;
    const z2 = Y * sinP + z1 * cosP;
    const pf = focal / (focal + D0 + dolly + z2);
    const sx = x1 * pf * S, sy = y2 * pf * S;
    return { X: cx + sx * cosR - sy * sinR, Y: midY + sx * sinR + sy * cosR, pf, z2, den: focal + D0 + dolly + z2 };
  }
  function depthVis(den, strength) {
    if (den <= focal * 0.14) return 1 - strength;
    const nearIn = clamp01((den - focal * 0.14) / (focal * 0.45));
    const farOut = clamp01((focal * 3.2 - den) / (focal * 1.5));
    const v = nearIn * farOut;
    return 1 - strength * (1 - v);
  }
  let ampE = 0;
  let curveAmt = 0;
  function centerY(Xw) { return curveAmt * amp * 2.2 * Math.sin(Xw / spineLen * Math.PI * 0.55 + 0.4); }
  function centerZ(Xw) { return curveAmt * amp * 2.2 * Math.cos(Xw / spineLen * Math.PI * 0.42); }
  function helixW(u, strand, spin) {
    const Xw = (u - 0.5) * spineLen, ph = u * PARAMS.turns * TAU + strand * Math.PI + spin;
    return [Xw, centerY(Xw) + ampE * Math.sin(ph), centerZ(Xw) + ampE * Math.cos(ph)];
  }
  // V6.26 · RIBBON FACING — the strand is a tube wrapped around the spine;
  // at any point its outward wall has a real 3D direction (radially away from
  // the spine axis), so it has a genuine front face (facing the camera) and
  // back face (facing away), and which one we see rotates naturally as the
  // helix spins/the camera moves — a real backface test, not a distance hack.
  function helixNormal(u, strand, spin) {
    const ph = u * PARAMS.turns * TAU + strand * Math.PI + spin;
    return [0, Math.sin(ph), Math.cos(ph)];
  }
  function faceDot(Nx, Ny, Nz) {
    // rotation-only transform (a direction, not a position — no travel/offY/offZ
    // translation), same yaw/pitch the camera view uses. <0 = normal points
    // toward the camera (front face), >0 = points away (back face).
    const nz1 = -Nx * sinY + Nz * cosY;
    return Ny * sinP + nz1 * cosP;
  }

  // ---- scroll driver (smoothed) ---------------------------------------------
  const track = document.getElementById("hero");
  let scrollTarget = 0;
  function readScroll() {
    const rangeTop = track.offsetTop, range = track.offsetHeight - window.innerHeight;
    if (range <= 0) { scrollTarget = 0; return; }
    const p = (window.scrollY - rangeTop) / range;
    scrollTarget = clamp01(p);
    if (cueEl) cueEl.style.opacity = clamp01(1 - p * 12).toFixed(2);
  }
  window.addEventListener("scroll", readScroll, { passive: true });

  // V6.1: mouse repulsion field — idle tactics push away from the cursor like
  // particles (fades out once they've assembled onto the helix).
  canvas.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left; mouseY = e.clientY - rect.top; mouseActive = true;
  });
  canvas.addEventListener("mouseleave", () => { mouseActive = false; mouseX = -9999; mouseY = -9999; });

  // V6.10 EXPERIMENT: optional stroke-only rendering (no fill) — pass a
  // truthy `strokeW` (desired ON-SCREEN px width, e.g. matching the
  // capsule's ~1.0–1.2px ring stroke) to draw the glyph as a thin outline
  // instead of a solid fill. `strokeW` is in real screen pixels; since the
  // token path lives in a 1000-unit box scaled by `sc`, the local lineWidth
  // has to be divided by `sc` so the STROKE stays a constant screen width
  // regardless of the token's drawn size.
  const TOKEN_STROKE_PX = 1.1;             // "one elegant thin line, same as the capsule stroke width"
  // Tried on (V6.10) — reverted: thin outlines undercut the "impressively
  // big when close" read (a huge filled glyph reads heavy/dramatic; a huge
  // OUTLINE reads thin/lacy). Toggle stays here in case it's worth another
  // look later, off by default.
  const TOKEN_STROKE_ONLY = false;
  // `c` (optional) lets this be reused to draw into a DIFFERENT canvas
  // context than the main hero field — used by the V6.17 recap-card
  // snapshots below. Defaults to the main `ctx` everywhere else.
  function drawTok(px, py, size, style, idx, strokeW, c) {
    c = c || ctx;
    c.save(); const sc = size / 1000; c.translate(px, py); c.scale(sc, sc); c.translate(-500, -500);
    if (strokeW) { c.lineWidth = strokeW / sc; c.strokeStyle = style; c.stroke(tokens[idx % NT]); }
    else { c.fillStyle = style; c.fill(tokens[idx % NT], "evenodd"); }
    c.restore();
  }

  // ---- the real logo Y & F, stroked to the exact brand geometry --------------
  function drawY(x, y, s, lw, col) {
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x, y + 0.50 * s); ctx.lineTo(x, y);
    ctx.lineTo(x - 0.365 * s, y - 0.50 * s);
    ctx.moveTo(x, y); ctx.lineTo(x + 0.365 * s, y - 0.50 * s);
    ctx.stroke();
  }
  function drawF(x, y, s, lw, col) {
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x - 0.296 * s, y - 0.50 * s); ctx.lineTo(x - 0.296 * s, y + 0.50 * s);
    ctx.moveTo(x - 0.296 * s, y - 0.50 * s); ctx.lineTo(x + 0.303 * s, y - 0.50 * s);
    ctx.moveTo(x - 0.296 * s, y - 0.06 * s); ctx.lineTo(x + 0.144 * s, y - 0.06 * s);
    ctx.stroke();
  }

  // ---- V6.2 · animated MESH-GRADIENT background ------------------------------
  // Matches the actual juangarcia.ch reference (confirmed by screenshot): NOT
  // small glowing blobs — one giant soft-edged "front" of fully saturated
  // colour (yellow or white) that dominates most of the frame at any moment,
  // with a WIDE feathered diagonal boundary where they meet (the "diffusion"
  // is edge width, not opacity), slowly drifting/rolling like a landscape
  // horizon. Built from 3 large low-frequency sine waves summed into one
  // field, then passed through a WIDE smoothstep so the result sits mostly at
  // 0 or 1 (saturated) with a broad soft transition — rendered into a small
  // offscreen buffer and upscaled with image smoothing.
  const MESH_W = 64, MESH_H = 40;
  const meshCanvas = document.createElement("canvas");
  meshCanvas.width = MESH_W; meshCanvas.height = MESH_H;
  const meshCtx = meshCanvas.getContext("2d");
  const meshImg = meshCtx.createImageData(MESH_W, MESH_H);
  // V6.12: Brano wants the BACKGROUND gradient's yellow swapped for an
  // off-white — this is the background mesh only, NOT the DNA/spine/capsule
  // structural yellow (that stays yellow, see yel()/YELLOW above — an
  // earlier pass wrongly changed THAT instead and was reverted). Now a live
  // slider (`meshWarmth`, in the debug panel) blends between the two ends
  // instead of a single hardcoded value, so it's tunable without a re-edit.
  // `let` (not `const`) — the debug panel's "randomize bg" button reassigns
  // this to a freshly rolled pastel tint, live.
  let MESH_OFFWHITE = [244, 238, 222];
  const MESH_ORIG_YEL = [251, 244, 0];         // FBF400
  function hsl2rgb(h, s, l) {
    const a = s * Math.min(l, 1 - l);
    const f = (n) => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
    return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
  }
  // BUGFIX (round 2): the site's own panel only exposes ONE "frequency" slider
  // (1.8) — there's no separate fx/fy pair. A clean 2-term diagonal sine at
  // that frequency reads as a repeating barber-pole stripe (confirmed by
  // rendering it standalone and comparing against a live screenshot of the
  // reference) — the real thing is organic, multi-lobed, non-repeating, like
  // rolling terrain. Fixed by summing 3 sine waves at DIFFERENT (non-harmonic)
  // directions at the same base frequency — an interference field, not a
  // clean stripe — verified side-by-side against the reference before landing.
  // V6.16 · frequency/edge/speed moved to PARAMS (meshFreq/meshEdge/meshSpeed)
  // so they're live-tunable — "total control" of the background. `fieldVal`
  // now also supports swapping the whole gradient FORM (`meshPreset`), plus
  // toggling each of the 3 organic layers on/off individually.
  function fieldVal(u, v, t) {
    const f = PARAMS.meshFreq;
    if (PARAMS.meshPreset === "diagonal") {
      return Math.sin((u * f * 1.0 + v * f * 0.6 + t) * Math.PI);
    }
    if (PARAMS.meshPreset === "radial") {
      const du = u - 0.5, dv = v - 0.5, r = Math.sqrt(du * du + dv * dv) * 2;
      return Math.sin((r * f * 1.6 - t * 2) * Math.PI);
    }
    if (PARAMS.meshPreset === "bands") {
      return Math.sin((v * f * 1.4 + t) * Math.PI);
    }
    // "organic" (default) — the original multi-lobe interference field: 3
    // sine waves at different non-harmonic directions, individually
    // toggleable as layer 1/2/3 in the panel.
    let n = 0;
    if (PARAMS.meshLayer1) n += Math.sin((u * f * 1.0 + v * f * 0.6 + t) * Math.PI);
    if (PARAMS.meshLayer2) n += Math.sin((u * f * -0.7 + v * f * 1.0 - t * 0.8 + 1.7) * Math.PI) * 0.8;
    if (PARAMS.meshLayer3) n += Math.sin((u * f * 0.5 + v * f * -0.9 + t * 0.6 + 3.1) * Math.PI) * 0.6;
    return n / 2.4;                                          // organic multi-lobe field, roughly ±1
  }
  function drawMesh(now) {
    const t = now * PARAMS.meshSpeed * 0.001;                 // live-tunable drift speed
    const d = meshImg.data;
    const meshYel = mixColor(MESH_OFFWHITE, MESH_ORIG_YEL, PARAMS.meshWarmth);
    for (let my = 0; my < MESH_H; my++) {
      const v = my / (MESH_H - 1);
      for (let mx = 0; mx < MESH_W; mx++) {
        const u = mx / (MESH_W - 1);
        const n = fieldVal(u, v, t);
        const mix = clamp01(0.5 + n / (2 * PARAMS.meshEdge));  // wide feathered front, mostly saturated either side
        const idx = (my * MESH_W + mx) * 4;
        d[idx] = 255 + (meshYel[0] - 255) * mix;
        d[idx + 1] = 255 + (meshYel[1] - 255) * mix;
        d[idx + 2] = 255 + (meshYel[2] - 255) * mix;
        d[idx + 3] = 255;
      }
    }
    meshCtx.putImageData(meshImg, 0, 0);
  }

  let prog = 0, last = performance.now();
  const render = new Array(NB);
  const caps = [];   // V6: per-frame capsule descriptors (built, relaxed, then drawn)

  function frame(now) {
    const dt = Math.min(now - last, 50); last = now;
    if (!START) START = now;
    prog += (scrollTarget - prog) * Math.min(1, dt * 0.010);
    const p = prog < 0.0005 ? 0 : prog;
    const spin = now * SPIN * (RMOTION ? 0.16 : 1);
    // V6.16 · spine length is live-tunable — recompute every frame from the
    // resize-time base length so the panel slider works without a resize.
    // V6.19: `amp` (helix radius) is rescaled by the SAME factor (see the
    // resize()-time comment on `baseAmp`) so the whole helix resizes as one
    // consistent shape instead of the radius:length ratio warping.
    spineLen = baseSpineLen * PARAMS.spineLenMul; focal = spineLen; D0 = spineLen * 0.62; S = (focal + D0) / focal;
    amp = baseAmp * PARAMS.spineLenMul;
    updateCopy(p);
    const flyOutF = smooth(seg(p, 0.70, 0.82));
    midY = baseMidY + H * 0.11 * smooth(seg(p, 0.34, 0.5)) * (1 - flyOutF);

    const clock = smooth(seg(p, 0.02, 0.34));
    const form45 = clock;
    const grow = smooth(seg(p, 0.06, 0.32));
    const assemble = clock;
    const flightProg = smooth(seg(p, 0.36, 0.70));
    const aligned = smooth(seg(p, 0.26, 0.44));
    const logoForm = smooth(seg(p, 0.80, 0.92));
    const logoShrink = smooth(seg(p, 0.92, 1.0));
    const strandDim = smooth(seg(p, 0.90, 1.0));
    const spineInk = smooth(seg(p, 0.82, 0.96));
    const letterA = logoForm;
    const sysScale = 1 - 0.35 * logoShrink;
    const tacticsA = 1 - 0.12 * logoShrink;
    ampE = amp * sysScale;
    // V6.23 · STRAND SPAN — independent "how far the coil physically reaches"
    // window (distinct from `turns`, which only controls winding tightness).
    // Computed once here so the grain-suck attractors, rungs and tokens below
    // all clip to the exact same [spanLo, spanHi] range — nothing ever floats
    // past where the strand actually ends. 1.0 = full spine (unchanged default).
    const spanLo = 0.5 - 0.5 * PARAMS.strandSpan, spanHi = 0.5 + 0.5 * PARAMS.strandSpan;
    let drawnHalf = 0.03 + 0.97 * grow;
    drawnHalf = drawnHalf * (1 - logoForm) + 0.22 * logoForm;

    const flyOut = smooth(seg(p, 0.70, 0.82));
    const resolve = smooth(seg(p, 0.82, 0.93));
    const wIn = (1 - flyOut);
    const ride = smooth(seg(p, 0.32, 0.46));
    const cometPull = flyOut * (1 - resolve);
    const tunnelIn = smooth(seg(p, 0.44, 0.58)) * (1 - flyOut) * (1 - resolve);
    // V6.22 · camera-only controls (PARAMS.cam*) — these scale the FINAL
    // viewing-transform values only (distance, yaw, pitch, roll), never the
    // modeled world geometry (spine/amp/turns). Per Brano's explicit note
    // after the spine-length mistake: a control must be purely "enhancing,"
    // never distorting — multiplying the camera's own numbers can't warp the
    // shapes it's looking at, it can only change the vantage point.
    dolly = (spineLen * 0.95 * (1 - ride) + spineLen * 1.25 * cometPull - spineLen * 0.42 * tunnelIn) * PARAMS.camZoom;
    curveAmt = 0.9 * Math.sin(flightProg * Math.PI) * wIn;
    travel = (smooth(flightProg) * 0.9 - 0.5) * spineLen * (1 - resolve) * ride * (1 - flyOut);
    const dX = spineLen * 0.03;
    const tY = (centerY(travel + dX) - centerY(travel - dX)) / (2 * dX);
    const tZ = (centerZ(travel + dX) - centerZ(travel - dX)) / (2 * dX);
    const camPhi = spin * 0.25 + flightProg * 0.9;
    const radial = amp * 0.3 * wIn * (1 - resolve) * ride;
    offY = centerY(travel) + radial * Math.sin(camPhi);
    offZ = centerZ(travel) + radial * Math.cos(camPhi);
    const yaw = ((1.30 * wIn) * (1 - resolve) + tZ * 1.1 * wIn * ride + 0.62 * cometPull + 0.20 * tunnelIn) * PARAMS.camYaw;
    const pitch = ((-0.05 - tY * 1.1 * ride) * wIn * (1 - resolve) + 0.30 * cometPull) * PARAMS.camPitch;
    const roll = (-45 * D2R + (tZ * 0.6 + 0.05 * Math.sin(flightProg * Math.PI * 3.0)) * wIn * (1 - resolve) * ride) * PARAMS.camRoll;

    setAligned(p > 0.36 && p < 0.86);
    setCamera(yaw, pitch, roll);
    const uiS = Math.max(0.62, Math.min(1.2, W / 1000));
    ctx.clearRect(0, 0, W, H);

    // ---- V6: mesh-gradient background (replaces V5's two flat radial blobs) --
    {
      drawMesh(now);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(meshCanvas, 0, 0, MESH_W, MESH_H, 0, 0, W, H);
    }

    // ---- V6.14 · GRAIN-SUCK ATTRACTORS — computed BEFORE the GRAIN draw so
    //      nearby dust can visibly lead into the forming spiral, not just
    //      spawn a few sparkles near it. A sparse set of points along the
    //      helix that are currently mid-transition (actively being "built")
    //      each act as a soft magnet: any GRAIN cell within range gets
    //      pulled toward the nearest one, proportional to proximity and how
    //      active that point's transition currently is. Cheap (~60
    //      attractors × the grid), and it's the SAME reveal logic the STRAND
    //      loop uses so the pull always points at a real, currently-forming
    //      part of the rope.
    const attractors = [];
    if (PARAMS.burstOn && ampE > 1) {
      const ATT_N = 70;
      for (let st = 0; st < 2; st++) {
        for (let k = 0; k < ATT_N; k++) {
          const u = spanLo + (spanHi - spanLo) * ((k + 0.5) / ATT_N);
          const af0 = (((u * PARAMS.turns * TAU + st * Math.PI) % TAU) + TAU) % TAU / TAU;
          const revRaw = clamp01((assemble * 1.2 - af0 * 0.8) / PARAMS.revealWidth);
          const reveal = assemble >= 0.999 ? 1 : (revRaw < 0.5 ? 4 * revRaw * revRaw * revRaw : 1 - Math.pow(-2 * revRaw + 2, 3) / 2);
          if (reveal < 0.06 || reveal > 0.88) continue;    // only actively-transitioning points pull — a resolved rope doesn't need to "suck" any more
          const strength = 1 - Math.abs(reveal - 0.42) / 0.6;
          if (strength <= 0.05) continue;
          const cur = proj(...helixW(u, st, spin));
          const vv = depthVis(cur.den, tunnelIn);
          if (vv <= 0.05) continue;
          attractors.push({ x: cur.X, y: cur.Y, strength: strength * vv });
        }
      }
    }
    const ATT_RADIUS = 150 * uiS, ATT_RADIUS2 = ATT_RADIUS * ATT_RADIUS;

    // ---- V6.4 · GRAIN — the real full-bleed ambient token field (V3/V4
    //      heritage, restored). ALWAYS ON, quiet — this is not gated by
    //      scroll progress at all. A full grid of cells covers the canvas;
    //      only the cells sitting on the rising edge of a slow travelling
    //      wave (`fringe`) actually show a token, so it reads as organic,
    //      clustered dust rather than a uniform sprinkle. The SAME tokens[]
    //      set and the SAME grey pigment (TOKGRY) used for the STRAND below
    //      are used here too — GRAIN and STRAND are one token language, not
    //      two different effects. V6.14: cells near an active build point
    //      visibly LEAD INTO the spiral (position pulled, not just a nearby
    //      sparkle) — "suck the grain, leads tokens into the spiral," per
    //      Brano.
    {
      const tb = now * TIME_SPEED * 0.32;             // shared slow drift clock
      const cwT = now * 0.00007;                       // very slow travelling wave = the "swell"
      for (let ry = 0; ry < mrows; ry++) {
        for (let rx = 0; rx < mcols; rx++) {
          const wv = colorWave(rx / mcols, ry / mrows, cwT);
          const fringe = 1 - Math.min(1, Math.abs(wv - 0.15) / 0.34);
          if (fringe < 0.16) continue;                  // off the wave edge → calm/empty, keeps it quiet
          const luma = surfaceLuma(rx, ry, tb);
          const tone = Math.min((1 - luma) * GAIN, TMAX);
          const size = tone * mcell * 0.62;
          if (size <= 0.5) continue;
          let a = grainA * fringe * (PARAMS.strokeOnly ? 1.3 : 0.85);   // outline reads lighter than a fill at the same alpha — compensate
          if (a <= 0.02) continue;
          let px = (rx + 0.5) * mcell, py = (ry + 0.5) * mcell, drawSize = size;
          // V6.14 · pull this cell toward the single nearest active attractor
          // (not a sum of all of them — one clear lead-in direction reads
          // better than several fighting pulls). Also nudges size/alpha up
          // a touch while being pulled, so the streaming motion itself has
          // a bit more presence, not just a repositioned dot.
          let bestF = 0, bestDX = 0, bestDY = 0;
          for (let ai = 0; ai < attractors.length; ai++) {
            const at = attractors[ai];
            const dx = at.x - px, dy = at.y - py, d2 = dx * dx + dy * dy;
            if (d2 >= ATT_RADIUS2) continue;
            const d = Math.sqrt(d2) || 0.001;
            const f = (1 - d / ATT_RADIUS) * at.strength;
            if (f > bestF) { bestF = f; bestDX = dx; bestDY = dy; }
          }
          // V6.15 · GRADUAL DEPLETION — per-cell persistent state (not a
          // per-frame relocation): a cell under active pull slowly loses its
          // own presence over time, because that dust is genuinely being
          // assembled into the spine, not just nudged aside — "leave no
          // grain where they come from." Recovers slowly once the pull
          // moves on, so scrolling back restores the field instead of
          // leaving a permanent scar (the failure mode of the earlier V6.7
          // instant-relocation attempt). Capped below 1 (grainDepleteMax)
          // so it always reads as thinned dust, never a hard black hole.
          const cellIdx = ry * mcols + rx;
          const dep = grainDep[cellIdx];
          if (bestF > 0.05) grainDep[cellIdx] = Math.min(PARAMS.grainDepleteMax, dep + bestF * 0.0024 * dt);
          else grainDep[cellIdx] = Math.max(0, dep - 0.00028 * dt);
          const keep = 1 - grainDep[cellIdx];
          if (bestF > 0.02) {
            px += bestDX * bestF * 0.55; py += bestDY * bestF * 0.55;
            drawSize *= 1 + bestF * 0.6;
            a = Math.min(0.95, a * (1 + bestF * 0.9));
          }
          a *= keep;
          if (a <= 0.02) continue;
          drawTok(px, py, drawSize, TOKGRY + a.toFixed(3) + ")", seed[cellIdx], PARAMS.strokeOnly ? TOKEN_STROKE_PX : 0);
        }
      }
    }

    const uLo = 0.5 - 0.5 * drawnHalf, uHi = 0.5 + 0.5 * drawnHalf;
    const spineCol = mixColor(YELLOW, INK, spineInk);
    const handoff = smooth(seg(p, 0.28, 0.35));
    const spineA = clamp01(form45 * 1.5);
    if (spineA > 0.001 || logoForm > 0) {
      const sa = (0.42 + 0.5 * Math.max(grow, handoff)) * (1 - 0.92 * logoForm) * spineA;
      const camUs = 0.5 + (travel / spineLen);
      const sLoU = Math.min(uLo, camUs - 0.5);
      const sHiU = Math.max(uHi, camUs + 3.2 * tunnelIn);
      const ssegs = Math.max(48, Math.round(72 * (sHiU - sLoU)));
      ctx.lineWidth = 1.7; ctx.lineCap = "round";
      let prevQ = null;
      for (let i = 0; i <= ssegs; i++) {
        const u = sLoU + (sHiU - sLoU) * (i / ssegs); const Xw = (u - 0.5) * spineLen;
        const q = proj(Xw, centerY(Xw), centerZ(Xw));
        const behind = q.den <= focal * 0.14 && tunnelIn > 0.5;
        if (prevQ && !behind && !prevQ.behind) {
          const vv = tunnelIn > 0.01 ? depthVis((q.den + prevQ.den) * 0.5, tunnelIn) : 1;
          if (vv > 0.01) {
            ctx.strokeStyle = rgba(spineCol, (sa * vv).toFixed(3));
            ctx.beginPath(); ctx.moveTo(prevQ.X, prevQ.Y); ctx.lineTo(q.X, q.Y); ctx.stroke();
          }
        }
        q.behind = behind; prevQ = q;
      }
    }

    // ---- double helix — V6 · CHANGE 3: strands are a token chain.
    //      Cross-rungs (strand-to-strand) unchanged.
    // Gate on ampE alone — cheap and sufficient; `ae`/`reveal` below already
    // fade the strand tokens' alpha to ~0 when not yet due to appear.
    if (ampE > 1) {
      const ae = smooth(assemble) * (1 - 0.5 * strandDim) * (1 + 2.0 * flyOut) * (1 + 2.4 * tunnelIn);
      const fden = 4 * ampE;
      // V6.9 · BUILD RESHAPE — "build from whole, not a bottom-growing
      // snake." The old approach revealed a single contiguous u-window that
      // grew outward from the centre — however smoothly eased, it always
      // read as ONE front creeping along, i.e. a snake. Replaced with the
      // exact staggered-reveal formula the TACTIC beads already use for
      // their own assembly (`af`/`aeRaw`/cubic ease): because the helix
      // winds `TURNS` (2.6) times, that phase wraps multiple times across
      // the FULL u-range, so several separate "stories" (one per winding)
      // bloom in at once, spread along the ENTIRE length, rather than a
      // single point extending. The full 0..1 range is iterated every
      // frame — nothing is windowed/hidden by scroll position any more,
      // only by each token's own `reveal` value. Widened denominator (0.55
      // vs the beads' 0.42) makes each story's own transition a bit more
      // gradual/slower-reading, per Brano's "slower build" note.
      const TOK_BASE = mcell * PARAMS.tokBaseScale * uiS;   // same nominal size the GRAIN tokens are drawn at
      // `arrayDensity` controls the STEP COUNT across the same fixed length —
      // higher = more samples packed into the same space = tokens overlap;
      // lower = fewer samples = visible gaps between them. Live-tunable.
      const STEPS_FULL = Math.max(60, Math.round(460 * PARAMS.arrayDensity));
      const strokeArg = PARAMS.strokeOnly ? TOKEN_STROKE_PX : 0;
      // V6.24 · depth reference points for the physically-motivated close-up
      // boost below — see closeBoost.
      const denNear = focal * PARAMS.closeNear, denFar = focal * PARAMS.closeFar;
      // V6.24 · ONE shared reveal formula for BOTH the tokens and the rungs
      // below, keyed on the exact same index `i` (0..STEPS_FULL) the token
      // loop iterates — so a rung's endpoint reveal is bit-for-bit the same
      // value that decides whether that exact token is drawn. No separate
      // approximation, no divergence possible.
      const revealAt = (i, st) => {
        const u = spanLo + (spanHi - spanLo) * (i / STEPS_FULL);
        const af0 = (((u * PARAMS.turns * TAU + st * Math.PI) % TAU) + TAU) % TAU / TAU;
        const rndAf = hash01(i * 3.7 + st * 91.3, st * 5.1 + i * 1.9);
        const af = af0 * PARAMS.buildOrder + rndAf * (1 - PARAMS.buildOrder);
        const revRaw = clamp01((assemble * 1.2 - af * 0.8) / PARAMS.revealWidth);
        return assemble >= 0.999 ? 1 : (revRaw < 0.5 ? 4 * revRaw * revRaw * revRaw : 1 - Math.pow(-2 * revRaw + 2, 3) / 2);
      };
      // ---- RUNGS — V6.24 BUGFIX (real fix, not a fade): the old rung loop
      // sampled a SEPARATE, narrower build-progress window (centred on
      // assemble/camU) than the tokens, which bloom across the FULL span in
      // several "stories" at once (see above) — so a token could appear well
      // outside that window with no rung ever reaching it, or a rung could
      // sit inside the window before its token had bloomed there: "unused
      // rungs ending without a strand connection." Fixed by sampling rungs
      // on the EXACT SAME grid/index the tokens use (`revealAt`, i
      // 0..STEPS_FULL) — a rung is only drawn between the two strand tokens
      // that are THEMSELVES currently drawn at that i, so it always reaches
      // precisely as far as the strand actually does, never short, never past.
      const rungStep = Math.max(1, Math.round(PARAMS.rungStep));   // live-tunable ladder-rung spacing — lower = more rungs
      for (let i = 0; i <= STEPS_FULL; i += rungStep) {
        const revA = revealAt(i, 0), revB = revealAt(i, 1);
        if (revA <= 0.01 || revB <= 0.01) continue;
        const u = spanLo + (spanHi - spanLo) * (i / STEPS_FULL);
        const A = proj(...helixW(u, 0, spin)), B = proj(...helixW(u, 1, spin));
        const dd = clamp01(0.5 - (A.z2 + B.z2) / fden);
        const vv = depthVis((A.den + B.den) * 0.5, tunnelIn);
        if (vv <= 0.01) continue;
        const revMin = Math.min(revA, revB);
        ctx.strokeStyle = yel((0.03 + 0.08 * dd) * ae * vv * (1 - 0.5 * tunnelIn) * revMin); ctx.lineWidth = 0.6 + 0.6 * dd;
        ctx.beginPath(); ctx.moveTo(A.X, A.Y); ctx.lineTo(B.X, B.Y); ctx.stroke();
      }
      for (let st = 0; st < 2; st++) {
        const tokIdx0 = st * 17;   // stable per-strand offset so the two strands don't repeat identically
        for (let i = 0; i <= STEPS_FULL; i++) {
          const reveal = revealAt(i, st);
          if (reveal <= 0.01) continue;
          // V6.23: sample across the strand's actual SPAN, not always the
          // full 0..1 spine — same fixed sample count either way, so density
          // stays constant regardless of how much of the spine is in use.
          const u = spanLo + (spanHi - spanLo) * (i / STEPS_FULL);
          const cur = proj(...helixW(u, st, spin));
          const vv = depthVis(cur.den, tunnelIn);
          if (vv <= 0.01) continue;
          const tIdx = (tokIdx0 + i) % NT;
          // V6.23/24 · CLOSE-UP GROWTH, on the token's ACTUAL camera-space
          // depth (`cur.den` — the same number the perspective divide and
          // the fog already use): nearer to the camera = bigger, always on,
          // no phase gating — literally "when they're close, you see them
          // bigger." `closeNear`/`closeFar` (× focal) are clamped to stay
          // above the ~0.14×focal fog floor so it can't self-cancel against
          // depthVis. `denT` alone is a real, physically-grounded closeness
          // value from 0 (far) to 1 (as close as this scene ever gets).
          const denT = clamp01((denFar - cur.den) / (denFar - denNear));
          // V6.25 · EVERY token scales with its own real distance — close =
          // big, far = small, no exceptions, no "eligible" subset (a fixed
          // sparse subset was tried in V6.24 and correctly rejected: it made
          // neighboring tokens at the SAME distance look wildly different for
          // no visible reason, reading as arbitrary scatter, not physics).
          const closeBoost = 1 + Math.pow(denT, PARAMS.closeExp) * (PARAMS.closeCap - 1);
          const tsize = TOK_BASE * closeBoost * smooth(reveal);
          // V6.25 BUGFIX: with EVERY nearby token enlarging together (a whole
          // arc of the coil can share a similar close depth), many big
          // overlapping semi-opaque shapes still alpha-composite toward a
          // solid mass — same root cause as V6.20/22/24. Rather than hiding
          // some tokens (V6.24's rejected fix), each token's OWN alpha now
          // tapers down a little as it enlarges (`alphaTaper`), so a crowd of
          // big overlapping shapes lightens instead of saturating to black —
          // every token still gets visibly bigger AND stays legible.
          const alphaTaper = 1 / Math.pow(closeBoost, 0.4);
          const tAlpha = Math.min(0.92, PARAMS.tokAlphaMax * ae * vv * reveal * alphaTaper);
          // V6.26 · RIBBON FACE — the strand is a tube wrapped around the
          // spine; its wall has a real outward direction, so it has a genuine
          // front (facing camera) and back (facing away). A true backface
          // test (surface normal · view direction, via the SAME yaw/pitch the
          // camera uses) decides which we're seeing at this exact point — as
          // the helix spins and the camera moves, the ribbon naturally shows
          // front here, back there, seamlessly, because it's the real 3D
          // rotation, not a fake keyed to distance.
          const [nx, ny, nz] = helixNormal(u, st, spin);
          const nz2 = faceDot(nx, ny, nz);
          const faceT = smooth(clamp01(0.5 - nz2 * 0.5));   // 1 = front face toward camera, 0 = back face
          if (st === 0 && i % 40 === 0 && Math.random() < 0.02) console.log("YFDBG", { u: u.toFixed(3), nz2: nz2.toFixed(3), faceT: faceT.toFixed(3), sinY, cosY, sinP, cosP });
          const faceMixed = PARAMS.ribbonFaceMix > 0.01 ? mixColor(TOK_BACK_RGB, TOKGRY_RGB, faceT * PARAMS.ribbonFaceMix + (1 - PARAMS.ribbonFaceMix)) : TOKGRY_RGB;
          // richen toward a darker tone as a token gets closer/bigger — a
          // huge PALE grey doesn't pop against the (now lighter) bg the way
          // a huge RICH grey does; this is what actually restores the
          // "impressive" read, not just raw size. Denominator now scales
          // with the tuned cap instead of a fixed constant.
          const closeMix = clamp01((closeBoost - 1) / Math.max(1, PARAMS.closeCap - 1)) * PARAMS.closeContrast;
          const tokColor = closeMix > 0.01 ? mixColor(faceMixed, TOK_DARK_RGB, closeMix) : faceMixed;
          if (tAlpha > 0.02) drawTok(cur.X, cur.Y, tsize, rgba(tokColor, tAlpha.toFixed(3)), tIdx, strokeArg);
          // V6.25 · a thin, faint edge on big/close tokens keeps overlapping
          // shapes visually SEPARATE (a boundary line reads as "many distinct
          // big tokens" even when they overlap) instead of their fills
          // melting into one contour-less mass.
          if (closeBoost > 1.6 && tAlpha > 0.02) {
            const sc2 = tsize / 1000;
            ctx.save(); ctx.translate(cur.X, cur.Y); ctx.scale(sc2, sc2); ctx.translate(-500, -500);
            ctx.lineWidth = 1.3 / sc2;
            ctx.strokeStyle = rgba(INK, Math.min(0.3, 0.05 * (closeBoost - 1)).toFixed(3));
            ctx.stroke(tokens[tIdx % NT]);
            ctx.restore();
          }
          // REMOVED (V6.18) · the old V6.11 "burst motes" experiment drew 2
          // extra scattered grey dots per mid-transition token. Since MANY
          // tokens transition simultaneously (the multi-"story" build wraps
          // several times across the full u-range), this stacked into a
          // messy, cluttered "bulk dirty colocation of tokens flying around
          // the strand" — Brano's words, and correctly so. The V6.14
          // attractor-based grain pull (see the GRAIN loop above) already
          // covers "suck the grain into the spiral" more cleanly — this
          // redundant, noisier layer is gone.
        }
      }
    }

    // ---- V7 · SOLUTION-SLICE GATES ---------------------------------------------
    // New mechanic, same S3 tunnel-flight scene (confirmed with Brano — no new
    // scroll phase). Each of the 7 SOLUTIONS gets a milestone "gate": a ring,
    // perpendicular to the SPINE, sitting at that solution's centre point
    // along the helix (`solCenterU[s]`, already used elsewhere for the S4
    // label ring — same milestone, different moment). As the camera
    // approaches through the tunnel the gate fades in, brightens as the
    // camera passes through it, then fades again once clearly behind —
    // "just appeared and then move on when clearly passed," not persistent.
    // While a gate is active it also lifts the ~5 TACTICS belonging to that
    // SOLUTION (`b.s === s`) — a brief highlight boost applied in the
    // capsule loop below — so passing through visibly "collects" them.
    const camU = 0.5 + (travel / spineLen);
    const gateInfo = new Array(NS);
    const GATE_WINDOW = 0.11;   // how far ahead/behind camU a gate starts fading in/out
    for (let s = 0; s < NS; s++) {
      const dU = solCenterU[s] - camU;               // >0 = ahead of camera, <0 = passed
      // triangular window centred on the gate: 0 far outside, 1 exactly at camU
      const near = clamp01(1 - Math.abs(dU) / GATE_WINDOW);
      // asymmetric: hangs on slightly longer just after passing (dU<0) than
      // it anticipates before arriving, reads as "arrive → collect → move on"
      const arrive = dU > 0 ? near : near * 0.8;
      const gateAlpha = smooth(arrive) * tunnelIn * (1 - flyOut);
      gateInfo[s] = { alpha: gateAlpha, highlight: gateAlpha };
    }
    if (ampE > 1) {
      for (let s = 0; s < NS; s++) {
        const ga = gateInfo[s].alpha;
        if (ga <= 0.02) continue;
        const Xw = (solCenterU[s] - 0.5) * spineLen;
        const baseY = centerY(Xw), baseZ = centerZ(Xw);
        const GATE_R = ampE * 1.35;
        const RSEG = 40;
        let prevG = null;
        for (let gi2 = 0; gi2 <= RSEG; gi2++) {
          const gph = (gi2 / RSEG) * TAU;
          const gy = baseY + GATE_R * Math.sin(gph), gz = baseZ + GATE_R * Math.cos(gph);
          const gp = proj(Xw, gy, gz);
          const gvv = depthVis(gp.den, tunnelIn);
          if (prevG && gvv > 0.02 && prevG.vv > 0.02) {
            ctx.strokeStyle = yel((0.5 * ga * Math.min(gvv, prevG.vv)).toFixed(3));
            ctx.lineWidth = 1.3;
            ctx.beginPath(); ctx.moveTo(prevG.X, prevG.Y); ctx.lineTo(gp.X, gp.Y); ctx.stroke();
          }
          prevG = { X: gp.X, Y: gp.Y, vv: gvv };
        }
        // the SOLUTION name, centred in the gate, so passing through reads
        // as "this segment IS <solution>" — the categories-you-buy framing.
        const centerP = proj(Xw, baseY, baseZ);
        const gvvC = depthVis(centerP.den, tunnelIn);
        if (gvvC > 0.05) {
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.font = "700 " + (15 * uiS).toFixed(1) + 'px "Helvetica Neue", Arial, sans-serif';
          ctx.fillStyle = yel((0.8 * ga * gvvC).toFixed(3));
          ctx.fillText(SOLS[s], centerP.X, centerP.Y);
        }
      }
    }

    // ---- beads: IDLE scatter (pop/breathe) → PULLED onto the helix -----------
    const scatterW = 1 - smooth(assemble);
    const c0 = proj(0, 0, 0);
    for (let k = 0; k < NB; k++) {
      const b = beads[k];
      const af = (((b.u * PARAMS.turns * TAU + b.strand * Math.PI) % TAU) + TAU) % TAU / TAU;
      const aeRaw = clamp01((assemble * 1.2 - af * 0.8) / 0.42);
      const ae = assemble >= 0.999 ? 1 : (aeRaw < 0.5 ? 4 * aeRaw * aeRaw * aeRaw : 1 - Math.pow(-2 * aeRaw + 2, 3) / 2);
      const al = clamp01(ae);
      const flux = 4 * al * (1 - al);
      const hp = proj(...helixW(b.u, b.strand, spin));
      const drift = 1 - al;
      // V6.1 — ALIVE life-cycle: each idle tactic appears, takes prominence,
      // leaves, then reappears elsewhere. Continuous, staggered per-bead (own
      // cycleLen + phase), NOT a one-shot settle. Fades out entirely once the
      // bead is assembled onto the helix (scatterW → 0).
      const rawPhase = (now - START) / b.cycleLen + b.pop;
      const cycleIdx = Math.floor(rawPhase);
      const ph = rawPhase - cycleIdx;
      if (cycleIdx !== b.lastCycle) {
        b.lastCycle = cycleIdx;
        const rx = rand(cycleIdx * 7.13 + b.i * 3.7 + 11), ry = rand(cycleIdx * 4.71 + b.i * 9.2 + 5);
        b.sx = (zoneX0 + (zoneX1 - zoneX0) * rx) * W;
        b.sy = (zoneY0 + (zoneY1 - zoneY0) * ry) * H;
        // BUGFIX: the smoothed capsule anchor only updates while a label is
        // shown, so it went stale during the hidden phase — when the tactic
        // reappeared elsewhere its capsule would visibly SLIDE IN from the old
        // dead spot instead of just appearing. Reset it at the moment of
        // relocation so it re-anchors fresh, with no old separation/side bias.
        b.capCX = undefined; b.capCY = undefined; b.capOX = 0; b.capOY = 0; b.side = undefined; b.capFresh = true;
      }
      let env, envScale;
      if (ph < 0.08) { env = 0; envScale = 0.5; }                                    // hidden
      else if (ph < 0.22) { const t = smooth((ph - 0.08) / 0.14); env = t; envScale = 0.5 + 1.0 * t; }   // appears, a touch big
      else if (ph < 0.30) { const t = smooth((ph - 0.22) / 0.08); env = 1; envScale = 1.5 - 0.5 * t; }   // settles
      else if (ph < 0.62) { env = 1; envScale = 1; }                                 // leads (prominent, held)
      else if (ph < 0.78) { const t = smooth((ph - 0.62) / 0.16); env = 1 - t; envScale = 1 - 0.15 * t; } // leaves
      else { env = 0; envScale = 0.85; }                                             // hidden again
      const dx = Math.cos(now * 0.00022 + b.i * 1.3) * W * 0.006 * drift;
      const dy = Math.sin(now * 0.00027 + b.i * 1.7) * H * 0.010 * drift;
      const bx = b.sx + dx, by = b.sy + dy;
      let x = bx + (hp.X - bx) * al, y = by + (hp.Y - by) * al;
      x += (c0.X - x) * 0.22 * flux; y += (c0.Y - y) * 0.22 * flux;
      // mouse repulsion — particle-like push, idle tactics only (fades as they assemble)
      if (mouseActive && scatterW > 0.02) {
        const ddx = x - mouseX, ddy = y - mouseY, dist = Math.sqrt(ddx * ddx + ddy * ddy) + 0.001, RAD = 130;
        if (dist < RAD) {
          const f = 1 - dist / RAD, push = f * f * 46 * scatterW;
          b.mouseOX += ((ddx / dist) * push - b.mouseOX) * 0.35;
          b.mouseOY += ((ddy / dist) * push - b.mouseOY) * 0.35;
        } else { b.mouseOX *= 0.9; b.mouseOY *= 0.9; }
      } else { b.mouseOX *= 0.9; b.mouseOY *= 0.9; }
      x += b.mouseOX; y += b.mouseOY;
      const gatherPinch = 1 - 0.25 * flux;
      const d = clamp01(0.5 - hp.z2 / (2 * ampE));
      let popS = 1, popA = 1;
      if (scatterW > 0.02) {
        popS = 1 + (envScale - 1) * scatterW;
        popA = 1 - (1 - env) * scatterW;
      }
      const spXw = (b.u - 0.5) * spineLen; const sp = proj(spXw, centerY(spXw), centerZ(spXw));
      const vis = depthVis(hp.den, tunnelIn);
      render[k] = { b, x, y, z2: hp.z2, pf: hp.pf, d, ae: al, popS: popS * gatherPinch, popA, spX: sp.X, spY: sp.Y, vis };
    }
    render.sort((p1, q1) => q1.z2 - p1.z2);

    let logoDrawn = false;
    function paintLogo() {
      if (letterA <= 0.02) return;
      const L = H * 0.078;
      const slashG = clamp01(letterA / 0.5);
      const Ya = clamp01((letterA - 0.46) / 0.30);
      const Fa = clamp01((letterA - 0.64) / 0.36);
      const lw = 1.7;
      const h = L * slashG * 0.7071;
      ctx.strokeStyle = rgba(INK, 0.98); ctx.lineWidth = lw; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(cx - h, midY + h); ctx.lineTo(cx + h, midY - h); ctx.stroke();
      const sz = L * 0.46, off = L * 0.60 * 0.7071;
      if (Ya > 0.02) drawY(cx - off, midY - off, sz, lw, rgba(INK, (0.98 * Ya).toFixed(3)));
      if (Fa > 0.02) drawF(cx + off, midY + off, sz, lw, rgba(INK, (0.98 * Fa).toFixed(3)));
    }

    ctx.textBaseline = "middle";
    const nameFont = "500 " + Math.max(8, 9.5 * uiS).toFixed(1) + "px 'SF Mono', ui-monospace, Menlo, monospace";
    const recede = 1 - 0.24 * logoShrink;
    caps.length = 0;   // V6: reset this frame's capsule descriptors
    for (let k = 0; k < render.length; k++) {
      const r = render[k], b = r.b;
      if (tacticsA <= 0.01) break;
      if (!logoDrawn && r.z2 < 0) { paintLogo(); logoDrawn = true; }
      if (r.vis <= 0.02) continue;
      const depthA = r.ae < 0.02 ? 0.62 : r.d;
      const fog = 1 - aligned * (1 - 0.55 * tunnelIn) * (1 - (0.24 + 0.76 * smooth(depthA)));
      const perspK = r.ae < 0.02 ? 1 : (0.6 + 1.0 * (r.pf - 0.5));
      // V7 · the passing SOLUTION gate briefly lifts its own tactics — a
      // visible "collected" pulse (slightly bigger, slightly brighter) as
      // the camera sweeps through that gate, not a permanent state change.
      const gateH = gateInfo[b.s] ? gateInfo[b.s].highlight : 0;
      const rr = Math.max(1.5, 3.1 * uiS) * b.bz * (0.42 + 0.82 * depthA) * perspK * r.popS * (1 + 0.55 * gateH);
      const fillA = clamp01((r.ae - 0.1) / 0.5 + 0.4 * gateH);
      const A = tacticsA * fog * r.popA * recede * r.vis;
      const nameScatter = clamp01(1 - r.ae * 2.0) * r.popA;
      const frontCut = tierT ? 0.42 : (0.3 - 0.22 * tunnelIn);
      const nameAligned = (tierM || r.ae <= 0.5) ? 0 : clamp01((r.d - frontCut) / 0.45) * (0.5 + 0.5 * tunnelIn);
      const nameA = Math.max(nameScatter, nameAligned) * A * (1 - logoShrink) * (1 - smooth(flyOut));
      if (nameA > 0.04) {
        // ---- V6.1 · "ONE CAPSULE" — the node and its pill are a single
        //      glyph, always. Nothing is drawn here: rung + ring + fill dot +
        //      pill + text are ALL queued together and drawn at ONE resolved
        //      position in the relaxation pass below. No fixed dot left
        //      behind, no leader line/pointer — when physics nudges a capsule
        //      to declutter, the whole thing (including its node) moves.
        if (b.capCX === undefined) { b.capCX = r.x; b.capCY = r.y; }
        const capLerp = Math.min(1, dt * 0.02);
        b.capCX += (r.x - b.capCX) * capLerp;
        b.capCY += (r.y - b.capCY) * capLerp;
        ctx.font = nameFont;
        const nW = ctx.measureText(b.name).width;
        const gap = rr + 9, padX = 8, fh = Math.max(11, 12 * uiS), hh = fh * 0.5 + 4;
        const scx = b.capCX;
        // RULE: the label always sits on the RIGHT of its dot. No per-bead
        // side decision, no hysteresis, no left-pointing capsules at all —
        // which means two adjacent capsules can never point at each other in
        // the first place. Staying on-screen near the right edge is handled
        // by the position solver's wall constraint (it shifts the whole
        // capsule left), not by flipping which side the text is on.
        const rightSide = true;
        const tx = scx + gap;
        const x0 = scx - rr - padX;
        const x1 = tx + nW + padX;
        const capA = clamp01(nameA * 2.1);
        let rungStroke = null;
        if (r.ae > 0.06) {
          const raVal = r.ae * (0.14 + 0.16 * depthA) * tacticsA * recede * (1 - 0.6 * logoShrink) * (1 + 1.2 * flyOut) * (1 - 0.45 * tunnelIn) * r.vis;
          rungStroke = yel(raVal.toFixed(3));
        }
        const ringStroke = r.ae > 0.5 ? yel(((0.42 + 0.48 * depthA) * A).toFixed(3)) : GRY + (0.5 * (0.55 + 0.45 * depthA) * A).toFixed(3) + ")";
        const fillStyle = fillA > 0.01 ? yel((0.9 * fillA * (0.5 + 0.5 * depthA) * A).toFixed(3)) : null;
        caps.push({ b, r, nW, rr, gap, padX, hh, rightSide, x0, x1, capA, scx, scy: b.capCY,
          rungStroke, ringStroke, ringR: Math.max(0.8, rr), fillStyle, fillR: Math.max(0.5, rr - 0.7) });
      } else {
        // no label this frame — nothing to declutter against, so the node just
        // stays exactly where it projects (unchanged from V5).
        if (r.ae > 0.06) {
          const ra = r.ae * (0.14 + 0.16 * depthA) * tacticsA * recede * (1 - 0.6 * logoShrink) * (1 + 1.2 * flyOut) * (1 - 0.45 * tunnelIn) * r.vis;
          ctx.strokeStyle = yel(ra.toFixed(3)); ctx.lineWidth = 0.7;
          ctx.beginPath(); ctx.moveTo(r.spX, r.spY); ctx.lineTo(r.x, r.y); ctx.stroke();
        }
        ctx.lineWidth = 1.2 * (0.7 + 0.6 * depthA);
        ctx.strokeStyle = r.ae > 0.5 ? yel(((0.42 + 0.48 * depthA) * A).toFixed(3)) : GRY + (0.5 * (0.55 + 0.45 * depthA) * A).toFixed(3) + ")";
        ctx.beginPath(); ctx.arc(r.x, r.y, Math.max(0.8, rr), 0, TAU); ctx.stroke();
        if (fillA > 0.01) { ctx.fillStyle = yel((0.9 * fillA * (0.5 + 0.5 * depthA) * A).toFixed(3)); ctx.beginPath(); ctx.arc(r.x, r.y, Math.max(0.5, rr - 0.7), 0, TAU); ctx.fill(); }
      }
    }
    if (!logoDrawn) paintLogo();

    // BUGFIX: caps[] inherits its order from render[], which is sorted by
    // depth (z2) every frame for correct 3D painter's-algorithm layering
    // elsewhere. But z2 keeps rotating (via `spin`) even for idle/unassembled
    // beads, so that sort order was reshuffling every single frame — and the
    // pairwise relaxation solver below is order-dependent (Gauss-Seidel
    // style), so its result jittered frame to frame even when nothing had
    // actually moved. Re-sort by the bead's fixed index so the solve (and the
    // draw order) is stable across frames — this was the main flicker source.
    caps.sort((p1, q1) => p1.b.i - q1.b.i);

    // ---- V6.1 · CAPSULE physics — a real constraint solve, not a nudge.
    //      Several relaxation passes run against WORKING copies so simultaneous
    //      overlaps in a crowded S1 field actually resolve to zero (like
    //      same-charge particles: they keep pushing until there's no overlap
    //      left, not just a little). A minimum PAD guarantees they never sit
    //      flush against each other, and edges/the text column act as walls.
    //      Only the eased final step (capOX/capOY) is slow — that's what keeps
    //      the motion smooth instead of a stark snap.
    const PAD = 7, EDGE = 12;
    const leftWall = (!tierM) ? W * 0.42 * 0.985 : EDGE;   // don't sit flush against the text column
    const n = caps.length;
    const workX = new Array(n), workY = new Array(n);
    for (let i = 0; i < n; i++) { workX[i] = caps[i].b.capOX; workY[i] = caps[i].b.capOY; }
    for (let iter = 0; iter < 8; iter++) {
      for (let i = 0; i < n; i++) {
        const Ai = caps[i];
        const ax0 = Ai.x0 + workX[i] - PAD, ax1 = Ai.x1 + workX[i] + PAD;
        const ay0 = Ai.scy - Ai.hh + workY[i] - PAD, ay1 = Ai.scy + Ai.hh + workY[i] + PAD;
        for (let j = i + 1; j < n; j++) {
          const Bj = caps[j];
          const bx0 = Bj.x0 + workX[j] - PAD, bx1 = Bj.x1 + workX[j] + PAD;
          const by0 = Bj.scy - Bj.hh + workY[j] - PAD, by1 = Bj.scy + Bj.hh + workY[j] + PAD;
          const ox = Math.min(ax1, bx1) - Math.max(ax0, bx0);
          const oy = Math.min(ay1, by1) - Math.max(ay0, by0);
          if (ox > 0 && oy > 0) {
            if (oy <= ox) {
              const push = oy * 0.55, dir = (Ai.scy + workY[i] <= Bj.scy + workY[j]) ? -1 : 1;
              workY[i] += dir * push; workY[j] -= dir * push;
            } else {
              const push = ox * 0.55, dir = (Ai.scx + workX[i] <= Bj.scx + workX[j]) ? -1 : 1;
              workX[i] += dir * push; workX[j] -= dir * push;
            }
          }
        }
        // walls: canvas edges + the left text column — never flush against either
        let nx0 = Ai.x0 + workX[i], nx1 = Ai.x1 + workX[i];
        if (nx0 < leftWall) workX[i] += (leftWall - nx0);
        if (nx1 > W - EDGE) workX[i] -= (nx1 - (W - EDGE));
      }
    }
    const sepLerp = Math.min(1, dt * 0.018);   // fast enough to read as responsive, still smooth (no stark snap)
    for (let i = 0; i < n; i++) {
      const c = caps[i], bd = c.b;
      const tgtX = clamp(workX[i], -140, 140), tgtY = clamp(workY[i], -140, 140);
      // BUGFIX: a brand-new capsule started easing its separation offset from
      // 0, so if it appeared already touching a neighbour, it took ~half a
      // second to catch up — a real, visible overlap during that window. A
      // freshly-born capsule now SNAPS straight to the already-resolved
      // no-overlap target on its first frame; only ongoing adjustments (an
      // existing capsule nudged by a new arrival) still ease smoothly.
      if (bd.capFresh) { bd.capOX = tgtX; bd.capOY = tgtY; bd.capFresh = false; continue; }
      bd.capOX += (tgtX - bd.capOX) * sepLerp;
      bd.capOY += (tgtY - bd.capOY) * sepLerp;
    }
    ctx.textBaseline = "middle";
    for (let i = 0; i < caps.length; i++) {
      const c = caps[i], bd = c.b;
      // ONE position for everything — rung end, node ring/fill, the bright
      // centre dot, and the pill. No separate fixed dot, no pointer line.
      const cx2 = c.scx + bd.capOX, cy2 = c.scy + bd.capOY;
      if (c.rungStroke) { ctx.strokeStyle = c.rungStroke; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(c.r.spX, c.r.spY); ctx.lineTo(cx2, cy2); ctx.stroke(); }
      ctx.lineWidth = 1.2; ctx.strokeStyle = c.ringStroke;
      ctx.beginPath(); ctx.arc(cx2, cy2, c.ringR, 0, TAU); ctx.stroke();
      if (c.fillStyle) { ctx.fillStyle = c.fillStyle; ctx.beginPath(); ctx.arc(cx2, cy2, c.fillR, 0, TAU); ctx.fill(); }
      const tx2 = c.rightSide ? cx2 + c.gap : cx2 - c.gap;
      const x0b = c.rightSide ? (cx2 - c.rr - c.padX) : (tx2 - c.nW - c.padX);
      const x1b = c.rightSide ? (tx2 + c.nW + c.padX) : (cx2 + c.rr + c.padX);
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x0b, cy2 - c.hh, x1b - x0b, c.hh * 2, c.hh);
      else { const rC = c.hh; ctx.moveTo(x0b + rC, cy2 - c.hh); ctx.lineTo(x1b - rC, cy2 - c.hh); ctx.arc(x1b - rC, cy2, rC, -Math.PI / 2, Math.PI / 2); ctx.lineTo(x0b + rC, cy2 + c.hh); ctx.arc(x0b + rC, cy2, rC, Math.PI / 2, -Math.PI / 2); }
      ctx.lineWidth = 1.0; ctx.strokeStyle = "rgba(20,18,14," + (0.8 * c.capA).toFixed(3) + ")"; ctx.stroke();
      ctx.fillStyle = yel((0.98 * c.capA).toFixed(3));
      ctx.beginPath(); ctx.arc(cx2, cy2, Math.max(2, c.rr * 0.62), 0, TAU); ctx.fill();
      ctx.fillStyle = "rgba(20,18,14," + c.capA.toFixed(3) + ")";
      ctx.textAlign = c.rightSide ? "left" : "right";
      ctx.font = nameFont;
      ctx.fillText(bd.name, tx2, cy2);
    }

    // ---- SOLUTION labels — ring reveal at S4 (unchanged from V5) --------------
    if (flyOut > 0.02 && tacticsA > 0.02) {
      const tier1 = flyOut * (1 - resolve);
      const ringCx = cx, ringCy = H * 0.34;
      const ringRX = Math.min(W, H) * 0.46, ringRY = H * 0.30;
      const baseFont = Math.max(10, 13 * uiS), bigFont = 22 * uiS;
      ctx.textBaseline = "middle"; ctx.textAlign = "center";
      for (let s = 0; s < NS; s++) {
        const uC = solCenterU[s], ph = uC * PARAMS.turns * TAU + spin;
        const lp = proj((uC - 0.5) * spineLen, ampE * 1.24 * Math.sin(ph), ampE * 1.24 * Math.cos(ph));
        const d = clamp01(0.5 - lp.z2 / (2 * ampE));
        const ang = (s / NS) * TAU - Math.PI / 2 + spin * 0.12;
        const rx = ringCx + Math.cos(ang) * ringRX, ry = ringCy + Math.sin(ang) * ringRY;
        const t1 = smooth(tier1);
        const lx = lp.X + (rx - lp.X) * t1, ly = lp.Y + (ry - lp.Y) * t1;
        const la = t1 * tacticsA * (1 - logoShrink);
        if (la <= 0.02) continue;
        if (t1 > 0.05) {
          ctx.strokeStyle = yel((0.18 * t1 * la).toFixed(3)); ctx.lineWidth = 0.8;
          ctx.beginPath(); ctx.moveTo(lx, ly);
          ctx.lineTo(lx + (c0.X - lx) * 0.5, ly + (c0.Y - ly) * 0.5); ctx.stroke();
        }
        const fs = baseFont + (bigFont - baseFont) * t1;
        ctx.font = "700 " + fs.toFixed(1) + 'px "Helvetica Neue", Arial, sans-serif';
        ctx.fillStyle = yel((0.85 * la).toFixed(3));
        ctx.fillText(SOLS[s], lx, ly);
      }
    }

    requestAnimationFrame(frame);
  }

  // ---- V6.17 · POST-SCROLL RECAP CARDS ---------------------------------------
  // Per Brano: the "after the build scroll down" section (`.after` / `.sol-card`
  // — already has the full name + tactic list per solution) should feel more
  // complete: each card gets a small captured-looking SNAPSHOT of that
  // solution's own segment of the helix (same token glyphs/pigment/yellow
  // dots as the live build, just a static stylized slice, not tied to the
  // live scroll camera), and the whole row should visibly "build in" with
  // time — staggered card-by-card, not all at once on page load. Entirely
  // self-contained (inline styles only) so it works regardless of what the
  // host page's own stylesheet defines.
  (function buildSolutionRecapCards() {
    const cards = Array.prototype.slice.call(document.querySelectorAll(".sol-card"));
    if (!cards.length) return;
    // V6.18 · REBUILT — the first pass drew a flat sine-wave "ribbon icon",
    // which read as decorative rather than connected to the hero. Brano:
    // "it should be a slice of the helix form inside of tunnel." Rebuilt as
    // a small self-contained TUNNEL-PERSPECTIVE render — a converging spiral
    // toward a vanishing point at centre, tokens large near the viewer and
    // shrinking into the distance — matching the actual S3 tunnel-flight
    // scene's visual language, instead of a static 2D icon. This is its own
    // simple projection (not the live `proj()`, which depends on the
    // constantly-updating scroll camera state) so it can render once,
    // frozen, independent of scroll position.
    // V6.22 · REBUILT AGAIN — "very very underwhelming." The first tunnel
    // pass was too small, too flat, too low-contrast to read as anything.
    // This version commits harder to the tunnel-port idea: a genuinely dark
    // bore with a warm yellow light glowing at the vanishing point (the
    // brand colour, doing double duty as "light at the end of the tunnel"),
    // faint light-ray streaks radiating outward, and bigger/brighter tokens
    // with real contrast against the dark — not a subtle grey icon.
    function renderSnap(s, cnv) {
      const dpr2 = Math.min(window.devicePixelRatio || 1, 2);
      const w = cnv.clientWidth || 320, h = cnv.clientHeight || 168;
      cnv.width = Math.round(w * dpr2); cnv.height = Math.round(h * dpr2);
      const sctx = cnv.getContext("2d");
      sctx.setTransform(dpr2, 0, 0, dpr2, 0, 0);
      sctx.clearRect(0, 0, w, h);
      const vx = w * 0.5, vy = h * 0.48;    // vanishing point — "looking down the tunnel"

      // dark bore — a real tunnel interior, not a faint tint
      sctx.fillStyle = "rgba(24,22,18,0.9)"; sctx.fillRect(0, 0, w, h);
      const bore = sctx.createRadialGradient(vx, vy, 2, vx, vy, Math.max(w, h) * 0.85);
      bore.addColorStop(0, "rgba(60,54,42,0.0)");
      bore.addColorStop(0.65, "rgba(24,22,18,0.55)");
      bore.addColorStop(1, "rgba(14,13,10,0.92)");
      sctx.fillStyle = bore; sctx.fillRect(0, 0, w, h);

      // warm glow — the light at the end of the tunnel, brand yellow
      const glow = sctx.createRadialGradient(vx, vy, 1, vx, vy, Math.min(w, h) * 0.62);
      glow.addColorStop(0, "rgba(245,200,40,0.85)");
      glow.addColorStop(0.35, "rgba(235,178,12,0.35)");
      glow.addColorStop(1, "rgba(235,178,12,0)");
      sctx.fillStyle = glow; sctx.fillRect(0, 0, w, h);

      // faint light-ray streaks radiating from the vanishing point
      sctx.strokeStyle = "rgba(245,210,120,0.16)"; sctx.lineWidth = 1;
      const RAYS = 10;
      for (let r = 0; r < RAYS; r++) {
        const a = (r / RAYS) * TAU + s * 0.4;
        const rad = Math.max(w, h) * 0.9;
        sctx.beginPath(); sctx.moveTo(vx, vy); sctx.lineTo(vx + Math.cos(a) * rad, vy + Math.sin(a) * rad * 0.6); sctx.stroke();
      }

      const SNAP_TURNS = 2.3;                  // winds visible across this near-field slice, stylized
      const baseR = Math.min(w, h) * 0.58;
      const pf = (t) => 1 / (0.14 + t * 3.6);  // t=0 (viewer, near) → big; t=1 (vanishing pt) → tiny — the tunnel converge
      const N = 52;
      for (let st = 0; st < 2; st++) {
        for (let i = 0; i <= N; i++) {
          const t = i / N;                     // 0 = closest to viewer, 1 = vanishing point
          const ph = t * SNAP_TURNS * TAU + st * Math.PI + s * 0.5;
          const p = pf(t);
          const rr = baseR * p;
          const px = vx + Math.sin(ph) * rr;
          const py = vy + Math.cos(ph) * rr * 0.56;   // squash to fit the card's flat aspect
          const size = 8 + 30 * p;
          const alpha = Math.min(0.95, 0.30 + 0.65 * p);
          const tIdx = (s * 7 + st * 13 + i) % NT;
          drawTok(px, py, size, rgba(TOKGRY_RGB, alpha.toFixed(3)), tIdx, 0, sctx);
        }
      }
      // that solution's own tactics, as bright yellow dots riding the same
      // converging spiral — ties the snapshot back to the real list below it
      const group = GROUPS[s] || [];
      const nTac = Math.max(1, group.length);
      for (let j = 0; j < nTac; j++) {
        const t = ((j + 0.5) / nTac) * 0.78;    // keep within the near/visible field, not crowded at the vanishing point
        const ph = t * SNAP_TURNS * TAU + s * 0.5;
        const p = pf(t);
        const rr = baseR * p * 1.04;
        const px = vx + Math.sin(ph) * rr, py = vy + Math.cos(ph) * rr * 0.56;
        const dotR = 3.2 + 3.4 * p;
        sctx.shadowColor = "rgba(235,178,12,0.9)"; sctx.shadowBlur = 6 + 10 * p;
        sctx.beginPath(); sctx.arc(px, py, dotR, 0, TAU);
        sctx.fillStyle = "rgba(250,205,50,0.98)"; sctx.fill();
        sctx.shadowBlur = 0;
        sctx.lineWidth = 1; sctx.strokeStyle = "rgba(20,18,14,0.6)"; sctx.stroke();
      }
    }
    cards.forEach((card) => {
      const cnv = document.createElement("canvas");
      cnv.className = "sol-snap";
      cnv.style.cssText = "display:block;width:100%;height:168px;border-radius:8px;margin-bottom:14px;background:rgba(20,18,14,0.9);";
      card.insertBefore(cnv, card.firstChild);
      // starting state for the staggered "build in" reveal
      card.style.opacity = "0";
      card.style.transform = "translateY(16px)";
      card.style.transition = "opacity 0.65s ease, transform 0.65s ease";
    });
    let revealed = false;
    function reveal() {
      if (revealed) return;
      revealed = true;
      cards.forEach((card, s) => {
        setTimeout(() => {
          card.style.opacity = "1";
          card.style.transform = "translateY(0)";
          const cnv = card.querySelector(".sol-snap");
          if (cnv) renderSnap(s, cnv);
        }, s * 170);   // "give it time to build" — staggered, not instant
      });
    }
    const afterEl = document.querySelector(".after");
    if (afterEl && "IntersectionObserver" in window) {
      const io = new IntersectionObserver((entries) => {
        for (const e of entries) if (e.isIntersecting) reveal();
      }, { threshold: 0.12 });
      io.observe(afterEl);
    } else {
      reveal();   // no IO support — just show them
    }
  })();

  resize();
  readScroll();
  requestAnimationFrame(frame);
})();
