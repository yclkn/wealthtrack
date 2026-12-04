/*
 * WealthTrack UK Tax Engine (2026/27)
 * Verified against GOV.UK and gov.scot published 2026/27 rates and thresholds.
 * All monetary arithmetic runs in integer pence internally to prevent floating-point drift.
 */
(function (root) {
  'use strict';

  const TAX_YEAR = '2026/27';

  const RATES_2026_27 = Object.freeze({
    taxYear: TAX_YEAR,
    personalAllowanceP: 1257000,    // £12,570.00
    paTaperStartP: 10000000,        // £100,000.00
    paTaperZeroP: 12514000,         // £125,140.00
    ruk: Object.freeze({
      basicLimitP: 3770000,         // First £37,700.00 of taxable income at 20%
      higherLimitP: 12514000,       // Taxable income from £37,700.00 up to £125,140.00 at 40%
      basicRatePct: 20,
      higherRatePct: 40,
      additionalRatePct: 45
    }),
    scot: Object.freeze({
      // Cumulative taxable income upper limits (in pence) for 2026/27:
      // Starter 19%: first £3,967 (£12,571 to £16,537 at full PA)
      // Basic 20%: next £12,989 (£16,538 to £29,526 at full PA)
      // Intermediate 21%: next £14,136 (£29,527 to £43,662 at full PA)
      // Higher 42%: next £31,338 (£43,663 to £75,000 at full PA)
      // Advanced 45%: remaining taxable income up to £125,140
      // Top 48%: taxable income above £125,140
      bands: Object.freeze([
        Object.freeze({ upToP: 396700, ratePct: 19 }),
        Object.freeze({ upToP: 1695600, ratePct: 20 }),
        Object.freeze({ upToP: 3109200, ratePct: 21 }),
        Object.freeze({ upToP: 6243000, ratePct: 42 }),
        Object.freeze({ upToP: 12514000, ratePct: 45 })
      ]),
      topRatePct: 48
    }),
    ni: Object.freeze({
      primaryThresholdP: 1257000,   // £12,570.00
      upperEarningsLimitP: 5027000, // £50,270.00
      mainRatePct: 8,
      upperRatePct: 2
    }),
    reliefAtSourceNetPct: 80        // Employee pays 80%; provider claims 20% basic-rate relief
  });

  const SL_PLANS = Object.freeze({
    p1: Object.freeze({ n: 'Plan 1', thr: 26900, thrP: 2690000, ratePct: 9, yrs: 25 }),
    p2: Object.freeze({ n: 'Plan 2', thr: 29385, thrP: 2938500, ratePct: 9, yrs: 30 }),
    p4: Object.freeze({ n: 'Plan 4', thr: 33795, thrP: 3379500, ratePct: 9, yrs: 30 }),
    p5: Object.freeze({ n: 'Plan 5', thr: 25000, thrP: 2500000, ratePct: 9, yrs: 40 }),
    pg: Object.freeze({ n: 'Postgraduate', thr: 21000, thrP: 2100000, ratePct: 6, yrs: 30 })
  });

  function toPence(pounds) {
    const n = Number(pounds);
    if (!Number.isFinite(n) || n === 0) return 0;
    const sign = n < 0 ? -1 : 1;
    return sign * Math.round((Math.abs(n) + Number.EPSILON) * 100);
  }

  function fromPence(pence) {
    const p = Number(pence);
    if (!Number.isFinite(p) || p === 0) return 0;
    return Math.round(p) / 100;
  }

  function pctOfPence(amountP, ratePct) {
    if (amountP <= 0 || ratePct <= 0) return 0;
    return Math.round((amountP * ratePct) / 100);
  }

  function personalAllowancePence(adjustedNetP) {
    const adj = Math.max(0, Math.round(Number(adjustedNetP) || 0));
    if (adj <= RATES_2026_27.paTaperStartP) return RATES_2026_27.personalAllowanceP;
    const reduction = Math.floor((adj - RATES_2026_27.paTaperStartP) / 2);
    return Math.max(0, RATES_2026_27.personalAllowanceP - reduction);
  }

  function personalAllowance(adjustedNetPounds) {
    return fromPence(personalAllowancePence(toPence(adjustedNetPounds)));
  }

  function incomeTaxRUKPence(taxableP) {
    const tx = Math.round(Number(taxableP) || 0);
    if (tx <= 0) return 0;
    const { basicLimitP, higherLimitP, basicRatePct, higherRatePct, additionalRatePct } = RATES_2026_27.ruk;
    let taxP = 0;
    const basicSlice = Math.min(tx, basicLimitP);
    taxP += pctOfPence(basicSlice, basicRatePct);
    if (tx > basicLimitP) {
      const higherSlice = Math.min(tx, higherLimitP) - basicLimitP;
      taxP += pctOfPence(higherSlice, higherRatePct);
    }
    if (tx > higherLimitP) {
      taxP += pctOfPence(tx - higherLimitP, additionalRatePct);
    }
    return taxP;
  }

  function incomeTaxRUK(taxablePounds) {
    return fromPence(incomeTaxRUKPence(toPence(taxablePounds)));
  }

  function incomeTaxScotPence(taxableP) {
    const tx = Math.round(Number(taxableP) || 0);
    if (tx <= 0) return 0;
    const { bands, topRatePct } = RATES_2026_27.scot;
    let taxP = 0;
    let prevUpToP = 0;
    for (let i = 0; i < bands.length; i++) {
      if (tx <= prevUpToP) break;
      const upperP = bands[i].upToP;
      const sliceP = Math.min(tx, upperP) - prevUpToP;
      taxP += pctOfPence(sliceP, bands[i].ratePct);
      prevUpToP = upperP;
    }
    if (tx > prevUpToP) {
      taxP += pctOfPence(tx - prevUpToP, topRatePct);
    }
    return taxP;
  }

  function incomeTaxScot(taxablePounds) {
    return fromPence(incomeTaxScotPence(toPence(taxablePounds)));
  }

  function employeeNIPence(grossP) {
    const g = Math.round(Number(grossP) || 0);
    const { primaryThresholdP, upperEarningsLimitP, mainRatePct, upperRatePct } = RATES_2026_27.ni;
    if (g <= primaryThresholdP) return 0;
    let niP = 0;
    const mainSlice = Math.min(g, upperEarningsLimitP) - primaryThresholdP;
    niP += pctOfPence(mainSlice, mainRatePct);
    if (g > upperEarningsLimitP) {
      niP += pctOfPence(g - upperEarningsLimitP, upperRatePct);
    }
    return niP;
  }

  function employeeNI(grossPounds) {
    return fromPence(employeeNIPence(toPence(grossPounds)));
  }

  function normalisePlans(plans) {
    if (!plans) return [];
    const arr = Array.isArray(plans) ? plans : Array.from(plans);
    return arr.filter(p => Object.prototype.hasOwnProperty.call(SL_PLANS, p));
  }

  function slAnnualPence(grossP, plans) {
    const g = Math.round(Number(grossP) || 0);
    if (g <= 0) return 0;
    const valid = normalisePlans(plans);
    if (!valid.length) return 0;
    let ugThresholdP = Infinity;
    let hasPg = false;
    for (let i = 0; i < valid.length; i++) {
      const p = valid[i];
      if (p === 'pg') {
        hasPg = true;
      } else {
        ugThresholdP = Math.min(ugThresholdP, SL_PLANS[p].thrP);
      }
    }
    let totalP = 0;
    if (ugThresholdP < Infinity && g > ugThresholdP) {
      totalP += pctOfPence(g - ugThresholdP, 9);
    }
    if (hasPg && g > SL_PLANS.pg.thrP) {
      totalP += pctOfPence(g - SL_PLANS.pg.thrP, SL_PLANS.pg.ratePct);
    }
    return totalP;
  }

  function slAnnual(grossPounds, plans) {
    return fromPence(slAnnualPence(toPence(grossPounds), plans));
  }

  /*
   * Calculation order:
   * 1) Salary sacrifice reduces gross before tax, NI, and student loans.
   * 2) Net pay arrangement reduces taxable income only (not NI or student loans).
   * 3) Relief at source leaves PAYE tax/NI/SL on full gross, with employee paying 80% out of pocket.
   * 4) Personal Allowance tapers by £1 per £2 of adjusted net income over £100,000.
   */
  function payEngine(gross, pensionType, pensionPct, region, plans) {
    const grossP = toPence(gross);
    if (grossP <= 0) {
      return {
        pen: 0,
        penCost: 0,
        tax: 0,
        ni: 0,
        sl: 0,
        net: 0,
        taxable: 0,
        personalAllowance: 0,
        pence: {
          gross: 0,
          pen: 0,
          penCost: 0,
          tax: 0,
          ni: 0,
          sl: 0,
          net: 0,
          taxable: 0,
          personalAllowance: 0
        }
      };
    }

    const type = pensionType || 'none';
    const pct = Math.max(0, Math.min(100, Number(pensionPct) || 0));
    const penP = (type === 'none' || pct <= 0) ? 0 : Math.round((grossP * pct) / 100);
    const gSacP = type === 'sac' ? Math.max(0, grossP - penP) : grossP;
    const taxBaseP = (type === 'sac' || type === 'net') ? Math.max(0, grossP - penP) : grossP;
    const paP = personalAllowancePence(taxBaseP);
    const taxableP = Math.max(0, taxBaseP - paP);
    const taxP = region === 'scot' ? incomeTaxScotPence(taxableP) : incomeTaxRUKPence(taxableP);
    const niP = employeeNIPence(gSacP);
    const slP = slAnnualPence(gSacP, plans);
    const penCostP = type === 'ras' ? pctOfPence(penP, RATES_2026_27.reliefAtSourceNetPct) : penP;
    const netP = grossP - taxP - niP - slP - penCostP;

    return {
      pen: fromPence(penP),
      penCost: fromPence(penCostP),
      tax: fromPence(taxP),
      ni: fromPence(niP),
      sl: fromPence(slP),
      net: fromPence(netP),
      taxable: fromPence(taxableP),
      personalAllowance: fromPence(paP),
      pence: {
        gross: grossP,
        pen: penP,
        penCost: penCostP,
        tax: taxP,
        ni: niP,
        sl: slP,
        net: netP,
        taxable: taxableP,
        personalAllowance: paP
      }
    };
  }

  const api = Object.freeze({
    TAX_YEAR,
    RATES_2026_27,
    SL_PLANS,
    toPence,
    fromPence,
    personalAllowancePence,
    personalAllowance,
    incomeTaxRUKPence,
    incomeTaxRUK,
    incomeTaxScotPence,
    incomeTaxScot,
    employeeNIPence,
    employeeNI,
    slAnnualPence,
    slAnnual,
    payEngine
  });

  if (typeof module === 'object' && module.exports) {
    module.exports = {
      TAX_YEAR,
      RATES_2026_27,
      SL_PLANS,
      toPence,
      fromPence,
      personalAllowancePence,
      personalAllowance,
      incomeTaxRUKPence,
      incomeTaxRUK,
      incomeTaxScotPence,
      incomeTaxScot,
      employeeNIPence,
      employeeNI,
      slAnnualPence,
      slAnnual,
      payEngine
    };
  }
  if (root) {
    root.WealthTrackTax = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
