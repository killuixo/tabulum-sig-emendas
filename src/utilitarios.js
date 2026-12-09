// ============================================================================
// utilitarios.js — peças compartilhadas por vários módulos do Tabulum
// Regra: aqui só entra o que NÃO depende de nenhum outro arquivo do app.
// (Assim qualquer módulo pode importar daqui sem criar "círculos" de importação.)
// ============================================================================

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

// Escolhe a cor do texto (escuro ou branco) para ficar legível sobre uma cor de fundo.
const CORES_CLARAS = new Set(['#f59e0b', '#facc15', '#fef08a', '#38bdf8', '#94a3b8', '#cbd5e1', '#e2e8f0']);
export const corTextoSobre = (cor) => (CORES_CLARAS.has(cor) ? '#0f172a' : '#ffffff');

// Normaliza um texto para comparação: sem acento, MAIÚSCULAS, só letras e números.
// Ex.: "Pântano do Sul" -> "PANTANODOSUL". É a "chave" usada para casar nomes de planilhas diferentes.
export function norm(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}
