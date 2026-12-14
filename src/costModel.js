export const HOURS_PER_MONTH = 730;
export const GB_PER_TB = 1024;

export const defaultWorkload = Object.freeze({
  apiRequests: 15_000_000,
  mediaStorageTb: 5,
  mediaEgressTb: 2,
  natProcessedTb: 3,
  crossAzGb: 500,
  s3PutRequests: 500_000,
  s3GetRequests: 2_000_000,
  s3TrafficSharePct: 55,
  lifecycleSharePct: 60,
  lifecycleRetrievalGb: 100,
  cdnMediaRequests: 2_000_000,
  cdnHitPct: 80,
  iaGetSharePct: 5,
  monthlyTransitions: 10_000,
});

export const defaultLevers = Object.freeze({
  rightSizeCompute: false,
  computeSavingsPlan: false,
  useS3Endpoint: false,
  useLifecycle: false,
  useCdn: false,
  rdsReserved: false,
});

// AWS public list-price assumptions for us-west-2. These are model inputs,
// not a live price feed or a customer-specific AWS quote.
export const rates = Object.freeze({
  ec2T3XlargeHourly: 0.1664,
  ec2T3LargeHourly: 0.0832,
  t3CpuCreditPerVcpuHour: 0.05,
  t3LargeVcpuBaselinePct: 30,
  computeSavingsPlanPct: 30,
  ebsGp3GbMonth: 0.08,
  rdsM5LargeMultiAzHourly: 0.356,
  rdsReservedPct: 30,
  rdsGp3GbMonth: 0.23,
  albHourly: 0.0225,
  albLcuHourly: 0.008,
  natGatewayHourly: 0.045,
  natPerGb: 0.045,
  internetEgressFreeGb: 100,
  internetEgressPerGb: 0.09,
  crossAzPerGbPerSide: 0.01,
  s3StandardGbMonth: 0.023,
  s3StandardIaGbMonth: 0.0125,
  s3IaRetrievalPerGb: 0.01,
  s3PutPerThousand: 0.005,
  s3GetPerThousand: 0.0004,
  cloudFrontFreeGb: 1024,
  cloudFrontFreeRequests: 10_000_000,
  s3IaGetPerThousand: 0.001,
  s3TransitionPerThousand: 0.01,
  publicIpv4Hourly: 0.005,
  cloudFrontPerTenThousandRequests: 0.01,
  natGatewayCount: 1,
  webInstanceCount: 4,
  webDiskGb: 100,
  rdsStorageGb: 500,
  avgAlbLcus: 1,
});

const nonNegative = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, number) : 0;
};
const pct = (value) => Math.min(100, nonNegative(value)) / 100;

function calculateItems(workload, levers) {
  const w = { ...defaultWorkload, ...workload };
  const l = { ...defaultLevers, ...levers };
  const r = rates;
  const instanceCount = r.webInstanceCount;
  const computeRate = l.rightSizeCompute ? r.ec2T3LargeHourly : r.ec2T3XlargeHourly;
  const computeOnDemand = instanceCount * computeRate * HOURS_PER_MONTH;
  const t3CreditVcpuHours = l.rightSizeCompute
    ? Math.max(0, (36 - r.t3LargeVcpuBaselinePct) / 100 * 2 * instanceCount * HOURS_PER_MONTH)
    : 0;
  const cpuCredits = t3CreditVcpuHours * r.t3CpuCreditPerVcpuHour;
  const computeDiscount = l.computeSavingsPlan ? r.computeSavingsPlanPct / 100 : 0;

  const rdsBase = r.rdsM5LargeMultiAzHourly * HOURS_PER_MONTH;
  const rds = rdsBase * (l.rdsReserved ? 1 - r.rdsReservedPct / 100 : 1);
  const mediaGb = nonNegative(w.mediaEgressTb) * GB_PER_TB;
  const storageGb = nonNegative(w.mediaStorageTb) * GB_PER_TB;
  const processedGb = nonNegative(w.natProcessedTb) * GB_PER_TB;
  const endpointGb = l.useS3Endpoint ? processedGb * pct(w.s3TrafficSharePct) : 0;
  const natProcessedCost = (processedGb - endpointGb) * r.natPerGb;
  const internetGb = Math.max(0, mediaGb - r.internetEgressFreeGb);
  const internetEgress = egressCost(internetGb, [r.internetEgressPerGb, 0.085, 0.07, 0.05], [10240, 40960, 102400]);
  const crossAz = nonNegative(w.crossAzGb) * r.crossAzPerGbPerSide * 2;

  const lifecycleShare = l.useLifecycle ? pct(w.lifecycleSharePct) : 0;
  const standardGb = storageGb * (1 - lifecycleShare);
  const infrequentGb = storageGb * lifecycleShare;
  const s3Storage = standardGb * r.s3StandardGbMonth + infrequentGb * r.s3StandardIaGbMonth;
  const s3Requests = nonNegative(w.s3PutRequests) / 1000 * r.s3PutPerThousand
    + nonNegative(w.s3GetRequests) / 1000 * r.s3GetPerThousand;
  const originGets = Math.max(0, nonNegative(w.s3GetRequests) - (l.useCdn
    ? Math.min(nonNegative(w.cdnMediaRequests), nonNegative(w.s3GetRequests)) * pct(w.cdnHitPct)
    : 0));
  const iaGets = l.useLifecycle ? originGets * pct(w.iaGetSharePct) : 0;
  const originRequests = (nonNegative(w.s3PutRequests) * r.s3PutPerThousand
    + (originGets - iaGets) * r.s3GetPerThousand + iaGets * r.s3IaGetPerThousand) / 1000;
  const s3Retrieval = l.useLifecycle
    ? nonNegative(w.lifecycleRetrievalGb) * r.s3IaRetrievalPerGb
    : 0;

  const cloudFront = l.useCdn
    ? egressCost(Math.max(0, mediaGb - r.cloudFrontFreeGb), [0.085, 0.08, 0.06, 0.04, 0.03, 0.025, 0.02], [10240, 40960, 102400, 358400, 512000, 4194304])
      + Math.max(0, nonNegative(w.cdnMediaRequests) - r.cloudFrontFreeRequests) / 10_000 * r.cloudFrontPerTenThousandRequests
    : 0;

  return [
    { id: 'compute', category: 'Compute', label: l.rightSizeCompute ? 'EC2 · 4 × t3.large' : 'EC2 · 4 × t3.xlarge', baseline: instanceCount * r.ec2T3XlargeHourly * HOURS_PER_MONTH, optimized: computeOnDemand * (1 - computeDiscount), note: 'Linux On-Demand; 730 hours/month' },
    { id: 'cpuCredits', category: 'Compute', label: 'T3 surplus CPU credits', baseline: 0, optimized: cpuCredits, note: 'Applied only if resized t3.large exceeds its 30% CPU baseline' },
    { id: 'webStorage', category: 'Compute', label: 'EC2 gp3 volumes · 4 × 100 GB', baseline: instanceCount * r.webDiskGb * r.ebsGp3GbMonth, optimized: instanceCount * r.webDiskGb * r.ebsGp3GbMonth, note: 'Baseline gp3 performance included' },
    { id: 'rds', category: 'Database', label: `RDS PostgreSQL · db.m5.large Multi-AZ${l.rdsReserved ? ' (1-year RI)' : ''}`, baseline: rdsBase, optimized: rds, note: 'Primary + standby; Multi-AZ retained' },
    { id: 'rdsStorage', category: 'Database', label: 'RDS gp3 · 500 GB', baseline: r.rdsStorageGb * r.rdsGp3GbMonth, optimized: r.rdsStorageGb * r.rdsGp3GbMonth, note: 'Multi-AZ storage rate; backup overage excluded' },
    { id: 'alb', category: 'Networking', label: 'Application Load Balancer', baseline: (r.albHourly + r.albLcuHourly * r.avgAlbLcus) * HOURS_PER_MONTH, optimized: (r.albHourly + r.albLcuHourly * r.avgAlbLcus) * HOURS_PER_MONTH, note: 'One ALB-hour + 1 average LCU-hour' },
    { id: 'ipv4', category: 'Networking', label: 'Public IPv4 · 3 addresses', baseline: 3 * HOURS_PER_MONTH * r.publicIpv4Hourly, optimized: 3 * HOURS_PER_MONTH * r.publicIpv4Hourly, note: 'Two ALB addresses and one NAT address assumed' },
    { id: 'natHours', category: 'Networking', label: 'NAT Gateway · 1 × 730 hours', baseline: r.natGatewayCount * r.natGatewayHourly * HOURS_PER_MONTH, optimized: r.natGatewayCount * r.natGatewayHourly * HOURS_PER_MONTH, note: 'Hourly charge remains with an S3 Gateway Endpoint' },
    { id: 'natProcessing', category: 'Networking', label: 'NAT Gateway data processing', baseline: processedGb * r.natPerGb, optimized: natProcessedCost, note: `${formatNumber(processedGb)} GB processed; endpoint bypasses the selected S3 share` },
    { id: 'internet', category: 'Networking', label: l.useCdn ? 'CloudFront delivery + requests' : 'Internet egress · direct', baseline: internetEgress, optimized: l.useCdn ? cloudFront : internetEgress, note: l.useCdn ? `${formatNumber(mediaGb)} GB to viewers at modeled rate; AWS-origin transfer excluded` : `${formatNumber(mediaGb)} GB; first ${r.internetEgressFreeGb} GB free allowance applied` },
    { id: 'crossAz', category: 'Networking', label: 'Cross-AZ data transfer', baseline: crossAz, optimized: crossAz, note: `${formatNumber(nonNegative(w.crossAzGb))} GB one-way × $0.01/GB on each side` },
    { id: 's3Storage', category: 'Storage', label: 'S3 media storage', baseline: storageGb * r.s3StandardGbMonth, optimized: s3Storage, note: l.useLifecycle ? `${formatNumber(standardGb)} GB Standard + ${formatNumber(infrequentGb)} GB Standard-IA` : `${formatNumber(storageGb)} GB Standard` },
    { id: 's3Requests', category: 'Storage', label: 'S3 PUT + GET requests', baseline: s3Requests, optimized: originRequests, note: `${formatNumber(w.s3PutRequests)} PUT · ${formatNumber(originGets)} optimized origin GET` },
    { id: 'transitions', category: 'Storage', label: 'S3 lifecycle transitions', baseline: 0, optimized: l.useLifecycle ? nonNegative(w.monthlyTransitions) / 1000 * r.s3TransitionPerThousand : 0, note: 'Ongoing transitions only. Initial migration can cost extra.' },
    { id: 's3Retrieval', category: 'Storage', label: 'S3 Standard-IA retrieval', baseline: 0, optimized: s3Retrieval, note: l.useLifecycle ? `${formatNumber(nonNegative(w.lifecycleRetrievalGb))} GB retrieved at $0.01/GB` : 'No Standard-IA retrieval in baseline' },
  ].map((item) => ({ ...item, baseline: roundMoney(item.baseline), optimized: roundMoney(item.optimized) }));
}

function egressCost(gb, prices, tierSizes) {
  let remaining = gb;
  return prices.reduce((total, price, index) => {
    const billable = Math.min(remaining, tierSizes[index] ?? Infinity);
    remaining -= billable;
    return total + billable * price;
  }, 0);
}

function formatNumber(value) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(nonNegative(value));
}
function roundSignedMoney(value) {
  return Math.round(value * 100) / 100;
}
function roundMoney(value) {
  return Math.round((Number.isFinite(value) ? Math.max(0, value) : 0) * 100) / 100;
}

export function calculateCosts(workload = defaultWorkload, levers = defaultLevers) {
  const items = calculateItems(workload, levers);
  const baseline = roundMoney(items.reduce((total, item) => total + item.baseline, 0));
  const optimized = roundMoney(items.reduce((total, item) => total + item.optimized, 0));
  const savings = roundSignedMoney(baseline - optimized);
  const apiRequests = nonNegative(workload.apiRequests ?? defaultWorkload.apiRequests);
  return {
    baseline,
    optimized,
    savings,
    savingsPct: baseline > 0 ? roundSignedMoney(savings / baseline * 100) : 0,
    costPerTenThousandRequests: apiRequests > 0 ? optimized / (apiRequests / 10_000) : null,
    baselinePerTenThousandRequests: apiRequests > 0 ? baseline / (apiRequests / 10_000) : null,
    items,
  };
}
