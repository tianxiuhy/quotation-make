'use client'

import { useState } from 'react'
import {
  Alert, Box, Button, Chip, CircularProgress, Paper, Stack, TextField, Typography,
} from '@mui/material'
import { api, ApiClientError } from '@/lib/api-client'
import type { AuthUser } from '@/types'

interface LoginProps {
  onLogin: (user: AuthUser) => void
}

export function Login({ onLogin }: LoginProps) {
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [hint, setHint] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [loading, setLoading] = useState(false)

  function message(err: unknown) {
    if (err instanceof ApiClientError) return err.message
    return err instanceof Error ? err.message : '操作失败，请重试'
  }

  async function sendCode() {
    setSending(true); setError(''); setHint('')
    try {
      const res = await api.post<{ ok: true; hint: string }>('/auth/send-code', { phone })
      setHint(res.hint)
    } catch (err) { setError(message(err)) } finally { setSending(false) }
  }

  async function submit() {
    setLoading(true); setError(''); setHint('')
    try {
      const res = await api.post<{ user: AuthUser }>('/auth/login', { phone, code })
      onLogin(res.user)
    } catch (err) { setError(message(err)) } finally { setLoading(false) }
  }

  return (
    <Box className="auth-page">
      <Paper className="auth-card" elevation={0}>
        <Stack spacing={1.5} sx={{ mb: 3 }}>
          <Chip label="鹏城信息 · 箱包报价系统" color="primary" variant="outlined" sx={{ alignSelf: 'flex-start' }} />
          <Typography variant="h4" sx={{ fontWeight: 700, letterSpacing: '-.03em' }}>登录 / 注册</Typography>
          <Typography variant="body2" color="text.secondary">
            手机号验证码登录。未注册手机号首次登录会自动创建系统子用户。
          </Typography>
        </Stack>

        <Stack spacing={2}>
          <TextField
            label="手机号"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="请输入 11 位手机号"
            fullWidth
          />
          <Stack direction="row" spacing={1}>
            <TextField
              label="验证码"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="请输入验证码"
              fullWidth
            />
            <Button variant="outlined" onClick={() => void sendCode()} disabled={sending || !phone.trim()} sx={{ minWidth: 110, whiteSpace: 'nowrap' }}>
              {sending ? <CircularProgress size={18} /> : '获取验证码'}
            </Button>
          </Stack>

          {hint && <Alert severity="info">{hint}</Alert>}
          {error && <Alert severity="error">{error}</Alert>}

          <Button
            variant="contained"
            size="large"
            onClick={() => void submit()}
            disabled={loading || !phone.trim() || !code.trim()}
            startIcon={loading ? <CircularProgress size={18} color="inherit" /> : undefined}
            sx={{ mt: 1 }}
          >
            {loading ? '登录中…' : '登录 / 注册'}
          </Button>
        </Stack>

        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 3, textAlign: 'center' }}>
          演示环境验证码固定为 111111
        </Typography>
      </Paper>
    </Box>
  )
}
