import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import {
  approveDocument,
  fileUrl,
  getDocument,
  jsonDownloadUrl,
  patchDocument,
} from "../api";
import type { DocumentDetail as DocDetail, ExtractedInvoice, Tier } from "../types";
import FieldRow from "./FieldRow";

export default function DocumentDetail() {
  const { id } = useParams<{ id: string }>();
  const [doc, setDoc] = useState<DocDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let stopped = false;
    let interval: number | undefined;

    async function tick() {
      try {
        const data = await getDocument(id!);
        if (stopped) return;
        setDoc(data);
        if (data.status !== "processing" && interval) {
          clearInterval(interval);
        }
      } catch (e) {
        if (!stopped) setError(e instanceof Error ? e.message : "Failed to load");
      }
    }
    tick();
    interval = window.setInterval(tick, 2000);
    return () => {
      stopped = true;
      if (interval) clearInterval(interval);
    };
  }, [id]);

  async function savePatch(path: string, value: string | number | null) {
    if (!id) return;
    const updated = await patchDocument(id, [{ path, value }]);
    setDoc(updated);
  }

  async function approve() {
    if (!id) return;
    const updated = await approveDocument(id);
    setDoc(updated);
  }

  if (!doc) {
    return (
      <div className="max-w-6xl mx-auto px-6 py-8 text-slate-500">
        {error ?? "Loading…"}
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-6 py-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <Link to="/documents" className="text-sm text-blue-600 hover:underline">
            ← All documents
          </Link>
          <h1 className="text-xl font-semibold mt-1">{doc.filename}</h1>
          <div className="text-sm text-slate-500 flex gap-3 mt-1">
            <span>Status: {doc.status}</span>
            {doc.tier && (
              <span>
                Tier: <TierLabel tier={doc.tier} />
              </span>
            )}
            {doc.overall_confidence !== null && (
              <span>Confidence: {(doc.overall_confidence * 100).toFixed(1)}%</span>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          <a
            href={jsonDownloadUrl(doc.id)}
            className="px-3 py-1.5 text-sm rounded border border-slate-300 bg-white hover:bg-slate-50"
          >
            Download JSON
          </a>
          <button
            onClick={approve}
            disabled={doc.approved || doc.status !== "done"}
            className="px-3 py-1.5 text-sm rounded bg-green-600 text-white hover:bg-green-700 disabled:bg-slate-300"
          >
            {doc.approved ? "Approved" : "Approve"}
          </button>
        </div>
      </div>

      {doc.status === "error" && (
        <div className="p-3 rounded border border-red-200 bg-red-50 text-red-800 text-sm mb-4">
          Extraction failed: {doc.error_message}
        </div>
      )}

      {doc.status === "processing" && (
        <div className="p-3 rounded border border-blue-200 bg-blue-50 text-blue-800 text-sm mb-4">
          Processing… this may take 10–60 seconds depending on document type.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden h-[80vh]">
          {doc.mime_type.startsWith("image/") ? (
            <img
              src={fileUrl(doc.id)}
              alt={doc.filename}
              className="w-full h-full object-contain bg-slate-100"
            />
          ) : (
            <iframe src={fileUrl(doc.id)} title={doc.filename} className="w-full h-full" />
          )}
        </div>

        <div className="overflow-y-auto max-h-[80vh] pr-2">
          {doc.extracted ? (
            <ExtractedView extracted={doc.extracted} onSave={savePatch} />
          ) : (
            <div className="text-slate-500 text-sm">Waiting for extraction…</div>
          )}
        </div>
      </div>
    </div>
  );
}

function TierLabel({ tier }: { tier: Tier }) {
  const cls =
    tier === "auto"
      ? "text-green-700"
      : tier === "review"
      ? "text-yellow-800"
      : "text-red-700";
  return <span className={`font-medium ${cls}`}>{tier}</span>;
}

interface ViewProps {
  extracted: ExtractedInvoice;
  onSave: (path: string, value: string | number | null) => Promise<void>;
}

function ExtractedView({ extracted, onSave }: ViewProps) {
  const lineItems = extracted.line_items ?? [];
  const taxBreakdown = extracted.totals?.tax_breakdown ?? [];
  return (
    <div className="space-y-6">
      <Section title="Supplier">
        <FieldRow label="Name" field={extracted.supplier.name} path="supplier.name" onSave={onSave} />
        <FieldRow
          label="Tax ID"
          field={extracted.supplier.tax_id}
          path="supplier.tax_id"
          onSave={onSave}
        />
        <FieldRow
          label="Tax ID Type"
          field={extracted.supplier.tax_id_type}
          path="supplier.tax_id_type"
          onSave={onSave}
        />
        <FieldRow
          label="Address"
          field={extracted.supplier.address}
          path="supplier.address"
          onSave={onSave}
        />
        <FieldRow
          label="Country"
          field={extracted.supplier.country}
          path="supplier.country"
          onSave={onSave}
        />
      </Section>

      <Section title="Buyer">
        <FieldRow label="Name" field={extracted.buyer.name} path="buyer.name" onSave={onSave} />
        <FieldRow
          label="Tax ID"
          field={extracted.buyer.tax_id}
          path="buyer.tax_id"
          onSave={onSave}
        />
        <FieldRow
          label="Address"
          field={extracted.buyer.address}
          path="buyer.address"
          onSave={onSave}
        />
      </Section>

      <Section title="Invoice">
        <FieldRow
          label="Number"
          field={extracted.invoice.invoice_number}
          path="invoice.invoice_number"
          onSave={onSave}
        />
        <FieldRow
          label="Date"
          field={extracted.invoice.invoice_date}
          path="invoice.invoice_date"
          onSave={onSave}
        />
        <FieldRow
          label="Due Date"
          field={extracted.invoice.due_date}
          path="invoice.due_date"
          onSave={onSave}
        />
        <FieldRow
          label="Currency"
          field={extracted.invoice.currency}
          path="invoice.currency"
          onSave={onSave}
        />
        <FieldRow
          label="Payment Method"
          field={extracted.invoice.payment_method}
          path="invoice.payment_method"
          onSave={onSave}
        />
        <FieldRow
          label="Payment Terms"
          field={extracted.invoice.payment_terms}
          path="invoice.payment_terms"
          onSave={onSave}
        />
        <FieldRow
          label="PO Reference"
          field={extracted.invoice.purchase_order_ref}
          path="invoice.purchase_order_ref"
          onSave={onSave}
        />
      </Section>

      <Section title="Line items">
        {lineItems.length === 0 ? (
          <div className="text-sm text-slate-500">No line items extracted.</div>
        ) : (
          <div className="space-y-3">
            {lineItems.map((li, idx) => (
              <div key={idx} className="border border-slate-200 rounded p-2 space-y-1">
                <div className="text-xs text-slate-500">Line {li.line_number ?? idx + 1}</div>
                <FieldRow
                  label="Description"
                  field={li.description}
                  path={`line_items.${idx}.description`}
                  onSave={onSave}
                />
                <div className="grid grid-cols-2 gap-1">
                  <FieldRow
                    label="Qty"
                    field={li.quantity}
                    path={`line_items.${idx}.quantity`}
                    type="number"
                    onSave={onSave}
                  />
                  <FieldRow
                    label="Unit Price"
                    field={li.unit_price}
                    path={`line_items.${idx}.unit_price`}
                    type="number"
                    onSave={onSave}
                  />
                  <FieldRow
                    label="Tax %"
                    field={li.tax_rate}
                    path={`line_items.${idx}.tax_rate`}
                    type="number"
                    onSave={onSave}
                  />
                  <FieldRow
                    label="Line Total"
                    field={li.line_total}
                    path={`line_items.${idx}.line_total`}
                    type="number"
                    onSave={onSave}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="Totals">
        <FieldRow
          label="Subtotal"
          field={extracted.totals.subtotal}
          path="totals.subtotal"
          type="number"
          onSave={onSave}
        />
        <FieldRow
          label="Total"
          field={extracted.totals.total}
          path="totals.total"
          type="number"
          onSave={onSave}
        />
        <FieldRow
          label="Withholding"
          field={extracted.totals.withholding_tax}
          path="totals.withholding_tax"
          type="number"
          onSave={onSave}
        />
        {taxBreakdown.length > 0 && (
          <div className="text-xs text-slate-600 mt-2">
            <div className="font-medium uppercase tracking-wide mb-1">Tax breakdown</div>
            <table className="w-full font-mono text-xs">
              <thead>
                <tr className="text-slate-500">
                  <th className="text-left">Type</th>
                  <th className="text-right">Rate</th>
                  <th className="text-right">Base</th>
                  <th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {taxBreakdown.map((t, i) => (
                  <tr key={i}>
                    <td>{t.tax_type}</td>
                    <td className="text-right">{t.rate}%</td>
                    <td className="text-right">{t.base?.toFixed(2)}</td>
                    <td className="text-right">{t.amount?.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {extracted.spain_tax && (
        <Section title="Spain tax">
          <div className="text-sm space-y-1 px-3 py-2 border border-slate-200 rounded bg-white">
            <Row label="Factura type" value={extracted.spain_tax.factura_type ?? "—"} />
            <Row label="SII clave régimen" value={extracted.spain_tax.sii_clave_regimen ?? "—"} />
            <Row
              label="IRPF"
              value={
                extracted.spain_tax.irpf_retention?.rate
                  ? `${extracted.spain_tax.irpf_retention.rate}% (${extracted.spain_tax.irpf_retention.amount ?? 0})`
                  : "—"
              }
            />
            <Row
              label="Recargo equiv."
              value={
                extracted.spain_tax.recargo_equivalencia?.rate
                  ? `${extracted.spain_tax.recargo_equivalencia.rate}%`
                  : "—"
              }
            />
            <Row label="Intra-community" value={extracted.spain_tax.intra_community ? "Yes" : "No"} />
          </div>
        </Section>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-sm font-semibold text-slate-700 uppercase tracking-wide mb-2">
        {title}
      </h2>
      <div className="space-y-1.5">{children}</div>
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-slate-500">{label}</span>
      <span className="font-mono">{value}</span>
    </div>
  );
}
