'use client'

import { Alert, Snackbar, Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions, Button, IconButton } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import type { ReactNode } from 'react'

export type NoticeKind = 'error' | 'info' | 'warning' | 'success'

/** 页面顶部的可关闭提示条（MUI Alert）。 */
export function NoticeBar({ kind, children, onClose }: {
  kind: NoticeKind; children: ReactNode; onClose: () => void
}) {
  return (
    <Alert
      severity={kind}
      onClose={onClose}
      sx={{ maxWidth: 1180, mx: 'auto', mt: 1.5, boxShadow: 1 }}
    >
      {children}
    </Alert>
  )
}

/** 轻量操作反馈：右下角 Snackbar。 */
export function Toast({ message, kind = 'info', onClose }: {
  message: string; kind?: NoticeKind; onClose: () => void
}) {
  return (
    <Snackbar
      open={!!message}
      autoHideDuration={2800}
      onClose={onClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
    >
      <Alert onClose={onClose} severity={kind} variant="filled" sx={{ width: '100%', borderRadius: 2 }}>
        {message}
      </Alert>
    </Snackbar>
  )
}

/** 通用确认对话框，替代 window.confirm。 */
export function ConfirmDialog({ open, title, message, confirmText = '确定', danger = false, onConfirm, onClose }: {
  open: boolean
  title: string
  message: string
  confirmText?: string
  danger?: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ pb: 1 }}>{title}</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ fontSize: 14 }}>{message}</DialogContentText>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} color="inherit">取消</Button>
        <Button onClick={onConfirm} variant="contained" color={danger ? 'error' : 'primary'} autoFocus>
          {confirmText}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export { CloseIcon, IconButton }
