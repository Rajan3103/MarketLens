"use client";
// One trade in a side Sheet: what happened, your notes, setup / mistake / emotion tags (new words allowed), a 0 to 5
// rating of how well you followed your plan, and a chart screenshot (a thumbnail that opens larger).
// Saved with POST /api/library/journal, then the picture with POST /api/library/journal/screenshot.
import { ImagePlus, Loader2, Save, Star } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import FormField from "@/components/FormField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { apiPost, apiUpload, apiUrl } from "@/lib/api";
import { formatDate, formatRs, pnlClass } from "@/lib/format";

import MultiPick from "./MultiPick";

const TAG_LABELS = { setup: "Setup", mistake: "Mistakes", emotion: "Emotion" };

// Five stars to press; pressing the current rating again, or None, means no rating.
function RatingInput({ value, onChange }) {
  return (
    <div role="group" aria-label="Rating" className="flex flex-wrap items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <Button key={n} type="button" variant="ghost" size="icon" aria-pressed={n === value}
          aria-label={`${n} ${n === 1 ? "star" : "stars"}`} onClick={() => onChange(n === value ? 0 : n)}>
          <Star className={`size-5 text-warning ${n <= value ? "fill-current" : "opacity-40"}`} aria-hidden="true" />
        </Button>
      ))}
      <Button type="button" variant="ghost" size="sm" aria-pressed={value === 0} onClick={() => onChange(0)}>None</Button>
      <span className="num text-sm text-muted-foreground">{value} / 5</span>
    </div>
  );
}

// A small picture; a click opens it large.
function Thumbnail({ src, caption }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" className="block rounded-lg border outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring">
          {/* eslint-disable-next-line @next/next/no-img-element -- your own file from the API, not a site image */}
          <img src={src} alt={`${caption} (click to enlarge)`} className="h-28 max-w-full rounded-lg object-contain" />
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[92vh] overflow-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>{caption}</DialogTitle><DialogDescription>Chart screenshot of this trade.</DialogDescription>
        </DialogHeader>
        {/* eslint-disable-next-line @next/next/no-img-element -- your own file from the API, not a site image */}
        <img src={src} alt={caption} className="mx-auto max-w-full rounded-lg" />
      </DialogContent>
    </Dialog>
  );
}

// The form for one trade (another trade starts a new form, see key= below).
function NoteForm({ trade, options, onSaved }) {
  const [notes, setNotes] = useState(trade.notes || "");
  const [tags, setTags] = useState(() => Object.fromEntries(Object.keys(TAG_LABELS).map((g) => [g, trade.tag_groups[g] || []])));
  const [rating, setRating] = useState(trade.rating || 0);
  const [shot, setShot] = useState(null);                     // { file, src } picked but not saved yet
  const [saving, setSaving] = useState(false);
  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.src); }, [shot]);

  // Remember the picked picture (checked again by the API when it is saved).
  const pick = (file) => {
    if (!file) return;
    if (file.size > options.screenshot_mb * 1024 * 1024) toast.error(`The screenshot is bigger than ${options.screenshot_mb} MB`);
    else setShot({ file, src: URL.createObjectURL(file) });
  };

  // Save the note first, then the picture.
  const save = async () => {
    setSaving(true);
    try {
      await apiPost("library/journal", { key: trade.key, notes, ...tags, rating });
      if (shot) {
        await apiUpload(`library/journal/screenshot?${new URLSearchParams({ key: trade.key, name: shot.file.name })}`, shot.file);
        setShot(null);
      }
      toast.success("Saved.");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
      onSaved();
    }
  };

  const saved = trade.screenshot
    && apiUrl(`library/journal/screenshot?${new URLSearchParams({ key: trade.key, v: trade.screenshot })}`);
  return (
    <div className="space-y-5 px-4 pb-8">
      <FormField label="Notes" htmlFor="note-text">
        <Textarea id="note-text" rows={5} maxLength={20000} value={notes} onChange={(e) => setNotes(e.target.value)}
          placeholder="Why did you take it? What happened? What would you do again?" />
      </FormField>
      {Object.entries(TAG_LABELS).map(([group, label]) => (
        <MultiPick key={group} id={`note-${group}`} label={label} placeholder="None" allowNew value={tags[group]}
          onChange={(v) => setTags({ ...tags, [group]: v })} options={options.tag_groups[group].map((t) => ({ id: t, label: t }))} />
      ))}
      <FormField label="Rating (how well you followed your plan)"><RatingInput value={rating} onChange={setRating} /></FormField>
      <div className="space-y-2">
        <p className="text-sm font-medium">Screenshot (chart)</p>
        {shot ? <Thumbnail src={shot.src} caption="New screenshot (not saved yet)" />
          : saved && <Thumbnail src={saved} caption="Saved screenshot" />}
        <Button asChild variant="outline" size="sm">
          <label className="cursor-pointer focus-within:ring-2 focus-within:ring-ring">
            <ImagePlus aria-hidden="true" /> {saved || shot ? "Replace the picture" : "Add a picture"}
            <input type="file" accept={options.screenshot_types.join(",")} className="sr-only"
              onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
        </Button>
        <p className="text-xs text-muted-foreground">
          {options.screenshot_types.map((x) => x.slice(1).toUpperCase()).join(", ")}, at most {options.screenshot_mb} MB.
        </p>
      </div>
      <Button onClick={save} disabled={saving} className="w-full">
        {saving ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Save aria-hidden="true" />} Save note
      </Button>
    </div>
  );
}

export default function TradeSheet({ trade, options, onClose, onSaved }) {
  return (
    <Sheet open={Boolean(trade)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        {trade && (
          <>
            <SheetHeader className="pr-12">
              <SheetTitle className="text-lg">{trade.symbol} {trade.side} × {trade.qty}</SheetTitle>
              <SheetDescription>{formatDate(trade.date)} · {trade.source_label} · {trade.strategy || "no strategy"}</SheetDescription>
              <p className={`num text-lg font-semibold ${pnlClass(trade.net_pnl)}`}>
                {trade.status === "open" ? "Still open" : `${formatRs(trade.net_pnl, 2, true)} after costs`}
              </p>
            </SheetHeader>
            <NoteForm key={trade.key} trade={trade} options={options} onSaved={onSaved} />
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
