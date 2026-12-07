import { hasDemoVideo } from "../../lib/demo-media";
import { Tutorial } from "../motion";
export const metadata = { title: "Interactive demo" };

export default function Page() {
  return <>
    <Tutorial />
    {hasDemoVideo && <section className="watch-section" id="watch">
      <div className="wrap section">
        <div className="page-intro">
          <h2>Watch the Fundora demo.</h2>
          <p>See the order workflow and both outcomes with verified transactions on X Layer mainnet.</p>
        </div>
        <video controls preload="metadata" playsInline poster="/fundora-demo-thumbnail.jpg" aria-label="Fundora product demonstration">
          <source src="/fundora-demo.mp4" type="video/mp4" />
          <track kind="captions" src="/fundora-demo.vtt" srcLang="en" label="English" default />
          <a href="/fundora-demo.mp4">Download the Fundora demo</a>
        </video>
      </div>
    </section>}
  </>;
}
