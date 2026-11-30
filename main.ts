import { runBars } from './vendor/makefun-bars.ts';
const MIC = 1000000n;
const PROBE_AMT = 203500000n; /* $203.50 probe, nilai segar V162 */
const TRANCHE = 300000000n;
const TARGET = 1000000000n;
const TRIM_AMT = 315000000n;
const REBUY_AMT = 312000000n;
const EXIT_CHUNK = 120000000n; /* partial sell chunk minimal $120, jangan $100 persis */
const MIN_REM = 100000000n;
const STOP_BPS = -130n;
const TRAIL_ARM = 30n;
const TRAIL_GIVE = 180n;
const GATE_BAR = 200;
const QUOTA = 20;
const COOL = 12;
let SYM = 'CBBTC';
let closes: number[] = [];
let pureLs: number[] = [];
let emaF: number | null = null;
let emaS: number | null = null;
let filledTrades = 0;
let probe: string = 'idle';
let coolUntil = 0;
let probeBuyBar = -1;
let probeCid = '';
let trimCid = '';
let rebuyCid = '';
let trimBar = -1;
let rebuyDue = false;
let trimmed = false;
let entryBar = 0;
let prevHolding = false;
let peak = 0n; /* gain-tracking WAJIB BigInt */
function qtyFor(amt: bigint, heldQty: bigint, val: bigint): bigint { return val > 0n ? (amt * heldQty) / val : 0n; }
await runBars({
  onHello(state) { const s = state.hello.symbols[0]; if (s) SYM = s.symbol; },
  onBatch(state, batch) {
    const i = state.seq;
    for (const f of batch.fills) { if (f.status === 'filled') { filledTrades++; if (trimCid !== '' && f.client_id === trimCid) { trimmed = true; rebuyDue = true; trimBar = i; } if (rebuyCid !== '' && f.client_id === rebuyCid) { trimmed = false; rebuyDue = false; } } }
    const c = state.close(SYM);
    if (c === null) return [];
    const price = Number(c) / 100000;
    closes.push(price);
    const dep = state.depthAt(SYM);
    pureLs.push(dep && dep.length > 0 ? Number(dep[0]) / Math.sqrt(price) : 0);
    emaF = emaF === null ? price : price * (2 / 18) + emaF * (16 / 18); /* EMA update SEBELUM guard n<50 */
    emaS = emaS === null ? price : price * (2 / 42) + emaS * (40 / 42);
    if (state.warmingUp) return [];
    const n = closes.length;
    if (n < 50) return [];
    const c35 = closes[n - 36];
    const c10 = closes[n - 11];
    const roc35 = ((price - c35) / c35) * 10000;
    const roc10 = ((price - c10) / c10) * 10000;
    let hi = -Infinity, lo = Infinity, s = 0;
    for (let k = n - 29; k < n; k++) { if (closes[k] > hi) hi = closes[k]; if (closes[k] < lo) lo = closes[k]; s += Math.abs(closes[k] - closes[k - 1]); }
    const range30 = ((hi - lo) / price) * 10000;
    const er30 = s > 0 ? Math.abs(price - closes[n - 31]) / s : 0;
    const pureRise = pureLs.length > 22 ? pureLs[n - 1] - pureLs[n - 23] : 0;
    const entryOk = emaF !== null && emaS !== null && emaF > emaS && roc35 >= 48 && pureRise >= 8 && roc10 < 77 && range30 >= 58 && er30 >= 0.35;
    const held = state.positions.get(SYM);
    const val = held ? state.value(SYM, held.qty) : 0n;
    const cost = held ? held.cost : 0n;
    const holding = val >= MIC; /* posisi sub-$1 = flat */
    if (!prevHolding && holding) entryBar = i;
    prevHolding = holding; /* set langsung setelah deteksi transisi, sebelum cabang bisa early-return */
    const gainBps = holding && cost > 0n ? ((val - cost) * 10000n) / cost : 0n;
    const gainUsd = holding ? val - cost : 0n;
    if (holding) { if (gainBps > peak) peak = gainBps; } else { peak = 0n; }
    if (probe === 'cool' && i > coolUntil) probe = 'idle'; /* probe-state reset dievaluasi SETIAP bar */
    if (probe === 'buySent' && !holding && i > probeBuyBar) { probe = 'cool'; coolUntil = i + COOL; } /* probe buy reject / posisi hilang */
    const sellAll = (cid: string) => [{ side: 'sell', client_id: cid, symbol: SYM, qty: held ? held.qty : 0n, max_slippage_bps: 100 }]; /* sell-all pakai held.qty PENUH */
    if (holding && held) {
      if (gainBps <= STOP_BPS) { if (probe === 'buySent') { probe = 'cool'; coolUntil = i + COOL; } return sellAll('x' + i); }
      if (peak >= TRAIL_ARM && gainBps <= peak - TRAIL_GIVE) { if (probe === 'buySent') { probe = 'cool'; coolUntil = i + COOL; } return sellAll('x' + i); }
      if (entryBar < 220 && i - entryBar >= 60 && gainBps < 100n) { if (val - EXIT_CHUNK < MIN_REM) return sellAll('g' + i); return [{ side: 'sell', client_id: 'g' + i, symbol: SYM, qty: qtyFor(EXIT_CHUNK, held.qty, val), max_slippage_bps: 100 }]; } /* hold220 bentuk b42: hanya hold BASI */
      if (probe === 'buySent' && i > probeBuyBar) { probe = 'cool'; coolUntil = i + COOL; return sellAll('ps' + i); } /* probe sell 1 bar setelah buy, retry kalau reject */
      if (!trimmed && gainUsd >= 300n * MIC) { trimCid = 'tr' + i; return [{ side: 'sell', client_id: trimCid, symbol: SYM, qty: qtyFor(TRIM_AMT, held.qty, val), max_slippage_bps: 100 }]; }
      if (rebuyDue && i > trimBar && cost < TARGET && state.cash >= REBUY_AMT) { rebuyCid = 'rb' + i; return [{ side: 'buy', client_id: rebuyCid, symbol: SYM, notional_quote_units: REBUY_AMT, max_slippage_bps: 12 }]; } /* re-buy hanya setelah trim fill terkonfirmasi, bukan bar yang sama */
      if (!rebuyDue && cost < TARGET && state.cash >= TRANCHE) { return [{ side: 'buy', client_id: 's' + i, symbol: SYM, notional_quote_units: TRANCHE, max_slippage_bps: 12 }]; } /* scale-in, cabang holding TIDAK return [] sebelum staging */
      return [];
    }
    if (held && held.qty > 0n) { return sellAll('d' + i); } /* dust-cleanup di cabang FLAT */
    if (probe === 'buySent') return []; /* guard b115: tidak ada order selagi probe buy in-flight */
    if (entryOk && state.cash >= TRANCHE) { return [{ side: 'buy', client_id: 't' + i, symbol: SYM, notional_quote_units: TRANCHE, max_slippage_bps: 12 }]; } /* flat branch cek entryOk dulu, trend entry DI LUAR blok gate kuota */
    if (probe === 'idle' && i >= GATE_BAR && filledTrades < QUOTA && state.cash >= PROBE_AMT) { probe = 'buySent'; probeBuyBar = i; probeCid = 'pb' + i; return [{ side: 'buy', client_id: probeCid, symbol: SYM, notional_quote_units: PROBE_AMT, max_slippage_bps: 12 }]; } /* gate filledTrades<20 HANYA untuk probe */
    return [];
  },
});
