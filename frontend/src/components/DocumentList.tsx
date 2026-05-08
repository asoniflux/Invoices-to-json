import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listDocuments } from "../api";
import type { DocumentSummary, Tier } from "../types";

const POLL_MS = 2000;

export default function DocumentList() {
  const [docs, setDocs] = useState<DocumentSummary[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stopped = false;
    async function tick() {
      try {
        const data = await listDocuments();
        if (!stopped) setDocs(data);
      } catch (e) {
        if (!stopped) setError(e instanceof Error ? e.message : "Failed to load");
      }
    }
    tick();
    const id = setInterval(tick, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, []);

  return (
    <div className="max-w-6xl mx-auto px-6 py-8">
      <h1 className="text-2xl font-semibold mb-6">Documents</h1>
      {error && (
        <div className="mb-4 p-3 rounded border border-red-200 bg-red-50 text-red-800 text-sm">
          {error}
        </div>
      )}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="text-left px-4 py-3 font-medium">File</th>
              <th className="text-left px-4 py-3 font-medium">Status</th>
              <th className="text-left px-4 py-3 font-medium">Tier</th>
              <th className="text-left px-4 py-3 font-medium">Confidence</th>
              <th className="text-left px-4 py-3 font-medium">Approved</th>
              <th className="text-left px-4 py-3 font-medium">Uploaded</th>
            </tr>
          </thead>
          <tbody>
            {docs.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  No documents yet.{" "}
                  <Link to="/" className="text-blue-600 hover:underline">
                    Upload your first invoice
                  </Link>
                  .
                </td>
              </tr>
            )}
            {docs.map((d) => (
              <tr key={d.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-4 py-3">
                  <Link to={`/documents/${d.id}`} className="text-blue-600 hover:underline">
                    {d.filename}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <StatusPill status={d.status} />
                </td>
                <td className="px-4 py-3">
                  {d.tier ? <TierPill tier={d.tier} /> : <span className="text-slate-400">—</span>}
                </td>
                <td className="px-4 py-3">
                  {d.overall_confidence !== null ? (
                    <span className="font-mono">{(d.overall_confidence * 100).toFixed(1)}%</span>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  {d.approved ? (
                    <span className="text-green-700">Yes</span>
                  ) : (
                    <span className="text-slate-400">No</span>
                  )}
                </td>
                <td className="px-4 py-3 text-slate-500">
                  {new Date(d.created_at).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const cls =
    status === "done"
      ? "bg-slate-100 text-slate-700"
      : status === "processing"
      ? "bg-blue-50 text-blue-700"
      : "bg-red-50 text-red-700";
  return <span className={`px-2 py-0.5 rounded text-xs ${cls}`}>{status}</span>;
}

function TierPill({ tier }: { tier: Tier }) {
  const map: Record<Tier, string> = {
    auto: "bg-green-50 text-green-700 border border-green-200",
    review: "bg-yellow-50 text-yellow-800 border border-yellow-200",
    flagged: "bg-red-50 text-red-700 border border-red-200",
  };
  return <span className={`px-2 py-0.5 rounded text-xs ${map[tier]}`}>{tier}</span>;
}
