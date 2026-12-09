# 工作紙工具的開源套件

網站不需要建置步驟。瀏覽器套件採用固定版本，由本站提供。上游授權檔案位於各自的 `vendor/` 目錄。

- [PDF.js](https://github.com/mozilla/pdf.js) 6.5.438：將 PDF 教材轉成逐頁圖片供 Poe 分析。選用 PDF 時才載入程式和背景工作模組，並使用本站提供的中文字碼表、標準字型及解碼元件。
- [Mammoth](https://github.com/mwilliamson/mammoth.js) 1.13.1：提取 DOCX 參考教材中的文字。
- [DOMPurify](https://github.com/cure53/DOMPurify) 3.5.1：在預覽或匯出前清理 Poe 生成的 HTML。預覽在隔離框架中顯示。
- [Lucide](https://github.com/lucide-icons/lucide) 1.89.0：提供說明及下載按鈕的 SVG 圖示。
- [docx](https://github.com/dolanmiu/docx) 8.5.0、[JSZip](https://github.com/Stuk/jszip) 3.10.1 與 [Temml](https://github.com/ronkok/Temml) 0.10.24：匯出 Word 文件，可把支援的 LaTeX 公式轉成 Word 原生方程式。
- [FileSaver.js](https://github.com/eligrey/FileSaver.js) 2.0.5：下載 HTML 或 DOCX。

數學類科目的 HTML 預覽及匯出使用 [MathJax](https://github.com/mathjax/MathJax) 3.2.2。該版本及其 `ui/safe` 元件只在文件預覽、列印或開啟已匯出的 HTML 時從 jsDelivr 載入。如未能連線，HTML 仍會保留原始公式文字。
