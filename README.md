# 报价单生成系统（Next.js 全栈版）

招标材料 → 大模型智能匹配产品库 → 固定格式 PDF 报价单。**单一 Next.js 应用**，前端与 API 一体，无独立后端服务。

## 技术栈

| 层 | 技术 |
|---|---|
| 框架 | Next.js 15 App Router + React 19 + TypeScript |
| 数据库 | MySQL 8（mysql2 连接池）；全部业务数据与模板均已持久化到 MySQL |
| 文档解析 | pdf-parse / mammoth / xlsx |
| 大模型 | OpenAI 兼容协议（DeepSeek / 通义千问），无密钥自动降级 |
| PDF | 本机 Chrome HTML→PDF 高保真渲染；无 Chrome 自动降级 pdfkit + 完整中文字体 |
| Excel | exceljs（模板生成）/ xlsx（解析） |

## 启动

```bash
npm install
cp .env.example .env.local    # 必填：MYSQL_HOST/PORT/USER/PASSWORD/DATABASE；LLM_API_KEY 可选
# 首次已从 SQLite 迁移全部业务数据到 MySQL（22 产品 / 11 文档 / 133 需求 / 11 会话 / 191 结果 / 4 报价单）
npm run dev                   # http://localhost:3000
```

生产：

```bash
npm run build
PORT=3000 npm start
```

## 数据迁移

`npm run migrate` 会从相邻 `backend/storage/quotes.db` 迁移全部数据（产品/文档/需求/匹配/报价单）。只导入一次，重复执行用 `INSERT OR REPLACE` 不会重复。

## 目录结构

```
src/
├── app/
│   ├── page.tsx              # 前端入口
│   ├── layout.tsx
│   ├── globals.css
│   └── api/                  # REST API Route Handlers
│       ├── products/         # 产品库 + Excel 导入/模板
│       ├── documents/        # 招标材料上传/解析/提取
│       ├── matching/         # 智能匹配 + 人工复核
│       ├── quotes/           # 报价单 + PDF
│       ├── templates/        # 模板管理
│       └── health/ app-config/
├── lib/
│   ├── db/                   # schema + 连接 + 迁移脚本
│   ├── core/                 # config / errors / llm
│   ├── parsers/              # 文档解析
│   └── services/             # 业务逻辑层（products/documents/matching/quotes/pdf/excel）
├── components/               # React 组件
└── types/                    # TS 类型
```

## 说明

- 旧 Python/FastAPI 版本保留在 `../backend/`（SQLite），本 Next.js 版数据全部在 MySQL `huangyuan-use` 库的报价业务表中
- PDF 使用 `public/fonts/ArialUnicode.ttf` 完整中文字体（含数字、字母、¥ 等符号；此前裁剪过的子集字体漏掉 ASCII 字符导致 PDF 中金额消失，已弃用）
- 未配置 LLM_API_KEY 时自动降级：正则提取 + bigram 关键词匹配，功能完整


## 验证记录（2026-12-08）

- `npx tsc --noEmit` 通过；`npm run build` 成功，26 个 API 路由全部生成。
- 端到端验证（生产模式）：产品 22 条 → Excel 模板下载 → 招标材料上传 → 提取 13 项 → 匹配 13/13 → 生成报价单 → 下载 PDF（23.5KB，有效 PDF）。
- 报价单默认只含高置信度（≥0.75）的确认项；其余匹配结果在复核界面勾选后即可纳入报价。
- 受限沙箱环境构建说明：需先删除 `.next` 目录，`next.config.ts` 已禁用 webpack 磁盘缓存以避开文件系统代理冲突。

## 报价单模板

- **可视化编辑**：界面顶部「报价单模板」标签页，可修改标题、公司名、显示哪些表单字段、产品表格列的开关/改名/调宽度，以及**新增自定义列**（固定文本或从报价单字段取值，例如「报价期」列填 30天）、备注条款，右侧实时预览，保存后新报价单即使用此格式。配置存于 MySQL `quote_templates` 表；支持多模板：新建（标题重复提示「报价单已存在，请重新命名」）、切换启用、重命名、删除，激活模板的配置真正驱动 PDF 渲染。`data/templates/default.html` 是底层 HTML 皮肤。
- 底层 HTML 皮肤：`data/templates/default.html`（Handlebars 语法），用于更细致的样式调整。
- 可用变量：`title`、`quote_no`、`customer_name`、`company`、`contact`、`created_date`、`valid_until`、`currency`、`items[]`、`subtotal`、`tax_percent`、`tax_amount`、`total`、`notes`、`cfg`（模板配置）。
- 辅助函数：`{{money 数值 currency}}` 格式化金额，`{{inc @index}}` 生成从 1 开始的序号。
- 接口：`GET/PUT /api/templates/config` 读写可视化配置；`POST /api/templates/preview` 实时预览；`GET/PUT /api/templates/{name}` 读写 HTML 源码。
- 渲染链路：本机有 Chrome 时用 HTML 模板高保真生成 PDF；无 Chrome（如发布沙箱）自动降级到内置 pdfkit 排版。
- 修改模板后需重新生成 PDF：点击「预览」或在报价单历史中点 PDF，会覆盖缓存文件。
