export interface Product {
  id: number
  sku: string
  name: string
  category: string
  brand: string
  model: string
  unit: string
  price: number
  cost: number
  description: string
  keywords: string
  tags: string[]
  stock: number
  enabled: boolean
}

export interface TenderDocument {
  id: number
  filename: string
  original_name: string
  file_size: number
  status: string
  error_message: string
  created_at: string
}

export interface RequirementItem {
  id: number
  document_id: number
  name: string
  specification: string
  quantity: number
  unit: string
  category_hint: string
  notes: string
  raw_excerpt: string
}

export interface Alternative {
  product_id: number
  name: string
  sku: string
  confidence: number
}

export interface MatchResult {
  id: number
  session_id: number
  requirement_id: number
  product_id: number | null
  product_name: string
  product_sku: string
  product_model: string
  unit: string
  rank: number
  confidence: number
  match_reason: string
  matched_quantity: number
  unit_price: number
  subtotal: number
  confirmed: boolean
  rejected: boolean
  alternatives: Alternative[]
  requirement_name: string
  requirement_spec: string
}

export interface MatchSession {
  id: number
  document_id: number
  status: string
  method: string
  item_count: number
  matched_count: number
  error_message: string
  created_at: string
  results: MatchResult[]
}

export interface QuoteItem {
  name: string
  specification: string
  model: string
  sku: string
  unit: string
  quantity: number
  unit_price: number
  subtotal: number
  requirement_name: string
  match_confidence: number
  note: string
}

export interface Quote {
  id: number
  quote_no: string
  title: string
  customer_name: string
  session_id: number | null
  document_id: number | null
  items: QuoteItem[]
  subtotal: number
  tax_rate: number
  tax_amount: number
  total: number
  currency: string
  valid_until: string
  notes: string
  company: string
  contact: string
  template_name: string
  pdf_path: string
  created_by: number | null
  status: string
  created_at: string
}

export interface AuthUser {
  id: number
  phone: string
  role: 'admin' | 'user'
  created_at: string | null
  last_login_at: string | null
}

export interface ApiError {
  error: { code: string; message: string; request_id: string; details?: unknown }
}
