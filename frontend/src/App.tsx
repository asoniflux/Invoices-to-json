import { Link, Route, Routes } from "react-router-dom";
import UploadPage from "./components/UploadPage";
import DocumentList from "./components/DocumentList";
import DocumentDetail from "./components/DocumentDetail";

export default function App() {
  return (
    <div className="min-h-full flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link to="/" className="text-lg font-semibold text-slate-900">
            InvoiceAI
          </Link>
          <nav className="flex gap-4 text-sm">
            <Link to="/" className="text-slate-600 hover:text-slate-900">
              Upload
            </Link>
            <Link to="/documents" className="text-slate-600 hover:text-slate-900">
              Documents
            </Link>
          </nav>
        </div>
      </header>
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<UploadPage />} />
          <Route path="/documents" element={<DocumentList />} />
          <Route path="/documents/:id" element={<DocumentDetail />} />
        </Routes>
      </main>
    </div>
  );
}
