import { useState, type DragEvent, type ChangeEvent } from "react";
import { useNavigate } from "react-router-dom";
import { uploadDocuments } from "../api";

export default function UploadPage() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  async function handleFiles(files: File[]) {
    if (files.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      await uploadDocuments(files);
      navigate("/documents");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  function onChange(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    handleFiles(files);
  }

  function onDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    handleFiles(files);
  }

  return (
    <div className="max-w-3xl mx-auto px-6 py-12">
      <h1 className="text-2xl font-semibold mb-2">Upload invoices</h1>
      <p className="text-slate-600 mb-8">
        PDF, PNG, JPG, TIFF, or HEIC. Spanish or English. Drop multiple files for batch
        processing.
      </p>

      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        className={`block border-2 border-dashed rounded-lg p-12 text-center cursor-pointer transition ${
          dragOver
            ? "border-blue-500 bg-blue-50"
            : "border-slate-300 bg-white hover:border-slate-400"
        }`}
      >
        <input
          type="file"
          multiple
          accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff,.heic,application/pdf,image/*"
          onChange={onChange}
          disabled={busy}
          className="hidden"
        />
        <div className="text-slate-500">
          {busy ? (
            <span>Uploading…</span>
          ) : (
            <>
              <p className="text-lg text-slate-700 mb-1">Drop files here</p>
              <p className="text-sm">or click to browse</p>
            </>
          )}
        </div>
      </label>

      {error && (
        <div className="mt-4 p-3 rounded border border-red-200 bg-red-50 text-red-800 text-sm">
          {error}
        </div>
      )}
    </div>
  );
}
