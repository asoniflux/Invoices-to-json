export type Tier = "auto" | "review" | "flagged";
export type Status = "processing" | "done" | "error";

export interface DocumentSummary {
  id: string;
  filename: string;
  status: Status;
  tier: Tier | null;
  overall_confidence: number | null;
  approved: boolean;
  created_at: string;
}

export interface DocumentDetail extends DocumentSummary {
  extracted: ExtractedInvoice | null;
  error_message: string | null;
  mime_type: string;
}

export interface Field<T> {
  value: T | null;
  confidence: number;
}

export interface LineItem {
  line_number: number;
  description: Field<string>;
  quantity: Field<number>;
  unit_price: Field<number>;
  tax_rate: Field<number>;
  tax_type: Field<string>;
  line_total: Field<number>;
}

export interface ExtractedInvoice {
  metadata: {
    document_id?: string;
    source_filename?: string;
    input_type?: string;
    language_detected?: string;
    processing_timestamp?: string;
    overall_confidence?: number;
    confidence_tier?: Tier;
  };
  supplier: Record<string, Field<string>>;
  buyer: Record<string, Field<string>>;
  invoice: Record<string, Field<string>>;
  line_items: LineItem[];
  totals: {
    subtotal: Field<number>;
    tax_breakdown: Array<{
      tax_type: string;
      rate: number;
      base: number;
      amount: number;
      confidence: number;
    }>;
    total: Field<number>;
    withholding_tax: Field<number>;
    withholding_rate: Field<number>;
  };
  spain_tax: {
    factura_type: string | null;
    sii_clave_regimen: string | null;
    irpf_retention: { rate: number | null; amount: number | null; confidence: number };
    recargo_equivalencia: { rate: number | null; amount: number | null; confidence: number };
    intra_community: boolean;
  };
}

export interface FieldUpdate {
  path: string;
  value: string | number | null;
}
