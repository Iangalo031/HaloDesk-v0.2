const plans = [
  {name: 'Free Preview', amount: '$0', note: 'Private preview', features: [
    'Try your own website or business files', 'Review facts before testing the AI',
  ]},
  {name: 'Growth', amount: '$19', note: 'Proposed pilot · per month', features: [
    'One live website assistant', 'Live Chat with your available staff', 'Workspace alerts and follow-ups',
  ]},
  {name: 'Scale', amount: '$49', note: 'Proposed · per month', features: [
    'Growth features', 'Separate Sales and Support queues (planned)', 'Team routing and reporting (planned)',
  ]},
];

export default function LandingPricing() {
  return <section id="plans" className="landing-plans" aria-labelledby="plansHeading">
    <div className="landing-content">
      <h2 id="plansHeading">Pricing</h2>
      <p>Try your own website for free. Paid plans are being finalized.</p>
      <div className="landing-plan-grid">
        {plans.map(plan => <article key={plan.name} className={plan.name==='Growth' ? 'landing-plan plan-growth' : 'landing-plan'}>
          <h3>{plan.name}</h3>
          <strong className="landing-plan-price">{plan.amount}</strong>
          <small>{plan.note}</small>
          <ul>{plan.features.map(feature => <li key={feature}>{feature}</li>)}</ul>
        </article>)}
      </div>
      <p className="landing-plan-note">Your team replies to Live Chats. Staff replies don’t use the AI conversation allowance.</p>
      <a className="btn primary" href="#urlCard">Try your website free <span aria-hidden="true">→</span></a>
    </div>
  </section>;
}
