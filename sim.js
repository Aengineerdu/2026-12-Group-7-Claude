/* Hughes-7 Warehouse Phasing Simulator - Student Project Concept (Not Reality)
 * Simulation modeling, UI & code: Claude Code (claude-opus-5-5), 2026-12-17.
 * Vanilla ES6, no dependencies. Model functions are pure and also run in Node
 * (module.exports at the bottom) so the self-check can reproduce report values.
 *
 * Internal units follow the student report (US customary: SF, $/SF, KSF, ft).
 * The UI displays SI first with US customary in parentheses.
 */
'use strict';

/* ===================== CONSTANTS (each with its source) ===================== */
const C = {
  // Unit conversions
  SF_PER_M2: 10.7639104,            // 1 m2 = 10.7639104 ft2 (exact from 0.3048 m/ft)
  M_PER_FT: 0.3048,                 // exact
  M2_PER_ACRE: 4046.8564224,        // exact (US survey acre approx.)

  // Building program - report §4.1, Table 7
  AREA_PH1_SF: 90000,               // Phase 1 warehouse, 300 x 300 ft
  AREA_PH2_SF: 270000,              // Phase 2 addition
  AREA_FULL_SF: 360000,             // ultimate 600 x 600 ft
  SIDE_PH1_FT: 300,
  SIDE_FULL_FT: 600,

  // Capital - report Table 5 and Table 6 (constant 2026 dollars)
  CAPEX_PH1: 13.70e6,               // total initial development cost, Phase 1
  CAPEX_FULL: 52.75e6,              // full build now (Table 6)
  CAPEX_PH2: 39.05e6,               // Phase 2 addition cost (Table 6)
  PH2_YEAR: 5,                      // Phase 2 built in year 5 (report §4.7)

  // Revenue and operating cost - report §4.7, Table 12 (KBC Advisors 2026)
  RENT_PER_SF: 13.80,               // Burlington County Class A, $/SF/yr, triple-net
  OCCUPANCY: 0.95,
  OPEX_PER_SF: 135000 / 90000,      // ($90,000 maintenance + $45,000 admin) / 90,000 SF = $1.50/SF/yr

  // Capital renewal schedule - report Table 13 (Phase 1, real dollars)
  RENEWALS_PH1: [
    { name: 'Dock equipment',               cycle: 15, cost: 250000 },
    { name: 'Pavement rehabilitation',      cycle: 20, cost: 600000 },
    { name: 'Mechanical / electrical',      cycle: 20, cost: 400000 },
    { name: 'Roof membrane',                cycle: 25, cost: 900000 },
    { name: 'Slab / exterior repairs',      cycle: 30, cost: 350000 },
    { name: 'Stormwater rehabilitation',    cycle: 30, cost: 200000 }
  ],

  // Analysis basis - report §4.7 and App. D key assumptions
  DISCOUNT: 0.04,                   // real discount rate
  HORIZON: 60,                      // years
  TARGET_PAYBACK: 10,               // client goal, years (report §2.1)

  // Traffic - report §4.5, Tables 3, 4, 10, 11 (ITE 2021 LU 150; HCA 2024)
  RATE_DAILY: 1.71, RATE_DAILY_TRUCK: 0.60,   // trips per KSF
  RATE_AM: 0.17,    RATE_AM_TRUCK: 0.02,
  RATE_PM: 0.18,    RATE_PM_TRUCK: 0.03,
  AM_ENTER: 0.77,   PM_EXIT: 0.72,            // ITE directional splits (Table 11 note)
  SPLIT_NORTH: 0.70,                           // HCA: 70% north / 30% south on US 130
  COUNT_YEAR: 2023, OPEN_YEAR: 2026,
  AM_2023: 107, PM_2023: 353,                  // Daniels Way, all entering (Table 10)
  HV_PM_2023: 19,                              // buses + heavy vehicles, PM
  GROWTH_LOCAL: 0.01,                          // local roads, per HCA
  NJDOT_PEAK_LIMIT: 100                        // "less than 100" peak trips, as written in report §4.5 [TEAM TO CONFIRM]
};

/* ============================ FINANCIAL MODEL ============================== */
/* Alternatives (report Table 6):
 *  base  - No-build baseline (no capital, no income)
 *  ph1   - Phase 1 only, 90,000 SF built in year 0
 *  full  - Full build now, 360,000 SF built in year 0
 *  two   - Two-phase: Phase 1 in year 0, 270,000 SF addition in year Y (default 5)
 * Assumption (not stated in report): operating cost and renewal cost scale with
 * floor area; Phase 2 renewal cycles start at its completion year; Phase 2
 * income starts the year after it is built. Report full/two-phase values are
 * shown alongside for comparison.
 */
const FIN_DEFAULTS = {
  rent: C.RENT_PER_SF, occ: C.OCCUPANCY, opex: C.OPEX_PER_SF,
  capexPh1: C.CAPEX_PH1, capexFull: C.CAPEX_FULL, capexPh2: C.CAPEX_PH2,
  disc: C.DISCOUNT, ph2Year: C.PH2_YEAR, renewMult: 1.0
};

function phasesFor(alt, p) {
  if (alt === 'ph1')  return [{ area: C.AREA_PH1_SF,  capex: p.capexPh1,  year: 0 }];
  if (alt === 'full') return [{ area: C.AREA_FULL_SF, capex: p.capexFull, year: 0 }];
  if (alt === 'two')  return [{ area: C.AREA_PH1_SF,  capex: p.capexPh1,  year: 0 },
                              { area: C.AREA_PH2_SF,  capex: p.capexPh2,  year: p.ph2Year }];
  return [];
}

/* Cash flows for years 0..H. Returns arrays of capex, ncf (rent - opex), renewal. */
function cashFlows(alt, p) {
  const H = C.HORIZON;
  const capex = new Array(H + 1).fill(0), ncf = new Array(H + 1).fill(0), ren = new Array(H + 1).fill(0);
  for (const ph of phasesFor(alt, p)) {
    const scale = ph.area / C.AREA_PH1_SF;
    capex[ph.year] += ph.capex;
    const annual = ph.area * p.rent * p.occ - ph.area * p.opex;   // Eq. NCF
    for (let t = ph.year + 1; t <= H; t++) ncf[t] += annual;
    for (const r of C.RENEWALS_PH1) {
      for (let t = ph.year + r.cycle; t <= H; t += r.cycle) ren[t] += r.cost * scale * p.renewMult;
    }
  }
  return { capex, ncf, ren };
}

function finModel(alt, pIn) {
  const p = Object.assign({}, FIN_DEFAULTS, pIn || {});
  const H = C.HORIZON, i = p.disc;
  const { capex, ncf, ren } = cashFlows(alt, p);
  const capexTotal = capex.reduce((a, b) => a + b, 0);
  let npv = 0, pvCapex = 0, pvOpexRen = 0, cumD = 0, cumU = 0;
  const cumDisc = [], cumSimple = [];
  let opexPV = 0;
  const areaAt = t => phasesFor(alt, p).filter(ph => t > ph.year).reduce((a, ph) => a + ph.area, 0);
  for (let t = 0; t <= H; t++) {
    const df = Math.pow(1 + i, -t);
    const cf = ncf[t] - ren[t] - capex[t];                // Eq. 4 term (capex at its year)
    npv += cf * df;
    pvCapex += capex[t] * df;
    pvOpexRen += ren[t] * df;
    opexPV += areaAt(t) * p.opex * df * (t > 0 ? 1 : 0);
    cumD += cf * df; cumDisc.push(cumD);
    cumU += ncf[t] - capex[t];                            // Eq. 3 basis: excludes renewals
    cumSimple.push(cumU);
  }
  const lastCapexYear = capex.reduce((m, v, t) => (v > 0 ? t : m), -1);
  const crossing = (cum) => {                             // interpolated year cumulative turns >= 0
    if (lastCapexYear < 0) return null;
    for (let t = Math.max(1, lastCapexYear + 1); t <= H; t++) {
      if (cum[t - 1] < 0 && cum[t] >= 0) return (t - 1) + (-cum[t - 1]) / (cum[t] - cum[t - 1]);
    }
    return cum[H] >= 0 ? 0 : null;
  };
  const sumNcf = ncf.reduce((a, b) => a + b, 0), sumRen = ren.reduce((a, b) => a + b, 0);
  return {
    alt, capex0: capex[0], capexTotal, npv,
    simplePayback: crossing(cumSimple),
    discPayback: crossing(cumDisc),
    lccPV: pvCapex + opexPV + pvOpexRen,                  // capex + O&M + renewals, present value
    roi: capexTotal > 0 ? (sumNcf - sumRen - capexTotal) / capexTotal : null,
    annualNcfStabilized: ncf[H], renewTotal: sumRen,
    cumDisc, cumSimple
  };
}

/* Rent ($/SF/yr) needed to reach a target payback (simple or discounted), by bisection. */
function rentForPayback(alt, pIn, target, kind) {
  if (alt === 'base') return null;
  let lo = 0.5, hi = 200;
  const f = r => { const m = finModel(alt, Object.assign({}, pIn, { rent: r }));
    const v = kind === 'disc' ? m.discPayback : m.simplePayback; return v === null ? 1e9 : v; };
  if (f(hi) > target) return null;
  for (let k = 0; k < 80; k++) { const mid = (lo + hi) / 2; if (f(mid) > target) lo = mid; else hi = mid; }
  return hi;
}

/* ============================= TRAFFIC MODEL =============================== */
/* Alternatives: base no-build (2026); ph1 90 KSF (2026); full 360 KSF (2026);
 * two = 360 KSF in the Phase 2 opening year (2026 + Y), with background growth. */
const TRAF_DEFAULTS = { growth: C.GROWTH_LOCAL, vOtherAM: 0, vOtherPM: 0, ph2Year: C.PH2_YEAR, ksfPh1: 90 };

function trafficModel(alt, pIn) {
  const p = Object.assign({}, TRAF_DEFAULTS, pIn || {});
  const ksf = alt === 'ph1' ? p.ksfPh1 : (alt === 'full' || alt === 'two') ? p.ksfPh1 * 4 : 0;
  const year = alt === 'two' ? C.OPEN_YEAR + p.ph2Year : C.OPEN_YEAR;
  const n = year - C.COUNT_YEAR;
  const g = Math.pow(1 + p.growth, n);                                      // Eq. 2 growth factor
  const amNB = Math.round(C.AM_2023 * g + p.vOtherAM);
  const pmNB = Math.round(C.PM_2023 * g + p.vOtherPM);
  const daily = Math.round(ksf * C.RATE_DAILY), dailyTruck = Math.round(ksf * C.RATE_DAILY_TRUCK);
  const am = Math.round(ksf * C.RATE_AM), pm = Math.round(ksf * C.RATE_PM);
  const amTruck = Math.round(ksf * C.RATE_AM_TRUCK), pmTruck = Math.round(ksf * C.RATE_PM_TRUCK);
  const hvNB = C.HV_PM_2023 * g;
  return {
    alt, ksf, year, growthFactor: g,
    daily, dailyTruck, truckVisits: dailyTruck / 2,
    am, pm, amTruck, pmTruck,
    amEnter: Math.round(am * C.AM_ENTER), amExit: am - Math.round(am * C.AM_ENTER),
    pmExit: Math.round(pm * C.PM_EXIT), pmEnter: pm - Math.round(pm * C.PM_EXIT),
    amNB, pmNB, amBuild: amNB + am, pmBuild: pmNB + pm,
    amInc: amNB > 0 ? am / amNB : 0, pmInc: pmNB > 0 ? pm / pmNB : 0,
    hvNB, hvBuild: hvNB + pmTruck, hvInc: hvNB > 0 ? pmTruck / hvNB : 0,
    peakMax: Math.max(am, pm), meetsLimit: Math.max(am, pm) < C.NJDOT_PEAK_LIMIT
  };
}

/* ============================ STORMWATER MODEL ============================= */
/* NRCS method per N.J.A.C. 7:8-5.7(a)1 via TR-55 (USDA NRCS 1986):
 *  runoff equation (Fig. 2-1), graphical peak discharge (Exhibit 4-III, Table F-1),
 *  detention storage estimate (Fig. 6-1, Table F-2). Peak-rate standard: N.J.A.C. 7:8-5.6(b)3,
 *  post-construction peaks <= 50 / 75 / 80 % of pre-construction for the current AND projected
 *  2-, 10-, 100-yr storms. Rainfall: NOAA Atlas 14 at the site x Burlington County factors
 *  (N.J.A.C. 7:8-5.7(c) Table 5-5 current; (d) Table 5-6 projected).
 * Alternatives (report §4.6, Fig. 4): base = no BMP; ph1 slot reused as A: all-surface
 *  bioretention (B1-B3); full slot as B: all-underground (U1); two slot as C: hybrid (proposed).
 */
const SW = {
  P24_ATLAS14: { 2: 3.33, 10: 5.04, 100: 8.34 },        // in, NOAA Atlas 14 PDS 24-hr at 40.1081 N, 74.8054 W (retrieved 2026-12-17)
  FACTOR_CURRENT: { 2: 0.99, 10: 1.01, 100: 1.04 },     // N.J.A.C. 7:8-5.7 Table 5-5, Burlington
  FACTOR_FUTURE: { 2: 1.17, 10: 1.18, 100: 1.32 },      // N.J.A.C. 7:8-5.7 Table 5-6, Burlington
  PEAK_LIMIT: { 2: 0.50, 10: 0.75, 100: 0.80 },         // N.J.A.C. 7:8-5.6(b)3
  IMPERV_AC: { ph1: 8.87, ult: 13.46 },                 // report §4.1 / §4.6 / Table 7 (plan takeoff)
  CN_MEADOW: { A: 30, B: 58, C: 71, D: 78 },            // TR-55 Table 2-2c, meadow (pre-development)
  CN_OPEN_GOOD: { A: 39, B: 61, C: 74, D: 80 },         // TR-55 Table 2-2a, open space good (post pervious)
  CN_IMPERV: 98,                                         // TR-55 Table 2-2a, paved / roofs
  // TR-55 Table F-1, Type III: [Ia/P, C0, C1, C2]
  F1_III: [[0.10, 2.47317, -0.51848, -0.17083], [0.30, 2.39628, -0.51202, -0.13245],
           [0.35, 2.35477, -0.49735, -0.11985], [0.40, 2.30726, -0.46541, -0.11094],
           [0.45, 2.24876, -0.41314, -0.11508], [0.50, 2.17772, -0.36803, -0.09525]],
  F2_III: [0.682, -1.43, 1.64, -0.804],                 // TR-55 Table F-2, Types II and III
  AC_PER_MI2: 640, CF_PER_ACFT: 43560, M3_PER_CF: 0.0283168, M_PER_IN: 0.0254, HA_PER_AC: 0.404686, M3S_PER_CFS: 0.0283168
};
const STORM_DEFAULTS = {
  phase: 'ph1', hsg: 'B', impShare: 0.70, tcPre: 0.50, tcPost: 0.20,
  surfShare: 0.60, pondDepthFt: 2.0, ugHeightFt: 4.0, ugRatio: 0.60, storm: 10, regime: 'future'
};
const STORM_ALT_SHARE = { base: null, ph1: 1.0, full: 0.0 };   // surface share; 'two' uses slider

function runoffIn(P, CN) {                               // TR-55 Fig. 2-1
  const S = 1000 / CN - 10, Ia = 0.2 * S;
  return P <= Ia ? 0 : Math.pow(P - Ia, 2) / (P + 0.8 * S);
}
function unitPeakIII(TcHr, IaP) {                         // TR-55 Exhibit 4-III via Table F-1, csm/in
  const tc = Math.min(10, Math.max(0.1, TcHr));
  const r = Math.min(0.50, Math.max(0.10, IaP));
  const T = SW.F1_III;
  let k = 0; while (k < T.length - 2 && r > T[k + 1][0]) k++;
  const qu = row => Math.pow(10, row[1] + row[2] * Math.log10(tc) + row[3] * Math.pow(Math.log10(tc), 2));
  const a = T[k], b = T[k + 1], f = (r - a[0]) / (b[0] - a[0]);
  return qu(a) + f * (qu(b) - qu(a));                     // linear interpolation between Ia/P rows
}
function peakCfs(P, CN, TcHr, areaAc) {
  const Q = runoffIn(P, CN), S = 1000 / CN - 10;
  return { Q, qp: unitPeakIII(TcHr, 0.2 * S / P) * (areaAc / SW.AC_PER_MI2) * Q, IaP: 0.2 * S / P };
}
function storageRatio(qoqi) {                             // TR-55 Fig. 6-1, Vs/Vr
  if (qoqi >= 1) return 0;
  const x = Math.max(0, qoqi), c = SW.F2_III;
  return Math.max(0, c[0] + c[1] * x + c[2] * x * x + c[3] * x * x * x);
}

function stormModel(alt, pIn) {
  const p = Object.assign({}, STORM_DEFAULTS, pIn || {});
  const imp = SW.IMPERV_AC[p.phase], area = imp / p.impShare, perv = area - imp;
  const cnPre = SW.CN_MEADOW[p.hsg];
  const cnPost = (imp * SW.CN_IMPERV + perv * SW.CN_OPEN_GOOD[p.hsg]) / area;   // area-weighted (TR-55 Fig. 2-3 equivalent)
  const cases = [];
  for (const regime of ['current', 'future']) for (const yr of [2, 10, 100]) {
    const P = SW.P24_ATLAS14[yr] * (regime === 'current' ? SW.FACTOR_CURRENT[yr] : SW.FACTOR_FUTURE[yr]);
    const pre = peakCfs(P, cnPre, p.tcPre, area), post = peakCfs(P, cnPost, p.tcPost, area);
    const allow = SW.PEAK_LIMIT[yr] * pre.qp;
    const ratio = post.qp > 0 ? allow / post.qp : 1;
    const VrAcft = post.Q * (area / SW.AC_PER_MI2) * 53.33;                  // TR-55 Worksheet 6a
    const VsAcft = VrAcft * storageRatio(ratio);
    cases.push({ regime, yr, P, Qpre: pre.Q, Qpost: post.Q, qpPre: pre.qp, qpPost: post.qp, allow, ratio, VsAcft,
                 ratioInRange: ratio >= 0.1 && ratio <= 0.8 });
  }
  const gov = cases.reduce((m, c) => (c.VsAcft > m.VsAcft ? c : m), cases[0]);
  const VsCf = gov.VsAcft * SW.CF_PER_ACFT;
  const share = alt === 'base' ? null : (alt === 'two' ? p.surfShare : STORM_ALT_SHARE[alt]);
  const provided = alt === 'base' ? 0 : VsCf;
  const surfCf = share === null ? 0 : VsCf * share, ugCf = share === null ? 0 : VsCf * (1 - share);
  const surfAreaSf = surfCf / p.pondDepthFt;                                // storage footprint at ponding depth
  const ugAreaSf = ugCf / (p.ugHeightFt * p.ugRatio);                       // chamber footprint
  const sel = cases.find(c => c.regime === p.regime && c.yr === p.storm);
  const outflow = c => (alt === 'base' ? c.qpPost : Math.min(c.qpPost, c.allow));
  const compliant = alt !== 'base' && provided >= VsCf;
  const qwQ = runoffIn(1.25, SW.CN_IMPERV);                                 // N.J.A.C. 7:8-5.5 water quality storm, 1.25 in / 2 hr
  return {
    alt, areaAc: area, impAc: imp, cnPre, cnPost, cases, gov, sel, VsCf, surfShare: share,
    surfCf, ugCf, surfAreaSf, ugAreaSf, surfAreaAc: surfAreaSf / SW.CF_PER_ACFT,
    outflowSel: outflow(sel), compliant,
    wqVolCf: qwQ / 12 * imp * SW.CF_PER_ACFT,
    allInRange: cases.every(c => c.ratioInRange || c.VsAcft === 0)
  };
}

const ALTS = [
  { id: 'base', name: 'Baseline: No-build', color: '#6b7280' },
  { id: 'ph1',  name: 'A: Phase 1 only',     color: '#1d4ed8' },
  { id: 'full', name: 'B: Full build now',   color: '#b45309' },
  { id: 'two',  name: 'C: Two-phase',        color: '#047857' }
];

/* Report values for side-by-side comparison (report Table 6, §4.7, Table 4). */
const REPORT = {
  ph1:  { capex0: 13.70e6, npv: 8.21e6,  simplePayback: 13.1, discPayback: 20.2, lccPV: 18.48e6, roi: 3.073 },
  full: { capex0: 52.75e6, npv: 37.32e6, simplePayback: 12.4 },
  two:  { capex0: 13.70e6, npv: 31.09e6, simplePayback: 16.3 }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { C, FIN_DEFAULTS, TRAF_DEFAULTS, finModel, trafficModel, rentForPayback, ALTS, REPORT,
    SW, STORM_DEFAULTS, stormModel, runoffIn, unitPeakIII, storageRatio };
}

/* ================================== UI ===================================== */
if (typeof document !== 'undefined') {
  const $ = id => document.getElementById(id);
  const fmtM = v => (v === null || !isFinite(v)) ? 'n/a' : (v < 0 ? '-' : '') + '$' + (Math.abs(v) / 1e6).toFixed(2) + 'M';
  const fmtY = v => (v === null || !isFinite(v)) ? 'not reached' : v.toFixed(1) + ' yr';
  const fmtP = v => (v === null || !isFinite(v)) ? 'n/a' : (v * 100).toFixed(1) + '%';
  const rentSI = r => (r * C.SF_PER_M2).toFixed(2);

  const state = { mode: 'fin', alt: 'ph1', fin: Object.assign({}, FIN_DEFAULTS), traf: Object.assign({}, TRAF_DEFAULTS), storm: Object.assign({}, STORM_DEFAULTS) };
  const DEFAULTS = { fin: FIN_DEFAULTS, traf: TRAF_DEFAULTS, storm: STORM_DEFAULTS };
  const STORM_NAMES = { base: 'Baseline: No BMP', ph1: 'A: All-surface (B1-B3)', full: 'B: All-underground (U1)', two: 'C: Hybrid (proposed)' };
  const altName = id => state.mode === 'storm' ? STORM_NAMES[id] : ALTS.find(a => a.id === id).name;
  const fmtVol = cf => `${Math.round(cf * SW.M3_PER_CF).toLocaleString()} m³ (${Math.round(cf).toLocaleString()} ft³)`;
  const fmtA = sf => `${(sf / C.SF_PER_M2 / 10000).toFixed(2)} ha (${(sf / SW.CF_PER_ACFT).toFixed(2)} ac)`;
  const fmtQ = cfs => `${(cfs * SW.M3S_PER_CFS).toFixed(2)} m³/s (${cfs.toFixed(1)} cfs)`;

  /* Slider definitions: internal value, SI-first label. */
  const FIN_SLIDERS = [
    { key: 'rent', min: 8, max: 25, step: 0.05, label: 'Rent',
      show: v => `${rentSI(v)} $/m²·yr (${v.toFixed(2)} $/SF·yr)` },
    { key: 'occ', min: 0.6, max: 1, step: 0.01, label: 'Occupancy', show: v => `${(v * 100).toFixed(0)} %` },
    { key: 'opex', min: 0.5, max: 4, step: 0.05, label: 'Owner O&M + admin',
      show: v => `${rentSI(v)} $/m²·yr (${v.toFixed(2)} $/SF·yr)` },
    { key: 'capexPh1', min: 9e6, max: 18e6, step: 0.05e6, label: 'Phase 1 capital cost',
      show: v => `$${(v / 1e6).toFixed(2)}M (${(v / C.AREA_PH1_SF * C.SF_PER_M2).toFixed(0)} $/m², ${(v / C.AREA_PH1_SF).toFixed(2)} $/SF)` },
    { key: 'capexFull', min: 40e6, max: 70e6, step: 0.05e6, label: 'Full-build capital cost',
      show: v => `$${(v / 1e6).toFixed(2)}M (${(v / C.AREA_FULL_SF * C.SF_PER_M2).toFixed(0)} $/m², ${(v / C.AREA_FULL_SF).toFixed(2)} $/SF)` },
    { key: 'capexPh2', min: 28e6, max: 52e6, step: 0.05e6, label: 'Phase 2 addition cost',
      show: v => `$${(v / 1e6).toFixed(2)}M (${(v / C.AREA_PH2_SF * C.SF_PER_M2).toFixed(0)} $/m², ${(v / C.AREA_PH2_SF).toFixed(2)} $/SF)` },
    { key: 'disc', min: 0.01, max: 0.10, step: 0.0025, label: 'Real discount rate', show: v => `${(v * 100).toFixed(2)} %` },
    { key: 'ph2Year', min: 1, max: 20, step: 1, label: 'Phase 2 year (Alt C)', show: v => `year ${v}` },
    { key: 'renewMult', min: 0.5, max: 2, step: 0.05, label: 'Renewal cost multiplier', show: v => `${v.toFixed(2)} × Table 13` }
  ];
  const TRAF_SLIDERS = [
    { key: 'ksfPh1', min: 50, max: 150, step: 1, label: 'Phase 1 floor area',
      show: v => `${Math.round(v * 1000 / C.SF_PER_M2).toLocaleString()} m² (${v} KSF)` },
    { key: 'growth', min: 0, max: 0.04, step: 0.0025, label: 'Background growth, local roads', show: v => `${(v * 100).toFixed(2)} %/yr` },
    { key: 'ph2Year', min: 1, max: 20, step: 1, label: 'Phase 2 opening (Alt C)', show: v => `${C.OPEN_YEAR} + ${v} = ${C.OPEN_YEAR + v}` },
    { key: 'vOtherAM', min: 0, max: 100, step: 1, label: 'Other approved development, AM', show: v => `${v} veh/h` },
    { key: 'vOtherPM', min: 0, max: 100, step: 1, label: 'Other approved development, PM', show: v => `${v} veh/h` }
  ];

  const ft2m = v => (v * C.M_PER_FT).toFixed(2);
  const STORM_SLIDERS = [
    { key: 'phase', type: 'select', label: 'Development phase', opts: [['ph1', 'Phase 1: 3.59 ha (8.87 ac) impervious'], ['ult', 'Ultimate: 5.45 ha (13.46 ac) impervious']],
      show: v => v === 'ph1' ? 'Phase 1' : 'Ultimate', src: 'report' },
    { key: 'regime', type: 'select', label: 'Rainfall shown in chart', opts: [['current', 'Current (Atlas 14 × Table 5-5)'], ['future', 'Projected 2050-2099 (Atlas 14 × Table 5-6)']],
      show: v => v === 'current' ? 'current' : 'projected', src: 'rule' },
    { key: 'storm', type: 'select', label: 'Design storm shown', opts: [['2', '2-yr, 24-hr'], ['10', '10-yr, 24-hr'], ['100', '100-yr, 24-hr']],
      show: v => v + '-yr', num: true, src: 'rule' },
    { key: 'hsg', type: 'select', label: 'Hydrologic soil group [DATA MISSING]', opts: [['A', 'A'], ['B', 'B'], ['C', 'C'], ['D', 'D']],
      show: v => 'HSG ' + v, src: 'assumed' },
    { key: 'impShare', min: 0.4, max: 0.95, step: 0.01, label: 'Impervious share of developed drainage area [DATA MISSING]',
      show: v => `${(v * 100).toFixed(0)} %`, src: 'assumed' },
    { key: 'tcPre', min: 0.1, max: 2, step: 0.05, label: 'Tc pre-development [DATA MISSING]', show: v => `${(v * 60).toFixed(0)} min`, src: 'assumed' },
    { key: 'tcPost', min: 0.1, max: 1, step: 0.05, label: 'Tc post-development [DATA MISSING]', show: v => `${(v * 60).toFixed(0)} min`, src: 'assumed' },
    { key: 'surfShare', min: 0, max: 1, step: 0.05, label: 'Surface share of storage (Alt C)', show: v => `${(v * 100).toFixed(0)} % surface / ${(100 - v * 100).toFixed(0)} % underground`, src: 'assumed' },
    { key: 'pondDepthFt', min: 0.5, max: 4, step: 0.25, label: 'Surface ponding depth [DATA MISSING]', show: v => `${ft2m(v)} m (${v.toFixed(2)} ft)`, src: 'assumed' },
    { key: 'ugHeightFt', min: 2, max: 8, step: 0.25, label: 'Underground chamber height [DATA MISSING]', show: v => `${ft2m(v)} m (${v.toFixed(2)} ft)`, src: 'assumed' },
    { key: 'ugRatio', min: 0.3, max: 0.95, step: 0.05, label: 'Underground storage ratio (void) [DATA MISSING]', show: v => v.toFixed(2), src: 'assumed' }
  ];
  const SLIDERS = { fin: FIN_SLIDERS, traf: TRAF_SLIDERS, storm: STORM_SLIDERS };

  function buildSliders() {
    const box = $('controls'); box.innerHTML = '';
    const defs = SLIDERS[state.mode], vals = state[state.mode], dflt = DEFAULTS[state.mode];
    defs.forEach(d => {
      const wrap = document.createElement('div'); wrap.className = 'ctl';
      const id = 'in-' + d.key;
      const lab = d.src === 'assumed' ? 'Simulator default (not in report)' : d.src === 'rule' ? 'Default' : 'Report value';
      wrap.innerHTML = `<label for="${id}">${d.label}<span class="val" id="v-${d.key}"></span></label>` +
        (d.type === 'select'
          ? `<select id="${id}">${d.opts.map(o => `<option value="${o[0]}">${o[1]}</option>`).join('')}</select>`
          : `<input type="range" id="${id}" min="${d.min}" max="${d.max}" step="${d.step}">`) +
        `<div class="dflt">${lab}: ${d.show(dflt[d.key])}</div>`;
      box.appendChild(wrap);
      const inp = wrap.querySelector('input, select');
      inp.value = vals[d.key];
      $('v-' + d.key).textContent = d.show(vals[d.key]);
      inp.addEventListener(d.type === 'select' ? 'change' : 'input', () => {
        vals[d.key] = d.type === 'select' ? (d.num ? parseInt(inp.value, 10) : inp.value) : parseFloat(inp.value);
        $('v-' + d.key).textContent = d.show(vals[d.key]);
        render();
      });
    });
  }

  function kpi(label, value, sub, cls) {
    return `<div class="kpi ${cls || ''}"><div class="kl">${label}</div><div class="kv">${value}</div><div class="ks">${sub || ''}</div></div>`;
  }

  function renderFin() {
    const p = state.fin, alt = state.alt;
    const m = finModel(alt, p);
    const r10 = rentForPayback(alt, p, C.TARGET_PAYBACK, 'simple');
    const ok = m.simplePayback !== null && m.simplePayback <= 15;
    $('kpis').innerHTML = alt === 'base'
      ? kpi('No-build baseline', '$0', 'No capital, no income: the reference case')
      : kpi('60-yr NPV @ ' + (p.disc * 100).toFixed(1) + '%', fmtM(m.npv), 'real 2026 $') +
        kpi('Simple payback', fmtY(m.simplePayback), 'target 10 yr; 12-15 yr acceptable', m.simplePayback !== null && m.simplePayback <= 10 ? 'good' : ok ? 'warn' : 'bad') +
        kpi('Discounted payback', fmtY(m.discPayback), 'incl. renewals') +
        kpi('Initial capital (yr 0)', fmtM(m.capex0), 'total ' + fmtM(m.capexTotal)) +
        kpi('Rent for 10-yr payback', r10 ? `${rentSI(r10)} $/m² (${r10.toFixed(2)} $/SF)` : 'n/a', 'per yr, simple payback');
    const rows = alt === 'base' ? [['Everything', '0', '-']] : [
      ['Stabilized net cash flow', fmtM(m.annualNcfStabilized) + '/yr', 'rent × occupancy - O&M'],
      ['60-yr renewal total', fmtM(m.renewTotal), 'Table 13 scaled by area × multiplier'],
      ['Lifecycle cost, present value', fmtM(m.lccPV), 'capex + O&M + renewals'],
      ['Undiscounted ROI', fmtP(m.roi), '(ΣNCF - Σrenewals - capex) / capex'],
      ['Rent for 10-yr discounted payback', (v => v ? `${rentSI(v)} $/m² (${v.toFixed(2)} $/SF)` : 'n/a')(rentForPayback(alt, p, 10, 'disc')), 'per yr']
    ];
    if (REPORT[alt]) {
      const R = REPORT[alt];
      rows.push(['Report: NPV / simple payback', `${fmtM(R.npv)} / ${R.simplePayback} yr`, 'report Table 6 (at report defaults)']);
    }
    $('detail').innerHTML = '<table><thead><tr><th>Metric</th><th>Value</th><th>Basis</th></tr></thead><tbody>' +
      rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('') + '</tbody></table>';
    drawFinChart(p);
  }

  function drawFinChart(p) {
    const W = 760, H = 360, L = 70, R = 20, T = 20, B = 46;
    const series = ALTS.filter(a => a.id !== 'base').map(a => ({ a, y: finModel(a.id, p).cumDisc }));
    let lo = 0, hi = 0; series.forEach(s => s.y.forEach(v => { lo = Math.min(lo, v); hi = Math.max(hi, v); }));
    const X = t => L + (W - L - R) * t / C.HORIZON, Y = v => T + (H - T - B) * (hi - v) / (hi - lo || 1);
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Cumulative discounted cash flow by alternative">`;
    for (let k = 0; k <= 6; k++) { const v = lo + (hi - lo) * k / 6;
      svg += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${L - 6}" y="${Y(v) + 4}" class="ax" text-anchor="end">${(v / 1e6).toFixed(0)}</text>`; }
    for (let t = 0; t <= 60; t += 10) svg += `<text x="${X(t)}" y="${H - B + 16}" class="ax" text-anchor="middle">${t}</text>`;
    svg += `<line x1="${L}" x2="${W - R}" y1="${Y(0)}" y2="${Y(0)}" class="zero"/>`;
    svg += `<text x="${(L + W - R) / 2}" y="${H - 6}" class="ax" text-anchor="middle">Year</text>`;
    svg += `<text x="14" y="${(T + H - B) / 2}" class="ax" text-anchor="middle" transform="rotate(-90 14 ${(T + H - B) / 2})">Cumulative discounted cash flow, $M</text>`;
    series.forEach(s => {
      const sel = s.a.id === state.alt;
      svg += `<polyline fill="none" stroke="${s.a.color}" stroke-width="${sel ? 3.5 : 1.6}" opacity="${sel ? 1 : 0.55}" points="${s.y.map((v, t) => X(t).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ')}"/>`;
      const dp = finModel(s.a.id, p).discPayback;
      if (dp) svg += `<circle cx="${X(dp)}" cy="${Y(0)}" r="${sel ? 6 : 4}" fill="${s.a.color}"><title>${s.a.name}: discounted payback ${dp.toFixed(1)} yr</title></circle>`;
    });
    svg += `<line x1="${X(10)}" x2="${X(10)}" y1="${T}" y2="${H - B}" class="target"/><text x="${X(10) + 4}" y="${T + 12}" class="ax">10-yr goal</text></svg>`;
    $('viz').innerHTML = svg;
    $('legend').innerHTML = series.map(s => `<span><i style="background:${s.a.color}"></i>${s.a.name}</span>`).join('') +
      '<span><i class="dot"></i>dot = discounted payback</span><span><i class="dash"></i>baseline = $0 line</span>';
  }

  function renderTraf() {
    const p = state.traf, alt = state.alt, m = trafficModel(alt, p);
    $('kpis').innerHTML =
      kpi('Daily trips', `${m.daily}`, `${m.dailyTruck} truck trips (${m.truckVisits} visits)`) +
      kpi('AM peak increase', fmtP(m.amInc), `${m.amNB} → ${m.amBuild} veh/h, ${m.year}`) +
      kpi('PM peak increase', fmtP(m.pmInc), `${m.pmNB} → ${m.pmBuild} veh/h, ${m.year}`) +
      kpi('Peak site trips', `${m.peakMax} veh/h`, `report threshold < ${C.NJDOT_PEAK_LIMIT} [TEAM TO CONFIRM]`, m.meetsLimit ? 'good' : 'bad') +
      kpi('PM heavy vehicles', `${m.hvNB.toFixed(1)} → ${m.hvBuild.toFixed(1)}`, `+${fmtP(m.hvInc)} veh/h`);
    const rows = [
      ['Floor area', `${Math.round(m.ksf * 1000 / C.SF_PER_M2).toLocaleString()} m² (${m.ksf} KSF)`],
      ['Analysis year / growth factor', `${m.year} / ${m.growthFactor.toFixed(4)}`],
      ['AM peak site trips (in / out)', `${m.am} (${m.amEnter} / ${m.amExit}), trucks ${m.amTruck}`],
      ['PM peak site trips (in / out)', `${m.pm} (${m.pmEnter} / ${m.pmExit}), trucks ${m.pmTruck}`],
      ['Daily to US 130 north / south', `${Math.round(m.daily * C.SPLIT_NORTH)} / ${m.daily - Math.round(m.daily * C.SPLIT_NORTH)}`]
    ];
    $('detail').innerHTML = '<table><thead><tr><th>Metric</th><th>Value</th></tr></thead><tbody>' +
      rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('') + '</tbody></table>';
    drawTrafChart(m);
  }

  function drawTrafChart(m) {
    const W = 760, H = 360, T = 24, B = 50;
    const max = Math.max(m.pmBuild, m.amBuild, 50) * 1.1;
    const bh = v => (H - T - B) * v / max;
    const bars = [['AM no-build', m.amNB, '#9ca3af'], ['AM build', m.amBuild, '#1d4ed8'], ['PM no-build', m.pmNB, '#9ca3af'], ['PM build', m.pmBuild, '#b45309']];
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Daniels Way peak-hour volumes and building footprint">`;
    bars.forEach((b, k) => { const x = 40 + k * 95, h = bh(b[1]);
      svg += `<rect x="${x}" y="${H - B - h}" width="70" height="${h}" fill="${b[2]}"/><text x="${x + 35}" y="${H - B - h - 5}" class="ax" text-anchor="middle">${b[1]}</text><text x="${x + 35}" y="${H - B + 16}" class="ax" text-anchor="middle">${b[0]}</text>`; });
    svg += `<text x="210" y="${H - 8}" class="ax" text-anchor="middle">Daniels Way, all entering movements (veh/h)</text>`;
    // Footprint to scale: Phase 1 300 x 300 ft vs full 600 x 600 ft
    const s = 0.4, ox = 470, oy = 30;
    svg += `<rect x="${ox}" y="${oy}" width="${600 * s}" height="${600 * s}" fill="none" stroke="#047857" stroke-dasharray="6 4"/>`;
    svg += `<rect x="${ox}" y="${oy}" width="${300 * s}" height="${300 * s}" fill="#1d4ed8" opacity="0.8"/>`;
    if (m.ksf > 0) { const side = Math.sqrt(m.ksf * 1000) * s;
      svg += `<rect x="${ox}" y="${oy}" width="${side}" height="${side}" fill="${m.ksf > 100 ? '#b45309' : '#1d4ed8'}" opacity="0.35"/>`; }
    svg += `<text x="${ox}" y="${oy + 600 * s + 18}" class="ax">Footprint to scale: Phase 1 91.4 m (300 ft) square;</text>`;
    svg += `<text x="${ox}" y="${oy + 600 * s + 34}" class="ax">ultimate 182.9 m (600 ft) square (dashed)</text>`;
    svg += `<line x1="${ox}" x2="${ox + 100 * s / C.M_PER_FT}" y1="${oy + 600 * s + 48}" y2="${oy + 600 * s + 48}" stroke="#111" stroke-width="2"/><text x="${ox + 100 * s / C.M_PER_FT + 6}" y="${oy + 600 * s + 52}" class="ax">100 m (328 ft)</text></svg>`;
    $('viz').innerHTML = svg;
    $('legend').innerHTML = '<span><i style="background:#9ca3af"></i>No-build</span><span><i style="background:#1d4ed8"></i>AM build</span><span><i style="background:#b45309"></i>PM build</span><span><i class="dash"></i>Ultimate footprint</span>';
  }

  function renderStorm() {
    const p = state.storm, alt = state.alt, m = stormModel(alt, p), s = m.sel;
    const regimeTxt = p.regime === 'current' ? 'current' : 'projected 2050-2099';
    $('kpis').innerHTML =
      kpi(`Peak outflow, ${p.storm}-yr ${regimeTxt}`, fmtQ(m.outflowSel), `limit ${fmtQ(s.allow)} (${SW.PEAK_LIMIT[p.storm] * 100}% of pre)`, m.outflowSel <= s.allow + 1e-9 ? 'good' : 'bad') +
      kpi('N.J.A.C. 7:8-5.6(b)3', m.compliant ? 'Meets all 6 storms' : 'Fails', alt === 'base' ? 'no storage provided' : 'storage sized to the governing storm', m.compliant ? 'good' : 'bad') +
      kpi('Governing storage', fmtVol(m.VsCf), `${m.gov.yr}-yr ${m.gov.regime === 'current' ? 'current' : 'projected'} storm`) +
      kpi('Surface land used', alt === 'base' ? '0' : fmtA(m.surfAreaSf), 'storage footprint at ponding depth') +
      kpi('Underground footprint', alt === 'base' ? '0' : fmtA(m.ugAreaSf), 'under pavement (U1)');
    const rows = [
      ['Developed drainage area', `${(m.areaAc * SW.HA_PER_AC).toFixed(2)} ha (${m.areaAc.toFixed(2)} ac); impervious ${(m.impAc * SW.HA_PER_AC).toFixed(2)} ha (${m.impAc.toFixed(2)} ac)`],
      ['Curve numbers', `pre ${m.cnPre} (meadow), post ${m.cnPost.toFixed(1)} (composite)`],
      ['Water quality storm runoff (1.25 in / 2 hr)', `${fmtVol(m.wqVolCf)} from impervious area`],
      ['Storage split', alt === 'base' ? 'none' : `surface ${fmtVol(m.surfCf)}; underground ${fmtVol(m.ugCf)}`]
    ];
    let html = '<table><thead><tr><th>Metric</th><th>Value</th></tr></thead><tbody>' + rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('') + '</tbody></table>';
    html += '<table style="margin-top:10px"><thead><tr><th>Storm</th><th>P, mm (in)</th><th>Pre peak</th><th>Post peak, no BMP</th><th>Allowed</th><th>Storage needed</th></tr></thead><tbody>' +
      m.cases.map(c => `<tr${c === m.gov ? ' style="font-weight:700"' : ''}><td>${c.yr}-yr ${c.regime === 'current' ? 'current' : 'projected'}</td><td>${(c.P * 25.4).toFixed(0)} (${c.P.toFixed(2)})</td><td>${fmtQ(c.qpPre)}</td><td>${fmtQ(c.qpPost)}</td><td>${fmtQ(c.allow)}</td><td>${fmtVol(c.VsAcft * SW.CF_PER_ACFT)}${c.ratioInRange ? '' : ' <span class="flag" title="qo/qi outside TR-55 Fig. 6-1 range 0.1-0.8">*</span>'}</td></tr>`).join('') +
      '</tbody></table><p class="dflt">Bold = governing storm. * qo/qi outside the 0.1-0.8 range of TR-55 Fig. 6-1: confirm by routing in HydroCAD or HEC-HMS.</p>';
    $('detail').innerHTML = html;
    drawStormChart(m, p);
  }

  function drawStormChart(m, p) {
    const W = 760, H = 360, T = 24, B = 54;
    const cs = m.cases.filter(c => c.regime === p.regime);
    const max = Math.max(...cs.map(c => c.qpPost)) * 1.1;
    const bh = v => (H - T - B) * v / max;
    const cols = [['Pre', 'qpPre', '#047857'], ['Post, no BMP', 'qpPost', '#b91c1c'], ['Allowed', 'allow', '#f59e0b'], ['With BMP', null, '#1d4ed8']];
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Peak discharges by design storm and stormwater storage footprint">`;
    cs.forEach((c, g) => cols.forEach((col, k) => {
      const v = col[1] ? c[col[1]] : (state.alt === 'base' ? c.qpPost : Math.min(c.qpPost, c.allow));
      const x = 30 + g * 150 + k * 32, h = bh(v);
      svg += `<rect x="${x}" y="${H - B - h}" width="28" height="${h}" fill="${col[2]}"><title>${c.yr}-yr ${col[0]}: ${fmtQ(v)}</title></rect>`;
      if (k === 0) svg += `<text x="${x + 62}" y="${H - B + 16}" class="ax" text-anchor="middle">${c.yr}-yr, ${(c.P * 25.4).toFixed(0)} mm</text>`;
    }));
    svg += `<text x="230" y="${H - 22}" class="ax" text-anchor="middle">Peak discharge by 24-hr storm (${p.regime === 'current' ? 'current' : 'projected'} rainfall); max ${fmtQ(max / 1.1)}</text>`;
    // Footprints to scale vs the Phase 1 building (91.4 m square)
    const s = 0.55, ox = 500, oy = 30;
    const sq = (sf, col, dash, label, y) => { const side = Math.sqrt(sf) * C.M_PER_FT * s;
      return `<rect x="${ox}" y="${y}" width="${side}" height="${side}" fill="${dash ? 'none' : col}" stroke="${col}" ${dash ? 'stroke-dasharray="6 4"' : ''} opacity="0.85"/><text x="${ox + side + 6}" y="${y + 14}" class="ax">${label}</text>`; };
    svg += sq(C.AREA_PH1_SF, '#374151', true, 'Phase 1 building', oy);
    let y = oy + 91.44 * s + 12;
    if (m.surfAreaSf > 0) { svg += sq(m.surfAreaSf, '#047857', false, 'Surface storage', y); y += Math.sqrt(m.surfAreaSf) * C.M_PER_FT * s + 10; }
    if (m.ugAreaSf > 0) { svg += sq(m.ugAreaSf, '#1d4ed8', false, 'Underground', y); y += Math.sqrt(m.ugAreaSf) * C.M_PER_FT * s + 10; }
    svg += `<line x1="${ox}" x2="${ox + 50 * s}" y1="${H - 20}" y2="${H - 20}" stroke="#111" stroke-width="2"/><text x="${ox + 50 * s + 6}" y="${H - 16}" class="ax">50 m (164 ft); footprints to scale</text></svg>`;
    $('viz').innerHTML = svg;
    $('legend').innerHTML = cols.map(c => `<span><i style="background:${c[2]}"></i>${c[0]}</span>`).join('') + '<span><i class="dash"></i>Phase 1 building</span>';
  }

  function render() {
    document.querySelectorAll('.alt-tab').forEach(b => { b.classList.toggle('active', b.dataset.alt === state.alt); b.textContent = altName(b.dataset.alt); });
    document.querySelectorAll('.mode-tab').forEach(b => b.classList.toggle('active', b.dataset.mode === state.mode));
    $('mode-title').textContent = { fin: 'Phasing financial model (60-yr DCF)', traf: 'Trip generation and Daniels Way impact', storm: 'N.J.A.C. 7:8 stormwater peak-rate control (TR-55)' }[state.mode];
    ({ fin: renderFin, traf: renderTraf, storm: renderStorm })[state.mode]();
  }

  /* ------------------------- Compare modal + CSV --------------------------- */
  const FIN_CRIT = [
    { key: 'npv', label: 'NPV ($M)', w: 35, better: 'high', fmt: v => (v / 1e6).toFixed(2) },
    { key: 'simplePayback', label: 'Simple payback (yr)', w: 25, better: 'low', fmt: v => v === null ? 'n/a' : v.toFixed(1) },
    { key: 'capex0', label: 'Initial capital ($M)', w: 25, better: 'low', fmt: v => (v / 1e6).toFixed(2) },
    { key: 'discPayback', label: 'Discounted payback (yr)', w: 15, better: 'low', fmt: v => v === null ? 'n/a' : v.toFixed(1) }
  ];
  const TRAF_CRIT = [
    { key: 'daily', label: 'Daily trips', w: 25, better: 'low', fmt: v => String(v) },
    { key: 'dailyTruck', label: 'Daily truck trips', w: 25, better: 'low', fmt: v => String(v) },
    { key: 'amInc', label: 'AM increase (%)', w: 25, better: 'low', fmt: v => (v * 100).toFixed(1) },
    { key: 'pmInc', label: 'PM increase (%)', w: 25, better: 'low', fmt: v => (v * 100).toFixed(1) }
  ];
  const STORM_CRIT = [
    { key: 'compliance', label: 'Meets 7:8 peak rates (1/0)', w: 40, better: 'high', fmt: v => String(v) },
    { key: 'surfAreaAc', label: 'Surface land used (ha)', w: 25, better: 'low', fmt: v => (v * SW.HA_PER_AC).toFixed(2) },
    { key: 'ugAreaHa', label: 'Underground footprint (ha)', w: 20, better: 'low', fmt: v => v.toFixed(2) },
    { key: 'surfShare', label: 'Surface share (treatment and recharge proxy)', w: 15, better: 'high', fmt: v => v === null ? '0' : v.toFixed(2) }
  ];
  const CRIT = () => ({ fin: FIN_CRIT, traf: TRAF_CRIT, storm: STORM_CRIT })[state.mode];
  const modelFor = id => {
    if (state.mode === 'fin') return finModel(id, state.fin);
    if (state.mode === 'traf') return trafficModel(id, state.traf);
    const m = stormModel(id, state.storm);
    return Object.assign(m, { compliance: m.compliant ? 1 : 0, ugAreaHa: m.ugAreaSf / C.SF_PER_M2 / 10000, surfShare: m.surfShare === null ? 0 : m.surfShare });
  };
  let weights = {};

  function compareData() {
    const crit = CRIT();
    const res = ALTS.map(a => ({ a: { id: a.id, name: altName(a.id) }, m: modelFor(a.id) }));
    const scored = res.filter(r => r.a.id !== 'base');
    const wsum = crit.reduce((s, c) => s + (weights[c.key] || 0), 0);
    scored.forEach(r => {
      let sc = 0;
      crit.forEach(c => {
        const vals = scored.map(x => x.m[c.key] === null ? Infinity : x.m[c.key]).filter(isFinite);
        const v = r.m[c.key] === null ? null : r.m[c.key];
        const mn = Math.min(...vals), mx = Math.max(...vals);
        let norm = v === null ? 0 : (mx === mn ? 1 : (v - mn) / (mx - mn));
        if (c.better === 'low' && v !== null) norm = 1 - norm;
        sc += norm * (weights[c.key] || 0);
      });
      r.score = wsum > 0 ? 100 * sc / wsum : null;
    });
    return { crit, res, wsum };
  }

  function renderCompare() {
    const { crit, res, wsum } = compareData();
    $('weights').innerHTML = crit.map(c => `<label>${c.label} <input type="number" min="0" max="100" step="5" data-k="${c.key}" value="${weights[c.key]}"> %</label>`).join('') +
      `<span class="wsum ${wsum === 100 ? '' : 'bad'}">Sum: ${wsum}% ${wsum === 100 ? '' : (wsum === 0 ? '(all zero: scores not computed)' : '(scores normalized by the sum; set to 100%)')}</span>`;
    $('weights').querySelectorAll('input').forEach(i => i.addEventListener('change', () => { weights[i.dataset.k] = Math.max(0, parseFloat(i.value) || 0); renderCompare(); }));
    const scored = res.filter(r => r.a.id !== 'base');
    let html = '<table><thead><tr><th>Alternative</th>' + crit.map(c => `<th>${c.label}</th>`).join('') + '<th>Weighted score (0-100)</th></tr></thead><tbody>';
    res.forEach(r => {
      html += `<tr><td>${r.a.name}</td>` + crit.map(c => {
        let cls = '';
        if (r.a.id !== 'base') {
          const vals = scored.map(x => x.m[c.key]).filter(v => v !== null);
          const best = c.better === 'high' ? Math.max(...vals) : Math.min(...vals), worst = c.better === 'high' ? Math.min(...vals) : Math.max(...vals);
          if (r.m[c.key] === best) cls = 'best'; else if (r.m[c.key] === worst) cls = 'worst';
        }
        return `<td class="${cls}">${r.a.id === 'base' && state.mode === 'fin' ? (c.key === 'npv' || c.key === 'capex0' ? '0.00' : 'n/a') : c.fmt(r.m[c.key])}</td>`;
      }).join('') + `<td>${r.a.id === 'base' ? 'reference' : (r.score === null ? 'n/a' : r.score.toFixed(1))}</td></tr>`;
    });
    $('cmp-table').innerHTML = html + '</tbody></table>';
  }

  function exportCSV() {
    const { crit, res } = compareData();
    const lines = [['Alternative', ...crit.map(c => c.label), 'Weight-normalized score'].join(',')];
    lines.push(['Weights (%)', ...crit.map(c => weights[c.key]), ''].join(','));
    res.forEach(r => lines.push([`"${r.a.name}"`, ...crit.map(c => r.a.id === 'base' && state.mode === 'fin' ? '' : c.fmt(r.m[c.key])), r.score == null ? '' : r.score.toFixed(1)].join(',')));
    const blob = new Blob(['# Student Project Concept (Not Reality) - Hughes-7 Warehouse\n' + lines.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `hughes7-${{ fin: 'financial', traf: 'traffic', storm: 'stormwater' }[state.mode]}-comparison.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function resetWeights() { weights = {}; CRIT().forEach(c => weights[c.key] = c.w); }

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.alt-tab').forEach(b => b.addEventListener('click', () => { state.alt = b.dataset.alt; render(); }));
    document.querySelectorAll('.mode-tab').forEach(b => b.addEventListener('click', () => { state.mode = b.dataset.mode; buildSliders(); render(); }));
    $('reset').addEventListener('click', () => {
      state[state.mode] = Object.assign({}, DEFAULTS[state.mode]);
      buildSliders(); render();
    });
    $('compare').addEventListener('click', () => { resetWeights(); renderCompare(); $('modal').hidden = false; $('close').focus(); });
    $('close').addEventListener('click', () => { $('modal').hidden = true; });
    $('csv').addEventListener('click', exportCSV);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') $('modal').hidden = true; });
    buildSliders(); render();
  });
}
