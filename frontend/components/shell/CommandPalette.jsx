"use client";
// The command palette: Ctrl+K (Cmd+K on a Mac) or the search button opens it; type to jump to any page or tab,
// e.g. "etf sweep" opens /etf-momentum?tab=sweep and "kill" opens /live-trading?tab=limits.
// The list comes from lib/modules.js (pages, their tabs and extra search words).
import { useRouter } from "next/navigation";
import { useEffect, useMemo } from "react";

import ModuleIcon from "@/components/ModuleIcon";
import { Badge } from "@/components/ui/badge";
import {
  Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from "@/components/ui/command";
import { paletteEntries, paletteScore } from "@/lib/modules";

export default function CommandPalette({ open, onOpenChange }) {
  const router = useRouter();
  const entries = useMemo(() => paletteEntries(), []);
  const groups = useMemo(() => [...new Set(entries.map((e) => e.group))], [entries]);

  // Ctrl+K / Cmd+K opens and closes it from anywhere.
  useEffect(() => {
    const onKey = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  // Go to the chosen page or tab.
  const go = (href) => {
    onOpenChange(false);
    router.push(href);
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title="Go to a page"
      description="Type a page, a tab or a word such as kill, sweep or ranks.">
      <Command filter={paletteScore}>
        <CommandInput placeholder="Go to… (e.g. etf sweep, kill, ranks)" />
        <CommandList>
          <CommandEmpty>No page or tab matches.</CommandEmpty>
          {groups.map((group) => (
            <CommandGroup key={group} heading={group}>
              {entries.filter((e) => e.group === group).map((e) => (
                <CommandItem key={e.id} value={e.title} keywords={e.keywords}
                  onSelect={() => go(e.href)}>
                  <ModuleIcon name={e.icon} />
                  <span className="min-w-0 flex-1 truncate">{e.title}</span>
                  {e.soon && <Badge variant="outline" className="text-muted-foreground">Soon</Badge>}
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
