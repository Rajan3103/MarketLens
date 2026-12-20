"use client";
// Draws its children only once their place on the page is (nearly) on the screen; until then a grey shape of the same
// height, so nothing jumps. The chart components use it: chart code is big, so a page that opens at the top does not
// load and draw charts you have not scrolled to yet. Once drawn, they stay.
//
//   <WhenVisible height={420}>{() => <BigChart />}</WhenVisible>
import { useEffect, useRef, useState } from "react";

import { Skeleton } from "@/components/ui/skeleton";

export default function WhenVisible({ height = 400, children }) {
  const place = useRef(null);
  const [seen, setSeen] = useState(false);

  // Watch the place until it comes within 200 px of the screen.
  useEffect(() => {
    if (seen || !place.current) return undefined;
    const watcher = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setSeen(true);
    }, { rootMargin: "200px" });
    watcher.observe(place.current);
    return () => watcher.disconnect();
  }, [seen]);

  if (seen) return children();
  return <div ref={place} data-chart-waiting=""><Skeleton className="w-full rounded-xl" style={{ height }} /></div>;
}
