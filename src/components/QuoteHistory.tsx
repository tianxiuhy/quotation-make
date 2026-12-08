'use client'

import { useEffect, useState } from 'react'
import { api } from '@/lib/api-client'
import type { Quote } from '@/types'
import { Button, Checkbox } from '@mui/material'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline'
import GetAppIcon from '@mui/icons-material/GetApp'
import VisibilityIcon from '@mui/icons-material/Visibility'
import { ConfirmDialog, NoticeBar } from '@/components/ui/Feedback'

export function QuoteHistory({ onOpen }: { onOpen: (q: Quote) => void }) {
  const [quotes, setQuotes] = useState<Quote[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [deleting, setDeleting] = useState<{ ids: number[] } | null>(null)

  async function load() {
    setLoading(true)
    try {
      const res = await api.get<{ items: Quote[] }>('/quotes?page=1&page_size=200')
      setQuotes(res.items)
      setSelected(new Set())
    } catch { setQuotes([]) }
    finally { setLoading(false) }
  }

  useEffect(() => { void load() }, [])

  async function download(q: Quote) {
    const url = api.downloadUrl(`/quotes/${q.id}/download`)
    const link = document.createElement('a')
    link.href = url; link.download = `${q.quote_no}.pdf`; link.click()
  }

  function toggle(id: number) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleAll() {
    setSelected((prev) => prev.size === quotes.length ? new Set() : new Set(quotes.map((q) => q.id)))
  }

  async function doDelete() {
    if (!deleting) return
    try {
      if (deleting.ids.length === 1) {
        await api.delete(`/quotes/${deleting.ids[0]}`)
      } else {
        await api.post('/quotes/batch', { ids: deleting.ids })
      }
      setNotice(`已删除 ${deleting.ids.length} 条报价单`)
      await load()
    } catch (e) { setError(e instanceof Error ? e.message : '删除失败') }
    finally { setDeleting(null) }
  }

  const allSelected = quotes.length > 0 && selected.size === quotes.length

  return (
    <main className="main">
      <section className="card">
        <div className="card-header">
          <div>
            <h2>报价单历史 <span className="count">{quotes.length}</span></h2>
            <p className="muted">已生成的报价单记录，可查看明细、重新下载 PDF 或删除。</p>
          </div>
          <div className="btn-group">
            <Button
              size="small"
              variant="outlined"
              color="error"
              startIcon={<DeleteOutlineIcon />}
              disabled={!selected.size}
              onClick={() => setDeleting({ ids: [...selected] })}
            >
              删除选中{selected.size ? `（${selected.size}）` : ''}
            </Button>
          </div>
        </div>
        {error && <NoticeBar kind="error" onClose={() => setError('')}>{error}</NoticeBar>}
        {notice && <NoticeBar kind="success" onClose={() => setNotice('')}>{notice}</NoticeBar>}
        {loading ? <p className="muted">加载中…</p> : quotes.length === 0 ? (
          <div className="empty">暂无报价单记录</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 44 }}>
                  <Checkbox
                    size="small"
                    checked={allSelected}
                    indeterminate={selected.size > 0 && !allSelected}
                    onChange={toggleAll}
                    inputProps={{ 'aria-label': '全选报价单' }}
                  />
                </th>
                <th>报价单号</th><th>标题</th><th>客户</th><th>明细数</th>
                <th className="num">合计</th><th>状态</th><th>日期</th><th></th>
              </tr>
            </thead>
            <tbody>
              {quotes.map((q) => (
                <tr key={q.id} style={selected.has(q.id) ? { background: 'var(--primary-light)' } : undefined}>
                  <td>
                    <Checkbox
                      size="small"
                      checked={selected.has(q.id)}
                      onChange={() => toggle(q.id)}
                      inputProps={{ 'aria-label': `选择 ${q.quote_no}` }}
                    />
                  </td>
                  <td className="cell-mono">{q.quote_no}</td>
                  <td>{q.title}</td>
                  <td>{q.customer_name || '—'}</td>
                  <td>{q.items.length}</td>
                  <td className="num">{q.currency}{q.total.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}</td>
                  <td><span className={`badge ${q.status === 'finalized' ? 'badge-green' : 'badge-amber'}`}>{q.status === 'finalized' ? '已定稿' : '草稿'}</span></td>
                  <td className="muted">{q.created_at?.slice(0, 10)}</td>
                  <td className="row-actions">
                    <Button size="small" startIcon={<VisibilityIcon />} onClick={() => onOpen(q)}>查看</Button>
                    <Button size="small" startIcon={<GetAppIcon />} onClick={() => void download(q)}>PDF</Button>
                    <Button size="small" color="error" startIcon={<DeleteOutlineIcon />} onClick={() => setDeleting({ ids: [q.id] })}>删除</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {quotes.length > 0 && (
          <div style={{ marginTop: 12, fontSize: 12.5, color: 'var(--muted)' }}>
            已选择 {selected.size} / {quotes.length} 条
          </div>
        )}
      </section>

      <ConfirmDialog
        open={!!deleting}
        title="删除报价单"
        message={deleting?.ids.length === 1
          ? '确定删除这条报价单？此操作不可恢复，对应的 PDF 文件也会一并删除。'
          : `确定删除选中的 ${deleting?.ids.length || 0} 条报价单？此操作不可恢复。`}
        confirmText="删除"
        danger
        onConfirm={() => void doDelete()}
        onClose={() => setDeleting(null)}
      />
    </main>
  )
}
