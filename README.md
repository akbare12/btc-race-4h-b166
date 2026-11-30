# Apex-Ultra V8 V162 — BTC race bot (btc-race-4h-20261129-1500)

Apex-Ultra V8 untuk BTC race 4h. Anti-chop L1 (range 30 bar + Kaufman ER), trend + pure-liquidity L2 (EMA 17/41, ROC 35, pureL naik, anti-chase ROC 10), scale-in $300/bar L3, stop −130 / trailing 180 (arm +30) L4, quota engine L5 (probe kecil + trim/re-buy + staged exit hold basi).

Parameter: EMA 17/41, ROC(35) ≥ 48, pureL +8 win22, anti-chase ROC(10) < 77, range ≥ 58, ER ≥ 0,35, tranche $300, stop −130/trailing 180, probe $203,50, trim $315/re-buy $312, cooldown 12 bar, probe gate filledTrades < 20 (hanya untuk probe, trend entry di luar gate).

## Hasil grade-local

- Net PnL: +$11,843637 (2x fees: +$9,486816)
- Trades: 23, win rate 9,09%, max drawdown 0,76%, 0 rejected
- Fee: $2,353216
- Guardrails met, status finished, L1 regrade reproduced byte for byte
- action_log_sha256: 1373b50f00b70989111fed20cc129392fb4052f9e300e02ce7d617fb584a85c8
