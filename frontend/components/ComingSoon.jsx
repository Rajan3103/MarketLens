// The page of a module that is not built in the web app yet: what it will do.
import { Construction } from "lucide-react";

import ModuleIcon from "@/components/ModuleIcon";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { moduleFor } from "@/lib/modules";

export default function ComingSoon({ href }) {
  const mod = moduleFor(href);
  if (!mod) return <p>Unknown page.</p>;
  return (
    <section className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <ModuleIcon name={mod.icon} className="size-5" />
        </span>
        <div>
          <h1 className="text-2xl font-bold"><span className="text-muted-foreground">{mod.num}. </span>{mod.title}</h1>
          <p className="text-sm text-muted-foreground">{mod.description}</p>
        </div>
      </div>
      <Alert data-testid="coming-soon" className="border-warning/40 bg-warning/10">
        <Construction aria-hidden="true" className="text-warning" />
        <AlertTitle>Coming soon to the web app</AlertTitle>
        <AlertDescription>
          <p>This page will:</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {mod.planned.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </AlertDescription>
      </Alert>
    </section>
  );
}
