"use client";
// Type part of a name or symbol and pick from the matches (GET /api/market/symbols?q=…): stocks, ETFs and
// indices, at most 20, best first.
//
//   <TickerSearch value={symbol} onChange={(match) => setSymbol(match.yahoo)} />
//   browse:     before anything is typed, list every symbol in groups (Indices, Nifty 50, Nifty Next 150, ETFs)
//               from GET /api/market/symbols/lists, so you can pick one without knowing its name
//   allowTyped: also offer "Use XYZ as typed" for a symbol the lists do not have (match = { symbol: "XYZ", typed: true })
//   match = { symbol: "RELIANCE", yahoo: "RELIANCE.NS", name: "Reliance Industries Ltd.", kind: "stock", lists }
import { ChevronsUpDown, Loader2, Search } from "lucide-react";
import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useApi } from "@/lib/queries";

const KIND_LABEL = { index: "Index", stock: "Stock", etf: "ETF" };

// One symbol in the list: the symbol, its name and what it is.
function MatchItem({ match, onPick }) {
  return (
    <CommandItem value={match.symbol} onSelect={() => onPick(match)}>
      <span className="num w-28 shrink-0 truncate font-medium">{match.symbol}</span>
      <span className="min-w-0 flex-1 truncate text-muted-foreground">{match.name}</span>
      <Badge variant="outline" className="shrink-0">{KIND_LABEL[match.kind] || match.kind}</Badge>
    </CommandItem>
  );
}

// The text, but only once the user has stopped typing for `ms` milliseconds.
function useSettled(text, ms = 200) {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), ms);
    return () => clearTimeout(timer);
  }, [text, ms]);
  return settled;
}

export default function TickerSearch({ id, value, onChange, placeholder = "Search a stock, ETF or index…",
  className = "", allowTyped = false, browse = false }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const query = useSettled(text.trim());
  const { data, error, isFetching } = useApi(query ? `market/symbols?q=${encodeURIComponent(query)}` : null);
  const matches = query ? data?.matches || [] : [];
  const lists = useApi(browse && open && !query ? "market/symbols/lists" : null);
  const groups = browse && !query ? lists.data?.groups || [] : [];

  // Pick one match: tell the page and close the list.
  const pick = (match) => {
    onChange?.(match);
    setOpen(false);
    setText("");
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button id={id} variant="outline" role="combobox" aria-expanded={open}
          className={`w-full justify-between font-normal ${className}`}>
          <span className="flex min-w-0 items-center gap-2">
            <Search className="text-muted-foreground" aria-hidden="true" />
            <span className={`truncate ${value ? "" : "text-muted-foreground"}`}>{value || placeholder}</span>
          </span>
          <ChevronsUpDown className="opacity-50" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-72 p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput placeholder="RELIANCE, nifty, gold…" value={text} onValueChange={setText} />
          <CommandList>
            {isFetching && !matches.length && (
              <p className="flex items-center gap-2 px-3 py-4 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Searching…
              </p>
            )}
            {error && <p className="px-3 py-4 text-sm text-loss">{error.message}</p>}
            {!query && !browse && <p className="px-3 py-4 text-sm text-muted-foreground">Start typing to search.</p>}
            {!query && browse && lists.isPending && (
              <p className="flex items-center gap-2 px-3 py-4 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading the symbols…
              </p>
            )}
            {!query && browse && lists.error && <p className="px-3 py-4 text-sm text-loss">{lists.error.message}</p>}
            {groups.map((group) => (
              <CommandGroup key={group.key} heading={`${group.label} (${group.rows.length})`}>
                {group.rows.map((m) => <MatchItem key={m.symbol} match={m} onPick={pick} />)}
              </CommandGroup>
            ))}
            {query && !isFetching && !error && !allowTyped && <CommandEmpty>No match for “{query}”.</CommandEmpty>}
            {matches.length > 0 && (
              <CommandGroup>
                {matches.map((m) => <MatchItem key={m.symbol} match={m} onPick={pick} />)}
              </CommandGroup>
            )}
            {allowTyped && query && !isFetching && (
              <CommandGroup forceMount>
                <CommandItem value={`typed:${query}`} onSelect={() => pick({ symbol: query.toUpperCase(), typed: true })}>
                  Use <span className="num font-medium">{query.toUpperCase()}</span> as typed
                </CommandItem>
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
