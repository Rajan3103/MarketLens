"use client";
// The Strategy builder's legs and the template they came from, remembered in this browser (localStorage), so
// they survive a page refresh and moving between the two tabs. The chain tab's LTP popover adds legs here too.
//
//   const { legs, template, setLegs, addLeg, updateLeg, removeLeg, clear } = useBuilder();
//   leg = { side: "BUY", option_type: "CE", strike: 26000, expiry: "2026-12-15", lots: 1, lot_size: 65,
//           entry_price: 120.5, iv: 14.2 }     (the API's leg shape; a row being typed may have empty values)
import { useCallback } from "react";

import useStoredState from "@/lib/useStoredState";

const KEY = "marketlens:option-builder";
const EMPTY = { legs: [], template: "custom" };

// Every leg gets an id on this page only, so React can tell the rows apart while they are edited.
let counter = 0;
function withId(leg) {
  counter += 1;
  return { ...leg, id: leg.id || `${Date.now().toString(36)}-${counter}` };
}

export default function useBuilder() {
  const [stored, setStored] = useStoredState(KEY, EMPTY);
  const state = stored && Array.isArray(stored.legs) ? stored : EMPTY;

  // Replace every leg (a template was filled); template = the template's id, or "custom".
  const setLegs = useCallback((legs, template = "custom") => {
    setStored({ legs: legs.map(withId), template });
  }, [setStored]);

  // Add one leg after the others (the LTP popover, "Add leg by rule", "Add row").
  const addLeg = useCallback((leg) => {
    setStored((old) => ({ ...EMPTY, ...old, legs: [...(old?.legs || []), withId(leg)] }));
  }, [setStored]);

  // Change some fields of one leg.
  const updateLeg = useCallback((id, patch) => {
    setStored((old) => ({ ...EMPTY, ...old, legs: (old?.legs || []).map((l) => (l.id === id ? { ...l, ...patch } : l)) }));
  }, [setStored]);

  // Remove one leg.
  const removeLeg = useCallback((id) => {
    setStored((old) => ({ ...EMPTY, ...old, legs: (old?.legs || []).filter((l) => l.id !== id) }));
  }, [setStored]);

  // Remove every leg ("Clear all legs").
  const clear = useCallback(() => setStored(EMPTY), [setStored]);

  return { legs: state.legs, template: state.template || "custom", setLegs, addLeg, updateLeg, removeLeg, clear };
}
