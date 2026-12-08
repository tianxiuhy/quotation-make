"""生成测试用招标材料：13 条需求全部对应产品库现有产品。
用招标语言描述（不直接写产品编码），用于验证「需求提取 → 智能匹配」全链路。
输出 Word / PDF / TXT 三个版本，覆盖三种文档解析路径。
"""
from __future__ import annotations

import subprocess
import tempfile
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt

SEEDS_DIR = Path(__file__).resolve().parents[2] / "test-materials"
SEEDS_DIR.mkdir(parents=True, exist_ok=True)

TITLE = "某某单位2026年度信息化设备采购项目招标文件"

OVERVIEW = [
    "一、项目概况",
    "为进一步提升本单位信息化办公水平，拟采购一批计算机设备、网络与安全设备、",
    "视频会议设备及配套软件服务，用于日常办公与数据中心机房建设。",
    "本次采购共分为十三个标的，各标的须独立报价，详细技术参数如下。",
]

REQUIREMENTS = [
    ("商务办公笔记本电脑，英特尔酷睿i7处理器，32GB内存，1TB固态硬盘，14英寸屏幕，需要10台", "PC-THINK-T14"),
    ("机架式服务器，2U双路，至强银牌处理器，128GB内存，用于数据中心虚拟化，需要2台", "SRV-DELL-R760"),
    ("万兆核心交换机，48口，三层路由，支持虚拟化堆叠，需要1台", "NET-H3C-S6520"),
    ("下一代防火墙，吞吐量3Gbps，支持入侵防御与VPN功能，需要1台", "SEC-SANGFOR-AF"),
    ("Web应用防火墙，防护SQL注入与XSS攻击，支持硬件部署，需要1套", "SEC-QAX-WAF"),
    ("企业级统一存储系统，128GB缓存，100TB容量，支持SAN与NAS，需要1套", "STOR-HUAWEI-Ocean"),
    ("高清视频会议终端，1080P画质，支持主流会议平台，需要2套", "VID-HUAWEI-TE"),
    ("彩色激光多功能一体机，A4幅面，打印复印扫描，自动双面，需要5台", "PRT-HP-M479"),
    ("Windows 11专业版操作系统正版授权，OEM授权，需要10套", "SOF-WIN11PRO"),
    ("Microsoft 365企业版办公软件，含Office应用与邮箱服务，需要50用户/年", "SOF-OFFICE365"),
    ("系统集成部署服务，设备上架组网调试与系统部署，需要1项", "SVC-DEPLOY"),
    ("42U标准服务器机柜，含PDU与散热风扇，需要2台", "RACK-APC-42U"),
    ("10KVA在线式UPS不间断电源，后备时间30分钟，需要1台", "UPS-APC-10K"),
]

DELIVERY = [
    "二、交付与技术要求",
    "1. 所有设备须为原厂全新正品，提供原厂质保。",
    "2. 中标方负责设备运输、安装调试及现场实施。",
    "3. 软件须提供正版授权证明。",
    "三、商务条款",
    "1. 合同签订后30个工作日内完成交付。",
    "2. 报价须注明品牌型号、单价及小计。",
    "3. 本报价有效期为90天。",
]


def build_txt() -> Path:
    lines = [TITLE, "", *OVERVIEW, "", "四、采购需求清单"]
    for i, (desc, _) in enumerate(REQUIREMENTS, start=1):
        lines.append(f"{i}. {desc}")
    lines += ["", *DELIVERY]
    path = SEEDS_DIR / "测试招标材料-信息化设备采购.txt"
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return path


def build_docx() -> Path:
    doc = Document()
    normal = doc.styles["Normal"]
    normal.font.name = "PingFang SC"
    normal.font.size = Pt(11)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run(TITLE)
    run.bold = True
    run.font.size = Pt(17)

    for line in OVERVIEW:
        if line.startswith(("一、", "二、", "三、", "四、")):
            doc.add_heading(line, level=2)
        else:
            doc.add_paragraph(line)

    doc.add_heading("四、采购需求清单", level=2)
    for i, (desc, _) in enumerate(REQUIREMENTS, start=1):
        doc.add_paragraph(f"{i}. {desc}")

    for line in DELIVERY:
        if line.startswith(("一、", "二、", "三、", "四、")):
            doc.add_heading(line, level=2)
        else:
            doc.add_paragraph(line)

    path = SEEDS_DIR / "测试招标材料-信息化设备采购.docx"
    doc.save(path)
    return path


def build_pdf() -> Path:
    esc = lambda s: s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    items = "".join(
        f"<li>{esc(desc)}</li>" for desc, _ in REQUIREMENTS
    )
    overview = "".join(
        f"<p>{esc(line)}</p>" for line in OVERVIEW[1:]
    )
    delivery = "".join(
        f"<p>{esc(line)}</p>" for line in DELIVERY if not line.startswith(("一、", "二、", "三、", "四、"))
    )
    html = f"""<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><style>
@page {{ size: A4; margin: 20mm; }}
body {{ font-family: "PingFang SC","Hiragino Sans GB",sans-serif; font-size: 11px; line-height: 1.8; color:#222; }}
h1 {{ font-size: 20px; text-align:center; color:#1f4e79; margin-bottom: 24px; }}
h2 {{ font-size: 14px; color:#1f4e79; margin: 20px 0 8px; border-bottom:1px solid #1f4e79; padding-bottom:4px; }}
li {{ margin: 8px 0; }}
</style></head><body>
<h1>{esc(TITLE)}</h1>
<h2>{esc(OVERVIEW[0])}</h2>{overview}
<h2>四、采购需求清单</h2><ol>{items}</ol>
<h2>二、交付与技术要求 / 三、商务条款</h2>{delivery}
</body></html>"""

    chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    path = SEEDS_DIR / "测试招标材料-信息化设备采购.pdf"
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False, encoding="utf-8") as tmp:
        tmp.write(html)
        html_path = tmp.name
    try:
        subprocess.run(
            [chrome, "--headless", "--disable-gpu", "--no-sandbox", "--no-pdf-header-footer",
             f"--print-to-pdf={path}", Path(html_path).as_uri()],
            capture_output=True, timeout=60, check=True,
        )
    finally:
        Path(html_path).unlink(missing_ok=True)
    return path


if __name__ == "__main__":
    for builder in (build_docx, build_pdf, build_txt):
        path = builder()
        print(f"已生成: {path.name}  ({path.stat().st_size:,} bytes)")
    print(f"\n共 {len(REQUIREMENTS)} 条需求，对应 SKU：")
    for desc, sku in REQUIREMENTS:
        print(f"  {sku:24} <- {desc[:24]}...")
