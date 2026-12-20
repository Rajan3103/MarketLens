"use client";
// Export: pick strategies and download them as one JSON file (GET /api/library/export).
// Import: drop a MarketLens JSON file (or pick it), look at what is inside (POST …/import/preview), then Import.
import { FileJson, Upload, X } from "lucide-react";
import { useState } from "react";

import DataTable from "@/components/DataTable";
import DownloadButton from "@/components/DownloadButton";
import ErrorBox from "@/components/ErrorBox";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiPost } from "@/lib/api";
import { useApiMutation } from "@/lib/queries";

import MultiPick from "./MultiPick";

const MAX_MB = 5;
const PREVIEW_COLUMNS = [
  { key: "name", label: "Name" }, { key: "type", label: "Type" }, { key: "made_in", label: "Made in" },
  { key: "legs", label: "Legs", kind: "int" },
  { key: "taken", label: "Note", render: (r) => (r.taken ? "Name is taken: a number is added" : "New name") },
];

// Pick strategies, then Download JSON.
function ExportCard({ rows }) {
  const [picked, setPicked] = useState([]);
  const there = picked.filter((id) => rows.some((r) => String(r.id) === id));       // a deleted one drops out
  return (
    <Card className="min-w-0">
      <CardHeader><CardTitle>Export</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <MultiPick id="lib-export" label="Strategies to export" placeholder="Pick strategies" value={there} onChange={setPicked}
          options={rows.map((r) => ({ id: String(r.id), label: r.name }))} />
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" disabled={!rows.length} onClick={() => setPicked(rows.map((r) => String(r.id)))}>
            Pick all
          </Button>
          <DownloadButton path="library/export" params={{ ids: there.join(",") }} formats={["json"]} disabled={!there.length} />
        </div>
      </CardContent>
    </Card>
  );
}

// Drop or pick a file, preview it, import it.
function ImportCard() {
  const [over, setOver] = useState(false);
  const [file, setFile] = useState(null);                     // { name, text, rows }
  const [problem, setProblem] = useState("");
  const add = useApiMutation("library/import",
    { success: (a) => a.text, invalidate: ["library/strategies"], onSuccess: () => setFile(null) });

  // Read the file in the browser and ask the API what is inside (nothing is saved yet).
  const read = async (f) => {
    if (!f) return;
    setFile(null);
    setProblem("");
    try {
      if (f.size > MAX_MB * 1024 * 1024) throw new Error(`The file is bigger than ${MAX_MB} MB.`);
      const text = await f.text();
      const { rows } = await apiPost("library/import/preview", { text });
      setFile({ name: f.name, text, rows });
    } catch (err) {
      setProblem(err.message);
    }
  };

  return (
    <Card className="min-w-0">
      <CardHeader><CardTitle>Import</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <label onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); read(e.dataTransfer.files?.[0]); }}
          className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-6 text-center
            text-sm focus-within:ring-2 focus-within:ring-ring hover:bg-muted/50 ${over ? "border-primary bg-primary/10" : ""}`}>
          <Upload className="size-6 text-muted-foreground" aria-hidden="true" />
          <span className="font-medium">Drop a MarketLens JSON file here, or click to pick one</span>
          <span className="text-xs text-muted-foreground">You see what is inside before anything is saved.</span>
          <input type="file" accept=".json,application/json" className="sr-only"
            onChange={(e) => { read(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {problem && <ErrorBox title="Could not read that file" message={problem} />}
        {file && (
          <div className="min-w-0 space-y-3">
            <p className="flex items-center gap-2 text-sm">
              <FileJson className="size-4 shrink-0" aria-hidden="true" /> <span className="truncate">{file.name}</span>
            </p>
            <DataTable columns={PREVIEW_COLUMNS} rows={file.rows} rowKey={(r, i) => i} searchable={false} downloadName="import-preview" />
            <div className="flex flex-wrap gap-2">
              <Button disabled={add.isPending} onClick={() => add.mutate({ text: file.text })}>
                <Upload aria-hidden="true" /> Import {file.rows.length} {file.rows.length === 1 ? "strategy" : "strategies"}
              </Button>
              <Button variant="ghost" onClick={() => setFile(null)}><X aria-hidden="true" /> Cancel</Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function ImportExport({ rows }) {
  return (
    <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <ExportCard rows={rows} />
      <ImportCard />
    </div>
  );
}
