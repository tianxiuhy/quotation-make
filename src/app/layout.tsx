import type { Metadata } from 'next'
import { Providers } from './Providers'
import './globals.css'

export const metadata: Metadata = {
  title: '箱包批发制造报价系统',
  description: '采购需求智能匹配箱包产品库，自动生成报价单',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body><Providers>{children}</Providers></body>
    </html>
  )
}
