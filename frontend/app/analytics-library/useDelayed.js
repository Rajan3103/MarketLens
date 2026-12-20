"use client";
// A box whose value goes into the address only once typing stops (half a second), so every key press does not ask
// the API again. Returns [draft, setDraft]; commit(draft) is called later, and only when ok(draft) is true.
import { useEffect, useState } from "react";

export default function useDelayed(value, commit, ok = () => true) {
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    if (draft === value || !ok(draft)) return undefined;
    const timer = setTimeout(() => commit(draft), 500);
    return () => clearTimeout(timer);
  }, [draft, value, commit, ok]);
  return [draft, setDraft];
}
