const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const catalog = JSON.parse(fs.readFileSync('catalog.json', 'utf8'));
let html = fs.readFileSync('index.html', 'utf8');

// Detecta a URL pública a partir do og:url do index.html
const ogUrlMatch = html.match(/<meta\s+property="og:url"\s+content="([^"]+)"/i);
let BASE_URL = (ogUrlMatch ? ogUrlMatch[1] : 'https://vitornp27.github.io/Shineray/').trim();
if (!BASE_URL.endsWith('/')) BASE_URL += '/';
console.log('Base URL detectada:', BASE_URL);

// Detecta conversor WebP -> JPG
const hasCmd = (cmd) => spawnSync('which', [cmd], { stdio: 'ignore' }).status === 0;
const converter = hasCmd('magick') ? 'magick' : hasCmd('ffmpeg') ? 'ffmpeg' : null;
console.log('Conversor de imagem:', converter || 'nenhum (fallback webp)');

fs.mkdirSync(path.join('assets', 'og'), { recursive: true });
fs.mkdirSync('motos', { recursive: true });

const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

let jpgCount = 0;
for (const p of catalog) {
  const srcImg = p.image;
  const jpgRel = `assets/og/${p.id}.jpg`;
  let ogImgRel = srcImg;
  let ogImgType = 'image/webp';

  if (converter && srcImg && fs.existsSync(srcImg)) {
    try {
      if (converter === 'magick') {
        execFileSync('magick', [
          srcImg, '-resize', '520x520', '-background', '#ffffff',
          '-gravity', 'center', '-extent', '600x600', '-flatten',
          '-quality', '86', jpgRel
        ], { stdio: 'ignore' });
      } else {
        execFileSync('ffmpeg', [
          '-y', '-loglevel', 'error', '-i', srcImg,
          '-vf', 'scale=520:520:force_original_aspect_ratio=decrease,pad=600:600:(ow-iw)/2:(oh-ih)/2:color=white',
          '-q:v', '4', jpgRel
        ], { stdio: 'ignore' });
      }
      if (fs.existsSync(jpgRel) && fs.statSync(jpgRel).size > 0) {
        ogImgRel = jpgRel;
        ogImgType = 'image/jpeg';
        jpgCount += 1;
      }
    } catch {
      console.log('Aviso ao converter:', srcImg);
    }
  }

  const priceTxt = typeof p.price === 'number' && p.price > 0
    ? 'A partir de ' + p.price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
    : 'Consulte condições na loja';
  const desc = [p.category, p.cc, priceTxt, 'Simule seu financiamento na Shineray Poços de Caldas.']
    .filter(Boolean).join(' · ');
  const pageUrl = `${BASE_URL}motos/${p.id}.html`;
  const imgUrl = `${BASE_URL}${ogImgRel.replace(/^\.?\//, '')}`;

  const motoHtml = [
    '<!DOCTYPE html>',
    '<html lang="pt-BR">',
    '<head>',
    '<meta charset="UTF-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    `<title>${esc(p.name)} — Shineray Poços de Caldas</title>`,
    `<meta name="description" content="${esc(desc)}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Shineray Poços de Caldas">',
    `<meta property="og:title" content="${esc(p.name)} — Shineray Poços de Caldas">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:image" content="${esc(imgUrl)}">`,
    `<meta property="og:image:secure_url" content="${esc(imgUrl)}">`,
    `<meta property="og:image:type" content="${ogImgType}">`,
    '<meta property="og:image:width" content="600">',
    '<meta property="og:image:height" content="600">',
    `<meta property="og:url" content="${esc(pageUrl)}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:title" content="${esc(p.name)} — Shineray Poços de Caldas">`,
    `<meta name="twitter:description" content="${esc(desc)}">`,
    `<meta name="twitter:image" content="${esc(imgUrl)}">`,
    '<style>body{margin:0;min-height:100svh;display:grid;place-items:center;background:#111113;color:#f4f2ef;font-family:system-ui,sans-serif;text-align:center;padding:24px}main{max-width:420px}img{width:260px;max-width:100%;height:auto;background:#fff;border-radius:12px;padding:12px}a{display:inline-block;margin-top:16px;padding:12px 20px;border-radius:8px;background:#d71920;color:#fff;text-decoration:none;font-weight:600}</style>',
    '</head>',
    '<body>',
    `<main><img src="../${esc(ogImgRel)}" alt="${esc(p.name)}"><h1>${esc(p.name)}</h1><p>${esc(desc)}</p><a href="../#simulador-financeiro">Abrir no site Shineray Poços de Caldas</a></main>`,
    '<script>window.location.replace("../#simulador-financeiro");</script>',
    '</body>',
    '</html>'
  ].join('\n');

  fs.writeFileSync(path.join('motos', `${p.id}.html`), motoHtml);
}
console.log(`OK geradas ${catalog.length} paginas em motos/ (${jpgCount} JPGs em assets/og/)`);

// Atualiza o modal de pré-análise no index.html
if (!html.includes('__shinerayFotoPreview')) {
  const helperCode = [
    "    const __shinerayFotoMap = Object.create(null);",
    "    const __normModelo = (s) => String(s || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().replace(/\\s+/g, ' ').trim();",
    "    fetch('./catalog.json', { cache: 'no-cache' })",
    "      .then((r) => (r.ok ? r.json() : []))",
    "      .then((list) => { if (Array.isArray(list)) list.forEach((p) => { if (p && p.name && p.id) __shinerayFotoMap[__normModelo(p.name)] = p.id; }); })",
    "      .catch(() => {});",
    "    const __shinerayFotoPreview = (textoResumo) => {",
    "      const m = String(textoResumo || '').match(/\\*Modelo:\\*\\s*([^\\n]+)/i);",
    "      const nomeModelo = m ? m[1].trim() : (document.getElementById('financeModel')?.value || '');",
    "      const slug = __shinerayFotoMap[__normModelo(nomeModelo)];",
    "      return slug ? new URL('motos/' + slug + '.html', window.location.href).href : '';",
    "    };"
  ].join('\n');

  if (!html.includes("let resumoPedido = 'Análise de crédito';")) {
    throw new Error('Modal de credito nao encontrado em index.html');
  }
  html = html.replace(
    "let resumoPedido = 'Análise de crédito';",
    () => "let resumoPedido = 'Análise de crédito';\n" + helperCode
  );

  const oldMsgRe = /const mensagem = encodeURIComponent\(\s*`Olá! Quero fazer uma análise de crédito\.\\n\\n` \+/;
  if (!oldMsgRe.test(html)) {
    throw new Error('Bloco const mensagem nao encontrado em index.html');
  }
  html = html.replace(
    oldMsgRe,
    () => "const __linkFoto = __shinerayFotoPreview(resumoPedido);\n      const mensagem = encodeURIComponent(\n        (__linkFoto ? `${__linkFoto}\\n\\n` : '') +\n        `Olá! Quero fazer uma análise de crédito.\\n\\n` +"
  );

  const scriptMatch = html.match(/<script id="shineray-credit-modal-js">([\s\S]*?)<\/script>/);
  if (scriptMatch) new Function(scriptMatch[1]);

  fs.writeFileSync('index.html', html);
  console.log('OK index.html -> link com foto da moto adicionado na simulacao');
} else {
  console.log('OK index.html -> ja configurado');
}

// Atualiza fallback no conversion.js
if (fs.existsSync('conversion.js')) {
  let conv = fs.readFileSync('conversion.js', 'utf8');
  if (!conv.includes('const catalogIds = {};')) {
    conv = conv.replace('let options = Object.keys(MODELOS);', () => 'let options = Object.keys(MODELOS);\n  const catalogIds = {};');
    conv = conv.replace(
      'if (!MODELOS[p.name]) MODELOS[p.name] = buildFromCatalog(p);',
      () => 'if (p.id) catalogIds[p.name] = p.id;\n        if (!MODELOS[p.name]) MODELOS[p.name] = buildFromCatalog(p);'
    );
    conv = conv.replace(
      "const msg = `Olá! Gostaria de receber uma simulação oficial para a ${model}.",
      () => "const __prev = catalogIds[model] ? new URL('motos/' + catalogIds[model] + '.html', window.location.href).href + '\\n\\n' : '';\n    const msg = `${__prev}Olá! Gostaria de receber uma simulação oficial para a ${model}."
    );
    conv = conv.replace(
      "const msg = `Olá! Gostaria de consultar o valor e receber uma simulação oficial para a ${model} em ${term}x.`;",
      () => "const __prev = catalogIds[model] ? new URL('motos/' + catalogIds[model] + '.html', window.location.href).href + '\\n\\n' : '';\n      const msg = `${__prev}Olá! Gostaria de consultar o valor e receber uma simulação oficial para a ${model} em ${term}x.`;"
    );
    fs.writeFileSync('conversion.js', conv);
    console.log('OK conversion.js -> sincronizado');
  }
}
