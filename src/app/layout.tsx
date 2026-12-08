import type { Metadata } from 'next'
import { Providers } from './Providers'
import './globals.css'

export const metadata: Metadata = {
  title: '报价单生成系统',
  description: '招标材料智能匹配产品库，自动生成报价单',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body><Providers>{children}</Providers></body>
    </html>
  )
}
