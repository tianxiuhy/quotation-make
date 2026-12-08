'use client'

import { useEffect, useState } from 'react'
import { api, ApiClientError } from '@/lib/api-client'
import type {
  AuthUser, Product, TenderDocument, RequirementItem, MatchSession, MatchResult,
  Quote, QuoteItem,
} from '@/types'
import { Login } from '@/components/Login'
import { ProductManager } from '@/components/ProductManager'
import { QuoteHistory } from '@/components/QuoteHistory'
import { TemplateEditor } from '@/components/TemplateEditor'
import {
  Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions,
  Button, Radio, RadioGroup, FormControlLabel, Chip, Alert, CircularProgress,
} from '@mui/material'
import { NoticeBar } from '@/components/ui/Feedback'


type Step = 1 | 2 | 3 | 4

const stepLabels: Record<Step, string> = {
  1: '上传采购需求',
  2: '需求项确认',
  3: '智能匹配复核',
  4: '生成报价单',
}

function money(n: number, currency = '¥') {
  return `${currency}${Number(n || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function App() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null)
  const [authChecking, setAuthChecking] = useState(true)

  const [view, setView] = useState<'workflow' | 'products' | 'history' | 'template'>('workflow')
  const [step, setStep] = useState<Step>(1)

  const [document, setDocument] = useState<TenderDocument | null>(null)
  const [requirements, setRequirements] = useState<RequirementItem[]>([])
  const [session, setSession] = useState<MatchSession | null>(null)
  const [quote, setQuote] = useState<Quote | null>(null)
  // 标记详情页来源：历史查看时无匹配会话，不显示「上一步」
  const [quoteFromHistory, setQuoteFromHistory] = useState(false)
  const [products, setProducts] = useState<Product[]>([])

  const [llmEnabled, setLlmEnabled] = useState<boolean | null>(null)
  const [useLlm, setUseLlm] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // 生成报价单前的模板选择
  const [templatePicker, setTemplatePicker] = useState<{ id: number; title: string; isActive: boolean }[] | null>(null)
  const [pickedTemplate, setPickedTemplate] = useState<string>('')

  // 报价单 PDF 预览：当前页面弹窗内嵌 iframe
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)

  // 报价表单
  const [form, setForm] = useState({
    title: '箱包产品报价单',
    customer_name: '',
    tax_rate: 0.13,
    company: '鹏城信息',
    contact: '',
    notes: '',
    template_name: 'default',
    currency: '¥',
  })

  function showError(err: unknown) {
    if (err instanceof ApiClientError) setError(err.message)
    else setError(err instanceof Error ? err.message : '发生未知错误')
  }

  // 启动时恢复登录态
  useEffect(() => {
    let alive = true
    api.get<{ user: AuthUser | null }>('/auth/me')
      .then((res) => { if (alive) setCurrentUser(res.user) })
      .catch(() => { if (alive) setCurrentUser(null) })
      .finally(() => { if (alive) setAuthChecking(false) })
    return () => { alive = false }
  }, [])

  // 登录后探测后端能力（大模型是否可用、模板列表）
  useEffect(() => {
    if (!currentUser) return
    api.get<{ llm_available: boolean; templates: string[] }>('/app-config')
      .then((cfg) => { setLlmEnabled(cfg.llm_available); setUseLlm(cfg.llm_available) })
      .catch(() => {})
  }, [currentUser])

  async function uploadFile(file: File) {
    setLoading(true); setError(''); setNotice('')
    try {
      const doc = await api.upload<TenderDocument>('/documents', file)
      setDocument(doc)
      setNotice(`已上传：${doc.original_name}，正在提取需求项…`)
      const result = await api.post<{ item_count: number; method: string }>(`/documents/${doc.id}/extract`)
      const items = await api.get<RequirementItem[]>(`/documents/${doc.id}/requirements`)
      setRequirements(items)
      setLlmEnabled(result.method === 'llm')
      setNotice(`已提取 ${result.item_count} 条需求项（${result.method === 'llm' ? '大模型提取' : '快速提取，建议复核'}）`)
      setStep(2)
    } catch (err) { showError(err) } finally { setLoading(false) }
  }

  async function updateRequirement(id: number, patch: Partial<RequirementItem>) {
    try {
      const updated = await api.put<RequirementItem>(`/documents/requirements/${id}`, patch)
      setRequirements((prev) => prev.map((r) => (r.id === id ? updated : r)))
    } catch (err) { showError(err) }
  }

  async function removeRequirement(id: number) {
    try {
      await api.delete(`/documents/requirements/${id}`)
      setRequirements((prev) => prev.filter((r) => r.id !== id))
    } catch (err) { showError(err) }
  }

  async function runMatching() {
    if (!document) return
    setLoading(true); setError('')
    try {
      const s = await api.post<MatchSession>('/matching/run', { document_id: document.id, use_llm: useLlm })
      setSession(s)
      setStep(3)
      setNotice(`匹配完成：${s.matched_count}/${s.item_count} 条需求项找到产品`)
    } catch (err) { showError(err) } finally { setLoading(false) }
  }

  async function updateResult(id: number, patch: Partial<MatchResult>) {
    try {
      const updated = await api.put<MatchResult>(`/matching/results/${id}`, patch)
      setSession((prev) => prev ? {
        ...prev,
        results: prev.results.map((r) => (r.id === id ? { ...r, ...updated } : r)),
      } : prev)
    } catch (err) { showError(err) }
  }

  /** 全选/全不选当前会话所有匹配项（rank=1）。 */
  async function toggleAllResults() {
    if (!session) return
    const rows = session.results.filter((r) => r.rank === 1)
    if (!rows.length) return
    const shouldConfirm = !rows.every((r) => r.confirmed && !r.rejected)
    setLoading(true); setError('')
    try {
      const updated = await api.put<MatchResult[]>(`/matching/sessions/${session.id}/results/all`, { confirmed: shouldConfirm })
      const byId = new Map(updated.map((r) => [r.id, r]))
      setSession((prev) => prev ? {
        ...prev,
        results: prev.results.map((r) => {
          const u = byId.get(r.id)
          return u ? { ...r, ...u } : r
        }),
      } : prev)
      setNotice(shouldConfirm ? `已全选 ${rows.length} 项匹配产品` : '已取消全选')
    } catch (err) { showError(err) } finally { setLoading(false) }
  }

  async function loadProductsForSelect() {
    try {
      const res = await api.get<{ items: Product[] }>('/products?page=1&page_size=200&enabled=true')
      setProducts(res.items)
    } catch (err) { showError(err) }
  }

  /** 第三步：先根据会话构造未落库草稿，进入表单让用户补全信息。 */
  async function prepareQuoteDraft(templateTitle: string) {
    if (!session) return
    setLoading(true); setError('')
    try {
      const draft = await api.post<Quote>('/quotes/draft', {
        session_id: session.id, ...form, template_name: templateTitle,
      })
      setQuote(draft)
      setQuoteFromHistory(false)
      setStep(4)
      setTemplatePicker(null)
      setNotice(`已选择模板：${templateTitle}，请补全信息后点击「确认生成报价单」`)
    } catch (err) { showError(err) } finally { setLoading(false) }
  }

  /** 点击生成报价单：先取模板列表，多个弹窗选择，仅一个则直接进入填写。 */
  async function generateQuote() {
    if (!session) return
    setError('')
    try {
      const list = await api.get<{ id: number; title: string; isActive: boolean }[]>('/templates/store')
      if (!list.length) { showError('没有可用的报价单模板，请先在「报价单模板」中创建'); return }
      if (list.length === 1) { await prepareQuoteDraft(list[0].title); return }
      const active = list.find((t) => t.isActive)
      setPickedTemplate(active?.title || list[0].title)
      setTemplatePicker(list)
    } catch (err) { showError(err) }
  }

  /** 第四步：用户填完信息后真正落库生成报价单。 */
  async function finalizeQuote() {
    if (!quote || quote.id !== 0) return
    setLoading(true); setError('')
    try {
      const created = await api.post<Quote>('/quotes', {
        title: quote.title, customer_name: quote.customer_name, session_id: quote.session_id,
        document_id: quote.document_id, items: quote.items, tax_rate: quote.tax_rate,
        currency: quote.currency, valid_until: quote.valid_until, notes: quote.notes,
        company: quote.company, contact: quote.contact, template_name: quote.template_name,
      })
      setQuote(created)
      setQuoteFromHistory(false)
      setNotice('报价单已生成，可预览或下载 PDF')
    } catch (err) { showError(err) } finally { setLoading(false) }
  }

  function recalcLocal(q: Quote): Pick<Quote, 'subtotal' | 'tax_amount' | 'total'> {
    const subtotal = Math.round(q.items.reduce((s, i) => s + (Number(i.subtotal) || 0), 0) * 100) / 100
    const tax_amount = Math.round(subtotal * (Number(q.tax_rate) || 0) * 100) / 100
    return { subtotal, tax_amount, total: Math.round((subtotal + tax_amount) * 100) / 100 }
  }

  async function updateQuoteField(patch: Partial<Quote>) {
    if (!quote) return
    const next = { ...quote, ...patch }
    setQuote({ ...next, ...recalcLocal(next) })
    // 草稿（id=0）只改本地，最终由「确认生成报价单」一次性落库。
    if (next.id === 0) return
    try {
      const updated = await api.put<Quote>(`/quotes/${next.id}`, patch)
      setQuote(updated)
    } catch (err) { showError(err) }
  }

  function updateQuoteItem(index: number, patch: Partial<QuoteItem>) {
    if (!quote) return
    const items = quote.items.map((it, i) => {
      if (i !== index) return it
      const next = { ...it, ...patch }
      next.subtotal = Math.round(next.unit_price * next.quantity * 100) / 100
      return next
    })
    const next = { ...quote, items }
    setQuote({ ...next, ...recalcLocal(next) })
    if (next.id === 0) return
    void api.put<Quote>(`/quotes/${next.id}`, { items }).then((updated) => {
      setQuote(updated)
    }).catch(showError)
  }

  /** 预览/下载前把当前表单全量保存，避免 blur 异步保存与 PDF 生成竞态。 */
  async function ensureQuoteSaved(): Promise<Quote | null> {
    if (!quote || quote.id === 0) return null
    try {
      const updated = await api.put<Quote>(`/quotes/${quote.id}`, {
        title: quote.title, customer_name: quote.customer_name, tax_rate: quote.tax_rate,
        currency: quote.currency, valid_until: quote.valid_until, notes: quote.notes,
        company: quote.company, contact: quote.contact, template_name: quote.template_name,
        items: quote.items,
      })
      setQuote(updated)
      return updated
    } catch (err) { showError(err); return null }
  }

  async function openPreview() {
    const saved = await ensureQuoteSaved()
    if (!saved) return
    setPreviewLoading(true)
    setPreviewUrl(`${api.downloadUrl(`/quotes/${saved.id}/pdf`)}?t=${Date.now()}#toolbar=0&navpanes=0`)
  }

  async function downloadPdf() {
    const saved = await ensureQuoteSaved()
    if (!saved) return
    const url = api.downloadUrl(`/quotes/${saved.id}/download?t=${Date.now()}`)
    const link = window.document.createElement('a')
    link.href = url; link.download = `${saved.quote_no}.pdf`; link.click()
  }

  function resetWorkflow() {
    setView('workflow'); setStep(1)
    setDocument(null); setRequirements([]); setSession(null); setQuote(null); setQuoteFromHistory(false)
    setError(''); setNotice('')
  }

  async function logout() {
    try { await api.post('/auth/logout') } catch { /* 忽略登出接口异常，本地状态仍清空 */ }
    setCurrentUser(null)
    resetWorkflow()
  }

  if (authChecking) {
    return (
      <div className="auth-page">
        <CircularProgress size={34} />
      </div>
    )
  }
  if (!currentUser) return <Login onLogin={setCurrentUser} />

  const confirmedResults = session?.results.filter((r) => r.confirmed && !r.rejected && r.rank === 1) || []
  const rankOneResults = session?.results.filter((r) => r.rank === 1) || []
  const allSelected = rankOneResults.length > 0 && rankOneResults.every((r) => r.confirmed && !r.rejected)

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand" onClick={resetWorkflow}>
          <span className="brand-mark">报</span>
          <span>箱包报价系统</span>
        </div>
        <nav>
          <button className={view === 'workflow' ? 'nav-active' : ''} onClick={() => setView('workflow')}>生成报价</button>
          <button className={view === 'products' ? 'nav-active' : ''} onClick={() => setView('products')}>产品库</button>
          <button className={view === 'history' ? 'nav-active' : ''} onClick={() => setView('history')}>报价单历史</button>
          <button className={view === 'template' ? 'nav-active' : ''} onClick={() => setView('template')}>报价单模板</button>
        </nav>
        <div className="user-chip">
          <Chip
            size="small"
            label={`${currentUser.phone} · ${currentUser.role === 'admin' ? '管理员' : '子用户'}`}
            color={currentUser.role === 'admin' ? 'primary' : 'default'}
            variant="outlined"
          />
          <Button size="small" color="inherit" onClick={() => void logout()}>退出</Button>
        </div>
      </header>

      {error && <NoticeBar kind="error" onClose={() => setError('')}>{error}</NoticeBar>}
      {notice && <NoticeBar kind="info" onClose={() => setNotice('')}>{notice}</NoticeBar>}

      {view === 'products' && <ProductManager canManage={currentUser.role === 'admin'} />}
      {view === 'history' && <QuoteHistory onOpen={(q) => { setQuote(q); setQuoteFromHistory(true); setView('workflow'); setStep(4) }} />}
      {view === 'template' && <TemplateEditor currentUser={currentUser} />}

      {view === 'workflow' && (
        <main className="main">
          <div className="steps">
            {([1, 2, 3, 4] as Step[]).map((s) => (
              <div key={s} className={`step ${s === step ? 'step-active' : ''} ${s < step ? 'step-done' : ''}`}>
                <span className="step-num">{s < step ? '✓' : s}</span>
                <span className="step-label">{stepLabels[s]}</span>
                {s < 4 && <span className="step-line" aria-hidden="true" />}
              </div>
            ))}
          </div>

          {/* Step 1: 上传 */}
          {step === 1 && (
            <section className="card">
              <h2>上传采购需求</h2>
              <p className="muted">支持 PDF、Word、Excel、TXT、Markdown 格式，系统将自动解析并提取产品需求。</p>
              <label className={`upload-zone ${loading ? 'uploading' : ''}`}>
                <input
                  type="file"
                  accept=".pdf,.docx,.doc,.xlsx,.xls,.txt,.md"
                  disabled={loading}
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadFile(f) }}
                />
                <div className="upload-icon">↑</div>
                <div className="upload-title">{loading ? '处理中…' : '点击选择采购需求文件'}</div>
                <div className="upload-sub">或拖拽文件到此处 · 单个文件最大 50MB</div>
              </label>
              {document && (
                <div className="doc-info">
                  <span className="badge badge-green">已上传</span>
                  <strong>{document.original_name}</strong>
                  <span className="muted">{(document.file_size / 1024).toFixed(1)} KB</span>
                  <button className="btn btn-sm" onClick={() => setStep(2)}>查看需求项 →</button>
                </div>
              )}
            </section>
          )}

          {/* Step 2: 需求项 */}
          {step === 2 && (
            <section className="card">
              <div className="card-header">
                <div>
                  <h2>需求项确认 <span className="count">{requirements.length}</span></h2>
                  <p className="muted">可编辑、增删需求项，确认无误后进行智能匹配。</p>
                </div>
                <div className="btn-group">
                  <button className="btn" onClick={() => setStep(1)}>← 上一步</button>
                  <button className="btn btn-primary" onClick={() => void runMatching()} disabled={loading || !requirements.length}>
                    {loading ? '匹配中…' : '开始智能匹配 →'}
                  </button>
                </div>
              </div>
              {llmEnabled === false && (
                <Alert severity="warning" sx={{ borderRadius: 2.5, mb: 2 }}>当前未配置大模型密钥，使用快速提取模式。如需更精准的需求识别，请在后端 .env 中配置 LLM_API_KEY。</Alert>
              )}
              <table className="data-table">
                <thead><tr><th>产品名称</th><th>规格要求</th><th>数量</th><th>单位</th><th>备注</th><th></th></tr></thead>
                <tbody>
                  {requirements.map((r) => (
                    <tr key={r.id}>
                      <td><input value={r.name} onChange={(e) => setRequirements((p) => p.map((x) => x.id === r.id ? { ...x, name: e.target.value } : x))} onBlur={(e) => void updateRequirement(r.id, { name: e.target.value })} /></td>
                      <td><input value={r.specification} onChange={(e) => setRequirements((p) => p.map((x) => x.id === r.id ? { ...x, specification: e.target.value } : x))} onBlur={(e) => void updateRequirement(r.id, { specification: e.target.value })} /></td>
                      <td><input type="number" className="num" value={r.quantity} onChange={(e) => setRequirements((p) => p.map((x) => x.id === r.id ? { ...x, quantity: Number(e.target.value) } : x))} onBlur={(e) => void updateRequirement(r.id, { quantity: Number(e.target.value) })} /></td>
                      <td><input value={r.unit} onChange={(e) => setRequirements((p) => p.map((x) => x.id === r.id ? { ...x, unit: e.target.value } : x))} onBlur={(e) => void updateRequirement(r.id, { unit: e.target.value })} /></td>
                      <td><input value={r.notes} onChange={(e) => setRequirements((p) => p.map((x) => x.id === r.id ? { ...x, notes: e.target.value } : x))} onBlur={(e) => void updateRequirement(r.id, { notes: e.target.value })} /></td>
                      <td><button className="icon-btn" onClick={() => void removeRequirement(r.id)} title="删除">×</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* Step 3: 匹配复核 */}
          {step === 3 && session && (
            <section className="card">
              <div className="card-header">
                <div>
                  <h2>智能匹配复核</h2>
                  <p className="muted">匹配方式：{session.method === 'llm' ? '大模型语义匹配' : '关键词匹配'} · 勾选的产品将进入报价单，低置信度项建议人工核对。</p>
                </div>
                <div className="btn-group">
                  <button className="btn" onClick={() => setStep(2)}>← 上一步</button>
                  <button className="btn" onClick={() => void toggleAllResults()} disabled={loading || !rankOneResults.length}>
                    {allSelected ? '取消全选' : '全选'}
                  </button>
                  <button className="btn btn-primary" onClick={() => void generateQuote()} disabled={loading || !confirmedResults.length}>
                    {loading ? '准备中…' : `填写报价单（${confirmedResults.length} 项）→`}
                  </button>
                </div>
              </div>
              <div className="match-list-head">
                <input
                  type="checkbox"
                  className="select-all-checkbox"
                  checked={allSelected}
                  onChange={() => void toggleAllResults()}
                  disabled={loading || !rankOneResults.length}
                  title={allSelected ? '取消全选' : '全选'}
                />
                <span className="muted">全选 / 取消全选（共 {rankOneResults.length} 项，已选 {confirmedResults.length} 项）</span>
              </div>
              <div className="match-list">
                {session.results.filter((r) => r.rank === 1).map((r) => (
                  <div className={`match-row ${r.confirmed && !r.rejected ? 'match-confirmed' : ''}`} key={r.id}>
                    <div className="match-checkbox">
                      <input
                        type="checkbox"
                        checked={r.confirmed && !r.rejected}
                        onChange={(e) => void updateResult(r.id, { confirmed: e.target.checked, rejected: !e.target.checked })}
                      />
                    </div>
                    <div className="match-req">
                      <div className="match-req-name">{r.requirement_name}</div>
                      {r.requirement_spec && <div className="match-req-spec">{r.requirement_spec}</div>}
                    </div>
                    <div className="match-arrow">→</div>
                    <div className="match-prod">
                      <select
                        value={r.product_id ?? ''}
                        onFocus={() => void loadProductsForSelect()}
                        onChange={(e) => void updateResult(r.id, { product_id: Number(e.target.value) || null, confirmed: !!e.target.value })}
                      >
                        <option value="">— 未匹配，请手动选择 —</option>
                        {products.map((p) => <option key={p.id} value={p.id}>{p.name}（{p.sku}）</option>)}
                        {r.product_id && !products.find((p) => p.id === r.product_id) && (
                          <option value={r.product_id}>{r.product_name || '当前产品'}</option>
                        )}
                      </select>
                      <div className="match-meta">
                        <span className={`confidence ${r.confidence >= 0.75 ? 'conf-high' : r.confidence >= 0.5 ? 'conf-mid' : 'conf-low'}`}>
                          置信度 {Math.round(r.confidence * 100)}%
                        </span>
                        <span className="muted">{r.match_reason}</span>
                      </div>
                    </div>
                    <div className="match-qty">
                      <input type="number" className="num" value={r.matched_quantity} onChange={(e) => void updateResult(r.id, { matched_quantity: Number(e.target.value) })} />
                      <span className="muted">{r.unit}</span>
                    </div>
                    <div className="match-price">{money(r.subtotal)}</div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Step 4: 报价单 */}
          {step === 4 && quote && (
            <section className="card">
              <div className="card-header">
                <div>
                  <h2>
                    {quote.id === 0 ? '填写报价单' : '报价单已生成'}
                    {quote.id === 0
                      ? <span className="badge badge-amber">待生成</span>
                      : <span className="badge badge-green">{quote.quote_no}</span>}
                  </h2>
                  <p className="muted">
                    {quote.id === 0
                      ? '请补全客户名称、联系方式与备注条款，然后确认生成报价单。'
                      : '填写报价信息，在线预览或下载 PDF 成品。'}
                  </p>
                </div>
                <div className="btn-group">
                  {!quoteFromHistory && <button className="btn" onClick={() => setStep(3)}>← 上一步</button>}
                  {quote.id === 0 ? (
                    <button className="btn btn-primary" onClick={() => void finalizeQuote()} disabled={loading}>
                      {loading ? '生成中…' : '确认生成报价单'}
                    </button>
                  ) : (
                    <>
                      <button className="btn" onClick={() => void openPreview()}>预览</button>
                      <button className="btn btn-primary" onClick={() => void downloadPdf()}>下载 PDF</button>
                    </>
                  )}
                </div>
              </div>

              <div className="form-grid">
                <label>报价单标题<input value={quote.title} onChange={(e) => setQuote({ ...quote, title: e.target.value })} onBlur={(e) => void updateQuoteField({ title: e.target.value })} /></label>
                <label>客户名称<input value={quote.customer_name} placeholder="请输入客户名称" onChange={(e) => setQuote({ ...quote, customer_name: e.target.value })} onBlur={(e) => void updateQuoteField({ customer_name: e.target.value })} /></label>
                <label>报价方<input value={quote.company} onChange={(e) => setQuote({ ...quote, company: e.target.value })} onBlur={(e) => void updateQuoteField({ company: e.target.value })} /></label>
                <label>联系方式<input value={quote.contact} onChange={(e) => setQuote({ ...quote, contact: e.target.value })} onBlur={(e) => void updateQuoteField({ contact: e.target.value })} /></label>
                <label>税率 (%)<input type="number" value={quote.tax_rate * 100} onChange={(e) => void updateQuoteField({ tax_rate: Number(e.target.value) / 100 })} /></label>
                <label>有效期至<input value={quote.valid_until} onChange={(e) => setQuote({ ...quote, valid_until: e.target.value })} onBlur={(e) => void updateQuoteField({ valid_until: e.target.value })} /></label>
                <label className="span-2">备注条款<textarea rows={3} value={quote.notes} onChange={(e) => setQuote({ ...quote, notes: e.target.value })} onBlur={(e) => void updateQuoteField({ notes: e.target.value })} /></label>
              </div>

              <h3>报价明细</h3>
              <table className="data-table quote-items-table">
                <thead><tr><th>产品名称</th><th>规格型号</th><th>单位</th><th>数量</th><th>单价</th><th>小计</th></tr></thead>
                <tbody>
                  {quote.items.map((it, idx) => (
                    <tr key={idx}>
                      <td>{it.name}</td>
                      <td className="cell-spec">{it.specification} {it.model}</td>
                      <td>{it.unit}</td>
                      <td><input type="number" className="num" value={it.quantity} onChange={(e) => updateQuoteItem(idx, { quantity: Number(e.target.value) })} /></td>
                      <td><input type="number" className="num" value={it.unit_price} onChange={(e) => updateQuoteItem(idx, { unit_price: Number(e.target.value) })} /></td>
                      <td className="num">{money(it.subtotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="totals">
                <div>小计 <strong>{money(quote.subtotal)}</strong></div>
                <div>税额 <strong>{money(quote.tax_amount)}</strong></div>
                <div className="grand">合计 <strong>{money(quote.total)}</strong></div>
              </div>
              <div className="form-actions">
                <button className="btn" onClick={resetWorkflow}>新建报价单</button>
              </div>
            </section>
          )}
        </main>
      )}

      {/* 生成报价单前：选择模板（MUI Dialog） */}
      <Dialog open={!!templatePicker} onClose={() => setTemplatePicker(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ pb: 1 }}>选择报价单模板</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ fontSize: 13.5, mb: 1 }}>
            检测到 {templatePicker?.length || 0} 个报价单模板，请选择本次使用的模板。
          </DialogContentText>
          <RadioGroup value={pickedTemplate} onChange={(e) => setPickedTemplate(e.target.value)}>
            {(templatePicker || []).map((t) => (
              <FormControlLabel
                key={t.id}
                value={t.title}
                control={<Radio />}
                label={
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    {t.title}
                    {t.isActive && <Chip label="当前使用" size="small" color="primary" variant="outlined" />}
                  </span>
                }
                sx={{ border: '1px solid', borderColor: pickedTemplate === t.title ? 'primary.main' : 'divider', borderRadius: 2, px: 1.5, my: .5, bgcolor: pickedTemplate === t.title ? 'action.hover' : 'transparent' }}
              />
            ))}
          </RadioGroup>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setTemplatePicker(null)} color="inherit" disabled={loading}>取消</Button>
          <Button
            onClick={() => void prepareQuoteDraft(pickedTemplate)}
            variant="contained"
            disabled={loading || !pickedTemplate}
            startIcon={loading ? <CircularProgress size={16} color="inherit" /> : undefined}
          >
            {loading ? '准备中…' : '使用此模板填写'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* 报价单 PDF 预览：当前页面 modal + iframe */}
      <Dialog
        open={!!previewUrl}
        onClose={() => { setPreviewUrl(null); setPreviewLoading(false) }}
        maxWidth="md"
        fullWidth
        PaperProps={{ sx: { height: '86vh', maxHeight: '860px', borderRadius: 3 } }}
      >
        <DialogTitle sx={{ pb: 1.25, display: 'flex', alignItems: 'center', gap: 1.25 }}>
          报价单预览
          {quote && <Chip label={quote.quote_no} size="small" color="primary" variant="outlined" />}
        </DialogTitle>
        <DialogContent dividers sx={{ p: 0, bgcolor: '#f2f5f9', flex: 1, minHeight: 0, position: 'relative' }}>
          {previewUrl && (
            <iframe
              key={previewUrl}
              title="报价单 PDF 预览"
              src={previewUrl}
              onLoad={() => setPreviewLoading(false)}
              onError={() => setPreviewLoading(false)}
              style={{ width: '100%', height: '100%', border: 0, display: 'block' }}
            />
          )}
          {previewLoading && (
            <div style={{
              position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', gap: 14,
              background: 'rgba(255,255,255,.92)', zIndex: 2,
              color: '#5c6470', fontSize: 13,
            }}>
              <CircularProgress size={38} />
              <span>正在加载 PDF 预览…</span>
            </div>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 1.5 }}>
          <Button onClick={() => { setPreviewUrl(null); setPreviewLoading(false) }} color="inherit">关闭</Button>
          <Button
            component="a"
            href={previewUrl || '#'}
            target="_blank"
            rel="noreferrer"
            variant="contained"
          >
            新窗口打开
          </Button>
        </DialogActions>
      </Dialog>

      <footer className="footer">鹏城信息 · 箱包批发制造报价系统 · 采购需求智能匹配产品库自动生成报价</footer>
    </div>
  )
}

export default App
