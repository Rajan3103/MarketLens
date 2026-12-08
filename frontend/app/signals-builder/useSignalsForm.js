"use client";
// The Build tab's rules, kept in this browser (localStorage), so a refresh, another tab or leaving the page keeps them.
//
//   const { form, setForm, patch, addRow, updateRow, removeRow } = useSignalsForm(start);
//
// `start` is the starting form from GET /api/signals/options (used until you change something). The form has the keys
// the API reads (see marketlens/api/routes/signals.py). Each condition row also gets a `uid` here, only so React can
// tell the rows apart; the API ignores it.
import useStoredState from "@/lib/useStoredState";

const KEY = "marketlens:signals-form";
const GROUPS = ["entry", "exit"];

// A new uid for a row.
function newUid() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

// Every row with a uid (rows from the API get a fixed one, so they do not change on every redraw).
function tag(form) {
  if (!form) return form;
  const out = { ...form };
  GROUPS.forEach((g) => { out[g] = (form[g] || []).map((row, i) => (row.uid ? row : { ...row, uid: `${g}-${i}` })); });
  return out;
}

export default function useSignalsForm(start) {
  const [stored, setStored] = useStoredState(KEY, null);
  const form = tag(stored || start);

  // Replace the whole form (a saved strategy) / change some fields.
  const setForm = (next) => setStored(tag(next));
  const patch = (fields) => setStored({ ...form, ...fields });
  // Rows of the entry or exit group.
  const addRow = (group, row) => patch({ [group]: [...form[group], { ...row, uid: newUid() }] });
  const updateRow = (group, uid, fields) => patch({ [group]: form[group].map((r) => (r.uid === uid ? { ...r, ...fields } : r)) });
  const removeRow = (group, uid) => patch({ [group]: form[group].filter((r) => r.uid !== uid) });

  return { form, setForm, patch, addRow, updateRow, removeRow };
}
