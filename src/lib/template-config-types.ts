export interface ColumnConfig {
  label: string
  width: number
  enabled: boolean
}

export interface CustomColumn {
  key: string
  label: string
  width: number
  enabled: boolean
  source: 'text' | 'field'
  value: string
}

export interface TemplateConfig {
  title: string
  company: string
  contact: string
  show_quote_no: boolean
  show_company: boolean
  meta: {
    customer_name: boolean
    created_date: boolean
    valid_until: boolean
    currency: boolean
  }
  columns: Record<string, ColumnConfig>
  custom_columns: CustomColumn[]
  notes: string
}
