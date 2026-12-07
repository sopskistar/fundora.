"use client";
import Image from "next/image";
import { useState } from "react";
import Link from "next/link";

const panels = [
  { name: "Create order", heading: "Set the work and materials amount.", copy: "Enter the service, payment allocation and delivery terms. Share the order so the customer can review it.", route: "/create", image: "/showcase-create.webp", alt: "Fundora merchant order form with payment allocation" },
  { name: "Review payment", heading: "See both sides of the payment.", copy: "The customer reviews the exact terms and funding transfers the upfront allocation to the tailor.", route: "/demo", image: "/showcase-funded.webp", alt: "Fundora customer order with the released and protected balances" },
  { name: "Final receipt", heading: "Follow the final movement.", copy: "The final receipt records what went to the tailor, what was refunded and whether anything remains protected.", route: "/evidence", image: "/showcase-receipt.webp", alt: "Fundora completed order with the confirmed final receipt" },
];

export function Showcase() {
  const [panel, setPanel] = useState(0);
  const current = panels[panel];
  return <section className="showcase">
    <div className="wrap showcase-inner">
      <div>
        <div className="segmented" role="group" aria-label="Order interface step">
          {panels.map((item, index) => <button key={item.name} aria-pressed={index === panel} onClick={() => setPanel(index)}>{item.name}</button>)}
        </div>
        <h2>{current.heading}</h2>
        <p>{current.copy}</p>
        <Link href={current.route} className="text-link">Explore {current.name.toLowerCase()} <span aria-hidden="true">↗</span></Link>
      </div>
      <figure key={current.image}>
        <Image unoptimized src={current.image} alt={current.alt} width="1000" height="650" loading="lazy" />
        <figcaption>Fundora application · X Layer fork demonstration</figcaption>
      </figure>
    </div>
  </section>;
}
