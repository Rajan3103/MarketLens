"use client";
// One saved strategy in a side Sheet: 'Open in …' links (?strategy=<id> on the right page), its settings and legs,
// Duplicate as, Rename to, and Delete (the dialog asks you to type the strategy's name).
// Data: GET /api/library/strategies/{id}; changes: POST …/duplicate, …/rename, …/delete.
import { Copy, ExternalLink, Pencil } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import CodeBlock from "@/components/CodeBlock";
import DangerButton from "@/components/DangerButton";
import DataTable from "@/components/DataTable";
import ErrorBox from "@/components/ErrorBox";
import FormField from "@/components/FormField";
import Loading from "@/components/Loading";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatDate } from "@/lib/format";
import { useApi, useApiMutation } from "@/lib/queries";

// The other pages load ?strategy=<id> once and remember it here; forgetting it makes the link load it afresh.
const REMEMBERED = { "/options-backtester": "marketlens:backtest-opened", "/signals-builder": "marketlens:signals-opened",
  "/momentum-engine": "marketlens:momentum-opened", "/etf-momentum": "marketlens:etf-opened" };
const LEG_COLUMNS = [
  { key: "leg_no", label: "Leg", kind: "int" }, { key: "action", label: "Side" },
  { key: "instrument_kind", label: "Instrument" }, { key: "strike_rule", label: "Strike" },
  { key: "expiry_rule", label: "Expiry" }, { key: "lots", label: "Lots", kind: "int" },
  { key: "stop_loss_pct", label: "Stop loss", kind: "pct" }, { key: "target_pct", label: "Target", kind: "pct" },
];

// Forget that the target page already opened this strategy.
function forget(href) {
  const key = REMEMBERED[href.split("?")[0]];
  try {
    if (key) window.localStorage.removeItem(key);
  } catch {
    // storage blocked: the page simply keeps what it had open
  }
}

// The 'Open in …' buttons; one that cannot be used is grey, with the reason under the buttons.
function OpenIn({ links, liveNote }) {
  return (
    <section className="space-y-2">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {links.map((l) => (l.href ? (
          <Button key={l.id} asChild variant={l.id === "backtest" ? "default" : "outline"}>
            <Link href={l.href} onClick={() => forget(l.href)}><ExternalLink aria-hidden="true" /> {l.label}</Link>
          </Button>
        ) : <Button key={l.id} variant="outline" disabled><ExternalLink aria-hidden="true" /> {l.label}</Button>))}
      </div>
      {links.filter((l) => !l.href && l.why).map((l) => (
        <p key={l.id} className="text-xs text-muted-foreground">{l.label}: {l.why}</p>
      ))}
      <p className="text-xs text-muted-foreground">Deploy live: {liveNote}</p>
    </section>
  );
}

// A name box with its button (used by Duplicate as and Rename to).
function NameAction({ id, label, button, icon: Icon, start, mutation }) {
  const [name, setName] = useState(start);
  // Send the new name (Enter works too).
  const submit = (e) => {
    e.preventDefault();
    if (name.trim()) mutation.mutate({ name });
  };
  return (
    <form onSubmit={submit}>
      <FormField label={label} htmlFor={id}>
        <div className="flex gap-2">
          <Input id={id} value={name} maxLength={300} onChange={(e) => setName(e.target.value)} className="min-w-0 flex-1" />
          <Button type="submit" variant="outline" disabled={!name.trim() || mutation.isPending}>
            <Icon aria-hidden="true" /> {button}
          </Button>
        </div>
      </FormField>
    </form>
  );
}

// Everything in the Sheet once the strategy is read.
function Details({ s, onClose, onOpen }) {
  const list = "library/strategies";
  const duplicate = useApiMutation(`${list}/${s.id}/duplicate`,
    { success: (a) => a.text, invalidate: [list], onSuccess: (a) => onOpen(a.id) });
  const rename = useApiMutation(`${list}/${s.id}/rename`, { success: (a) => a.text, invalidate: [list, `${list}/${s.id}`] });
  const remove = useApiMutation(`${list}/${s.id}/delete`, { success: (a) => a.text, invalidate: [list], onSuccess: onClose });
  return (
    <div className="min-w-0 space-y-6 px-4 pb-8">
      <OpenIn links={s.links} liveNote={s.live_note} />
      {s.description && <p>{s.description}</p>}
      {s.legs.length > 0 && (
        <DataTable title="Legs" columns={LEG_COLUMNS} rows={s.legs} rowKey={(l) => l.leg_no} searchable={false}
          downloadName={`strategy-${s.id}-legs`} />
      )}
      <section className="space-y-2">
        <h3 className="text-base font-semibold">Settings</h3>
        <dl className="divide-y rounded-xl border">
          {s.settings.map((x) => (
            <div key={x.name} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 px-3 py-1.5">
              <dt className="text-muted-foreground">{x.name}</dt><dd className="num wrap-anywhere">{x.value}</dd>
            </div>
          ))}
        </dl>
        <Collapsible>
          <CollapsibleTrigger asChild><Button variant="ghost" size="sm">Show the settings as JSON</Button></CollapsibleTrigger>
          <CollapsibleContent className="min-w-0 pt-2"><CodeBlock code={s.params_json} label="Settings" /></CollapsibleContent>
        </Collapsible>
      </section>
      <section className="space-y-4">
        <NameAction id="lib-duplicate" label="Duplicate as" button="Duplicate" icon={Copy} start={`${s.name} (copy)`} mutation={duplicate} />
        <NameAction id="lib-rename" label="Rename to" button="Rename" icon={Pencil} start={s.name} mutation={rename} />
        <div className="space-y-2">
          <DangerButton label="Delete" title={`Delete '${s.name}'?`} tick={s.delete_note} confirmWord={s.name} exact
            onConfirm={() => remove.mutateAsync({ name: s.name }).catch(() => {})} />
          <p className="text-xs text-muted-foreground">{s.delete_note}</p>
        </div>
      </section>
    </div>
  );
}

export default function StrategySheet({ id, onClose, onOpen }) {
  const query = useApi(id ? `library/strategies/${id}` : null);
  const s = query.data?.id === id ? query.data : null;       // not the previous strategy while the new one loads
  return (
    <Sheet open={Boolean(id)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
        <SheetHeader className="pr-12">
          <SheetTitle className="text-lg wrap-anywhere">{s?.name || "Strategy"}</SheetTitle>
          <SheetDescription>
            {s ? `${s.type} · made in ${s.made_in} · created ${formatDate(s.created)}` : "Reading the strategy…"}
          </SheetDescription>
        </SheetHeader>
        {query.isError ? (
          <div className="px-4"><ErrorBox error={query.error} title="Could not open this strategy" onRetry={query.refresh} /></div>
        ) : s ? <Details key={`${s.id}-${s.name}`} s={s} onClose={onClose} onOpen={onOpen} />
          : <div className="px-4"><Loading variant="cards" /></div>}
      </SheetContent>
    </Sheet>
  );
}
