'use client'

import { ThemeProvider, createTheme, CssBaseline } from '@mui/material'
import type { ReactNode } from 'react'

/** 蓝白苹果科技风主题：明亮背景、柔和阴影、大圆角、系统字体。 */
const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#0071e3', light: '#e8f2ff', dark: '#0056b3', contrastText: '#fff' },
    secondary: { main: '#5e5ce6' },
    background: { default: '#f5f7fb', paper: '#ffffff' },
    text: { primary: '#1d1d1f', secondary: '#6e6e73' },
    divider: 'rgba(0,0,0,.07)',
    success: { main: '#248a3d', light: '#e6f5ea' },
    warning: { main: '#b25e00', light: '#fff3e0' },
    error: { main: '#d32f2f', light: '#fdecea' },
    info: { main: '#0071e3', light: '#e8f2ff' },
  },
  typography: {
    fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
    button: { textTransform: 'none', fontWeight: 500 },
    h2: { fontSize: '1.35rem', fontWeight: 650, letterSpacing: '-.02em' },
    h3: { fontSize: '1.1rem', fontWeight: 600 },
  },
  shape: { borderRadius: 12 },
  shadows: [
    'none',
    '0 1px 2px rgba(0,0,0,.04), 0 1px 3px rgba(0,0,0,.04)',
    '0 2px 8px rgba(0,0,0,.05)',
    '0 4px 16px rgba(0,0,0,.06)',
    '0 8px 28px rgba(0,0,0,.08)',
    '0 12px 40px rgba(0,0,0,.10)',
    ...Array(20).fill('0 12px 40px rgba(0,0,0,.12)'),
  ] as never,
  components: {
    MuiPaper: {
      styleOverrides: {
        root: { backgroundImage: 'none' },
        rounded: { borderRadius: 16 },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: { borderRadius: 10, paddingInline: 18, boxShadow: 'none' },
        contained: { boxShadow: '0 2px 8px rgba(0,113,227,.22)', '&:hover': { boxShadow: '0 4px 14px rgba(0,113,227,.28)' } },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: { borderRadius: 12, alignItems: 'center', fontSize: 13.5 },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: { borderRadius: 20, boxShadow: '0 24px 70px rgba(0,0,0,.18)' },
      },
    },
    MuiTextField: {
      defaultProps: { size: 'small' },
    },
  },
})

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  )
}
