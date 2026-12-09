"use client";
// The value, but only after it has stopped changing for `ms` milliseconds (so typing in a box does not send a
// request on every key press).
import { useEffect, useState } from "react";

export default function useSettled(value, ms = 500) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
