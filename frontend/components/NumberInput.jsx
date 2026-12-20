"use client";
// A number box with min, max, step and a unit shown inside it ("Rs", "%", "lots"). The value is a number, or
// "" while the box is empty. Out-of-range values are allowed while typing; the field shows why they are wrong.
// Rupee boxes show the Indian grouping (5,00,000) until you click into them to type.
//
//   <NumberInput id="cap" value={capital} onChange={setCapital} min={10000} step={10000} unit="Rs" />
import { useState } from "react";

import { Input } from "@/components/ui/input";

// The problem with a value, or "" when it is fine (for FormField's error).
export function numberProblem(value, { min, max, required = true } = {}) {
  if (value === "" || value === null || value === undefined) return required ? "Enter a number." : "";
  const n = Number(value);
  if (!Number.isFinite(n)) return "Enter a number.";
  if (min !== undefined && n < min) return `At least ${min}.`;
  if (max !== undefined && n > max) return `At most ${max}.`;
  return "";
}

export default function NumberInput({ id, value, onChange, min, max, step = 1, unit, placeholder, disabled,
  className = "", invalid, ...rest }) {
  const [typing, setTyping] = useState(false);
  const grouped = unit === "Rs" && !typing && Math.abs(Number(value)) >= 1000;
  const problem = invalid ?? Boolean(numberProblem(value, { min, max, required: false }));
  return (
    <div className={`relative ${className}`}>
      <Input id={id} type={grouped ? "text" : "number"} inputMode="decimal" min={min} max={max} step={step} placeholder={placeholder}
        disabled={disabled} aria-invalid={problem || undefined}
        value={grouped ? Number(value).toLocaleString("en-IN") : value ?? ""}
        onFocus={() => setTyping(true)} onBlur={() => setTyping(false)}
        onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
        className={`num ${unit ? "pr-12" : ""}`} {...rest} />
      {unit && (
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
          {unit}
        </span>
      )}
    </div>
  );
}
