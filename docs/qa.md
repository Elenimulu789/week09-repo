# QA summary

- [x] Ten Node.js tests passed. The default bill reconciles to $1,403.46. All six levers together yield $831.09 + $572.37 = $1,403.46.
- [x] All six switches and the combined preset update in Chromium without a reload.
- [x] Empty, zero, negative and maximum valid traffic inputs were exercised. Zero requests display N/A for the unit rate. Reset restored default inputs and totals.
- [x] Chromium checked at 1920 × 1080, 390 × 844 and 320 × 700. No page-level horizontal overflow at the tested maximum volume.
- [x] No browser console warnings or errors, failed requests or HTTP errors. Document, JavaScript and CSS returned HTTP 200. Local navigation took 50–53 ms across the three viewports. These timings are local observations.

Reproduce with `npm test`, then `npm run build` and `npm run preview`. With Python Playwright and its Chromium installed, run `python tests/browser_qa.py` in a second terminal. You can point `CHROMIUM_PATH` to an installed Chromium binary.

## Live recording checks

1. Show the baseline and audited RDS plus NAT charges.
2. Toggle each of the six switches. Apply all and reconcile the three monthly totals on screen.
3. Set API requests to zero, then try a negative number and 100,000,000. Reset the baseline.
4. Use DevTools device mode at a phone width. Check horizontal fit and scroll the bill.
5. Clear Console, open Network, then reload. Show the document, CSS and JavaScript responses and the recorded load time.
