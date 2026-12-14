# AI prompt appendix and pricing audit

## Prompt provenance

The implementation request was the entire Week 09 handout pasted into ChatGPT (Codex). The sample prompt embedded in that handout starts with this exact sentence:

> Act as a senior Cloud Solutions Architect and FinOps specialist. I need to model and optimize the monthly cloud infrastructure costs for a web application hosted on [AWS/GCP/Azure].

The rest of the request covered the baseline AWS workload, four or more optimization levers, a live comparison chart, unit economics, a pricing audit, QA, a repo and deployment. No separate prompt was submitted to another tool. The user's follow-up prompt was `upload github repo as well`. For a verbatim LMS appendix, copy the full original assignment message.

## Corrections to the first scaffold

| Draft assumption | Audited revision |
|---|---|
| Multi-AZ PostgreSQL compute 2 × $0.171/hour | AWS Oregon Price List SKU YW58VB69Y7WEWBE7 lists $0.356/hour for PostgreSQL Multi-AZ with one standby. Adds $10.22/month. |
| Multi-AZ RDS gp3 $0.115/GB-month | AWS Oregon Price List SKU FU39TGXWFGQS5CK9 lists $0.230/GB-month. Adds $57.50/month. |
| No public IPv4 line | Model two public ALB addresses and one NAT address at $0.005/hour each. Adds $10.95/month. |
| 18% CPU after resizing | Cutting vCPU in half at constant work implies 36% CPU. Model $17.52/month in T3 surplus credits above 30%. |
| A positive charge line for Savings Plan savings | Apply the discount directly to eligible compute. Add surplus CPU credits separately. |
| CDN charged every GB and request | Model separate CloudFront allowances, progressive viewer egress rates and S3 origin GETs after cache hits. |
| Standard-IA storage and retrieval only | Include IA GET rates and recurring transitions. |

The draft correctly separated NAT hours, NAT processing and internet transfer. At 3,072 GiB, NAT processing alone costs $138.24. Routing 55% through a free S3 gateway endpoint saves $76.03. NAT hours and separately metered cross-AZ traffic remain.

## Official AWS references

- [AWS Pricing Calculator](https://calculator.aws/). The interactive calculator did not produce a saved estimate in this session. Reproduce the RDS and VPC lines in Oregon before recording.
- [Oregon RDS Price List](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonRDS/current/us-west-2/index.json) for both PostgreSQL SKU values. [RDS pricing](https://aws.amazon.com/rds/postgresql/pricing/) for billing rules.
- [EC2 T3](https://aws.amazon.com/ec2/instance-types/t3/) and [EC2 On-Demand](https://aws.amazon.com/ec2/pricing/on-demand/) for rate and credit conventions. The T3 product page uses Northern Virginia examples. Recheck Oregon EC2 SKUs before production use.
- [EBS pricing](https://aws.amazon.com/ebs/pricing/), [ELB pricing](https://aws.amazon.com/elasticloadbalancing/pricing/), [VPC pricing](https://aws.amazon.com/vpc/pricing/) and [AWS architecture transfer cost guidance](https://aws.amazon.com/blogs/architecture/overview-of-data-transfer-costs-for-common-architectures/).
- [S3 pricing](https://aws.amazon.com/s3/pricing/), [CloudFront pricing](https://aws.amazon.com/cloudfront/pricing/) and [CloudFront FAQs](https://aws.amazon.com/cloudfront/faqs/).

## Formulas and model limits

- Line items round to cents before summing. Savings = baseline − scenario. Percent savings = savings ÷ baseline × 100. Cost per 10,000 API requests = scenario ÷ (API requests ÷ 10,000). Zero requests display N/A.
- The 30% Savings Plan and RDS RI rates are sensitivity assumptions. Actual term, coverage, payment option and unused commitment change the economics. The EC2 discount applies after resizing. The RDS RI applies to compute only.
- Direct egress receives a 100 GiB allowance. CloudFront separately receives 1,024 GiB and 10 million viewer requests monthly. This assumes the account has these allowances available. Media delivery moves from direct S3 to CloudFront. External NAT traffic is independently modeled.
- At 500 GiB, RDS PostgreSQL gp3 uses included baseline performance. The sample 2,000 IOPS does not generate an extra charge. The model excludes excess backup storage, taxes, support, logs, DNS, WAF, one-time lifecycle migration and additional NAT gateways. ALB LCUs and EC2 fleet size stay fixed when the traffic inputs change.
