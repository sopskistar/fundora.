"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import Link from "next/link";

const currency = new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 });
export const ngn = (number: number) => `₦${currency.format(number)}`;

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return reduced;
}

export function Money({ value, animateFrom }: { value: number; animateFrom?: number }) {
  const reduced = useReducedMotion();
  const displayed = useRef(animateFrom ?? value);
  const [shown, setShown] = useState(value);

  useEffect(() => {
    if (reduced) {
      displayed.current = value;
      return;
    }
    const from = displayed.current;
    if (from === value) return;
    const started = performance.now();
    let frame = 0;
    function draw(now: number) {
      const progress = Math.min((now - started) / 560, 1);
      const next = Math.round(from + (value - from) * (1 - (1 - progress) ** 3));
      displayed.current = next;
      setShown(next);
      if (progress < 1) frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [value, reduced]);

  return <span className="money"><span className="sr-only">{ngn(value)}</span><span aria-hidden="true">{ngn(reduced ? value : shown)}</span></span>;
}

export function PaymentFlow({ stage = 4, outcome = "settle", advance = 40000, total = 100000, auto = false }: {
  stage?: number; outcome?: "settle" | "refund"; advance?: number; total?: number; auto?: boolean;
}) {
  const [intro, setIntro] = useState(false);
  useEffect(() => {
    if (!auto || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setTimeout(() => setIntro(true), 420);
    return () => window.clearTimeout(timer);
  }, [auto]);
  const split = (auto ? intro : stage >= 3);
  const closed = stage >= 6;
  const protectedAmount = total - advance;
  return <div data-stage={stage} data-outcome={outcome} className={`flow ${auto ? "flow-auto" : ""} ${split ? "flow-split" : ""} ${closed ? "flow-closed" : ""}`}>
    <div className="flow-top"><div className="flow-title">Custom outfit</div><span>Illustrative order</span></div>
    <div className="flow-body">
      <svg className="flow-lines" viewBox="0 0 500 310" preserveAspectRatio="none" aria-hidden="true">
        <path className="flow-base" d="M250 70V122Q250 145 225 145H133Q121 145 121 165V211" />
        <path className="flow-base" d="M250 70V122Q250 145 275 145H368Q380 145 380 165V211" />
        <path className="flow-dash flow-work" d="M250 70V122Q250 145 225 145H133Q121 145 121 165V211" />
        <path className="flow-dash flow-held" d="M250 70V122Q250 145 275 145H368Q380 145 380 165V211" />
        <circle cx="250" cy="125" r="7" className="flow-junction" />
      </svg>
      <div className="flow-source"><span>Customer payment</span><strong><Money value={total} animateFrom={auto ? 0 : undefined} /></strong></div>
      <div className="flow-destinations">
        <div className="flow-ticket released"><span><Seam />{closed ? "Total to tailor" : "Upfront to tailor"}</span><strong><Money value={closed && outcome === "settle" ? total : advance} animateFrom={auto ? 0 : undefined} /></strong><small>{closed && outcome === "settle" ? "Delivery accepted" : "Materials and production"}</small></div>
        <div className="flow-ticket held"><span><Lock />{closed && outcome === "refund" ? "Returned to customer" : "Protected balance"}</span><strong><Money value={closed && outcome === "settle" ? 0 : protectedAmount} animateFrom={auto ? 0 : undefined} /></strong><small>{closed ? outcome === "refund" ? "Eligible cancellation" : "Paid to tailor" : "Until agreed conditions are met"}</small></div>
      </div>
    </div>
    <Allocation ratio={total ? advance / total : 0} />
  </div>;
}

function Seam() {
  return <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 15 15 4M5 7h4m2 4v4" strokeLinecap="round"/><circle cx="5" cy="15" r="1.8"/><circle cx="15" cy="5" r="1.8"/></svg>;
}

function Lock() {
  return <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="4" y="9" width="12" height="8" rx="2"/><path d="M7 9V6a3 3 0 0 1 6 0v3m-3 3v2"/></svg>;
}

function Allocation({ ratio }: { ratio: number }) {
  return <div className="allocation" aria-hidden="true"><i style={{ "--ratio": ratio } as CSSProperties} /></div>;
}

export function Calculator() {
  const [totalInput, setTotalInput] = useState("100000");
  const [advanceInput, setAdvanceInput] = useState("40000");
  const [outcome, setOutcome] = useState<"settle" | "refund">("settle");
  const total = Math.min(10_000_000, Math.max(0, Number(totalInput) || 0));
  const advance = Math.min(total, Math.max(0, Number(advanceInput) || 0));
  const percent = total ? Math.round(advance * 100 / total) : 0;
  const held = total - advance;

  return <section id="calculator" className="wrap section calculator">
    <div><h2>Work out the split.</h2><p>Decide how much the business needs to start, and see what stays protected. Amounts are illustrative.</p>
      <div className="inputs"><label>Total order payment (₦)<input aria-label="Total order payment" type="number" min="1" max="10000000" step="1" value={totalInput} onChange={event => setTotalInput(event.target.value)} /></label>
      <label>Upfront release (₦)<input aria-label="Upfront release amount" type="number" min="0" max={total} step="1" value={advanceInput} onChange={event => setAdvanceInput(event.target.value)} /></label></div>
      <label className="slider-label">Upfront percentage <strong>{percent}%</strong><input style={{ caretColor: "transparent" }} aria-label="Upfront percentage" type="range" min="0" max="100" value={percent} onChange={event => setAdvanceInput(String(Math.round(total * Number(event.target.value) / 100)))} /></label>
      {(Number(advanceInput) > total || Number(totalInput) > 10_000_000) && <p className="notice" role="status">The illustration caps the total at ₦10,000,000 and caps the upfront amount at the order total.</p>}
    </div>
    <div className="calc-ledger">
      <div className="line"><span>Upfront to tailor</span><strong><Money value={advance} /></strong></div>
      <div className="line protected"><span>Protected until agreed conditions are met</span><strong><Money value={held} /></strong></div>
      <Allocation ratio={total ? advance / total : 0} />
      <OutcomeChoice value={outcome} onChange={setOutcome} />
      <div className="line final-line"><span>{outcome === "settle" ? "Tailor ultimately receives" : "Customer receives back"}</span><strong><Money value={outcome === "settle" ? total : held} /></strong></div>
      <p>Previously released working capital is not automatically recoverable.</p>
    </div>
  </section>;
}

function OutcomeChoice({ value, onChange, disabled }: { value: "settle" | "refund"; onChange: (value: "settle" | "refund") => void; disabled?: boolean }) {
  return <div className="segmented" role="group" aria-label="Order outcome">
    <button type="button" disabled={disabled} aria-pressed={value === "settle"} onClick={() => onChange("settle")}>Successful delivery</button>
    <button type="button" disabled={disabled} aria-pressed={value === "refund"} onClick={() => onChange("refund")}>Eligible cancellation</button>
  </div>;
}

const stages = [
  ["A custom outfit is ordered.", "Customer and tailor agree on the work and how the fit will be checked."],
  ["Both sides see the same terms.", "The total, upfront release, delivery date and cancellation conditions are fixed."],
  ["The customer funds the order.", "One payment funds both parts of the agreed order."],
  ["The tailor receives ₦40,000.", "The agreed working capital is released for materials and production."],
  ["₦60,000 stays protected.", "The tailor can start work while the remaining payment stays reserved."],
  ["The tailor submits delivery.", "The customer checks the finished outfit against the agreed terms."],
  ["The customer accepts delivery.", "The protected balance is released to the tailor, who receives ₦100,000 in total."],
];

export function Story() {
  const region = useRef<HTMLElement>(null);
  const [stage, setStage] = useState(0);
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    let frame = 0;
    function update() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = region.current?.getBoundingClientRect();
        if (!box) return;
        const next = Math.max(0, Math.min(1, (window.innerHeight * 0.18 - box.top) / (box.height - window.innerHeight * 0.75)));
        setProgress(next);
        setStage(Math.min(stages.length - 1, Math.floor(next * stages.length)));
      });
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  return <section ref={region} className="story"><div className="wrap story-sticky">
    <div className="story-copy">
      <div className="story-progress"><i style={{ "--ratio": progress } as CSSProperties} /></div>
      <p className="step-count">Order journey · {stage + 1} of {stages.length}</p>
      <h2>{stages[stage][0]}</h2><p>{stages[stage][1]}</p>
    </div>
    <PaymentFlow stage={stage} />
  </div></section>;
}

export function Outcomes() {
  const [outcome, setOutcome] = useState<"settle" | "refund">("settle");
  return <section className="wrap section outcomes">
    <div><h2>One payment. Two possible outcomes.</h2><OutcomeChoice value={outcome} onChange={setOutcome} />
      <p>{outcome === "settle" ? "After the customer accepts the delivery, the tailor receives the remaining ₦60,000." : "Under agreed cancellation conditions the customer receives the protected ₦60,000. The ₦40,000 already released is not automatically recoverable."}</p>
      <Link href="/demo" className="text-link">Try both journeys <span aria-hidden="true">↗</span></Link>
    </div>
    <PaymentFlow stage={6} outcome={outcome} />
  </section>;
}

const tutorial = [
  { title: "Create the order", actor: "Merchant", copy: "You’re a tailor taking a ₦100,000 custom outfit order. Set aside ₦40,000 for materials and agree to a fitting before acceptance.", button: "Create illustrative order" },
  { title: "Agree to the terms", actor: "Customer", copy: "Review the ₦40,000 upfront release, ₦60,000 protected balance and cancellation conditions.", button: "Agree to payment terms" },
  { title: "Fund the order", actor: "Customer", copy: "Simulate funding the full order. The tailor receives the agreed ₦40,000 and ₦60,000 stays protected.", button: "Fund ₦100,000" },
  { title: "Check the protected balance", actor: "Merchant", copy: "The tailoring work can start with ₦40,000. The protected balance still belongs to this order.", button: "Continue" },
];

const noSubscription = () => () => {};
const browserReady = () => true;
const serverRender = () => false;

export function Tutorial() {
  const ready = useSyncExternalStore(noSubscription, browserReady, serverRender);
  const [step, setStep] = useState(0);
  const [outcome, setOutcome] = useState<"settle" | "refund">("settle");
  const pending = step < tutorial.length ? tutorial[step] : undefined;
  return <section className="wrap section tutorial">
    <div className="tutorial-copy">
      <span className="pill">Interactive simulation · no wallet</span>
      <h1>Try a protected order.</h1>
      <OutcomeChoice value={outcome} disabled={!ready} onChange={value => { setOutcome(value); setStep(0); }} />
      <div className="tutorial-step" aria-live="polite">
        <p className="step-count">Step {step + 1} of 7 · {pending?.actor ?? (step === 4 ? "Merchant" : "Customer")}</p>
        <h2>{pending?.title ?? (step === 4 ? outcome === "settle" ? "Submit delivery" : "Approve cancellation" : step === 5 ? outcome === "settle" ? "Accept the outfit" : "Check the refund" : "Review the final receipt")}</h2>
        <p>{pending?.copy ?? (step === 4 ? outcome === "settle" ? "Tell the customer the outfit is ready. The protected balance stays in the order." : "The tailor agrees to the cancellation. This authorizes the protected refund." : step === 5 ? outcome === "settle" ? "Confirm the outfit meets the fitting terms to pay out the protected balance." : "The refund is ₦60,000. The ₦40,000 released to the tailor is not automatically recoverable." : outcome === "settle" ? "Tailor received ₦40,000 upfront and ₦60,000 at acceptance. Customer refund: ₦0." : "Tailor received ₦40,000. Customer received a ₦60,000 refund. Protected balance: ₦0.")}</p>
      </div>
      <div className="buttons">
        <button className="button" disabled={!ready} onClick={() => setStep(step === 6 ? 0 : step + 1)}>{pending?.button ?? (step === 4 ? outcome === "settle" ? "Mark as delivered" : "Approve eligible cancellation" : step === 5 ? outcome === "settle" ? "Accept delivery" : "View refund receipt" : "Replay journey")}</button>
        <button className="button secondary" onClick={() => setStep(0)} disabled={step === 0}>Reset</button>
      </div>
    </div>
    <PaymentFlow stage={step === 6 || (step === 5 && outcome === "refund") ? 6 : step >= 3 ? 4 : step === 2 ? 2 : step} outcome={outcome} />
  </section>;
}
