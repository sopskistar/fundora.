import Image from "next/image";
import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://fundora-one-iota.vercel.app"),
  title: { default: "Fundora — Protected payments for custom orders", template: "%s | Fundora" },
  description: "Give Nigerian businesses the money they need to start working while protecting the remaining customer payment until agreed delivery conditions are met.",
};

const links = [["How it works", "/how-it-works"], ["Track order", "/orders"], ["Live evidence", "/evidence"], ["Break Fundora", "/break"]];

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en" data-scroll-behavior="smooth"><body>
    <a className="skip-link" href="#content">Skip to content</a>
    <header className="masthead"><div className="wrap nav-inner">
      <Link href="/" className="brand" aria-label="Fundora home"><Image unoptimized src="/mark.svg" alt="" width="33" height="33" />Fundora</Link>
      <nav aria-label="Primary navigation">{links.map(([label, route]) => <Link key={route} href={route}>{label}</Link>)}</nav>
      <Link href="/create" className="button nav-cta">Create order <span aria-hidden="true">↗</span></Link>
      <details className="mobile-menu"><summary>Menu</summary><nav aria-label="Mobile navigation">{links.map(([label, route]) => <Link key={route} href={route}>{label}</Link>)}</nav></details>
    </div></header>
    <main id="content">{children}</main>
    <footer className="footer"><div className="wrap footer-inner">
      <Link href="/" className="brand"><Image unoptimized src="/mark.svg" alt="" width="28" height="28" />Fundora</Link>
      <p>Protected orders for Nigerian custom work.</p>
      <Link href="/evidence">See verified evidence</Link>
    </div></footer>
  </body></html>;
}
