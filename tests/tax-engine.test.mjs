import test from 'node:test';
import assert from 'node:assert/strict';
import taxEngine, {
  TAX_YEAR,
  SL_PLANS,
  toPence,
  fromPence,
  personalAllowance,
  incomeTaxRUK,
  incomeTaxScot,
  employeeNI,
  slAnnual,
  payEngine
} from '../tax-engine.js';

test('module exports work via both default and named imports', () => {
  assert.equal(TAX_YEAR, '2026/27');
  assert.equal(taxEngine.TAX_YEAR, '2026/27');
  assert.equal(typeof taxEngine.payEngine, 'function');
  assert.equal(SL_PLANS.p1.thr, 26900);
  assert.equal(SL_PLANS.p2.thr, 29385);
  assert.equal(SL_PLANS.p4.thr, 33795);
  assert.equal(SL_PLANS.p5.thr, 25000);
  assert.equal(SL_PLANS.pg.thr, 21000);
});

test('zero, negative, and invalid income edge cases return safe zeros', () => {
  for (const badGross of [0, -1, -50000, Number.NaN, null, undefined]) {
    const res = payEngine(badGross, 'sac', 5, 'ruk', ['p2', 'pg']);
    assert.equal(res.pen, 0);
    assert.equal(res.penCost, 0);
    assert.equal(res.tax, 0);
    assert.equal(res.ni, 0);
    assert.equal(res.sl, 0);
    assert.equal(res.net, 0);
    assert.equal(res.taxable, 0);
    assert.equal(res.personalAllowance, 0);
    assert.deepEqual(res.pence, {
      gross: 0,
      pen: 0,
      penCost: 0,
      tax: 0,
      ni: 0,
      sl: 0,
      net: 0,
      taxable: 0,
      personalAllowance: 0
    });
  }

  assert.equal(incomeTaxRUK(0), 0);
  assert.equal(incomeTaxRUK(-1000), 0);
  assert.equal(incomeTaxScot(0), 0);
  assert.equal(incomeTaxScot(-1000), 0);
  assert.equal(employeeNI(0), 0);
  assert.equal(employeeNI(-1000), 0);
  assert.equal(slAnnual(0, ['p1', 'pg']), 0);
  assert.equal(slAnnual(-5000, ['p2']), 0);
  assert.equal(personalAllowance(0), 12570);
  assert.equal(personalAllowance(-1000), 12570);
});

test('England, Wales and NI (RUK) 2026/27 income tax and Personal Allowance taper', () => {
  // Basic rate: £35,000 gross -> PA £12,570, taxable £22,430, 20% = £4,486.00
  const r35 = payEngine(35000, 'none', 0, 'ruk', []);
  assert.equal(r35.personalAllowance, 12570);
  assert.equal(r35.taxable, 22430);
  assert.equal(r35.tax, 4486);

  // Higher rate: £60,000 gross -> PA £12,570, taxable £47,430
  // Basic: £37,700 * 20% = £7,540; Higher: £9,730 * 40% = £3,892 -> £11,432.00
  const r60 = payEngine(60000, 'none', 0, 'ruk', []);
  assert.equal(r60.personalAllowance, 12570);
  assert.equal(r60.taxable, 47430);
  assert.equal(r60.tax, 11432);

  // PA taper start: £100,000 gross -> PA £12,570, taxable £87,430 -> £27,432.00
  const r100 = payEngine(100000, 'none', 0, 'ruk', []);
  assert.equal(r100.personalAllowance, 12570);
  assert.equal(r100.taxable, 87430);
  assert.equal(r100.tax, 27432);

  // Inside taper zone: £100,100 gross -> PA £12,520, taxable £87,580 -> +£60 tax (exact 60% marginal)
  const r100_1 = payEngine(100100, 'none', 0, 'ruk', []);
  assert.equal(r100_1.personalAllowance, 12520);
  assert.equal(r100_1.tax - r100.tax, 60);

  // PA taper end: £125,140 gross -> PA £0, taxable £125,140 -> £42,516.00
  const r125140 = payEngine(125140, 'none', 0, 'ruk', []);
  assert.equal(r125140.personalAllowance, 0);
  assert.equal(r125140.taxable, 125140);
  assert.equal(r125140.tax, 42516);

  // Exact 60% marginal tax rate across the entire £100,000 to £125,140 taper zone
  const taperDeltaTaxP = r125140.pence.tax - r100.pence.tax;
  const taperDeltaGrossP = r125140.pence.gross - r100.pence.gross;
  assert.equal(taperDeltaTaxP * 100, taperDeltaGrossP * 60);

  // Additional rate: £150,000 gross -> PA £0, taxable £150,000
  // £42,516 + (£24,860 * 45% = £11,187) = £53,703.00
  const r150 = payEngine(150000, 'none', 0, 'ruk', []);
  assert.equal(r150.personalAllowance, 0);
  assert.equal(r150.taxable, 150000);
  assert.equal(r150.tax, 53703);

  // Exact 45% marginal tax rate above £125,140
  const addDeltaTaxP = r150.pence.tax - r125140.pence.tax;
  const addDeltaGrossP = r150.pence.gross - r125140.pence.gross;
  assert.equal(addDeltaTaxP * 100, addDeltaGrossP * 45);
});

test('Scotland 2026/27 income tax bands and PA taper', () => {
  // £20,000 gross -> taxable £7,430: £3,967*19% (£753.73) + £3,463*20% (£692.60) = £1,446.33
  const s20 = payEngine(20000, 'none', 0, 'scot', []);
  assert.equal(s20.tax, 1446.33);

  // £40,000 gross -> taxable £27,430: £753.73 + £12,989*20% (£2,597.80) + £10,474*21% (£2,199.54) = £5,551.07
  const s40 = payEngine(40000, 'none', 0, 'scot', []);
  assert.equal(s40.tax, 5551.07);

  // £60,000 gross -> taxable £47,430: £753.73 + £2,597.80 + £14,136*21% (£2,968.56) + £16,338*42% (£6,861.96) = £13,182.05
  const s60 = payEngine(60000, 'none', 0, 'scot', []);
  assert.equal(s60.tax, 13182.05);

  // £100,000 gross -> taxable £87,430: up to £62,430 (£19,482.05) + £25,000*45% (£11,250.00) = £30,732.05
  const s100 = payEngine(100000, 'none', 0, 'scot', []);
  assert.equal(s100.personalAllowance, 12570);
  assert.equal(s100.tax, 30732.05);

  // £125,140 gross -> PA £0, taxable £125,140: £19,482.05 + £62,710*45% (£28,219.50) = £47,701.55
  const s125140 = payEngine(125140, 'none', 0, 'scot', []);
  assert.equal(s125140.personalAllowance, 0);
  assert.equal(s125140.tax, 47701.55);

  // Exact 67.5% marginal rate in Scottish PA taper zone (45% * 1.5)
  const scotTaperTaxP = s125140.pence.tax - s100.pence.tax;
  const scotTaperGrossP = s125140.pence.gross - s100.pence.gross;
  assert.equal(scotTaperTaxP * 1000, scotTaperGrossP * 675);

  // £150,000 gross -> PA £0, taxable £150,000: £47,701.55 + £24,860*48% (£11,932.80) = £59,634.35
  const s150 = payEngine(150000, 'none', 0, 'scot', []);
  assert.equal(s150.tax, 59634.35);

  // Exact 48% marginal rate above £125,140
  const scotTopTaxP = s150.pence.tax - s125140.pence.tax;
  const scotTopGrossP = s150.pence.gross - s125140.pence.gross;
  assert.equal(scotTopTaxP * 100, scotTopGrossP * 48);
});

test('Employee Class 1 National Insurance 2026/27 thresholds', () => {
  assert.equal(employeeNI(12570), 0);
  assert.equal(employeeNI(35000), 1794.4);
  assert.equal(employeeNI(50270), 3016);
  assert.equal(employeeNI(60000), 3210.6);
});

test('pension types: salary sacrifice vs net pay vs relief at source', () => {
  // £40,000 gross, 5% pension (£2,000), RUK, Plan 2 student loan
  const sac = payEngine(40000, 'sac', 5, 'ruk', ['p2']);
  const netPay = payEngine(40000, 'net', 5, 'ruk', ['p2']);
  const ras = payEngine(40000, 'ras', 5, 'ruk', ['p2']);

  // Salary sacrifice reduces gross for tax, NI, and student loans
  assert.equal(sac.pen, 2000);
  assert.equal(sac.penCost, 2000);
  assert.equal(sac.tax, 5086);
  assert.equal(sac.ni, 2034.4);
  assert.equal(sac.sl, 775.35);
  assert.equal(sac.net, 30104.25);

  // Net pay reduces taxable income only; NI and student loans stay on £40,000
  assert.equal(netPay.pen, 2000);
  assert.equal(netPay.penCost, 2000);
  assert.equal(netPay.tax, 5086);
  assert.equal(netPay.ni, 2194.4);
  assert.equal(netPay.sl, 955.35);
  assert.equal(netPay.net, 29764.25);

  // Relief at source leaves PAYE tax/NI/SL on £40,000; employee pays 80% (£1,600) out of pocket
  assert.equal(ras.pen, 2000);
  assert.equal(ras.penCost, 1600);
  assert.equal(ras.tax, 5486);
  assert.equal(ras.ni, 2194.4);
  assert.equal(ras.sl, 955.35);
  assert.equal(ras.net, 29764.25);

  // Salary sacrifice beats net pay by exact NI (£160) + Student Loan (£180) savings = £340.00
  assert.equal(sac.pence.net - netPay.pence.net, 34000);

  // Salary sacrifice reducing adjusted net income below £100,000 restores full Personal Allowance
  const rescued = payEngine(110000, 'sac', 10, 'ruk', []);
  assert.equal(rescued.personalAllowance, 12570);
  assert.equal(rescued.taxable, 86430);
});

test('student loan 2026/27 plans, stacking, and lowest-threshold rule', () => {
  // Below thresholds
  assert.equal(slAnnual(20000, ['p1', 'p2', 'p4', 'p5', 'pg']), 0);

  // Individual plans at £40,000
  assert.equal(slAnnual(40000, ['p1']), 1179);      // (40000 - 26900) * 9%
  assert.equal(slAnnual(40000, ['p2']), 955.35);    // (40000 - 29385) * 9%
  assert.equal(slAnnual(40000, ['p4']), 558.45);    // (40000 - 33795) * 9%
  assert.equal(slAnnual(40000, ['p5']), 1350);      // (40000 - 25000) * 9%
  assert.equal(slAnnual(40000, ['pg']), 1140);      // (40000 - 21000) * 6%

  // Plan 2 + Postgrad stacks on top
  assert.equal(slAnnual(40000, ['p2', 'pg']), 2095.35);

  // Plan 1 + Plan 2 takes lowest undergraduate threshold (Plan 1: £26,900) once
  assert.equal(slAnnual(40000, ['p1', 'p2']), 1179);

  // Multiple undergraduate plans + Postgrad takes lowest UG threshold (Plan 5: £25,000) once + Postgrad
  assert.equal(slAnnual(40000, ['p1', 'p2', 'p5', 'pg']), 2490);

  // Accepts a Set as well as an Array
  assert.equal(slAnnual(40000, new Set(['p2', 'pg'])), 2095.35);
});

test('integer-pence precision and accounting identity', () => {
  assert.equal(toPence(1.005), 101);
  assert.equal(fromPence(144633), 1446.33);

  for (const gross of [12570.01, 35000.33, 50270.99, 112345.67, 150000.5]) {
    for (const region of ['ruk', 'scot']) {
      for (const type of ['none', 'sac', 'net', 'ras']) {
        const res = payEngine(gross, type, 4.5, region, ['p2', 'pg']);
        assert.equal(
          res.pence.gross - res.pence.tax - res.pence.ni - res.pence.sl - res.pence.penCost,
          res.pence.net,
          `exact integer-pence identity failed for gross=${gross}, region=${region}, type=${type}`
        );
        assert.equal(Number.isInteger(res.pence.net), true);
      }
    }
  }
});
