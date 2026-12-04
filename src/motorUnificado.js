import { norm, tituloMunicipio, chavesPadrao, RESULTADOS } from './eleitoral.jsx';
import { DIRETORIO_POR_NORM } from './diretoriosPsol.jsx';

/* ==========================================================================
   TABULUM — Motor Unificado
   (Emendas × Agendas/Diárias × Leads × Círculos Territoriais × ROI × PSOL × Votos)
   Sem dados sensíveis. Linguagem natural voltada para decisão estratégica.
   ========================================================================== */

/* ------------------------------ formatadores ------------------------------ */
const nf0 = new Intl.NumberFormat('pt-BR');
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export const fmtInt = (n) =>
  n === null || n === undefined || Number.isNaN(n) ? '—' : nf0.format(Math.round(n));

export const fmtBRL = (n) => brl.format(n || 0);

export function fmtBRLCompact(n) {
  const v = n || 0;
  const a = Math.abs(v);
  if (a >= 1e6) return `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;
  if (a >= 1e3) return `R$ ${Math.round(v / 1e3).toLocaleString('pt-BR')} mil`;
  return fmtBRL(v);
}

export const fmtHoras = (h) =>
  h === null || h === undefined || !Number.isFinite(h)
    ? '—'
    : `${h.toLocaleString('pt-BR', { minimumFractionDigits: h > 0 && h < 10 ? 1 : 0, maximumFractionDigits: 1 })}h`;

export const fmtDiarias = (d) =>
  d === null || d === undefined || !Number.isFinite(d)
    ? '—'
    : `${d.toLocaleString('pt-BR', { minimumFractionDigits: d % 1 !== 0 ? 1 : 0, maximumFractionDigits: 1 })}`;

export const fmtPct = (n, d = 1) =>
  n === null || n === undefined || !Number.isFinite(n)
    ? '—'
    : `${n.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })}%`;

export const fmtSigned = (n) =>
  n === null || n === undefined || Number.isNaN(n) ? '—' : `${n > 0 ? '+' : ''}${nf0.format(Math.round(n))}`;

export const fmtSignedPct = (n) =>
  n === null || n === undefined || !Number.isFinite(n)
    ? '—'
    : `${n > 0 ? '+' : ''}${n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

export const fmtDataBr = (iso) => {
  if (!iso || typeof iso !== 'string') return '—';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
};

export const dinheiroCsv = (n) => (n || 0).toFixed(2).replace('.', ',');

export function parseCurrency(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const s = String(v).trim();
  if (/^[+-]?\d+(?:\.\d+)?e[+-]?\d+$/i.test(s)) return parseFloat(s) || 0;
  const c = s.replace(/[R$\s.]/g, '').replace(',', '.');
  return parseFloat(c) || 0;
}

export function compararValores(va, vb, dir = 'desc') {
  const vazioA = va === null || va === undefined || va === '' || (typeof va === 'number' && Number.isNaN(va));
  const vazioB = vb === null || vb === undefined || vb === '' || (typeof vb === 'number' && Number.isNaN(vb));
  if (vazioA && vazioB) return 0;
  if (vazioA) return 1;
  if (vazioB) return -1;
  const cmp =
    typeof va === 'number' && typeof vb === 'number'
      ? va - vb
      : String(va).localeCompare(String(vb), 'pt-BR', { sensitivity: 'base', numeric: true });
  return dir === 'asc' ? cmp : -cmp;
}

/* --------------------- círculos territoriais e evolução ------------------- */
export const CIRCULOS_META = {
  consolidacao: {
    id: 'consolidacao',
    nivel: 2,
    label: 'Consolidação',
    faixa: '> 400 votos',
    cor: '#db2777',
    texto: '#ffffff',
    badge: 'bg-pink-600 text-white',
    desc: 'Onde já tínhamos base acima de 400 votos e o objetivo era consolidar e fidelizar.',
  },
  expansao: {
    id: 'expansao',
    nivel: 1,
    label: 'Expansão',
    faixa: '100 a 400 votos',
    cor: '#f59e0b',
    texto: '#0f172a',
    badge: 'bg-amber-300 text-slate-900',
    desc: 'Onde já tínhamos entrada (100 a 400 votos ou aposta estratégica) para ampliar raízes.',
  },
  semeadura: {
    id: 'semeadura',
    nivel: 0,
    label: 'Semeadura',
    faixa: '< 100 votos',
    cor: '#0284c7',
    texto: '#ffffff',
    badge: 'bg-sky-600 text-white',
    desc: 'Cidades com menos de 100 votos na eleição anterior onde buscamos semear a candidatura.',
  },
};

export const STATUS_CIRCULO = {
  floresceu: {
    id: 'floresceu',
    label: 'Consolidação floresceu',
    cor: '#db2777',
    texto: '#ffffff',
    badge: 'bg-pink-600 text-white',
    desc: 'Cidade de Consolidação (>400 votos) que seguiu crescendo na eleição seguinte.',
  },
  virou_consolidacao: {
    id: 'virou_consolidacao',
    label: 'Virou Consolidação',
    cor: '#be123c',
    texto: '#ffffff',
    badge: 'bg-rose-700 text-white',
    desc: 'Era Expansão ou Semeadura e rompeu a barreira dos 400 votos.',
  },
  germinou_subiu: {
    id: 'germinou_subiu',
    label: 'Germinou → Expansão',
    cor: '#0284c7',
    texto: '#ffffff',
    badge: 'bg-sky-700 text-white',
    desc: 'Era Semeadura (<100 votos) e alcançou 100+ votos, subindo para Expansão.',
  },
  expandiu: {
    id: 'expandiu',
    label: 'Raízes expandiram',
    cor: '#f59e0b',
    texto: '#0f172a',
    badge: 'bg-amber-300 text-slate-900',
    desc: 'Cidade de Expansão que cresceu em votos e fortaleceu a base local.',
  },
  germinou: {
    id: 'germinou',
    label: 'Semente germinou',
    cor: '#38bdf8',
    texto: '#082f49',
    badge: 'bg-sky-200 text-sky-950',
    desc: 'Cidade de Semeadura que aumentou a votação (ou saiu do zero).',
  },
  atencao: {
    id: 'atencao',
    label: 'Precisa atenção',
    cor: '#cbd5e1',
    texto: '#334155',
    badge: 'bg-slate-200 text-slate-700',
    desc: 'Ficou estável ou teve queda de votos em relação à eleição de partida.',
  },
};

export function classificarCirculoPorVoto(votos) {
  const v = Number(votos) || 0;
  if (v > 400) return 'consolidacao';
  if (v >= 100) return 'expansao';
  return 'semeadura';
}

function normalizarCirculoPlanilha(txt) {
  const n = norm(txt);
  if (!n) return '';
  if (n.includes('CONSOLIDACAO')) return 'consolidacao';
  if (n.includes('EXPANSAO')) return 'expansao';
  if (n.includes('SEMEADURA')) return 'semeadura';
  return '';
}

/* --------------------- constantes de filtros e modos ---------------------- */
export const FILTROS_PADRAO = {
  // Território
  regioes: [],
  associacoes: [],
  municipios: [],
  recorteFloripa: 'todos', // 'todos' (SC Inteira) | 'interior' (Sem Floripa) | 'floripa' (Apenas Floripa)
  excluirFloripa: false,   // compatibilidade
  diretorioPsol: 'todos',  // 'todos' | 'com' | 'sem'
  circulos: [],            // ['consolidacao', 'expansao', 'semeadura']
  statusCirculo: [],       // ['floresceu', 'virou_consolidacao', ...]
  // Presença & Equipe
  articuladores: [],
  periodoAgenda: '2023_2026', // '2023_2026' | 'campanha_2026' | 'pre_campanha_2026' | 'fev23_dez25' | '2025_2026' | '2019_2022' | 'todos' | 'custom' | 'datas'
  anosAgenda: [],
  dataIniAgenda: '',       // YYYY-MM-DD
  dataFimAgenda: '',       // YYYY-MM-DD
  faixaDiarias: 'todos',   // 'todos' | 'com' | '2mais' | '5mais' | 'sem'
  classesAgenda: [],
  apenasPresenciais: true,
  // Emendas
  anosEmenda: [],
  situacoes: [],
  modalidades: [],
  entidades: [],
  temas: [],
  uos: [],
  incluirExecDireta: false,
  // Leads (anonimizados)
  temasLeads: [],
  origensLeads: [],
  // Eleições
  baseKey: '',
  compKey: '',
  criterio: 'media', // 'media' | 'qualquer'
  // Busca e atalhos rápidos
  busca: '',
  resEmenda: [],
  resAgenda: [],
  resLeads: [],
  quadrante4: '',
};

export const PERIODOS_AGENDA = [
  { key: '2023_2026', label: 'Mandato atual (2023–2026)', anos: ['2023', '2024', '2025', '2026'] },
  { key: 'campanha_2026', label: 'Campanha 2026 (ago–out)', inicio: '2026-08-01', fim: '2026-10-31' },
  { key: 'pre_campanha_2026', label: 'Pré-campanha 2026 (jan–jul)', inicio: '2026-01-01', fim: '2026-07-31' },
  { key: 'fev23_dez25', label: 'Fev/2023 a Dez/2025 (planilha)', inicio: '2023-02-01', fim: '2025-12-31' },
  { key: '2025_2026', label: 'Biênio 2025–2026', anos: ['2025', '2026'] },
  { key: '2019_2022', label: 'Ciclo anterior (2019–2022)', anos: ['2019', '2020', '2021', '2022'] },
  { key: 'todos', label: 'Histórico completo', anos: null },
];

export const MODOS_MAPA = [
  { key: 'matriz_circulos', label: 'Círculos × Votos', tipo: 'matriz', campoY: 'circuloNivel', labelY: 'círculo', tituloY: 'Círculo Territorial', fmtY: (v) => (v >= 2 ? 'Consolidação' : v >= 1 ? 'Expansão' : 'Semeadura') },
  { key: 'matriz_diarias', label: 'Diárias × Votos', tipo: 'matriz', campoY: 'diariasAgenda', labelY: 'diárias', tituloY: 'Diárias na Cidade (Agenda)', fmtY: fmtDiarias },
  { key: 'matriz_agendas', label: 'Agendas × Votos', tipo: 'matriz', campoY: 'agendas', labelY: 'agendas', tituloY: 'Visitas / Agendas', fmtY: fmtInt },
  { key: 'matriz_emendas', label: 'Emendas × Votos', tipo: 'matriz', campoY: 'emendas', labelY: 'emendas', tituloY: 'Valor em Emendas', fmtY: fmtBRLCompact },
  { key: 'matriz_leads', label: 'Leads × Votos', tipo: 'matriz', campoY: 'leads', labelY: 'leads', tituloY: 'Leads Cadastrados', fmtY: fmtInt },
  { key: 'matriz_combinado', label: 'Atuação Total × Votos', tipo: 'matriz', campoY: 'indice', labelY: 'atuação', tituloY: 'Atuação Total (Agenda + Emenda + Leads)', fmtY: (v) => `${Math.round(v)} pts` },
  { key: 'evolucao_estrategia', label: 'Resultado da Estratégia', tipo: 'estrategia' },
  { key: 'conv_emendas', label: 'Conversão das Emendas', tipo: 'emendas' },
  { key: 'conv_agendas', label: 'Conversão das Agendas', tipo: 'agendas' },
  { key: 'conv_leads', label: 'Conversão dos Leads', tipo: 'leads' },
  { key: 'quad_presenca', label: 'Presença × Emendas', tipo: 'quadrantes' },
];

export const METRICAS_ELEITORAIS = [
  { key: 'vComp', label: 'Total de votos', curto: 'votos', tipo: 'positivo', fmt: fmtInt },
  { key: 'delta', label: 'Ganho de votos (nº)', curto: 'ganho', tipo: 'variacao', fmt: fmtSigned },
  { key: 'deltaPct', label: 'Crescimento (%)', curto: 'crescimento', tipo: 'variacao', fmt: fmtSignedPct },
];

/* ----------------- resultados de conversão (emendas, agendas, leads) ------ */
export const RESULTADOS_EMENDAS = RESULTADOS;

export const RESULTADOS_AGENDAS = {
  visitado_cresceu: {
    label: 'Visitado e cresceu',
    cor: '#db2777',
    texto: '#ffffff',
    badge: 'bg-pink-600 text-white',
    desc: 'Teve visita do mandato e os votos cresceram acima da média do estado',
  },
  visitado_pouco: {
    label: 'Visitado, cresceu pouco',
    cor: '#f59e0b',
    texto: '#0f172a',
    badge: 'bg-amber-300 text-slate-900',
    desc: 'Teve visita do mandato; os votos cresceram, mas abaixo da média do estado',
  },
  visitado_caiu: {
    label: 'Visitado e não cresceu',
    cor: '#be123c',
    texto: '#ffffff',
    badge: 'bg-rose-700 text-white',
    desc: 'Teve visita do mandato e os votos caíram ou ficaram estáveis',
  },
  cresceu_sem_visita: {
    label: 'Cresceu sem visita',
    cor: '#0284c7',
    texto: '#ffffff',
    badge: 'bg-sky-600 text-white',
    desc: 'Não teve visita no período, mas os votos cresceram (base espontânea)',
  },
  sem_visita_sem_cresc: {
    label: 'Sem visita e sem crescimento',
    cor: '#cbd5e1',
    texto: '#334155',
    badge: 'bg-slate-200 text-slate-700',
    desc: 'Não teve visita no período e os votos não cresceram',
  },
};

export const RESULTADOS_LEADS = {
  lead_cresceu: {
    label: 'Com leads e cresceu',
    cor: '#db2777',
    texto: '#ffffff',
    badge: 'bg-pink-600 text-white',
    desc: 'Tem leads cadastrados e os votos cresceram acima da média do estado',
  },
  lead_pouco: {
    label: 'Com leads, cresceu pouco',
    cor: '#f59e0b',
    texto: '#0f172a',
    badge: 'bg-amber-300 text-slate-900',
    desc: 'Tem leads cadastrados; cresceu em votos, mas abaixo da média do estado',
  },
  lead_nao_cresceu: {
    label: 'Com leads e não cresceu',
    cor: '#be123c',
    texto: '#ffffff',
    badge: 'bg-rose-700 text-white',
    desc: 'Tem leads cadastrados, mas os votos ficaram estáveis ou caíram',
  },
  cresceu_sem_lead: {
    label: 'Cresceu sem leads',
    cor: '#0284c7',
    texto: '#ffffff',
    badge: 'bg-sky-600 text-white',
    desc: 'Não tem leads cadastrados, mas cresceu nas urnas (oportunidade de captação)',
  },
  sem_lead_sem_cresc: {
    label: 'Sem leads e sem crescimento',
    cor: '#cbd5e1',
    texto: '#334155',
    badge: 'bg-slate-200 text-slate-700',
    desc: 'Não tem leads cadastrados e os votos não cresceram',
  },
};

export const QUADRANTES_4 = {
  Q1: {
    id: 'Q1',
    label: 'Visita + Emenda',
    cor: '#db2777',
    texto: '#ffffff',
    badge: 'bg-pink-600 text-white',
    desc: 'Cidades que receberam visitas e emendas no período',
  },
  Q2: {
    id: 'Q2',
    label: 'Emenda sem visita',
    cor: '#facc15',
    texto: '#422006',
    badge: 'bg-amber-300 text-slate-900',
    desc: 'Receberam emendas, mas ainda não tiveram visita no período',
  },
  Q3: {
    id: 'Q3',
    label: 'Visita sem emenda',
    cor: '#0284c7',
    texto: '#ffffff',
    badge: 'bg-sky-600 text-white',
    desc: 'Tiveram visitas do mandato, mas nenhuma emenda no período',
  },
  Q4: {
    id: 'Q4',
    label: 'Sem visita e sem emenda',
    cor: '#e2e8f0',
    texto: '#475569',
    badge: 'bg-slate-200 text-slate-700',
    desc: 'Sem visita e sem emenda registrada no recorte atual',
  },
};

/* ----------------- matriz bivariada 3x3 (cores primárias) ----------------- */
export const MATRIZ_3X3 = {
  '2_0': {
    id: '2_0', y: 2, x: 0, cor: '#f9a8d4', texto: '#831843',
    titulo: 'Faixa alta no eixo vertical, poucos votos',
    curto: 'Esforço a converter',
    desc: 'Está no topo em atuação ou círculo de base, mas o desempenho eleitoral ficou abaixo do esperado. Vale revisar a articulação local.',
  },
  '2_1': {
    id: '2_1', y: 2, x: 1, cor: '#f43f5e', texto: '#ffffff',
    titulo: 'Faixa alta, resultado intermediário',
    curto: 'Em consolidação',
    desc: 'Base forte ou muita atuação com desempenho intermediário nas urnas. Bom terreno para consolidar.',
  },
  '2_2': {
    id: '2_2', y: 2, x: 2, cor: '#db2777', texto: '#ffffff',
    titulo: 'Faixa alta e melhor resultado nas urnas',
    curto: 'Jardim florido (polo forte)',
    desc: 'Núcleo principal do mandato: combina presença/base forte com ótima resposta eleitoral.',
  },
  '1_0': {
    id: '1_0', y: 1, x: 0, cor: '#fef08a', texto: '#713f12',
    titulo: 'Faixa média, poucos votos',
    curto: 'Precisa regar',
    desc: 'Atuação moderada ou círculo de Expansão com resposta eleitoral ainda tímida.',
  },
  '1_1': {
    id: '1_1', y: 1, x: 1, cor: '#facc15', texto: '#422006',
    titulo: 'Faixa média e resultado médio',
    curto: 'Crescimento equilibrado',
    desc: 'Municípios no meio da tabela nos dois critérios.',
  },
  '1_2': {
    id: '1_2', y: 1, x: 2, cor: '#f59e0b', texto: '#ffffff',
    titulo: 'Faixa média, ótimo resultado nas urnas',
    curto: 'Ótimo retorno',
    desc: 'Responde muito bem em votos mesmo com atuação moderada ou partindo da Expansão. Vale reforçar presença.',
  },
  '0_0': {
    id: '0_0', y: 0, x: 0, cor: '#bae6fd', texto: '#0c4a6e',
    titulo: 'Faixa inicial e poucos votos',
    curto: 'Baixa presença',
    desc: 'Território de Semeadura ou pouca atuação registrada e votação inicial.',
  },
  '0_1': {
    id: '0_1', y: 0, x: 1, cor: '#38bdf8', texto: '#082f49',
    titulo: 'Faixa inicial, resultado intermediário',
    curto: 'Germinando bem',
    desc: 'Mesmo com pouca atuação ou partindo da Semeadura, já respondeu bem nas urnas.',
  },
  '0_2': {
    id: '0_2', y: 0, x: 2, cor: '#0284c7', texto: '#ffffff',
    titulo: 'Faixa inicial, alto resultado nas urnas',
    curto: 'Destaque orgânico (prioridade!)',
    desc: 'Grande resposta nas urnas mesmo partindo da Semeadura ou sem atuação proporcional. Prioridade para fortalecer vínculo.',
  },
};

/* ------------------------- matemática interna ----------------------------- */
const SEM_MUNICIPIO = new Set(['ESTADUAL', 'ESTADO']);

function percentile(vals, p) {
  if (!vals.length) return 0;
  const a = [...vals].sort((x, y) => x - y);
  const idx = (p / 100) * (a.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return a[lo] + (a[hi] - a[lo]) * (idx - lo);
}

function median(vals) {
  return vals.length ? percentile(vals, 50) : null;
}

function rankAvg(arr) {
  const idx = arr.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
  const r = new Array(arr.length);
  let i = 0;
  while (i < idx.length) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[idx[k][1]] = avg;
    i = j + 1;
  }
  return r;
}

function spearman(x, y) {
  if (x.length < 8) return null;
  const rx = rankAvg(x);
  const ry = rankAvg(y);
  const n = rx.length;
  const mx = rx.reduce((a, b) => a + b, 0) / n;
  const my = ry.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = rx[i] - mx, dy = ry[i] - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null;
}

function scoreAtivos(valores) {
  const idxAtivos = [];
  const valAtivos = [];
  valores.forEach((v, i) => {
    if (v > 0) { idxAtivos.push(i); valAtivos.push(v); }
  });
  const out = new Array(valores.length).fill(0);
  if (!valAtivos.length) return out;
  if (valAtivos.length === 1) {
    out[idxAtivos[0]] = 100;
    return out;
  }
  const ranks = rankAvg(valAtivos);
  const n = valAtivos.length;
  idxAtivos.forEach((origIdx, k) => {
    out[origIdx] = 10 + ((ranks[k] - 1) / (n - 1)) * 90;
  });
  return out;
}

function calcularFaixas3(valores, tipo, fmt) {
  const validos = valores.filter((v) => v !== null && v !== undefined && Number.isFinite(v));
  if (!validos.length) {
    return { c1: 0, c2: 0, faixa: () => 0, labels: ['Baixo', 'Médio', 'Alto'] };
  }

  if (tipo === 'variacao') {
    const pos = validos.filter((v) => v > 0);
    const c2 = pos.length ? percentile(pos, 50) : 1;
    return {
      c1: 0,
      c2,
      faixa: (v) => {
        if (v === null || v === undefined || !Number.isFinite(v) || v <= 0) return 0;
        return v <= c2 ? 1 : 2;
      },
      labels: ['Queda ou estável', `Crescimento até ${fmt(c2)}`, `Acima de ${fmt(c2)}`],
    };
  }

  const ativos = validos.filter((v) => v > 0);
  if (!ativos.length) {
    return { c1: 0, c2: 0, faixa: () => 0, labels: ['Nenhum', '—', '—'] };
  }

  const zeros = validos.length - ativos.length;
  if (zeros / validos.length >= 0.25) {
    const corteAlto = percentile(ativos, 50) || Math.min(...ativos);
    return {
      c1: 0,
      c2: corteAlto,
      faixa: (v) => {
        if (!v || v <= 0) return 0;
        return v <= corteAlto ? 1 : 2;
      },
      labels: ['Nenhum registro', `Até ${fmt(corteAlto)}`, `Acima de ${fmt(corteAlto)}`],
    };
  }

  let c1 = percentile(validos, 33.33);
  let c2 = percentile(validos, 66.67);
  if (c2 <= c1) {
    c1 = 0;
    c2 = percentile(ativos, 50);
  }
  return {
    c1,
    c2,
    faixa: (v) => {
      if (v === null || v === undefined || !Number.isFinite(v) || v <= c1) return 0;
      return v <= c2 ? 1 : 2;
    },
    labels: [`Até ${fmt(c1)}`, `${fmt(c1)} a ${fmt(c2)}`, `Acima de ${fmt(c2)}`],
  };
}

function descreverRelacao(rho, assunto) {
  if (rho === null) {
    return { nivel: 'Dados insuficientes', tom: 'slate', rho: null, frase: `Poucas cidades neste recorte para avaliar a relação entre ${assunto}.` };
  }
  const a = Math.abs(rho);
  if (rho < 0.15) {
    return { nivel: 'Sem relação clara', tom: 'slate', rho, frase: `Neste recorte, ${assunto} ainda não mostram ligação direta.` };
  }
  if (a < 0.35) {
    return { nivel: 'Relação leve', tom: 'amber', rho, frase: `Há um sinal leve de que mais ${assunto} acompanham mais votos.` };
  }
  if (a < 0.55) {
    return { nivel: 'Relação moderada', tom: 'sky', rho, frase: `Onde há mais ${assunto}, os votos costumam andar junto em boa parte das cidades.` };
  }
  return { nivel: 'Relação forte', tom: 'pink', rho, frase: `Cidades com mais ${assunto} concentram claramente os melhores resultados nas urnas.` };
}

function nomeMaisBonito(atual, novo) {
  if (!atual) return novo;
  if (!novo) return atual;
  const atualEhCaps = atual === atual.toUpperCase();
  const novoEhCaps = novo === novo.toUpperCase();
  if (atualEhCaps && !novoEhCaps) return novo;
  return atual;
}

function resumirRoi(lista) {
  const emendas = lista.reduce((s, r) => s + r.emendas, 0);
  const vBase = lista.reduce((s, r) => s + r.vBase, 0);
  const vComp = lista.reduce((s, r) => s + r.vComp, 0);
  const delta = vComp - vBase;
  return {
    cidades: lista.length,
    comEmenda: lista.filter((r) => r.emendas > 0).length,
    emendas,
    vBase,
    vComp,
    delta,
    roiBase: vBase > 0 && emendas > 0 ? emendas / vBase : null,
    roiComp: vComp > 0 && emendas > 0 ? emendas / vComp : null,
    roiGanho: delta > 0 && emendas > 0 ? emendas / delta : null,
  };
}

/* --------------------- motor principal de cruzamento ---------------------- */
export function calcularPainelUnificado({
  emendasTodas = [],
  eleitoral = null,
  agenda = null,
  leads = null,
  estrategia = null,
  filtros = FILTROS_PADRAO,
  modoMapa = 'matriz_agendas',
  metricaX = 'vComp',
}) {
  const f = { ...FILTROS_PADRAO, ...filtros };
  const recorteFloripa =
    f.recorteFloripa && f.recorteFloripa !== 'todos'
      ? f.recorteFloripa
      : f.excluirFloripa
      ? 'interior'
      : 'todos';

  const pad = eleitoral && eleitoral.eleicoes.length ? chavesPadrao(eleitoral) : { baseKey: '', compKey: '' };
  const baseKey = f.baseKey || pad.baseKey;
  const compKey = f.compKey || pad.compKey;
  const elBase = eleitoral ? eleitoral.eleicoes.find((e) => e.key === baseKey) || null : null;
  const elComp = eleitoral ? eleitoral.eleicoes.find((e) => e.key === compKey) || null : null;

  // Mapas auxiliares de região/associação
  const regiaoMap = new Map();
  const assocMap = new Map();
  const contRegEmenda = new Map();

  (emendasTodas || []).forEach((e) => {
    const k = norm(e['MUNICÍPIO']);
    const rg = String(e.REGIÃO || '').trim();
    if (!k || !rg || SEM_MUNICIPIO.has(norm(rg))) return;
    if (!contRegEmenda.has(k)) contRegEmenda.set(k, new Map());
    const c = contRegEmenda.get(k);
    c.set(rg, (c.get(rg) || 0) + 1);
  });
  contRegEmenda.forEach((c, k) => {
    let best = '', n = 0;
    c.forEach((v, rg) => { if (v > n) { n = v; best = rg; } });
    if (best) regiaoMap.set(k, best);
  });
  if (eleitoral) {
    eleitoral.munis.forEach((m) => {
      if (m.regiao) regiaoMap.set(m.norm, m.regiao);
      if (m.associacao) assocMap.set(m.norm, m.associacao);
    });
  }

  const mSet = new Set((f.municipios || []).map(norm));
  const rSet = new Set((f.regioes || []).map(norm));
  const aSet = new Set((f.associacoes || []).map(norm));
  const artSet = new Set((f.articuladores || []).map(norm));
  const clsSet = new Set(f.classesAgenda || []);
  const temasLeadSet = new Set(f.temasLeads || []);
  const origensLeadSet = new Set(f.origensLeads || []);
  const dirFiltro = f.diretorioPsol || 'todos';
  const circSet = new Set(f.circulos || []);
  const statusCircSet = new Set(f.statusCirculo || []);
  const faixaDiarias = f.faixaDiarias || 'todos';
  const buscaNorm = norm(f.busca);
  const buscaLower = String(f.busca || '').trim().toLowerCase();

  const passaFloripa = (k, ignorarRecorte = false) => {
    if (ignorarRecorte) return true;
    if (recorteFloripa === 'interior' && k === 'FLORIANOPOLIS') return false;
    if (recorteFloripa === 'floripa' && k !== 'FLORIANOPOLIS') return false;
    return true;
  };

  const passaTerritorio = (k, regFallback = '', ignorarRecorte = false) => {
    if (!passaFloripa(k, ignorarRecorte)) return false;
    if (dirFiltro === 'com' && !DIRETORIO_POR_NORM.has(k)) return false;
    if (dirFiltro === 'sem' && DIRETORIO_POR_NORM.has(k)) return false;
    if (mSet.size && !mSet.has(k)) return false;
    const reg = regiaoMap.get(k) || regFallback || '';
    if (rSet.size && !rSet.has(norm(reg))) return false;
    const assoc = assocMap.get(k) || '';
    if (aSet.size && !aSet.has(norm(assoc))) return false;
    return true;
  };

  // Helper de filtragem de Emendas (usado tanto com recorte Floripa quanto sem ele para o comparativo de ROI)
  const filtrarEmendasLista = (ignorarRecorte = false) =>
    (emendasTodas || []).filter((e) => {
      const k = norm(e['MUNICÍPIO']);
      if (k && !SEM_MUNICIPIO.has(k)) {
        if (!passaTerritorio(k, e.REGIÃO, ignorarRecorte)) return false;
      } else if (dirFiltro === 'com' || (!ignorarRecorte && recorteFloripa === 'floripa')) {
        return false;
      }
      if (!passaFloripa(k, ignorarRecorte)) return false;
      if (mSet.size && !mSet.has(k)) return false;
      if (rSet.size && !rSet.has(norm(regiaoMap.get(k) || e.REGIÃO || ''))) return false;
      if (aSet.size && !aSet.has(norm(assocMap.get(k) || ''))) return false;

      if (artSet.size && !artSet.has(norm(e.ARTICULADOR))) return false;
      if (f.anosEmenda.length && !f.anosEmenda.includes(String(e.ANO || '').trim())) return false;
      if (f.situacoes.length && !f.situacoes.includes(e.SITUAÇÃO)) return false;
      if (f.modalidades.length && !f.modalidades.includes(e.MODALIDADE)) return false;
      if (f.entidades.length && !f.entidades.includes(e['RAZÃO SOCIAL'])) return false;
      if (f.temas.length && !f.temas.includes(e.TEMA)) return false;
      if (f.uos.length && !f.uos.includes(e['UNIDADE ORÇAMENTÁRIA'])) return false;
      if (buscaLower && !JSON.stringify(e).toLowerCase().includes(buscaLower)) return false;
      return true;
    });

  // 1) Filtragem das EMENDAS
  const emendasBase = filtrarEmendasLista(false);
  const emendasSemRecorte = filtrarEmendasLista(true);

  const isExecDireta = (e) => /execu[cç][aã]o direta/i.test(String(e.MODALIDADE || ''));
  const emendasCruzamento = f.incluirExecDireta ? emendasBase : emendasBase.filter((e) => !isExecDireta(e));
  const emendasCruzSemRecorte = f.incluirExecDireta ? emendasSemRecorte : emendasSemRecorte.filter((e) => !isExecDireta(e));

  // 2) Filtragem das AGENDAS (suporta presets por ano, presets por data exata e intervalo livre De/Até)
  const periodoInfo = PERIODOS_AGENDA.find((p) => p.key === f.periodoAgenda);
  const usandoDatasLivres = f.periodoAgenda === 'datas' || Boolean(f.dataIniAgenda || f.dataFimAgenda);
  const dataIniEfetiva = usandoDatasLivres ? (f.dataIniAgenda || '') : (periodoInfo && periodoInfo.inicio) || '';
  const dataFimEfetiva = usandoDatasLivres ? (f.dataFimAgenda || '') : (periodoInfo && periodoInfo.fim) || '';

  const anosAgendaAtivos = new Set(
    dataIniEfetiva || dataFimEfetiva
      ? []
      : f.periodoAgenda === 'custom'
      ? (f.anosAgenda.length ? f.anosAgenda : (agenda ? agenda.anos : []))
      : periodoInfo && periodoInfo.anos
      ? periodoInfo.anos
      : agenda
      ? agenda.anos
      : []
  );

  const agendasBase = (agenda ? agenda.eventos : []).filter((ev) => {
    const dt = String(ev.data || '').slice(0, 10);
    if (dataIniEfetiva && (!dt || dt < dataIniEfetiva)) return false;
    if (dataFimEfetiva && (!dt || dt > dataFimEfetiva)) return false;
    if (!dataIniEfetiva && !dataFimEfetiva && anosAgendaAtivos.size && !anosAgendaAtivos.has(ev.ano)) return false;

    if (f.apenasPresenciais && ev.online) return false;
    if (clsSet.size && !clsSet.has(ev.classe)) return false;
    if (artSet.size && !artSet.has(norm(ev.articulador))) return false;

    if (ev.norm) {
      if (!passaTerritorio(ev.norm)) return false;
    } else if (mSet.size || rSet.size || aSet.size || dirFiltro === 'com' || recorteFloripa === 'floripa') {
      return false;
    }

    if (buscaNorm) {
      const bate =
        norm(ev.titulo).includes(buscaNorm) ||
        ev.norm.includes(buscaNorm) ||
        norm(ev.classe).includes(buscaNorm) ||
        norm(ev.articulador).includes(buscaNorm);
      if (!bate) return false;
    }
    return true;
  });

  // 3) Filtragem dos LEADS (agregados anonimizados)
  const leadsBase = (leads ? leads.grupos : []).filter((g) => {
    if (temasLeadSet.size && !temasLeadSet.has(g.tema)) return false;
    if (origensLeadSet.size && !origensLeadSet.has(g.origem)) return false;
    if (g.norm) {
      if (!passaTerritorio(g.norm)) return false;
    } else if (mSet.size || rSet.size || aSet.size || dirFiltro === 'com' || recorteFloripa === 'floripa') {
      return false;
    }
    if (buscaNorm) {
      const bate =
        g.norm.includes(buscaNorm) ||
        norm(g.tema).includes(buscaNorm) ||
        norm(g.origem).includes(buscaNorm) ||
        norm(g.bairro).includes(buscaNorm);
      if (!bate) return false;
    }
    return true;
  });

  // 4) Agregação por Município
  const agregarEmendas = (lista) => {
    const mp = new Map();
    const semMun = { qtd: 0, total: 0, pago: 0 };
    lista.forEach((e) => {
      const k = norm(e['MUNICÍPIO']);
      const total = parseCurrency(e.TOTAL);
      const pago = parseCurrency(e.PAGO);
      if (!k || SEM_MUNICIPIO.has(k)) {
        semMun.qtd++;
        semMun.total += total;
        semMun.pago += pago;
        return;
      }
      let g = mp.get(k);
      if (!g) {
        g = { nome: String(e['MUNICÍPIO']).trim(), qtd: 0, total: 0, pago: 0, arts: new Map(), porAno: {} };
        mp.set(k, g);
      }
      g.qtd += 1;
      g.total += total;
      g.pago += pago;
      const ano = String(e.ANO || '').trim();
      if (ano) {
        const pa = g.porAno[ano] || (g.porAno[ano] = { qtd: 0, total: 0, pago: 0 });
        pa.qtd += 1;
        pa.total += total;
        pa.pago += pago;
      }
      if (e.ARTICULADOR) {
        const ak = norm(e.ARTICULADOR);
        if (ak) g.arts.set(ak, nomeMaisBonito(g.arts.get(ak), String(e.ARTICULADOR).trim()));
      }
    });
    return { mp, semMun };
  };

  const { mp: emMap, semMun: semMunEmendas } = agregarEmendas(emendasCruzamento);
  const { mp: emMapSemRecorte } = agregarEmendas(emendasCruzSemRecorte);

  // Agendas + cálculo automático de Diárias por cidade e dia presencial
  const agMap = new Map();
  const hojeIso = new Date().toISOString().slice(0, 10);
  agendasBase.forEach((ev) => {
    if (!ev.norm) return;
    let g = agMap.get(ev.norm);
    if (!g) {
      g = {
        nome: ev.municipio,
        qtd: 0,
        presenciais: 0,
        horas: 0,
        ultimaVisita: '',
        arts: new Map(),
        porAno: {},
        diasPresenciais: new Map(), // 'YYYY-MM-DD' -> { mins, n }
      };
      agMap.set(ev.norm, g);
    }
    g.qtd += 1;
    if (!ev.online) {
      g.presenciais += 1;
      const dt = String(ev.data || '').slice(0,
