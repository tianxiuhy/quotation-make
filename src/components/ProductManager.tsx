'use client'

import { useEffect, useState } from 'react'
import { api } from '@/lib/api-client'
import type { Product } from '@/types'
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField,
  FormControlLabel, Checkbox,
} from '@mui/material'
import { NoticeBar, ConfirmDialog } from '@/components/ui/Feedback'

export function ProductManager({ canManage = false }: { canManage?: boolean }) {
  const [products, setProducts] = useState<Product[]>([])
  const [total, setTotal] = useState(0)
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [error, setError] = useState('')
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState<{ created: number; updated: number; skipped: number; errors: string[] } | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const pageSize = 20

  interface ImportResult { created: number; updated: number; skipped: number; errors: string[] }

  async function importFile(file: File) {
    setImporting(true); setError(''); setImportResult(null)
    try {
      const res = await api.upload<ImportResult>('/products/import', file)
      setImportResult(res)
      await load()
    } catch (e) { setError(e instanceof Error ? e.message : '导入失败') }
    finally { setImporting(false) }
  }

  function downloadTemplate() {
    const link = window.document.createElement('a')
    link.href = api.downloadUrl('/products/import')
    link.download = '产品库导入模板.xlsx'
    link.click()
  }

  async function load() {
    setLoading(true)
    try {
      const res = await api.get<{ items: Product[]; total: number }>(
        `/products?page=${page}&page_size=${pageSize}&keyword=${encodeURIComponent(keyword)}`
      )
      setProducts(res.items); setTotal(res.total)
    } catch (e) { setError(e instanceof Error ? e.message : '加载失败') } finally { setLoading(false) }
  }

  useEffect(() => { void load() }, [page, keyword])

  async function save(data: Partial<Product>) {
    try {
      if (editing) await api.put(`/products/${editing.id}`, data)
      else await api.post('/products', data)
      setShowForm(false); setEditing(null); await load()
    } catch (e) { setError(e instanceof Error ? e.message : '保存失败') }
  }

  async function remove(id: number) {
    try { await api.delete(`/products/${id}`); await load() }
    catch (e) { setError(e instanceof Error ? e.message : '删除失败') }
    finally { setDeletingId(null) }
  }

  return (
    <main className="main">
      <section className="card">
        <div className="card-header">
          <div>
            <h2>产品库 <span className="count">{total}</span></h2>
            <p className="muted">管理用于智能匹配的产品数据，报价单将引用此处的名称、型号与单价。</p>
          </div>
          <div className="btn-group">
            <button className="btn" onClick={downloadTemplate}>↓ 下载导入模板</button>
            {canManage && (
              <>
                <label className="btn" style={{ cursor: importing ? 'wait' : 'pointer', opacity: importing ? 0.6 : 1 }}>
                  {importing ? '导入中…' : '↑ Excel 批量导入'}
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv,.json"
                    style={{ display: 'none' }}
                    disabled={importing}
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) void importFile(f); e.target.value = '' }}
                  />
                </label>
                <button className="btn btn-primary" onClick={() => { setEditing(null); setShowForm(true) }}>+ 新增产品</button>
              </>
            )}
          </div>
        </div>
        {error && <NoticeBar kind="error" onClose={() => setError('')}>{error}</NoticeBar>}
        {importResult && (
          <NoticeBar kind="info" onClose={() => setImportResult(null)}>
            导入完成：新增 {importResult.created} 条，更新 {importResult.updated} 条，跳过 {importResult.skipped} 条
            {importResult.errors.length > 0 && <div style={{ marginTop: 6, fontSize: 12 }}>问题行：{importResult.errors.slice(0, 5).join('；')}</div>}
          </NoticeBar>
        )}
        <div className="toolbar">
          <input placeholder="搜索名称 / 编码 / 分类…" value={keyword} onChange={(e) => { setKeyword(e.target.value); setPage(1) }} />
        </div>
        <table className="data-table">
          <thead><tr><th>编码</th><th>名称</th><th>分类</th><th>品牌</th><th>型号</th><th>单位</th><th className="num">单价</th><th>状态</th>{canManage && <th></th>}</tr></thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id}>
                <td className="cell-mono">{p.sku}</td>
                <td>{p.name}</td>
                <td>{p.category}</td>
                <td>{p.brand}</td>
                <td className="cell-spec">{p.model}</td>
                <td>{p.unit}</td>
                <td className="num">¥{p.price.toLocaleString()}</td>
                <td><span className={`badge ${p.enabled ? 'badge-green' : 'badge-gray'}`}>{p.enabled ? '启用' : '停用'}</span></td>
                {canManage && (
                  <td className="row-actions">
                    <button className="icon-btn" onClick={() => { setEditing(p); setShowForm(true) }} title="编辑">✎</button>
                    <button className="icon-btn" onClick={() => setDeletingId(p.id)} title="删除">×</button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="pagination">
          <button className="btn btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>上一页</button>
          <span>第 {page} / {Math.max(1, Math.ceil(total / pageSize))} 页</span>
          <button className="btn btn-sm" disabled={page >= Math.ceil(total / pageSize)} onClick={() => setPage(page + 1)}>下一页</button>
        </div>
      </section>

      {showForm && (
        <ProductForm
          product={editing}
          onSave={(data) => void save(data)}
          onClose={() => { setShowForm(false); setEditing(null) }}
        />
      )}
      <ConfirmDialog
        open={deletingId !== null}
        title="删除产品"
        message="确定删除该产品？此操作不可恢复。"
        confirmText="删除"
        danger
        onConfirm={() => { if (deletingId !== null) void remove(deletingId) }}
        onClose={() => setDeletingId(null)}
      />
    </main>
  )
}

function ProductForm({ product, onSave, onClose }: {
  product: Product | null
  onSave: (data: Partial<Product>) => void
  onClose: () => void
}) {
  const [form, setForm] = useState({
    sku: product?.sku || '',
    name: product?.name || '',
    category: product?.category || '',
    brand: product?.brand || '',
    model: product?.model || '',
    unit: product?.unit || '个',
    price: product?.price ?? 0,
    description: product?.description || '',
    keywords: product?.keywords || '',
    enabled: product?.enabled ?? true,
  })

  const field = (key: keyof typeof form, label: string, opts: { required?: boolean; disabled?: boolean; placeholder?: string; multiline?: boolean; number?: boolean; span?: boolean } = {}) => (
    <TextField
      key={key}
      label={label}
      value={form[key]}
      onChange={(e) => setForm({ ...form, [key]: opts.number ? Number(e.target.value) : e.target.value })}
      disabled={opts.disabled}
      placeholder={opts.placeholder}
      required={opts.required}
      multiline={opts.multiline}
      minRows={opts.multiline ? 3 : undefined}
      type={opts.number ? 'number' : undefined}
      fullWidth
      sx={{ gridColumn: opts.span ? 'span 2' : undefined }}
    />
  )

  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ pb: 1 }}>{product ? '编辑产品' : '新增产品'}</DialogTitle>
      <DialogContent>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, paddingTop: 8 }}>
          {field('sku', '产品编码', { required: true, disabled: !!product })}
          {field('name', '产品名称', { required: true })}
          {field('category', '分类')}
          {field('brand', '品牌')}
          {field('model', '型号规格')}
          {field('unit', '单位')}
          {field('price', '单价 (¥)', { number: true })}
          {field('keywords', '检索关键词', { placeholder: '逗号分隔，如：笔记本,电脑,办公' })}
          {field('description', '产品描述 / 技术参数', { multiline: true, span: true })}
          <FormControlLabel
            control={<Checkbox checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} />}
            label="启用此产品"
            sx={{ gridColumn: 'span 2' }}
          />
        </div>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} color="inherit">取消</Button>
        <Button onClick={() => onSave(form)} variant="contained" disabled={!form.sku || !form.name}>保存</Button>
      </DialogActions>
    </Dialog>
  )
}
