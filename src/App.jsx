import { useState } from 'react';
import { ArrowDownRight, Layers3, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { calculateCosts, defaultLevers, defaultWorkload } from './costModel.js';

const options = [
  ['rightSizeCompute', 'Right-size EC2', 'Keep four nodes across two AZs. Model t3.large at 36% CPU, including surplus credits.'],
  ['computeSavingsPlan', 'Compute Savings Plan', 'Model 30% off eligible EC2 compute with full coverage. Estimate only.'],
  ['useS3Endpoint', 'S3 gateway endpoint', 'Bypass NAT processing for same-region S3 traffic. Keep the gateway for other traffic.'],
  ['useLifecycle', 'S3 Standard-IA lifecycle', 'Move eligible cold media. Model higher GET rates, retrieval and transitions.'],
  ['useCdn', 'CloudFront for media', 'Use North American delivery rates and model cache hits on S3 origin requests.'],
  ['rdsReserved', 'RDS Reserved Instance', 'Model 30% off database compute. Keep the Multi-AZ standby.'],
];
const fields = [
  ['apiRequests', 'Monthly API requests', 100_000_000, 1],
  ['mediaEgressTb', 'Viewer egress (TiB)', 10_000, 0.01],
  ['natProcessedTb', 'NAT processed (TiB)', 10_000, 0.01],
  ['mediaStorageTb', 'Media stored (TiB)', 50, 0.01],
  ['crossAzGb', 'Metered cross-AZ traffic (GiB)', 10_000_000, 1],
  ['s3PutRequests', 'Monthly S3 PUTs', 100_000_000, 1],
  ['s3GetRequests', 'Monthly S3 GETs before CDN', 100_000_000, 1],
  ['s3TrafficSharePct', 'S3 share of NAT traffic (%)', 100, 1],
  ['lifecycleSharePct', 'Media eligible for Standard-IA (%)', 100, 1],
  ['lifecycleRetrievalGb', 'Standard-IA retrieval (GiB)', 10_000_000, 1],
  ['iaGetSharePct', 'Origin GETs served by Standard-IA (%)', 100, 1],
  ['monthlyTransitions', 'Monthly S3 lifecycle transitions', 100_000_000, 1],
  ['cdnMediaRequests', 'Monthly CloudFront HTTPS requests', 100_000_000, 1],
  ['cdnHitPct', 'CloudFront cache hit rate (%)', 100, 1],
];
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const unit = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 4, maximumFractionDigits: 4 });
const categories = ['Compute', 'Database', 'Networking', 'Storage'];

export default function App() {
  const [workload, setWorkload] = useState(defaultWorkload);
  const [levers, setLevers] = useState(defaultLevers);
  const result = calculateCosts(workload, levers);
  const byCategory = categories.map(category => result.items.filter(item => item.category === category).reduce((totals, item) => ({
    category, baseline: totals.baseline + item.baseline, optimized: totals.optimized + item.optimized,
  }), { category, baseline: 0, optimized: 0 }));
  const chartMax = Math.max(1, ...byCategory.flatMap(({baseline, optimized}) => [baseline, optimized]));
  const active = Object.values(levers).filter(Boolean).length;

  return <>
    <header><div className="mast"><span className="brand"><Layers3 size={22} /> Cloud Ledger</span><a href="#bom">Bill of materials ↓</a></div></header>
    <main>
      <div className="intro">
        <div><p className="eyebrow">AWS / US WEST (OREGON)</p><h1>FinOps Cost Optimizer</h1><p>Compare AWS infrastructure costs for a media catalog with four web servers and a Multi-AZ PostgreSQL database.</p></div>
        <button type="button" onClick={() => {setWorkload(defaultWorkload); setLevers(defaultLevers);}}><RotateCcw size={16}/> Reset baseline</button>
      </div>
      <section className="metrics" aria-label="Monthly cost summary" aria-live="polite">
        <div><span>Baseline / month</span><strong data-testid="baseline">{money.format(result.baseline)}</strong></div>
        <div><span>Scenario / month</span><strong data-testid="optimized">{money.format(result.optimized)}</strong></div>
        <div className="saving"><span><ArrowDownRight size={16}/> {result.savings < 0 ? 'Monthly cost increase' : 'Monthly savings'}</span><strong data-testid="savings">{money.format(Math.abs(result.savings))}</strong><small>{Math.abs(result.savingsPct).toFixed(2)}% {result.savings < 0 ? 'above' : 'below'} baseline</small></div>
        <div><span>Scenario / 10,000 API requests</span><strong>{result.costPerTenThousandRequests === null ? 'N/A' : unit.format(result.costPerTenThousandRequests)}</strong><small>{result.baselinePerTenThousandRequests === null ? 'Enter request volume' : `Baseline ${unit.format(result.baselinePerTenThousandRequests)}`}</small></div>
      </section>
      <div className="dashboard">
        <section className="panel">
          <div className="heading"><h2><SlidersHorizontal size={20}/> Optimization levers</h2><span>{active} active</span></div>
          {options.map(([key, label, description]) => <label className="option" key={key}><span><b>{label}</b><small>{description}</small></span><input type="checkbox" role="switch" checked={levers[key]} onChange={event => setLevers({...levers, [key]: event.target.checked})} aria-label={label}/></label>)}
          <button type="button" onClick={() => setLevers(Object.fromEntries(options.map(([key]) => [key, true])))}>Apply all optimizations</button>
        </section>
        <section className="panel">
          <div className="heading"><h2>Spend by category</h2><span>USD / month</span></div>
          <div className="legend"><span>Baseline</span><span>Scenario</span></div>
          {byCategory.map(row => <div className="group" key={row.category}><b>{row.category}</b>{['baseline', 'optimized'].map(kind => <div className="bar-line" key={kind}><div className="track"><div aria-hidden="true" className={kind} style={{width: `${100 * row[kind] / chartMax}%`}}/></div><span aria-label={`${kind} ${money.format(row[kind])}`}>{money.format(row[kind])}</span></div>)}</div>)}
        </section>
      </div>
      <details className="panel" open><summary>Workload assumptions</summary><p>Traffic inputs are independent. Change the egress and request volumes separately. Storage and transfer use 1,024 GiB per TiB.</p>
        <div className="fields">{fields.map(([key, label, max, step]) => <label key={key}>{label}<input type="number" min="0" max={max} step={step} value={workload[key]} onChange={event => {
          const value = event.target.value;
          setWorkload({...workload, [key]: value === '' ? '' : Math.min(max, Math.max(0, Number(value)))});
        }}/></label>)}</div>
      </details>
      <section className="panel" id="bom"><h2>Bill of materials</h2><div className="table-wrap" tabIndex="0" role="region" aria-label="Scrollable cost detail"><table><thead><tr><th scope="col">Resource</th><th scope="col">Baseline</th><th scope="col">Scenario</th></tr></thead><tbody>{result.items.map(item => <tr key={item.id}><th scope="row">{item.label}<small>{item.note}</small></th><td>{money.format(item.baseline)}</td><td>{money.format(item.optimized)}</td></tr>)}</tbody><tfoot><tr><th scope="row">Monthly total</th><td>{money.format(result.baseline)}</td><td>{money.format(result.optimized)}</td></tr></tfoot></table></div></section>
      <footer>Planning estimate · 730 hours / month · <a href="https://calculator.aws/">AWS Pricing Calculator</a></footer>
    </main>
  </>;
}
