// /explore: the public 3D story of MarketLens. It never calls /api and works without keys or a login.
// For now it shows the first card; the 3D scene, the 20 chapters and the controls are added step by step
// (docs/MarketLens_3D_Website_Prompts_v3.md).
import { brand, intro, links } from "@/explore/content";

// The page: the brand at the top and the first glass card in the middle.
export default function ExplorePage() {
  return (
    <main id="main" className="explore-intro">
      <div className="explore-card">
        <p className="explore-brand">{brand.name}</p>
        <p className="explore-sub">{brand.sub}</p>
        <p className="explore-kicker" style={{ marginTop: "1.75rem" }}>{intro.kicker}</p>
        <h1 className="explore-title">{intro.title}</h1>
        <p className="explore-lead">{intro.lead}</p>
        <p className="explore-body">{intro.body}</p>
        <p style={{ marginTop: "1.5rem" }}>
          <a className="explore-pill" href={links.dashboard}>Open the dashboard →</a>
        </p>
      </div>
    </main>
  );
}
