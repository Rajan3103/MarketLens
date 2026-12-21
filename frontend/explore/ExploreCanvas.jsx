"use client";
// The full-screen 3D canvas behind the story. three.js is loaded with import() here, so only /explore downloads it.
// Leaving the page stops the drawing and frees everything on the graphics card. Screen readers skip the canvas.
import { useEffect, useRef } from "react";

export default function ExploreCanvas() {
  const canvas = useRef(null);

  // Build the scene once the page is in the browser; tidy up when the page closes.
  useEffect(() => {
    let stage = null;
    let closed = false;
    const fit = () => stage?.resize();

    import("./scene").then(({ createScene }) => {
      if (closed || !canvas.current) return;          // the page closed while three.js was downloading
      try {
        stage = createScene(canvas.current);
      } catch (err) {                                 // no WebGL: the page keeps its CSS background
        console.warn("3D scene not available:", err?.message || err);
        return;
      }
      stage.start();
      window.addEventListener("resize", fit);
    });

    return () => {
      closed = true;
      window.removeEventListener("resize", fit);
      stage?.dispose();
      stage = null;
    };
  }, []);

  return <canvas ref={canvas} className="explore-canvas" aria-hidden="true" />;
}
