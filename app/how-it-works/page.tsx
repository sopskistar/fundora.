import { hasDemoVideo } from "../../lib/demo-media";
import Link from "next/link";
import { Calculator, Outcomes, Tutorial } from "../motion";
export const metadata = { title: "How it works" };
export default function Page() {
  return <><Tutorial />{hasDemoVideo && <div className="wrap"><Link href="/demo#watch" className="text-link">Watch demo</Link></div>}<Calculator /><Outcomes /></>;
}
