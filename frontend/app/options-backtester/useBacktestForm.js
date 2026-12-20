"use client";
// The backtester's form, kept in this browser (localStorage), so a refresh or leaving the page keeps everything.
//
//   const { form, ready, setForm, patch, updateLeg, addLeg, duplicateLeg, removeLeg } = useBacktestForm(start);
//
// `start` is the starting form from GET /api/backtest/options (used until you change something). The form has the
// same keys the API reads (see marketlens/api/routes/backtest.py): times "09:20", dates, weekdays [0..4], legs ...
// Each leg also gets a `uid` here, only so React can tell the leg cards apart (the API ignores it).
import { useCallback } from "react";

import useStoredState from "@/lib/useStoredState";

const KEY = "marketlens:backtest-form";

// A leg with a fresh uid.
export function withUid(leg) {
  return { ...leg, uid: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}` };
}

// Every leg with a uid (legs from the API have none).
function tagLegs(form) {
  return form ? { ...form, legs: (form.legs || []).map((leg) => (leg.uid ? leg : withUid(leg))) } : form;
}

// The same for the form being shown, with ids that stay the same on every draw (leg-0, leg-1): a random id here would
// make the untouched form look changed each time, and the page would ask the API about it again and again.
function tagStart(form) {
  return form ? { ...form, legs: (form.legs || []).map((leg, i) => (leg.uid ? leg : { ...leg, uid: `leg-${i}` })) } : form;
}

export default function useBacktestForm(start) {
  const [stored, setStored] = useStoredState(KEY, null);
  const form = tagStart(stored || start);

  // Replace the whole form (a template, a saved strategy).
  const setForm = useCallback((next) => setStored(tagLegs(next)), [setStored]);
  // Change some fields.
  const patch = (fields) => setStored({ ...form, ...fields });
  const setLegs = (legs) => patch({ legs });
  const updateLeg = (uid, fields) => setLegs(form.legs.map((leg) => (leg.uid === uid ? { ...leg, ...fields } : leg)));
  const addLeg = (leg) => setLegs([...form.legs, withUid(leg)]);
  // A copy right after the leg, with what its boxes hold now.
  const duplicateLeg = (uid) => {
    const i = form.legs.findIndex((leg) => leg.uid === uid);
    setLegs([...form.legs.slice(0, i + 1), withUid(form.legs[i]), ...form.legs.slice(i + 1)]);
  };
  const removeLeg = (uid) => setLegs(form.legs.filter((leg) => leg.uid !== uid));

  return { form, ready: Boolean(form), setForm, patch, setLegs, updateLeg, addLeg, duplicateLeg, removeLeg };
}
