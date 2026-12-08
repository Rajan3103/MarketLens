"use client";
// A page's main choices kept in the address (?symbol=TCS.NS&period=2y), so a reload, a shared link and Back keep
// them. Each choice has a default; a choice at its default is left out of the address to keep it short.
//
//   const [choices, choose] = useUrlChoices({ symbol: "RELIANCE.NS", period: "1y", fast: 20, ma200: false });
//   choose({ period: "2y" });                    // ?period=2y (the other choices stay as they are)
//
// The type of each default (text, number, true / false) is the type you get back. A value in the address that
// does not fit (fast=abc) falls back to the default. The page using it must sit inside <Suspense>.
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";

// One value from the address, read as the same type as its default.
function readValue(text, fallback) {
  if (text === null) return fallback;
  if (typeof fallback === "number") {
    const n = Number(text);
    return text.trim() !== "" && Number.isFinite(n) ? n : fallback;
  }
  if (typeof fallback === "boolean") return text === "true" || text === "1";
  return text;
}

export default function useUrlChoices(defaults) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const text = search.toString();

  const choices = useMemo(() => {
    const params = new URLSearchParams(text);
    return Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => [key, readValue(params.get(key), fallback)]));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- defaults is a constant object in the page
  }, [text]);

  // Change some choices: write them into the address (defaults are removed), without scrolling to the top.
  const choose = useCallback((patch) => {
    const params = new URLSearchParams(text);
    Object.entries(patch).forEach(([key, value]) => {
      if (value === defaults[key] || value === "" || value === null || value === undefined) params.delete(key);
      else params.set(key, String(value));
    });
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- defaults is a constant object in the page
  }, [text, pathname, router]);

  return [choices, choose];
}
