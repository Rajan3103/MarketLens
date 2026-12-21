// /explore: the public 3D story of MarketLens. It never calls /api and works without keys or a login.
// The 3D stage (stars, haze, bloom) is drawn behind the first card; the creature, the 20 chapters and the controls
// are added step by step (docs/MarketLens_3D_Website_Prompts_v3.md).
import { brand, intro, links } from "@/explore/content";
import ExploreCanvas from "@/explore/ExploreCanvas";

// The page: the 3D canvas behind, the brand and the first glass card in the middle.
export default function ExplorePage() {
  return (
    <>
      <ExploreCanvas />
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
    </>
  );
}
