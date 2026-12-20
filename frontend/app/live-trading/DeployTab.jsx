"use client";
// Tab "Deploy": pick a strategy from the library (?strategy=<id>), see the readiness checklist (a saved backtest and 10
// forward-test days), choose lots multiplier, max loss, confirm or automatic orders, and deploy. Deploy stays locked
// until every check passes. In LIVE mode a dialog asks first. Deployed strategies are on the Monitor tab.
// Data: GET /api/live/strategies and /api/live/settings; POST /api/live/deploy.
import { CircleCheck, CircleX, Lock, Rocket } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import DangerButton from "@/components/DangerButton";
import EmptyState from "@/components/EmptyState";
import ErrorBox from "@/components/ErrorBox";
import FormField from "@/components/FormField";
import Loading from "@/components/Loading";
import NumberInput, { numberProblem } from "@/components/NumberInput";
import SelectField from "@/components/SelectField";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useApi, useApiMutation } from "@/lib/queries";
import useUrlChoices from "@/lib/useUrlChoices";

const DEFAULTS = { strategy: 0 };
const ORDERS = [{ value: "confirm", label: "Confirm each (Telegram or Monitor tab)" }, { value: "auto", label: "Automatic" }];
const LIMITS = { lots: { min: 1, max: 50 }, maxLoss: { min: 0, max: 1e8 }, capital: { min: 10000, max: 1e9 } };

// One line of the checklist: green tick or red cross, in words too.
function Check({ ok, children }) {
  const Icon = ok ? CircleCheck : CircleX;
  return (
    <li className="flex items-start gap-2 text-sm">
      <Icon className={`mt-0.5 size-4 shrink-0 ${ok ? "text-profit" : "text-loss"}`} aria-hidden="true" />
      <span>{children} <span className={`font-medium ${ok ? "text-profit" : "text-loss"}`}>{ok ? "Passed" : "Not yet"}</span></span>
    </li>
  );
}

// The readiness card: what passed and what is still missing.
function Readiness({ check }) {
  return (
    <Card>
      <CardHeader><CardTitle>Readiness checks</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <ul className="space-y-2">
          <Check ok={check.has_backtest}>Saved backtest</Check>
          <Check ok={check.forward_days >= check.min_forward_days}>
            Forward-test days: <strong className="num">{check.forward_days} / {check.min_forward_days}</strong>
          </Check>
        </ul>
        {check.missing.length > 0 && (
          <p className="rounded-lg bg-loss/10 px-3 py-2 text-sm">
            Deploy is locked until every check passes. Still needed: {check.missing.join("; ")}.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

// The settings of one strategy and the Deploy button.
function DeployForm({ strategy, status, settings }) {
  const live = status.live;
  const ready = strategy.check.ok_live;
  const [form, setForm] = useState({ lots: 1, maxLoss: settings.MAX_STRATEGY_LOSS_RS, orders: "confirm", capital: settings.PAPER_CAPITAL });
  const deploy = useApiMutation("live/deploy", { success: (a) => a.message,
    invalidate: ["live/strategies", "live/deployments", "live/status", "live/limits"] });
  const set = (patch) => setForm({ ...form, ...patch });
  const problems = { lots: numberProblem(form.lots, LIMITS.lots), maxLoss: numberProblem(form.maxLoss, LIMITS.maxLoss),
    capital: live ? "" : numberProblem(form.capital, LIMITS.capital) };
  if (!problems.lots && !Number.isInteger(form.lots)) problems.lots = "Whole lots only.";
  const locked = !ready || Object.values(problems).some(Boolean) || deploy.isPending;
  const label = `Deploy in ${status.mode} mode`;
  // Send the form (paper: at once; live: after the dialog). A problem is shown under the button.
  const send = () => deploy.mutateAsync({ strategy_id: strategy.id, lots_multiplier: form.lots, max_loss_rs: form.maxLoss,
    confirm: form.orders === "confirm", capital: live ? null : form.capital }).catch(() => {});
  return (
    <Card>
      <CardHeader><CardTitle className="wrap-anywhere">{strategy.name}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
          <FormField label="Lots multiplier" unit="× every leg" htmlFor="lt-lots" error={problems.lots}
            help="Every leg's lots (or the indicator quantity) times this number.">
            <NumberInput id="lt-lots" value={form.lots} onChange={(lots) => set({ lots })} {...LIMITS.lots} />
          </FormField>
          <FormField label="Max loss today" unit="Rs" htmlFor="lt-maxloss" error={problems.maxLoss} hint="For this strategy; 0 = no limit.">
            <NumberInput id="lt-maxloss" value={form.maxLoss} onChange={(maxLoss) => set({ maxLoss })} step={500} {...LIMITS.maxLoss} />
          </FormField>
          <SelectField id="lt-orders" label="Orders" value={form.orders} onChange={(orders) => set({ orders })} options={ORDERS}
            help="Live only. Automatic also needs AUTO_TRADE=true in .env; paper always sends at once." />
          {!live && (
            <FormField label="Paper capital" unit="Rs" htmlFor="lt-capital" error={problems.capital}>
              <NumberInput id="lt-capital" value={form.capital} onChange={(capital) => set({ capital })} step={50000} {...LIMITS.capital} />
            </FormField>
          )}
        </div>
        {live && form.orders === "auto" && !status.auto_trade && (
          <p className="text-xs text-muted-foreground">AUTO_TRADE=false in .env, so orders still wait for your Confirm.</p>
        )}
        {live && form.orders === "confirm" && (
          <p className="text-xs text-muted-foreground">
            In confirm mode stop-loss and target exits also wait for your Confirm (cancelled after {status.confirm_timeout_min} minutes).
          </p>
        )}
        {live ? (
          <DangerButton label={label} icon={ready ? Rocket : Lock} disabled={locked} onConfirm={send} confirmWord="LIVE" exact
            tick={`'${strategy.name}' can send REAL orders to your Dhan account from the live runner's next minute.`} />
        ) : (
          <Button onClick={send} disabled={locked}>
            {ready ? <Rocket aria-hidden="true" /> : <Lock aria-hidden="true" />} {label}
          </Button>
        )}
        {deploy.isError && <ErrorBox title="Not deployed" error={deploy.error} />}
        {deploy.data && (
          <p className="text-sm">
            <span className="font-medium text-profit">{deploy.data.message}</span>{" "}
            <Link href="/live-trading?tab=monitor" className="text-primary underline underline-offset-4">Watch it on the Monitor tab</Link>
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export default function DeployTab({ status }) {
  const [choices, choose] = useUrlChoices(DEFAULTS);
  const library = useApi("live/strategies");
  const settings = useApi("live/settings");
  const problem = library.error || settings.error;
  if (!library.data || !settings.data) {
    return problem ? <ErrorBox error={problem} title="Could not read the Strategy Library" onRetry={() => { library.refresh(); settings.refresh(); }} />
      : <Loading variant="cards" />;
  }
  const strategies = library.data.strategies;
  if (!strategies.length) {
    return <EmptyState icon={Rocket} title="No runnable strategies yet"
      text="Save one from the Options Backtester (4) or make an indicator strategy on the Forward Test page (6), forward-test it, then deploy it here." />;
  }
  const id = choices.strategy || strategies[0].id;
  const strategy = strategies.find((s) => s.id === id);
  return (
    <div className="min-w-0 space-y-4">
      <SelectField id="lt-strategy" label="Strategy from the library" className="max-w-xl" value={strategy ? id : undefined}
        onChange={(v) => choose({ strategy: Number(v) })}
        options={strategies.map((s) => ({ value: s.id, label: `${s.name} (${s.kind}, ${s.underlying})` }))} />
      {!strategy ? (
        <ErrorBox title="Pick another strategy"
          message={`Strategy ${id} from the address cannot be run here (only options and indicator strategies can).`} />
      ) : (
        <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <DeployForm key={strategy.id} strategy={strategy} status={status} settings={settings.data} />
          <Readiness check={strategy.check} />
        </div>
      )}
    </div>
  );
}
