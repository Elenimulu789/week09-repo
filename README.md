# Cloud Ledger · Week 09 FinOps Cost Optimizer

This interactive React calculator models a media catalog in AWS US West (Oregon) over a 730-hour month. The default workload costs **$1,403.46 per month**. All six optimizations together lower it to **$831.09** and save **$572.37 (40.78%)**. Allocated cost per 10,000 API requests drops from **$0.9356 to $0.5541**.

## Architecture and workload

```mermaid
flowchart TD
  U["Web and API clients"] --> ALB["Public ALB"]
  U --> S3["Direct S3 media delivery"]
  ALB --> A["AZ A: two private EC2 nodes"]
  ALB --> B["AZ B: two private EC2 nodes"]
  A --> DB["RDS PostgreSQL primary"]
  B --> DB
  DB --> ST["Synchronous standby in second AZ"]
  A --> NAT["Public NAT in AZ A"]
  B --> NAT
  NAT --> S3
  NAT --> EXT["External dependencies"]
```

50,000 daily active users, 15 million monthly API requests, 5 TiB of media, 2 TiB of direct viewer egress, 3 TiB of NAT processing and 500 GiB of separately metered one-way cross-AZ traffic. NAT counts bytes in both directions. The 500 GiB estimate represents traffic that remains after S3 endpoint routing. The baseline has no cache. A single NAT gateway is a baseline failure dependency for external calls.

| Line item | Quantity × rate | Monthly cost |
|---|---|---:|
| EC2 Linux t3.xlarge | 4 × 730 hours × $0.1664 | $485.89 |
| EC2 gp3 | 4 × 100 GiB × $0.08 | $32.00 |
| RDS PostgreSQL db.m5.large Multi-AZ | 730 hours × $0.356 | $259.88 |
| RDS Multi-AZ gp3 | 500 GiB × $0.230 | $115.00 |
| ALB | 730 hours × ($0.0225 + 1 LCU × $0.008) | $22.27 |
| Public IPv4 | 3 × 730 hours × $0.005 | $10.95 |
| NAT gateway | 730 hours × $0.045 | $32.85 |
| NAT processing | 3,072 GiB × $0.045 | $138.24 |
| Direct internet egress | (2,048 − 100) GiB × $0.09 | $175.32 |
| Cross-AZ | 500 GiB × $0.01 × two billed sides | $10.00 |
| S3 Standard storage | 5,120 GiB × $0.023 | $117.76 |
| S3 Standard requests | 500,000 PUTs × $0.005/1,000 + 2 million GETs × $0.0004/1,000 | $3.30 |
| **Total** | | **$1,403.46** |

## Optimization strategy

Individual rows apply one lever at a time. The combined scenario accounts for interacting levers.

| Strategy | Trade-off / SLA impact | Monthly savings | Baseline saved |
|---|---|---:|---:|
| Resize four nodes to t3.large | Validate peak CPU, memory, latency and one-AZ capacity. Includes $17.52 in modeled surplus CPU credits. | $225.43 | 16.06% |
| Compute Savings Plan | Illustrative 30% compute discount with full coverage and a one-year commitment. | $145.77 | 10.39% |
| S3 gateway endpoint | Route same-region S3 traffic outside NAT. Test endpoint policy and private subnet routes. | $76.03 | 5.42% |
| S3 Standard-IA | Transition 60% of media. Check minimum object size, 30-day retention and retrieval charges. | $31.10 | 2.22% |
| CloudFront | Model 80% cache hits on media. Validate cache behavior and keep private API responses outside shared cache. | $88.92 | 6.34% |
| RDS Reserved Instance | Illustrative 30% compute discount with a one-year commitment. Keeps synchronous standby. | $77.96 | 5.55% |
| **All six** | Validate under peak traffic and failover before production rollout. | **$572.37** | **40.78%** |

Proposed production targets are 99.9% availability and API p95 latency below 200 ms at peak. A load test and failover drill are needed to validate those targets.

## Setup and deployment

Use Node.js 24. Run:

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

For GitHub Pages, select **GitHub Actions** as the source in **Settings → Pages**, then run **Deploy to GitHub Pages** from the Actions tab. The workflow tests and builds before deploying. The standalone HTML export runs in a browser with no server.

## AI disclosure, pricing and QA

ChatGPT (Codex) drafted the calculator and documentation. See the [prompt appendix and pricing audit](docs/ai-pricing-audit.md), [QA summary and live checklist](docs/qa.md), and [LMS submission template](docs/submission.md).
