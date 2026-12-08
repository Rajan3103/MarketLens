"use client";
// A moment as "5 min ago" or "in 2 h", with the exact India time in a tooltip ("16-Nov-2026 09:15 IST").
//
//   <RelativeTime value={job.next_run} />        (empty value -> "—")
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDate, formatRelative, formatTimeIST, isEmpty } from "@/lib/format";
import useNow from "@/lib/useNow";

export default function RelativeTime({ value, className = "" }) {
  const now = useNow();                                  // null in the first paint: show the exact time then
  if (isEmpty(value)) return <span className="text-muted-foreground">—</span>;
  const exact = `${formatDate(value)} ${formatTimeIST(value)}`;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <time dateTime={String(value)} tabIndex={0}
          className={`num cursor-help rounded-sm underline decoration-dotted underline-offset-2 outline-none
            focus-visible:ring-3 focus-visible:ring-ring/50 ${className}`}>
          {now === null ? exact : formatRelative(value, now)}
        </time>
      </TooltipTrigger>
      <TooltipContent>{exact}</TooltipContent>
    </Tooltip>
  );
}
