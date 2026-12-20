"use client";
// The player bar: a big clock (IST) with playing / paused / finished, Play / Pause, one minute back, one and five
// minutes forward, the speed (1x 2x 5x 10x 30x = replay minutes per real second), a time slider from 09:16 (the
// first minute with a finished candle) to 15:30, and "Jump to" a typed time. Keyboard: Space plays or pauses, the
// left / right arrows step one minute (not while typing in a box). Below it the tiles: spot, P&L, positions, orders.
import { Pause, Play, StepBack, StepForward, FastForward } from "lucide-react";
import { useEffect, useState } from "react";

import FormField from "@/components/FormField";
import MetricCard from "@/components/MetricCard";
import MetricGrid from "@/components/MetricGrid";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatInt, formatNumber, formatRs, pnlClass } from "@/lib/format";

// Minute 1 = 09:16 ... 375 = 15:30, as "HH:MM".
function minuteText(minute) {
  const total = 9 * 60 + 15 + minute;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

// True when a key press belongs to a box, a slider, a menu or a button (the page then leaves it alone).
function typing(target) {
  return Boolean(target?.closest?.("input, textarea, select, button, a, [role=slider], [role=combobox], [role=menu], [role=listbox], [contenteditable=true]"));
}

// Space = play / pause, arrows = one minute back / forward (only while a session is loaded).
function useKeys(sim, enabled) {
  useEffect(() => {
    if (!enabled) return undefined;
    const onKey = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || typing(e.target)) return;
      if (e.key === " ") { e.preventDefault(); sim.togglePlay(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); sim.move({ step: 1 }); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); sim.move({ step: -1 }); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sim, enabled]);
}

// The time slider: it follows the clock, and moves the clock when you let go.
function TimeSlider({ s, onCommit, disabled }) {
  const [dragging, setDragging] = useState(null);
  const shown = dragging ?? s.minute;
  return (
    <div className="space-y-1">
      <Slider min={s.first_minute} max={s.last_minute} step={1} value={[shown]} disabled={disabled}
        aria-label="Replay time (IST)" aria-valuetext={minuteText(shown)}
        onValueChange={(v) => setDragging(v[0])}
        onValueCommit={(v) => { setDragging(null); onCommit(v[0]); }} className="py-2" />
      <div className="num flex justify-between text-xs text-muted-foreground">
        <span>{minuteText(s.first_minute)}</span>
        {dragging !== null && <span className="font-medium text-foreground">{minuteText(dragging)}</span>}
        <span>{minuteText(s.last_minute)}</span>
      </div>
    </div>
  );
}

export default function Player({ sim, speeds }) {
  const s = sim.state;
  const [jumpTo, setJumpTo] = useState("");
  useKeys(sim, Boolean(s));
  const status = s.finished ? "finished" : sim.playing ? "playing" : "paused";
  const over = s.finished;
  return (
    <div className="space-y-3">
      <Card>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <div className="flex items-baseline gap-3">
              <span className="num text-5xl font-semibold tracking-tight" aria-live="off" aria-label={`Replay time ${s.time} IST`}>{s.time}</span>
              <span className="text-sm text-muted-foreground">IST</span>
              <Badge variant={sim.playing ? "default" : "outline"}>{status}</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="lg" onClick={sim.togglePlay} disabled={over} aria-keyshortcuts="Space" className="min-w-28">
                {sim.playing ? <><Pause aria-hidden="true" /> Pause</> : <><Play aria-hidden="true" /> Play</>}
              </Button>
              <Button variant="outline" onClick={() => sim.move({ step: -1 })} disabled={sim.busy || s.minute <= s.first_minute}
                aria-keyshortcuts="ArrowLeft" aria-label="One minute back"><StepBack aria-hidden="true" /> 1 min</Button>
              <Button variant="outline" onClick={() => sim.move({ step: 1 })} disabled={sim.busy || over}
                aria-keyshortcuts="ArrowRight" aria-label="One minute forward"><StepForward aria-hidden="true" /> 1 min</Button>
              <Button variant="outline" onClick={() => sim.move({ step: 5 })} disabled={sim.busy || over}
                aria-label="Five minutes forward"><FastForward aria-hidden="true" /> 5 min</Button>
            </div>
            <ToggleGroup type="single" variant="outline" size="sm" value={String(sim.speed)} aria-label="Speed"
              onValueChange={(v) => v && sim.setSpeed(v)}>
              {speeds.map((n) => <ToggleGroupItem key={n} value={String(n)} aria-label={`${n}x: ${n} replay minutes per second`}>{n}x</ToggleGroupItem>)}
            </ToggleGroup>
          </div>
          <div className="flex flex-wrap items-end gap-4">
            <div className="min-w-56 flex-1"><TimeSlider s={s} disabled={sim.busy} onCommit={(m) => sim.move({ minute: m })} /></div>
            <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (jumpTo) sim.move({ time: jumpTo }); }}>
              <FormField label="Jump to" unit="IST" htmlFor="sim-jump">
                <Input id="sim-jump" type="time" step={60} value={jumpTo} onChange={(e) => setJumpTo(e.target.value)}
                  className="num w-32" />
              </FormField>
              <Button type="submit" variant="outline" disabled={!jumpTo || sim.busy}>Go</Button>
            </form>
          </div>
          <p className="text-xs text-muted-foreground">
            Keyboard: Space plays or pauses, ← and → step one minute. Going back in time is only possible before your
            first order (the past cannot be undone).
          </p>
        </CardContent>
      </Card>
      <MetricGrid columns={4}>
        <MetricCard label={`${s.underlying} spot`} value={formatNumber(s.spot, 2)} help="Index points, at the last finished minute" />
        <MetricCard label="P&L (after costs)" value={formatRs(s.pnl, 0, true)} valueClassName={pnlClass(s.pnl)}
          help="Closed positions after costs plus open positions at this minute's price (after their entry costs)" />
        <MetricCard label="Open positions" value={formatInt(s.open_count)} />
        <MetricCard label="Orders" value={formatInt(s.orders)} help="Opening orders plus closing orders" />
      </MetricGrid>
    </div>
  );
}
