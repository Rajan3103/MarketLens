"use client";
// Pick any number of items from a list: a button that opens a searchable list with ticks, and the picked items as
// badges (the cross takes one off). With allowNew, a word that is not in the list can be added (the journal's tags).
//
//   <MultiPick id="src" label="Source" options={[{ id: "paper", label: "Paper" }]} value={["paper"]} onChange={set}
//     placeholder="All sources" />
import { Check, ChevronsUpDown, Plus, X } from "lucide-react";
import { useState } from "react";

import FormField from "@/components/FormField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export default function MultiPick({ id, label, options, value, onChange, placeholder = "All", allowNew = false, help,
  hint, className = "" }) {
  const [typed, setTyped] = useState("");
  // picked items that are not in the list (a new tag, or an old link) are shown too
  const known = new Set(options.map((o) => o.id));
  const all = [...options, ...value.filter((v) => !known.has(v)).map((v) => ({ id: v, label: v }))];
  const word = typed.trim();
  const canAdd = allowNew && word && !all.some((o) => o.label.toLowerCase() === word.toLowerCase());

  // Tick or untick one item.
  const toggle = (item) => onChange(value.includes(item) ? value.filter((v) => v !== item) : [...value, item]);

  return (
    <FormField label={label} htmlFor={id} help={help} hint={hint} className={`min-w-0 ${className}`}>
      <Popover onOpenChange={() => setTyped("")}>
        <PopoverTrigger asChild>
          <Button id={id} variant="outline" className="w-full min-w-0 justify-between font-normal">
            <span className={value.length ? "" : "text-muted-foreground"}>
              {value.length ? `${value.length} picked` : placeholder}
            </span>
            <ChevronsUpDown className="opacity-60" aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-72 p-0" align="start">
          <Command>
            <CommandInput value={typed} onValueChange={setTyped} placeholder={allowNew ? "Search or type a new one…" : "Search…"} />
            <CommandList>
              {!canAdd && <CommandEmpty>Nothing found.</CommandEmpty>}
              <CommandGroup>
                {all.map((o) => (
                  <CommandItem key={o.id} value={`${o.label} ${o.id}`} onSelect={() => toggle(o.id)}>
                    <Check className={value.includes(o.id) ? "" : "opacity-0"} aria-hidden="true" />
                    <span className="truncate">{o.label}</span>
                    {value.includes(o.id) && <span className="sr-only">(picked)</span>}
                  </CommandItem>
                ))}
                {canAdd && (
                  <CommandItem value={word} onSelect={() => { toggle(word); setTyped(""); }}>
                    <Plus aria-hidden="true" /> Add “{word}”
                  </CommandItem>
                )}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {value.map((v) => {
            const name = all.find((o) => o.id === v)?.label || v;
            return (
              <Badge key={v} variant="secondary" className="max-w-full max-md:my-1 max-md:mr-2 max-md:overflow-visible">
                <span className="truncate">{name}</span>
                <button type="button" data-tap="small" className="rounded-sm" onClick={() => toggle(v)} aria-label={`Remove ${name}`}><X className="size-3" /></button>
              </Badge>
            );
          })}
        </div>
      )}
    </FormField>
  );
}
