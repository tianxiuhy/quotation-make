'use client'

import { useEffect, useState } from 'react'
import { api, BASE_URL } from '@/lib/api-client'
import type { AuthUser } from '@/types'
import type { TemplateConfig } from '@/lib/template-config-types'
import { NoticeBar, ConfirmDialog } from '@/components/ui/Feedback'

interface TemplateSummary {
  id: number
  title: string
  is_active: boolean
  created_by: number | null
  created_at: string | null
  updated_at: string | null
}

const QUOTE_FIELD_OPTIONS = [
  ['quote_no', '报价单号'], ['customer_name', '客户名称'], ['created_date', '报价日期'],
  ['valid_until', '有效期至'], ['currency', '币种'], ['company', '公司'],
  ['contact', '联系方式'], ['subtotal', '小计'], ['tax_amount', '税额'],
  ['total', '合计'], ['notes', '备注'],
] as const

const COLUMN_LABELS: Record<string, string> = {
  no: '序号', name: '产品名称', spec: '规格 / 型号', unit: '单位',
  qty: '数量', price: '单价', subtotal: '小计',
}

export function TemplateEditor({ currentUser }: { currentUser: AuthUser }) {
  const [templates, setTemplates] = useState<TemplateSummary[]>([])
  const [currentId, setCurrentId] = useState<number | null>(null)
  const [cfg, setCfg] = useState<TemplateConfig | null>(null)
  const [preview, setPreview] = useState('')
  const [loading, setLoading] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [copyCurrent, setCopyCurrent] = useState(false)
  const [deletingId, setDeletingId] = useState<number | null>(null)

  const isAdmin = currentUser.role === 'admin'
  function canManageTemplate(t?: TemplateSummary): boolean {
    if (!t) return false
    return isAdmin || Number(t.created_by || 0) === Number(currentUser.id)
  }
  const currentTemplate = templates.find((t) => t.id === currentId)
  const canManageCurrent = canManageTemplate(currentTemplate)

  async function loadList() {
    const list = await api.get<TemplateSummary[]>('/templates/store')
    setTemplates(list)
    return list
  }

  async function selectTemplate(id: number) {
    setError('')
    const next = await api.get<TemplateConfig>(`/templates/config?id=${id}`)
    setCurrentId(id)
    setCfg(next)
  }

  useEffect(() => {
    loadList()
      .then((list) => {
        const active = list.find((t) => t.is_active) || list[0]
        if (active) return selectTemplate(active.id)
      })
      .catch((e) => setError(e instanceof Error ? e.message : '加载模板列表失败'))
  }, [])

  async function refreshPreview(next: TemplateConfig) {
    try {
      const res = await fetch(`${BASE_URL}/templates/preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cfg: next }),
      })
      if (res.ok) setPreview(await res.text())
    } catch {
      // 预览失败不影响编辑
    }
  }

  useEffect(() => { if (cfg) void refreshPreview(cfg) }, [cfg])

  function update(patch: Partial<TemplateConfig>) {
    if (!cfg) return
    const next = { ...cfg, ...patch }
    setCfg(next)
    setSaved(false)
    void refreshPreview(next)
  }

  function updateColumn(key: string, patch: Partial<TemplateConfig['columns'][string]>) {
    if (!cfg) return
    update({ columns: { ...cfg.columns, [key]: { ...cfg.columns[key], ...patch } } })
  }

  function addCustomColumn() {
    if (!cfg) return
    const key = `custom_${Date.now()}`
    update({
      custom_columns: [
        ...(cfg.custom_columns || []),
        { key, label: '新列', width: 10, enabled: true, source: 'text', value: '' },
      ],
    })
  }

  function updateCustomColumn(key: string, patch: Partial<TemplateConfig['custom_columns'][number]>) {
    if (!cfg) return
    update({
      custom_columns: (cfg.custom_columns || []).map((c) => (c.key === key ? { ...c, ...patch } : c)),
    })
  }

  function removeCustomColumn(key: string) {
    if (!cfg) return
    update({ custom_columns: (cfg.custom_columns || []).filter((c) => c.key !== key) })
  }

  async function save() {
    if (!cfg || !canManageCurrent) return
    setLoading(true); setError('')
    try {
      const result = await api.put<TemplateConfig>('/templates/config', { ...cfg, template_id: currentId })
      setCfg(result)
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
      await loadList()
      await refreshPreview(result)
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败')
    } finally { setLoading(false) }
  }

  async function create() {
    const title = newTitle.trim() || (cfg ? `${cfg.title} 副本` : '')
    if (!title) { setError('请输入新的报价单标题'); return }
    setLoading(true); setError('')
    try {
      const created = await api.post<TemplateSummary>('/templates/store', {
        title,
        // 勾选才复制当前模板配置；默认创建独立空白模板
        ...(copyCurrent && currentId ? { copy_from: currentId } : {}),
      })
      setNewTitle(''); setCopyCurrent(false)
      await loadList()
      await selectTemplate(created.id)
      setSaved(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : '新建模板失败')
    } finally { setLoading(false) }
  }

  async function activate(id: number) {
    if (!canManageTemplate(templates.find((t) => t.id === id))) return
    setLoading(true); setError('')
    try {
      await api.put('/templates/store/' + id, {})
      await loadList()
    } catch (e) {
      setError(e instanceof Error ? e.message : '切换模板失败')
    } finally { setLoading(false) }
  }

  async function remove(id: number) {
    if (!canManageTemplate(templates.find((t) => t.id === id))) return
    setLoading(true); setError('')
    try {
      await api.delete('/templates/store/' + id)
      const list = await loadList()
      if (id === currentId) {
        const next = list.find((t) => t.is_active) || list[0]
        if (next) await selectTemplate(next.id)
        else setCfg(null)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '删除模板失败')
    } finally { setLoading(false); setDeletingId(null) }
  }

  if (!cfg) return <main className="main"><section className="card"><h2>报价单模板</h2><p className="muted">加载模板配置…</p>{error && <NoticeBar kind="error" onClose={() => setError('')}>{error}</NoticeBar>}</section></main>

  return (
    <main className="main">
      <section className="card">
        <div className="card-header">
          <div>
            <h2>报价单模板</h2>
            <p className="muted">调整标题、字段与表格列；右侧实时预览。保存后生成的新报价单即使用此格式。</p>
          </div>
          <div className="btn-group">
            <button className="btn btn-primary" onClick={() => void save()} disabled={loading || !canManageCurrent}>
              {loading ? '处理中…' : saved ? '✓ 已保存' : '保存模板'}
            </button>
          </div>
        </div>
        {!canManageCurrent && (
          <NoticeBar kind="info" onClose={() => {}}>他人创建的模板仅供使用，不能修改或删除。你可以新建自己的模板。</NoticeBar>
        )}
        {error && <NoticeBar kind="error" onClose={() => setError('')}>{error}</NoticeBar>}

        <div className="template-store-bar">
          <strong>模板列表</strong>
          <div className="template-chips">
            {templates.map((t) => (
              <span key={t.id} className={'template-chip' + (t.id === currentId ? ' template-chip-active' : '')}>
                <button className="chip-name" onClick={() => void selectTemplate(t.id)}>{t.title}</button>
                {t.is_active && <span className="badge badge-green">使用中</span>}
                {!t.is_active && canManageTemplate(t) && <button className="chip-action" title="设为当前模板" onClick={() => void activate(t.id)}>启用</button>}
                {canManageTemplate(t) && <button className="chip-action" title="删除模板" onClick={() => setDeletingId(t.id)}>×</button>}
              </span>
            ))}
          </div>
          <div className="template-create-row">
            <input
              value={newTitle}
              placeholder="新模板标题（留空则自动命名）"
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void create() }}
            />
            <label className="copy-current-label">
              <input type="checkbox" checked={copyCurrent} onChange={(e) => setCopyCurrent(e.target.checked)} />
              复制当前模板配置
            </label>
            <button className="btn btn-sm" onClick={() => void create()} disabled={loading}>+ 新建模板</button>
          </div>
          <p className="muted">默认创建独立空白模板（不含其它模板的自定义列和字段）；勾选「复制当前模板配置」才会沿用当前模板的表格列与基础字段。标题即报价单标题，不能重复，重复时提示「报价单已存在，请重新命名」。</p>
        </div>

        <div className="template-layout">
          <fieldset className="template-form" disabled={!canManageCurrent}>
            <h3>基本信息</h3>
            <div className="form-grid">
              <label>报价单标题<input value={cfg.title} onChange={(e) => update({ title: e.target.value })} /></label>
              <label>默认公司名<input value={cfg.company} onChange={(e) => update({ company: e.target.value })} /></label>
              <label>默认联系方式<input value={cfg.contact} onChange={(e) => update({ contact: e.target.value })} placeholder="电话 / 邮箱" /></label>
            </div>
            <div className="toggle-row">
              <label><input type="checkbox" checked={cfg.show_quote_no} onChange={(e) => update({ show_quote_no: e.target.checked })} /> 显示报价单号</label>
              <label><input type="checkbox" checked={cfg.show_company} onChange={(e) => update({ show_company: e.target.checked })} /> 显示公司 / 联系方式</label>
            </div>

            <h3>表单字段</h3>
            <p className="muted">勾选需要在报价单上显示的字段。</p>
            <div className="toggle-grid">
              {([
                ['customer_name', '客户名称'], ['created_date', '报价日期'],
                ['valid_until', '有效期至'], ['currency', '币种'],
              ] as const).map(([key, label]) => (
                <label key={key}>
                  <input type="checkbox" checked={cfg.meta[key]} onChange={(e) => update({ meta: { ...cfg.meta, [key]: e.target.checked } })} />
                  {label}
                </label>
              ))}
            </div>

            <h3>产品表格列</h3>
            <p className="muted">可增减列、修改列名和列宽（百分比）。取消勾选即从报价单中移除该列。</p>
            <table className="data-table column-table">
              <thead><tr><th>显示</th><th>列标识</th><th>列名</th><th>宽度 %</th></tr></thead>
              <tbody>
                {Object.entries(cfg.columns).map(([key, col]) => (
                  <tr key={key}>
                    <td><input type="checkbox" checked={col.enabled} onChange={(e) => updateColumn(key, { enabled: e.target.checked })} /></td>
                    <td>{COLUMN_LABELS[key] || key}</td>
                    <td><input value={col.label} onChange={(e) => updateColumn(key, { label: e.target.value })} /></td>
                    <td><input type="number" className="num" min="1" max="100" value={col.width} onChange={(e) => updateColumn(key, { width: Number(e.target.value) })} /></td>
                  </tr>
                ))}
              </tbody>
            </table>

            <h3>自定义列</h3>
            <p className="muted">例如新增「报价期」列：可填固定文本，或取报价单字段的值。</p>
            {(cfg.custom_columns || []).map((col) => (
              <div className="custom-column-row" key={col.key}>
                <label className="cc-check"><input type="checkbox" checked={col.enabled} onChange={(e) => updateCustomColumn(col.key, { enabled: e.target.checked })} /></label>
                <input className="cc-label" value={col.label} placeholder="列名" onChange={(e) => updateCustomColumn(col.key, { label: e.target.value })} />
                <select className="cc-source" value={col.source} onChange={(e) => updateCustomColumn(col.key, { source: e.target.value as 'text' | 'field' })}>
                  <option value="text">固定文本</option>
                  <option value="field">报价单字段</option>
                </select>
                {col.source === 'text' ? (
                  <input className="cc-value" value={col.value} placeholder="如：30天" onChange={(e) => updateCustomColumn(col.key, { value: e.target.value })} />
                ) : (
                  <select className="cc-value" value={col.value} onChange={(e) => updateCustomColumn(col.key, { value: e.target.value })}>
                    <option value="">选择字段…</option>
                    {QUOTE_FIELD_OPTIONS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                  </select>
                )}
                <input className="cc-width" type="number" min="1" max="100" value={col.width} onChange={(e) => updateCustomColumn(col.key, { width: Number(e.target.value) })} />
                <button className="icon-btn" onClick={() => removeCustomColumn(col.key)} title="删除此列">×</button>
              </div>
            ))}
            <button className="btn btn-sm" onClick={addCustomColumn} style={{ marginTop: 8 }}>+ 新增自定义列</button>

            <h3>备注与条款</h3>
            <textarea rows={4} value={cfg.notes} onChange={(e) => update({ notes: e.target.value })} style={{ width: '100%', padding: 10, border: '1px solid var(--border)', borderRadius: 6 }} />
            <p className="muted" style={{ marginTop: 8 }}>提示：底层 HTML 皮肤在 <code>data/templates/default.html</code>，可进一步调整样式。</p>
          </fieldset>

          <div className="template-preview">
            <div className="preview-title">实时预览 <span className="badge badge-gray">示例数据</span></div>
            <iframe title="报价单模板预览" srcDoc={preview} sandbox="" />
          </div>
        </div>
      </section>
      <ConfirmDialog
        open={deletingId !== null}
        title="删除报价单模板"
        message="确定删除这个报价单模板吗？此操作不可恢复。"
        confirmText="删除"
        danger
        onConfirm={() => { if (deletingId !== null) void remove(deletingId) }}
        onClose={() => setDeletingId(null)}
      />
    </main>
  )
}
