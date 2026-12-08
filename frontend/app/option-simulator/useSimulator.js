"use client";
// The live replay session for the Option Simulator page.
//   - The session itself (positions, stop losses, P&L) lives in the API (POST /api/simulator/live); this keeps its
//     token in the browser, so a refresh or leaving the page comes back to the same session.
//   - The clock runs here: while playing, every replay minute (1000 ms / speed) it asks the API for the next minute
//     (POST .../clock {minute}) and shows the state that comes back. A new request is only sent after the last one
//     answered; if the API falls behind, the next request catches up to the minute the clock has reached.
//
//   const s = useSimulator();
//   s.state (null before a day is loaded), s.start(body), s.move({step: 1}), s.order(body), s.exit(id), s.save(notes)
//   s.playing, s.togglePlay(), s.speed, s.setSpeed(n), s.busy
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { apiGet, apiPost } from "@/lib/api";
import useStoredState from "@/lib/useStoredState";

export default function useSimulator() {
  const [token, setToken] = useStoredState("marketlens:sim-token", "");
  const [speed, setSpeedStored] = useStoredState("marketlens:sim-speed", 1);
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [lost, setLost] = useState(null);             // the message when the stored session is gone
  const live = useRef(null);                          // the latest state, for the clock loop
  const clock = useRef(null);                         // {wall, minute}: when Play started and from which minute

  // Show a new state from the API.
  const show = useCallback((s) => {
    live.current = s;
    setState(s);
    if (s.finished) setPlaying(false);
  }, []);

  // Come back to the stored session after a refresh (it is gone if the API restarted).
  useEffect(() => {
    if (!token || live.current?.token === token) return;
    let gone = false;
    apiGet(`simulator/live/${token}`).then((s) => !gone && show(s)).catch((err) => {
      if (gone) return;
      if (err.status === 404) {
        setToken("");
        setLost(err.message);
      } else {
        toast.error(err.message);
      }
    });
    return () => { gone = true; };
  }, [token, setToken, show]);

  // Send one change to the API and show the answer; problems become a toast (and stop playing).
  const send = useCallback(async (path, body, { quiet = false } = {}) => {
    const s = live.current;
    if (!s) return null;
    try {
      const answer = await apiPost(`simulator/live/${s.token}/${path}`, body);
      const next = answer.state || answer;
      show(next);
      return answer;
    } catch (err) {
      setPlaying(false);
      if (err.status === 404) {
        setToken("");
        live.current = null;
        setState(null);
        setLost(err.message);
      } else if (!quiet) {
        toast.error(err.message);
      }
      return null;
    }
  }, [setToken, show]);

  // Load a day and start a new session (returns the problem {status, message} when it could not).
  const start = useCallback(async (body) => {
    setBusy(true);
    setPlaying(false);
    try {
      const s = await apiPost("simulator/live", body);
      setLost(null);
      setToken(s.token);
      show(s);
      return null;
    } catch (err) {
      return { status: err.status, message: err.message };
    } finally {
      setBusy(false);
    }
  }, [setToken, show]);

  // Move the clock by hand ({step}, {minute} or {time}); pauses first.
  const move = useCallback(async (body) => {
    setPlaying(false);
    setBusy(true);
    await send("clock", body);
    setBusy(false);
  }, [send]);

  const order = useCallback(async (body) => {
    setBusy(true);
    const answer = await send("order", body);
    setBusy(false);
    if (answer) toast.success(`${body.side} ${body.lots} lot ${body.strike} ${body.option_type} placed at ${answer.time}`);
    return answer;
  }, [send]);

  const exit = useCallback(async (positionId) => {
    setBusy(true);
    await send("exit", { position_id: positionId ?? null });
    setBusy(false);
  }, [send]);

  const save = useCallback(async (notes) => {
    setBusy(true);
    const answer = await send("save", { notes });
    setBusy(false);
    if (answer) toast.success(answer.text);
  }, [send]);

  // Play / pause (not after 15:30).
  const togglePlay = useCallback(() => {
    if (!live.current || live.current.finished) return;
    setPlaying((p) => !p);
  }, []);

  const setSpeed = useCallback((n) => setSpeedStored(Number(n)), [setSpeedStored]);

  // The clock: while playing, ask for the minute the clock has reached, one request at a time.
  useEffect(() => {
    if (!playing || !live.current) return undefined;
    let stopped = false;
    let timer = null;
    clock.current = { wall: Date.now(), minute: live.current.minute };
    const perMinute = 1000 / speed;
    const tick = async () => {
      if (stopped || !live.current) return;
      const due = clock.current.minute + Math.floor((Date.now() - clock.current.wall) / perMinute);
      const target = Math.min(due, live.current.last_minute);
      if (target > live.current.minute) await send("clock", { minute: target });
      if (stopped || !live.current || live.current.finished) return;
      const next = clock.current.wall + (target - clock.current.minute + 1) * perMinute;
      timer = setTimeout(tick, Math.max(next - Date.now(), 30));
    };
    timer = setTimeout(tick, perMinute);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [playing, speed, send]);

  return { state, busy, playing, togglePlay, speed, setSpeed, start, move, order, exit, save, lost };
}
