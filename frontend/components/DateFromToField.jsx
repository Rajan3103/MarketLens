"use client";
// Two date boxes side by side: "From date" and "To date", each with its own calendar. The calendar has month and
// year lists at the top, so jumping years back (for example to 2015) takes two clicks. "To date" cannot be before
// "From date" (and the other way round). Values are plain dates as text ("2026-01-01"), the same as the API uses.
// Use it where a long period is picked; DateRangeField (one calendar for both ends) suits short periods.
//
//   <DateFromToField id="dl-dates" value={{ from: "2021-01-01", to: "2026-12-23" }} onChange={setRange} max={today} />
import { CalendarDays } from "lucide-react";
import { useState } from "react";

import { toDate, toText } from "@/components/DateRangeField";
import FormField from "@/components/FormField";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatDate } from "@/lib/format";

// One date box: a button with the date that opens a calendar; picking a day closes it.
function OneDate({ id, label, value, onPick, earliest, latest, hint }) {
  const [open, setOpen] = useState(false);
  const day = toDate(value);
  const disabled = [...(earliest ? [{ before: toDate(earliest) }] : []), ...(latest ? [{ after: toDate(latest) }] : [])];
  return (
    <FormField label={label} htmlFor={id} hint={hint}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button id={id} variant="outline" className="num w-full justify-start font-normal">
            <CalendarDays aria-hidden="true" /> {value ? formatDate(value) : "Pick a date"}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar mode="single" selected={day} defaultMonth={day} captionLayout="dropdown"
            startMonth={toDate("2000-01-01")} endMonth={toDate(latest) || new Date()} disabled={disabled}
            onSelect={(picked) => {
              if (!picked) return;
              onPick(toText(picked));
              setOpen(false);
            }} />
        </PopoverContent>
      </Popover>
    </FormField>
  );
}

export default function DateFromToField({ id, value = {}, onChange, min, max, fromHint, toHint, className = "" }) {
  return (
    <div className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${className}`}>
      <OneDate id={`${id}-from`} label="From date" value={value.from} hint={fromHint} earliest={min}
        latest={value.to || max} onPick={(from) => onChange({ from, to: value.to })} />
      <OneDate id={`${id}-to`} label="To date" value={value.to} hint={toHint} earliest={value.from || min}
        latest={max} onPick={(to) => onChange({ from: value.from, to })} />
    </div>
  );
}
