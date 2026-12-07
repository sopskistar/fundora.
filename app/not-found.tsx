import Link from "next/link";
export default function NotFound() {
  return <section className="wrap section narrow"><h1>We couldn’t find that page.</h1><p>Check the order link or return to Fundora.</p><Link className="button" href="/orders">Track an order</Link></section>;
}
