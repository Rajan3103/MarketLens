"use client";
// The bottom of the /explore screen:
//  - left (wide screens): LOCUS (the real camera position), UNIVERSE with TICKS (pulses in flight), ENGINE and the
//    chapter, refreshed about 10 times a second by writing the text directly (React does not re-render for it);
//  - centre: "↯ Market Pulse" (200 pulses and a bloom flash), "Free Orbit" (drag the creature; wide screens only)
//    and "♪" (the optional ambient drone, off by default);
//  - right: how far down the story you are ("37%") with a thin cyan bar.
// The buttons that need the 3D scene are disabled until it has loaded (or for good without WebGL).
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { hud } from "../content";
import { sceneBridge } from "../sceneBridge";
import AmbientDrone from "./ambient";
import { locusText, scrollPercent } from "./hudText";

const REFRESH_MS = 100;
const PULSE_COUNT = 200;
const two = (n) => String(n).padStart(2, "0");

export default function BottomHud({ index, count }) {
  const stage = useSyncExternalStore(sceneBridge.subscribe, sceneBridge.get, () => null);
  const [orbit, setOrbit] = useState(false);
  const [sound, setSound] = useState(false);
  const locus = useRef(null);
  const ticks = useRef(null);
  const percent = useRef(null);
  const bar = useRef(null);
  const drone = useRef(null);

  // LOCUS and TICKS, 10 times a second (written straight into the page, no re-render).
  useEffect(() => {
    if (!stage) return undefined;
    const timer = setInterval(() => {
      const p = stage.camera.position;
      if (locus.current) locus.current.textContent = locusText([p.x, p.y, p.z]);
      if (ticks.current) ticks.current.textContent = `${stage.connectome.pulsesInFlight()} active`;
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [stage]);

  // The percentage and the bar follow the scroll.
  useEffect(() => {
    const show = () => {
      const value = scrollPercent(window.scrollY, document.documentElement.scrollHeight, window.innerHeight);
      if (percent.current) percent.current.textContent = `${value}%`;
      if (bar.current) bar.current.style.transform = `scaleX(${value / 100})`;
    };
    show();
    window.addEventListener("scroll", show, { passive: true });
    window.addEventListener("resize", show);
    return () => {
      window.removeEventListener("scroll", show);
      window.removeEventListener("resize", show);
    };
  }, []);

  // Free Orbit on: the canvas takes the mouse and the chapter card steps aside; off: back to the flight path.
  useEffect(() => {
    const freeOrbit = stage?.freeOrbit;
    if (!orbit || !freeOrbit) return undefined;
    freeOrbit.enable();
    document.documentElement.dataset.exploreOrbit = "on";
    return () => {
      freeOrbit.disable();
      delete document.documentElement.dataset.exploreOrbit;
    };
  }, [orbit, stage]);

  // The drone lifts its pitch with every burst (from this button or anywhere else).
  useEffect(() => {
    const connectome = stage?.connectome;
    if (!sound || !connectome) return undefined;
    const lift = () => drone.current?.bump();
    connectome.addEventListener("burst", lift);
    return () => connectome.removeEventListener("burst", lift);
  }, [sound, stage]);

  // Leaving the page stops the sound.
  useEffect(() => () => drone.current?.stop(), []);

  // ♪: start the AudioContext only now (after the click), or fade it out.
  const toggleSound = async () => {
    if (sound) {
      drone.current?.stop();
      setSound(false);
      return;
    }
    drone.current ??= new AmbientDrone();
    try {
      await drone.current.start();
      setSound(true);
    } catch {
      setSound(false);
    }
  };

  const noScene = stage ? undefined : "The 3D scene is not available";
  return (
    <div className="explore-bottom">
      <div className="explore-locus explore-wide-only" aria-label="Scene status">
        <p><span className="explore-locus-label">{hud.locus}:</span> <span ref={locus} className="explore-locus-cyan">—</span></p>
        <p>
          <span className="explore-locus-label">{hud.universe}:</span>{" "}
          <span className="explore-locus-cyan">{hud.universeValue}</span>{" • "}
          <span className="explore-locus-label">{hud.ticks}:</span> <span ref={ticks} className="explore-locus-green">—</span>
        </p>
        <p>
          <span className="explore-locus-label">{hud.engine}:</span> <span className="explore-locus-green">{hud.engineValue}</span>
          {" • "}<span className="explore-locus-label">{hud.chapter}</span>{" "}
          <span className="explore-locus-cyan">{two(index + 1)} / {two(count)}</span>
        </p>
      </div>

      <div className="explore-hud-pill explore-bottom-pill">
        <button type="button" className="explore-hud-btn" disabled={!stage} title={noScene}
          onClick={() => stage?.connectome.burst(PULSE_COUNT)}>
          {hud.pulse}
        </button>
        {(!stage || stage.freeOrbit) && (       // lite mode (weak devices) has no Free Orbit
          <button type="button" className="explore-hud-btn explore-wide-only" disabled={!stage} title={noScene}
            aria-pressed={orbit} onClick={() => setOrbit((on) => !on)}>
            {orbit ? `◉ ${hud.orbit}: on` : hud.orbit}
          </button>
        )}
        <button type="button" className="explore-hud-btn" aria-pressed={sound} aria-label="Ambient sound"
          title={sound ? "Ambient sound on" : "Ambient sound off"} onClick={toggleSound}>
          {hud.sound}{sound ? " on" : ""}
        </button>
      </div>

      <div className="explore-progress" aria-hidden="true">
        <span ref={percent}>0%</span>
        <span className="explore-progress-track"><span ref={bar} className="explore-progress-bar" /></span>
      </div>
    </div>
  );
}
