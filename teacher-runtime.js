/* Shared browser-only helpers. No API keys are persisted. */
'use strict';
window.TeacherTools = (() => {
  const POE_BASE = 'https://api.poe.com/v1';
  const MATHJAX_URL = 'https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg.js';
  const MATHJAX_SAFE_URL = 'https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/ui/safe.js';
  let pdfPromise;

  async function loadPdf() {
    if (!pdfPromise) {
      pdfPromise = import('./vendor/pdfjs/legacy/build/pdf.mjs').then(pdf => {
        pdf.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/legacy/build/pdf.worker.mjs', document.baseURI).href;
        return pdf;
      }).catch(error => {
        pdfPromise = null;
        throw new Error('PDF 元件未能載入，請使用最新版本的 Chrome、Edge、Firefox 或 Safari，或改用 DOCX / TXT。' + error.message);
      });
    }
    return pdfPromise;
  }

  async function openPdf(data) {
    const pdf = await loadPdf();
    const root = new URL('./vendor/pdfjs/', document.baseURI).href;
    return pdf.getDocument({ data, cMapUrl: root + 'cmaps/', cMapPacked: true,
      standardFontDataUrl: root + 'standard_fonts/', wasmUrl: root + 'wasm/',
      iccUrl: root + 'iccs/', isEvalSupported: false }).promise;
  }

  async function fileAsDataUrl(file, mimeType) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const chunks = [];
    for (let offset = 0; offset < bytes.length; offset += 32768) {
      chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 32768)));
    }
    return 'data:' + mimeType + ';base64,' + btoa(chunks.join(''));
  }

  async function readRasterFile(file) {
    const extension = /\.(png|jpe?g)$/i.exec(file.name)?.[1].toLowerCase();
    if (!extension) throw new Error('請選擇 PNG 或 JPEG 圖片。');
    if (!file.size) throw new Error('圖片檔案為空，請重新選擇。');
    if (file.size > 10 * 1024 * 1024) throw new Error('單張圖片不可超過 10 MiB。請先縮小圖片再上載。');
    return fileAsDataUrl(file, extension === 'png' ? 'image/png' : 'image/jpeg');
  }


  function apiError(status) {
    if (status === 401) return 'Poe 金鑰無效或已撤銷（401）。請到個人 Poe 金鑰頁面重新取得金鑰。';
    if (status === 403) return 'Poe 拒絕存取（403）。請確認帳戶及模型的 API 使用權限，或改選另一模型。';
    if (status === 402) return 'Poe 點數不足或付款限制（402）。請先在 Poe 檢查點數／付款狀態後再重試。';
    if (status === 429) return 'Poe 暫時限制請求（429）。請稍後重試，避免連續按下生成。';
    return 'Poe 請求失敗（HTTP ' + status + '）。請稍後重試或檢查 Poe 服務狀態。';
  }

  function appendText(parent, text, className) {
    const line = document.createElement('div');
    if (className) line.className = className;
    line.textContent = String(text);
    parent.appendChild(line);
    return line;
  }

  // DOMPurify handles markup. A conservative CSS allowlist keeps document formatting
  // without accepting external resources, escaped values, or active CSS constructs.
  const cssProperties = /^(?:color|background-color|font(?:-family|-size|-weight|-style|-variant)?|line-height|text-align|text-decoration(?:-line|-style|-color)?|text-indent|text-transform|letter-spacing|word-spacing|white-space|word-break|overflow-wrap|line-break|vertical-align|margin(?:-top|-right|-bottom|-left)?|padding(?:-top|-right|-bottom|-left)?|border(?:-top|-right|-bottom|-left)?(?:-width|-style|-color)?|border-collapse|border-spacing|border-radius|width|height|min-width|min-height|max-width|max-height|display|float|clear|box-sizing|table-layout|list-style-type|list-style-position|page-break-before|page-break-after|page-break-inside|break-before|break-after|break-inside|orphans|widows|size|columns|column-count|column-gap|column-width|grid-template-columns|gap|align-items|justify-content|flex-direction|flex-wrap|flex|opacity)$/;
  function cleanDeclarations(style) {
    const declarations = [];
    for (const property of Array.from(style)) {
      const value = style.getPropertyValue(property);
      if (!cssProperties.test(property) || /[\\@<>]|url\s*\(|expression\s*\(|image-set\s*\(|(?:https?:|data:|javascript:)/i.test(value)) continue;
      declarations.push(property + ':' + value + (style.getPropertyPriority(property) ? ' !important' : '') + ';');
    }
    return declarations.join('');
  }
  function cleanCss(css) {
    // No imports are even passed to the parser.
    if (/[\\<>]|@import|url\s*\(|image-set\s*\(|expression\s*\(/i.test(css)) return '';
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      const cleanRules = rules => Array.from(rules).map(rule => {
        if (rule.type === 1) {
          if (/[\\<>@]/.test(rule.selectorText)) return '';
          return rule.selectorText + '{' + cleanDeclarations(rule.style) + '}';
        }
        if (rule.type === 4) return '@media ' + rule.conditionText + '{' + cleanRules(rule.cssRules) + '}';
        if (rule.type === 6) return '@page ' + rule.selectorText + '{' + cleanDeclarations(rule.style) + '}';
        return '';
      }).join('');
      return cleanRules(sheet.cssRules);
    } catch (_) { return ''; }
  }

  function sanitizeDocument(html) {
    if (!window.DOMPurify) throw new Error('安全清洗元件未能載入，已停止預覽及匯出。請重新載入頁面。');
    const purifier = window.DOMPurify;
    const attributeHook = (_node, data) => {
      const name = data.attrName.toLowerCase();
      if (['href', 'xlink:href'].includes(name)) {
        // Local anchors and local SVG references only.
        data.keepAttr = /^#[a-zA-Z0-9_:-]+$/.test(data.attrValue);
      }
      if (name === 'src') data.keepAttr = /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[a-zA-Z0-9+/=\s]+$/i.test(data.attrValue);
      if (['fill', 'stroke', 'filter', 'clip-path', 'mask', 'cursor'].includes(name) && /[\\]|url\s*\(/i.test(data.attrValue)) {
        data.keepAttr = /^url\(\s*#[a-zA-Z0-9_:-]+\s*\)$/.test(data.attrValue);
      }
    };
    purifier.addHook('uponSanitizeAttribute', attributeHook);
    let cleaned;
    try {
      cleaned = purifier.sanitize(String(html || ''), {
        WHOLE_DOCUMENT: true, RETURN_DOM: true, ADD_TAGS: ['style'],
        FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'link', 'meta', 'base', 'form', 'input', 'button', 'textarea', 'select', 'video', 'audio', 'source', 'track', 'animate', 'animateMotion', 'animateTransform', 'set', 'foreignObject'],
        FORBID_ATTR: ['srcset', 'ping', 'action', 'formaction', 'poster', 'background', 'autofocus'],
        ALLOW_DATA_ATTR: true
      });
    } finally { purifier.removeHook('uponSanitizeAttribute'); }
    cleaned.querySelectorAll('style').forEach(node => { node.textContent = cleanCss(node.textContent); });
    cleaned.querySelectorAll('[style]').forEach(node => {
      const safe = cleanDeclarations(node.style);
      if (safe) node.setAttribute('style', safe); else node.removeAttribute('style');
    });
    const doc = cleaned.ownerDocument;
    let head = cleaned.querySelector('head');
    if (!head) { head = doc.createElement('head'); cleaned.prepend(head); }
    const charset = doc.createElement('meta'); charset.setAttribute('charset', 'UTF-8'); head.prepend(charset);
    return '<!DOCTYPE html>\n' + cleaned.outerHTML;
  }

  function prepareDocument(html, math = false) {
    let safe = sanitizeDocument(html);
    const policy = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src 'none'; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; script-src " + (math ? "'unsafe-inline' " + MATHJAX_URL + ' ' + MATHJAX_SAFE_URL : "'none'");
    const csp = '<meta http-equiv="Content-Security-Policy" content="' + policy + '">';
    const mathSnippet = math ? '<script>window.MathJax={loader:{load:["ui/safe"],paths:{mathjax:"https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5"}},options:{safeOptions:{allow:{URLs:"none",classes:"safe",cssIDs:"safe",styles:"safe"}}},tex:{inlineMath:[["$","$"],["\\\\(","\\\\)"]],displayMath:[["$$","$$"],["\\\\[","\\\\]"]]},svg:{fontCache:"local"},startup:{typeset:true}};<\/script><script src="' + MATHJAX_URL + '"><\/script>' : '';
    return safe.replace(/<head[^>]*>/i, match => match + csp + mathSnippet);
  }

  function preview(parent, html, math = false) {
    const frame = document.createElement('iframe');
    frame.title = '已清洗的生成文件預覽';
    frame.setAttribute('sandbox', math ? 'allow-scripts' : '');
    frame.setAttribute('referrerpolicy', 'no-referrer');
    frame.style.cssText = 'width:100%;height:600px;max-height:80vh;border:0;background:white;';
    frame.srcdoc = prepareDocument(html, math);
    parent.replaceChildren(frame);
    return frame;
  }

  function plainText(html) {
    const doc = new DOMParser().parseFromString(sanitizeDocument(html), 'text/html');
    doc.querySelectorAll('style,script,head').forEach(node => node.remove());
    doc.querySelectorAll('br').forEach(node => node.replaceWith('\n'));
    doc.querySelectorAll('p,div,li,tr,h1,h2,h3,h4,h5,h6').forEach(node => node.append('\n'));
    return doc.body.textContent.trim();
  }

  window.addEventListener('pagehide', () => {
    const keyField = document.getElementById('apiKey');
    if (keyField) keyField.value = '';
  });

  return { POE_BASE, apiError, openPdf, fileAsDataUrl, readRasterFile, appendText, sanitizeDocument, prepareDocument, preview, plainText };
})();
