"use client";
// The full-screen 3D canvas behind the story. three.js is loaded with import() here, so only /explore downloads it.
// The camera follows the chapter store (scroll and arrow keys). Leaving the page stops the drawing and frees
// everything on the graphics card. Screen readers skip the canvas. It tells the loading screen (bootStore) when the
// script has loaded, the scene is built and the first frame is drawn; without WebGL those steps count as done.
// How much it draws depends on the device (scene/quality.js); in lite mode <html data-explore-lite> turns off the
// glass blur in explore.css. Drawing pauses while the tab is hidden.
import { useEffect, useRef } from "react";

import { bootStore } from "./bootStore";
import { chapterStore } from "./chapterStore";
import { browserQuality } from "./scene/quality";
import { sceneBridge } from "./sceneBridge";

export default function ExploreCanvas() {
  const canvas = useRef(null);

  // Build the scene once the page is in the browser; tidy up when the page closes.
  useEffect(() => {
    let stage = null;
    let closed = false;
    let frame = 0;
    const fit = () => stage?.resize();
    // A hidden tab draws nothing; it starts again when the tab is shown.
    const onVisibility = () => {
      if (!stage) return;
      if (document.hidden) stage.stop();
      else stage.start();
    };
    const quality = browserQuality();
    if (quality.lite) document.documentElement.dataset.exploreLite = "on";
    const noScene = () => ["script", "scene", "frame"].forEach((step) => bootStore.mark(step));
    bootStore.reset();

    import("./scene").then(({ createScene }) => {
      if (closed || !canvas.current) return;          // the page closed while three.js was downloading
      bootStore.mark("script");
      try {
        stage = createScene(canvas.current, { store: chapterStore, quality });
      } catch (err) {                                 // no WebGL: the page keeps its CSS background
        console.warn("3D scene not available:", err?.message || err);
        noScene();
        return;
      }
      bootStore.mark("scene");
      if (!document.hidden) stage.start();
      // The stage draws in the next animation frame; two frames later the first picture is on the screen.
      frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => bootStore.mark("frame")); });
      sceneBridge.set(stage);                         // the HUD buttons can use it now
      window.addEventListener("resize", fit);
      document.addEventListener("visibilitychange", onVisibility);
    }).catch((err) => {                               // the script could not be downloaded
      console.warn("3D scene not available:", err?.message || err);
      if (!closed) noScene();
    });

    return () => {
      closed = true;
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", fit);
      document.removeEventListener("visibilitychange", onVisibility);
      delete document.documentElement.dataset.exploreLite;
      sceneBridge.set(null);
      stage?.dispose();
      stage = null;
    };
  }, []);

  return <canvas ref={canvas} className="explore-canvas" aria-hidden="true" />;
}
