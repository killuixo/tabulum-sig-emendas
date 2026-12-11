// ============================================================================
// utilitarios.js — peças compartilhadas por vários módulos do Tabulum
// Regra: aqui só entra o que NÃO depende de nenhum outro arquivo do app.
// (Assim qualquer módulo pode importar daqui sem criar "círculos" de importação.)
// ============================================================================

/**
 * Paleta Oficial da Suíte TABULUM — Mondrian Ciano, Mostarda e Carmesim
 *   - Ciano (teal)     -> acertos, sucesso, conversão, crescimento forte
 *   - Mostarda (amber) -> níveis médios, informações neutras ou discretas
 *   - Carmesim (rose)  -> dados faltantes, pequenos, queda, alertas desfavoráveis
 *   - Roxo (purple)    -> EXCLUSIVO para menções ao PSOL
 */
export const PALETA_TABULUM = {
  ciano: {
    50: '#f0fdfa',
    100: '#ccfbf1',
    300: '#5eead4',
    500: '#14b8a6',
    700: '#0f766e',
    800: '#115e59',
    900: '#134e4a',
  },
  mostarda: {
    50: '#fefce8',
    100: '#fef9c3',
    200: '#fef08a',
    300: '#fde68a',
    400: '#facc15',
    500: '#eab308',
    600: '#ca8a04',
    700: '#a16207',
    800: '#854d0e',
  },
  carmesim: {
    50: '#fff1f2',
    100: '#ffe4e6',
    300: '#fda4af',
    400: '#fb7185',
    600: '#e11d48',
    700: '#be123c',
    800: '#9f1239',
    900: '#881337',
  },
  psol: {
    100: '#f3e8ff',
    800: '#6b21a8',
    900: '#581c87',
  },
  neutro: {
    50: '#f8fafc',
    100: '#f1f5f9',
    200: '#e2e8f0',
    300: '#cbd5e1',
    400: '#94a3b8',
    700: '#334155',
    900: '#0f172a',
  },
};

/**
 * Baixa o mapa/gráfico SVG que está dentro de `container` como imagem PNG.
 *
 * opcoes (todas opcionais):
 *   largura / altura -> tamanho usado se o SVG não informar o seu próprio (padrão 820 x 580)
 *   fundo            -> cor de fundo da imagem baixada (padrão branco)
 */
export function baixarSvgPng(container, nome, opcoes = {}) {
  const { largura = 820, altura = 580, fundo: corFundo = '#ffffff' } = opcoes;
  const svg = container && container.querySelector('svg');
  if (!svg) return;
  const vb = svg.viewBox && svg.viewBox.baseVal;
  const w = (vb && vb.width) || largura;
  const h = (vb && vb.height) || altura;
  const clone = svg.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', w);
  clone.setAttribute('height', h);
  const fundo = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  fundo.setAttribute('width', '100%');
  fundo.setAttribute('height', '100%');
  fundo.setAttribute('fill', corFundo);
  clone.insertBefore(fundo, clone.firstChild);
  const xml = new XMLSerializer().serializeToString(clone);
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    const esc = 2;
    c.width = w * esc;
    c.height = h * esc;
    const ctx = c.getContext('2d');
    ctx.fillStyle = corFundo;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    c.toBlob((b) => {
      if (!b) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = nome;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    });
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
}

// Escolhe automaticamente texto escuro (#0f172a) ou branco (#ffffff) com base na luminância real da cor.
// Funciona com qualquer gradação de Ciano, Mostarda, Carmesim, Neutros ou Roxo (PSOL).
const CORES_CLARAS_CONHECIDAS = new Set([
  '#f0fdfa', '#ccfbf1', '#99f6e4', '#5eead4', '#2dd4bf',
  '#fefce8', '#fef9c3', '#fef08a', '#fde68a', '#fcd34d', '#facc15', '#eab308', '#f59e0b',
  '#fff1f2', '#ffe4e6', '#fecdd3', '#fda4af', '#fb7185',
  '#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1', '#94a3b8',
  '#f3e8ff', '#e9d5ff',
]);

export function corTextoSobre(cor) {
  if (!cor) return '#0f172a';
  const hex = String(cor).trim().toLowerCase();
  if (CORES_CLARAS_CONHECIDAS.has(hex)) return '#0f172a';
  const m = hex.match(/^#([0-9a-f]{6})$/i);
  if (m) {
    const n = parseInt(m[1], 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    // Luminância relativa percebida (WCAG / YIQ)
    const yiq = (r * 299 + g * 587 + b * 114) / 1000;
    return yiq >= 150 ? '#0f172a' : '#ffffff';
  }
  return '#ffffff';
}

// Normaliza um texto para comparação: sem acento, MAIÚSCULAS, só letras e números.
// Ex.: "Pântano do Sul" -> "PANTANODOSUL". É a "chave" usada para casar nomes de planilhas diferentes.
export function norm(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}
