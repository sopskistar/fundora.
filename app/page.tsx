import { archivedOrderReceipts } from "../lib/mainnet-evidence";
import { hasDemoVideo } from "../lib/demo-media";
import Image from "next/image";
import Link from "next/link";
import { Calculator, Outcomes, PaymentFlow, Story } from "./motion";
import { LiveReceiptStrip } from "./receipts";
import { Showcase } from "./showcase";

export default function Home() {
  return <>
    <section className="hero">
      <div className="wrap hero-inner">
        <div className="hero-copy">
          <h1>Pay part upfront. Keep the rest protected until delivery.</h1>
          <p>Give Nigerian businesses the money they need to start working, while keeping the remaining customer payment protected until agreed delivery conditions are met.</p>
          <div className="buttons">
            <Link className="button" href="/create">Create a protected order <span aria-hidden="true">↗</span></Link>
            <Link className="button secondary" href="/how-it-works">See how it works</Link>
          </div>
        </div>
        <PaymentFlow auto />
      </div>
    </section>
    <div className="use-cases"><div className="wrap"><span>Built for custom orders</span><span>Tailoring</span><span>Furniture</span><span>Events</span><span>Printing</span></div></div>
    <Calculator />
    <Story />
    <Showcase />
    <Outcomes />
    <section className="research" id="research"><div className="wrap research-inner">
      <figure><Image unoptimized src="/tailor.webp" alt="A Nigerian tailor working at a sewing machine" width="900" height="900" loading="lazy" />
        <figcaption>Photo by Deinma standfast, Wikimedia Commons, CC0.</figcaption></figure>
      <div><h2>Custom work starts before delivery.</h2>
        <p>Nigeria Info FM reported in July 2025 that a Port Harcourt customer paid for aso-ebi outfits that were unfinished before a wedding trip. Pulse Nigeria reported in November 2026 that Lagos consumer authorities received complaints involving delayed and abandoned artisan jobs.</p>
        <p>Tailors still need materials before they can sew. Fundora makes both sides agree how much gets released for that work and how much remains protected.</p>
        <div className="research-links"><a href="https://www.nigeriainfo.fm/port-harcourt/news/homepage/port-harcourt-residents-lament-poor-service-from-local-artisans/">Nigeria Info FM</a><a href="https://www.pulse.ng/story/how-to-report-artisans-lascopa-lagos-2026112510530386803">Pulse Nigeria</a></div>
      </div>
    </div></section>
    <section className="wrap section evidence-section"><h2>Follow the money.</h2><LiveReceiptStrip archive={archivedOrderReceipts()} /><div className="buttons"><Link href="/evidence" className="button secondary">Read the evidence</Link>{hasDemoVideo && <Link href="/demo#watch" className="button">Watch demo</Link>}</div></section>
  </>;
}
