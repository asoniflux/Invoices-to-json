import type { DocumentDetail, DocumentSummary, FieldUpdate } from "./types";

const BASE = "/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, init);
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`${res.status} ${res.statusText}: ${text}`);
  }
  return (await res.json()) as T;
}

export function listDocuments(): Promise<DocumentSummary[]> {
  return request("/documents");
}

export function getDocument(id: string): Promise<DocumentDetail> {
  return request(`/documents/${id}`);
}

export async function uploadDocuments(files: File[]): Promise<DocumentSummary[]> {
  const form = new FormData();
  for (const f of files) form.append("files", f);
  const res = await fetch(`${BASE}/documents`, { method: "POST", body: form });
  if (!res.ok) throw new Error(`Upload failed: ${res.status} ${await res.text()}`);
  return (await res.json()) as DocumentSummary[];
}

export function patchDocument(id: string, fields: FieldUpdate[]): Promise<DocumentDetail> {
  return request(`/documents/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fields }),
  });
}

export function approveDocument(id: string): Promise<DocumentDetail> {
  return request(`/documents/${id}/approve`, { method: "POST" });
}

export function deleteDocument(id: string): Promise<void> {
  return request(`/documents/${id}`, { method: "DELETE" });
}

export function fileUrl(id: string): string {
  return `${BASE}/documents/${id}/file`;
}

export function jsonDownloadUrl(id: string): string {
  return `${BASE}/documents/${id}/json`;
}
