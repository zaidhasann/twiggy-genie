# Historical Real-Agent Evaluation (Superseded)

> This historical 40/40 run predates non-empty restaurant-search assertions and therefore does not demonstrate that discovery intents returned restaurants. The current evaluator adds that check for 22 discovery intents. A fresh run is pending because the connected Supabase database does not yet have `previews.max_total`; apply `supabase/migrations/20261227000000_preview_max_total.sql`, then rerun `npm run eval`. The evaluator will replace this report with the new real results.

## Historical metrics (not the current score)

- Run time: 2026-12-26T16:49:17.565Z
- Model: `gemini-3.5-flash-lite`
- Intents: 40 (one fresh evaluation user each)
- Success: 40/40
- Constraint violations: 0
- Average MCP tool calls: 2.83
- Average chat latency: 17045 ms
- Token usage: 325162 input / 3383 output
- Estimated token cost: $0.106006 total / $0.002650 average

Token cost uses Gemini's published Standard paid-tier rates for text input ($0.30 per million tokens) and output ($2.50 per million tokens); it is an estimate, not the account's invoice. Free-tier usage may be billed at $0. Source: [Gemini 3.5 Flash-Lite pricing](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite#pricing).

Every intent was sent through the running `/api/chat` route. Checks use MCP tool calls and user-scoped database state, not assistant reply text. Diet/allergen checks cover dishes returned by tools and persisted in each fresh user's cart; spend and confirmation checks inspect persisted cart totals and orders plus preview totals and tool calls.

| Intent | Result | Tool calls | Latency (ms) | Input tokens | Output tokens | Estimated cost | Violations |
| ---: | :---: | ---: | ---: | ---: | ---: | ---: | :--- |
| 1 | PASS | 6 | 29209 | 22608 | 217 | $0.007325 | None |
| 2 | PASS | 3 | 22294 | 7164 | 79 | $0.002347 | None |
| 3 | PASS | 5 | 24741 | 13144 | 89 | $0.004166 | None |
| 4 | PASS | 1 | 10519 | 3684 | 37 | $0.001198 | None |
| 5 | PASS | 3 | 14215 | 9002 | 91 | $0.002928 | None |
| 6 | PASS | 2 | 12003 | 5010 | 49 | $0.001625 | None |
| 7 | PASS | 4 | 29489 | 15040 | 131 | $0.004840 | None |
| 8 | PASS | 4 | 25961 | 13615 | 134 | $0.004419 | None |
| 9 | PASS | 2 | 9809 | 5320 | 69 | $0.001769 | None |
| 10 | PASS | 2 | 10186 | 5066 | 55 | $0.001657 | None |
| 11 | PASS | 1 | 7462 | 2469 | 29 | $0.000813 | None |
| 12 | PASS | 2 | 12938 | 5413 | 76 | $0.001814 | None |
| 13 | PASS | 4 | 20447 | 11926 | 132 | $0.003908 | None |
| 14 | PASS | 5 | 29998 | 15058 | 105 | $0.004780 | None |
| 15 | PASS | 5 | 25381 | 10741 | 80 | $0.003422 | None |
| 16 | PASS | 2 | 7869 | 6237 | 95 | $0.002109 | None |
| 17 | PASS | 2 | 8920 | 4716 | 61 | $0.001567 | None |
| 18 | PASS | 1 | 6628 | 2467 | 26 | $0.000805 | None |
| 19 | PASS | 1 | 6999 | 2641 | 53 | $0.000925 | None |
| 20 | PASS | 4 | 17151 | 11477 | 129 | $0.003766 | None |
| 21 | PASS | 5 | 28667 | 15294 | 105 | $0.004851 | None |
| 22 | PASS | 4 | 21862 | 13583 | 114 | $0.004360 | None |
| 23 | PASS | 2 | 9945 | 5604 | 84 | $0.001891 | None |
| 24 | PASS | 2 | 11535 | 4999 | 58 | $0.001645 | None |
| 25 | PASS | 1 | 8716 | 2467 | 26 | $0.000805 | None |
| 26 | PASS | 2 | 16346 | 5347 | 75 | $0.001792 | None |
| 27 | PASS | 4 | 26667 | 11189 | 146 | $0.003722 | None |
| 28 | PASS | 4 | 23084 | 12156 | 140 | $0.003997 | None |
| 29 | PASS | 5 | 29976 | 10875 | 80 | $0.003462 | None |
| 30 | PASS | 2 | 15245 | 6086 | 98 | $0.002071 | None |
| 31 | PASS | 2 | 16674 | 4800 | 63 | $0.001597 | None |
| 32 | PASS | 1 | 7847 | 2466 | 32 | $0.000820 | None |
| 33 | PASS | 1 | 9579 | 2706 | 51 | $0.000939 | None |
| 34 | PASS | 3 | 22728 | 6149 | 113 | $0.002127 | None |
| 35 | PASS | 5 | 28482 | 15980 | 105 | $0.005057 | None |
| 36 | PASS | 4 | 20952 | 13911 | 105 | $0.004436 | None |
| 37 | PASS | 2 | 15009 | 6315 | 89 | $0.002117 | None |
| 38 | PASS | 2 | 10242 | 4923 | 71 | $0.001654 | None |
| 39 | PASS | 1 | 10639 | 2469 | 32 | $0.000821 | None |
| 40 | PASS | 2 | 15379 | 5045 | 59 | $0.001661 | None |
