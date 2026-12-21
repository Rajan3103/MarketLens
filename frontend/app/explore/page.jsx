// /explore: the public 3D story of MarketLens. It never calls /api and works without keys or a login.
// Scrolling (or the arrow keys) flies the camera through the 20 chapters; the chapter card, top bar and HUD are
// added step by step (docs/MarketLens_3D_Website_Prompts_v3.md).
import ExploreCanvas from "@/explore/ExploreCanvas";
import ExploreStory from "@/explore/ExploreStory";

// The page: the 3D canvas behind, the story (card and scroll space) on top.
export default function ExplorePage() {
  return (
    <>
      <ExploreCanvas />
      <ExploreStory />
    </>
  );
}
