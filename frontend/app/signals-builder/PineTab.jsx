"use client";
// Tab "Pine Script export": the Build tab's rules as TradingView Pine Script v6 (POST /api/signals/pine) with its
// checks, in a CodeBlock with Copy and "Download .pine"; how to use it in TradingView, in numbered steps; and the
// "Quick template: moving-average crossover" with fast and slow boxes (POST /api/signals/pine/template).
import { ChevronDown, Download } from "lucide-react";
import { useEffect, useState } from "react";

import CodeBlock from "@/components/CodeBlock";
import { saveBlob } from "@/components/DownloadButton";
import ErrorBox from "@/components/ErrorBox";
import FormField from "@/components/FormField";
import Loading from "@/components/Loading";
import NumberInput from "@/components/NumberInput";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { apiPost } from "@/lib/api";
import { useRequest } from "@/lib/queries";

// Save text as a .pine file.
function download(code, name) {
  saveBlob(new Blob([code], { type: "text/plain" }), name);
}

// The value, but only after it has stopped changing for `ms` milliseconds.
function useSettled(value, ms = 400) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

// The moving-average crossover template.
function Template() {
  const [open, setOpen] = useState(false);
  const [fast, setFast] = useState(20);
  const [slow, setSlow] = useState(50);
  const settled = useSettled(`${fast}/${slow}`);
  const t = useRequest(["pine-template", settled], () => {
    const [f, s] = settled.split("/").map(Number);
    return apiPost("signals/pine/template", { fast: f, slow: s });
  }, { repeat: false });
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <Card className="gap-0 py-0">
        <CollapsibleTrigger asChild>
          <button type="button" className="flex w-full items-center gap-2 px-4 py-3 text-left font-medium sm:px-6">
            <span className="flex-1">Quick template: moving-average crossover</span>
            <ChevronDown className={`size-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="space-y-3 pb-4">
            <div className="grid grid-cols-2 gap-3 sm:max-w-md">
              <FormField label="Fast moving average" htmlFor="pine-fast">
                <NumberInput id="pine-fast" value={fast} onChange={setFast} min={2} max={400} unit="days" />
              </FormField>
              <FormField label="Slow moving average" htmlFor="pine-slow">
                <NumberInput id="pine-slow" value={slow} onChange={setSlow} min={3} max={800} unit="days" />
              </FormField>
            </div>
            {t.isError && <ErrorBox error={t.error} title="Could not make the template" />}
            {t.data && (
              <>
                <CodeBlock code={t.data.code} label="Pine Script v6" />
                <Button variant="outline" onClick={() => download(t.data.code, t.data.file_name)}>
                  <Download aria-hidden="true" /> Download .pine
                </Button>
              </>
            )}
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}

export default function PineTab({ settledForm }) {
  // "null" = the form is not loaded yet (the page was opened on this tab): wait for it
  const pine = useRequest(["signals-pine", settledForm],
    () => (settledForm !== "null" ? apiPost("signals/pine", { form: JSON.parse(settledForm) }) : null), { repeat: false });
  const p = pine.data;
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Your rules as Pine Script v6</CardTitle>
          <CardDescription>The same rules as the Build tab, for TradingView, with MarketLens webhook alerts.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {!p && !pine.isError && <Loading text="Writing the script…" />}
          {pine.isError && <ErrorBox error={pine.error} onRetry={pine.refresh} />}
          {p && !p.ok && <Alert><AlertDescription className="text-foreground">{p.problem}</AlertDescription></Alert>}
          {p?.ok && (
            <>
              {p.problems.length > 0 ? (
                <ErrorBox title="The generated script failed a check" message={p.problems.join(" · ")} />
              ) : (
                <Alert className="border-profit/40 bg-profit/10"><AlertDescription className="text-foreground">{p.checked}</AlertDescription></Alert>
              )}
              <CodeBlock code={p.code} label="Pine Script v6" />
              <Button variant="outline" onClick={() => download(p.code, p.file_name)}>
                <Download aria-hidden="true" /> Download .pine
              </Button>
            </>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Use it in TradingView, in 5 steps</CardTitle></CardHeader>
        <CardContent>
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            <li>Open TradingView, open a chart of the same symbol and timeframe, then click <b>Pine Editor</b> at the bottom.</li>
            <li>Delete what is there, <b>paste</b> this code, and click <b>Add to chart</b> (save it with a name).</li>
            <li>Check the <b>Strategy Tester</b> tab: the trades should look like the MarketLens backtest.</li>
            <li>Open the strategy&apos;s <b>Settings &gt; Inputs</b> and replace <code className="num">PASTE_YOUR_WEBHOOK_SECRET</code>{" "}
              with your <code className="num">WEBHOOK_SECRET</code> from <code className="num">.env</code> (never put it in the code itself).</li>
            <li>Click <b>Create alert</b>: Condition = this strategy, choose <b>alert() function calls only</b>, tick{" "}
              <b>Webhook URL</b> and paste the address from the <b>Webhook alerts</b> tab. Keep the message as it is.</li>
          </ol>
        </CardContent>
      </Card>
      <Template />
    </div>
  );
}
