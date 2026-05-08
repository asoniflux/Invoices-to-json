import { useEffect, useState } from "react";
import type { Field } from "../types";

interface Props {
  label: string;
  field: Field<string | number> | undefined;
  path: string;
  type?: "text" | "number";
  onSave: (path: string, value: string | number | null) => Promise<void>;
}

function tierClass(c: number): string {
  if (c >= 0.95) return "bg-green-50 border-green-200";
  if (c >= 0.8) return "bg-yellow-50 border-yellow-200";
  if (c > 0) return "bg-red-50 border-red-200";
  return "bg-slate-50 border-slate-200";
}

function badgeClass(c: number): string {
  if (c >= 0.95) return "text-green-700";
  if (c >= 0.8) return "text-yellow-800";
  if (c > 0) return "text-red-700";
  return "text-slate-400";
}

export default function FieldRow({ label, field, path, type = "text", onSave }: Props) {
  const initial = field?.value ?? "";
  const [draft, setDraft] = useState<string>(String(initial ?? ""));
  const [saving, setSaving] = useState(false);
  const confidence = field?.confidence ?? 0;

  useEffect(() => {
    setDraft(String(field?.value ?? ""));
  }, [field?.value]);

  async function commit() {
    const current = String(field?.value ?? "");
    if (draft === current) return;
    setSaving(true);
    try {
      const parsed: string | number | null =
        draft === ""
          ? null
          : type === "number"
          ? Number(draft)
          : draft;
      await onSave(path, parsed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={`flex items-center gap-3 px-3 py-2 border rounded ${tierClass(confidence)}`}>
      <div className="w-40 shrink-0 text-xs uppercase tracking-wide text-slate-500">{label}</div>
      <input
        type={type}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
        disabled={saving}
        className="flex-1 bg-transparent text-sm focus:outline-none focus:ring-1 focus:ring-blue-400 px-2 py-1 rounded"
      />
      <div className={`text-xs font-mono w-12 text-right ${badgeClass(confidence)}`}>
        {confidence > 0 ? `${(confidence * 100).toFixed(0)}%` : "—"}
      </div>
    </div>
  );
}
