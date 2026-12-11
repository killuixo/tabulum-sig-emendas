import { norm, tituloMunicipio, chavesPadrao } from './eleitoral.jsx';
import {
  fmtInt, fmtBRL, fmtBRLCompact, fmtHoras, fmtPct, fmtSigned, fmtSignedPct,
  parseCurrency, PERIODOS_AGENDA, MATRIZ_3X3, METRICAS_ELEITORAIS,
} from './motorUnificado.js';

/* ==========================================================================
   TABULUM — Motor de Inteligência Temática
   Cruza as 5 Classes e 58 Subclasses oficiais (aba TEMAS) entre:
   Emendas × Agendas × Leads × Votos (295 municípios de SC)
   ========================================================================== */

export { PERIODOS_AGENDA, MATRIZ_3X3, METRICAS_ELEITORAIS };

export function normTema(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/* ---------------- Catálogo oficial das 5 Classes e 58 Subclasses ---------- */
export const CLASSES_TEMAS = [
  {
    id: 'cuidado_natureza',
    nome: 'CUIDADO COM A NATUREZA',
    curto: 'Cuidado com a Natureza',
    cor: '#0F766E',
    corClara: '#F0FDFA',
    corTexto: '#115E59',
    badge: 'bg-teal-700 text-white',
    borda: 'border-t-teal-700',
    desc: 'Meio ambiente, emergência climática, saneamento, resíduos, oceanos, unidades de conservação e bem-estar animal.',
    subclasses: [
      { subclasse: '(geral)', rotulo: 'CUIDADO COM A NATUREZA - Geral' },
      { subclasse: 'Saneamento', rotulo: 'CUIDADO COM A NATUREZA - Saneamento' },
      { subclasse: 'Educação ambiental', rotulo: 'CUIDADO COM A NATUREZA - Educação ambiental' },
      { subclasse: 'Soluções baseadas na natureza', rotulo: 'CUIDADO COM A NATUREZA - Soluções baseadas na natureza' },
      { subclasse: 'Direitos do oceano', rotulo: 'CUIDADO COM A NATUREZA - Direitos do oceano' },
      { subclasse: 'Abelhas sem ferrão', rotulo: 'CUIDADO COM A NATUREZA - Abelhas sem ferrão' },
      { subclasse: 'Compostagem e gestão de resíduos', rotulo: 'CUIDADO COM A NATUREZA - Compostagem e gestão de resíduos' },
      { subclasse: 'Agenda 21, ODS e ESG', rotulo: 'CUIDADO COM A NATUREZA - Agenda 21, ODS e ESG' },
      { subclasse: 'Agrotóxicos e transgênicos', rotulo: 'CUIDADO COM A NATUREZA - Agrotóxicos e transgênicos' },
      { subclasse: 'Denúncias ambientais', rotulo: 'CUIDADO COM A NATUREZA - Denúncias ambientais' },
      { subclasse: 'Emergência climática', rotulo: 'CUIDADO COM A NATUREZA - Emergência climática' },
      { subclasse: 'Unidades de Conservação', rotulo: 'CUIDADO COM A NATUREZA - Unidades de Conservação' },
      { subclasse: 'Denúncias de infraestrutura', rotulo: 'CUIDADO COM A NATUREZA - Denúncias de infraestrutura' },
      { subclasse: 'Energias renováveis e transição energética', rotulo: 'CUIDADO COM A NATUREZA - Energias renováveis e transição energética' },
      { subclasse: 'Permacultura e bambu', rotulo: 'CUIDADO COM A NATUREZA - Permacultura e bambu' },
      { subclasse: 'Proteção e bem-estar animal', rotulo: 'CUIDADO COM A NATUREZA - Proteção e bem-estar animal' },
    ],
  },
  {
    id: 'comida_verdade',
    nome: 'COMIDA DE VERDADE',
    curto: 'Comida de Verdade',
    cor: '#EAB308',
    corClara: '#FEFCE8',
    corTexto: '#854D0E',
    badge: 'bg-amber-400 text-slate-950',
    borda: 'border-t-amber-400',
    desc: 'Agroecologia, agricultura familiar, agricultura urbana, hortas comunitárias e segurança alimentar e nutricional.',
    subclasses: [
      { subclasse: '(geral)', rotulo: 'COMIDA DE VERDADE - Geral' },
      { subclasse: 'Segurança alimentar e nutricional', rotulo: 'COMIDA DE VERDADE - Segurança alimentar e nutricional' },
      { subclasse: 'Agroecologia', rotulo: 'COMIDA DE VERDADE - Agroecologia' },
      { subclasse: 'Agricultura urbana', rotulo: 'COMIDA DE VERDADE - Agricultura urbana' },
    ],
  },
  {
    id: 'garantia_direitos',
    nome: 'GARANTIA DE DIREITOS',
    curto: 'Garantia de Direitos',
    cor: '#BE123C',
    corClara: '#FFF1F2',
    corTexto: '#881337',
    badge: 'bg-rose-700 text-white',
    borda: 'border-t-rose-700',
    desc: 'Educação, saúde pública, direitos humanos, mulheres, população negra, indígenas, quilombolas, moradia, mobilidade e servidores.',
    subclasses: [
      { subclasse: '(geral)', rotulo: 'GARANTIA DE DIREITOS - Geral' },
      { subclasse: 'Educação básica e escolas do mar', rotulo: 'GARANTIA DE DIREITOS - Educação básica e escolas do mar' },
      { subclasse: 'Esportes', rotulo: 'GARANTIA DE DIREITOS - Esportes' },
      { subclasse: 'Direitos humanos', rotulo: 'GARANTIA DE DIREITOS - Direitos humanos' },
      { subclasse: 'Mulheres', rotulo: 'GARANTIA DE DIREITOS - Mulheres' },
      { subclasse: 'Núcleo Negro Professora Jeruse Romão', rotulo: 'GARANTIA DE DIREITOS - Núcleo Negro Professora Jeruse Romão' },
      { subclasse: 'Primeira infância', rotulo: 'GARANTIA DE DIREITOS - Primeira infância' },
      { subclasse: 'Assistência social', rotulo: 'GARANTIA DE DIREITOS - Assistência social' },
      { subclasse: 'Juventude', rotulo: 'GARANTIA DE DIREITOS - Juventude' },
      { subclasse: 'População em situação de rua', rotulo: 'GARANTIA DE DIREITOS - População em situação de rua' },
      { subclasse: 'Educação superior e IES', rotulo: 'GARANTIA DE DIREITOS - Educação superior e IES' },
      { subclasse: 'Equipamentos públicos de saúde', rotulo: 'GARANTIA DE DIREITOS - Equipamentos públicos de saúde' },
      { subclasse: 'Guarda-vidas', rotulo: 'GARANTIA DE DIREITOS - Guarda-vidas' },
      { subclasse: 'Imigrantes', rotulo: 'GARANTIA DE DIREITOS - Imigrantes' },
      { subclasse: 'Infraestrutura', rotulo: 'GARANTIA DE DIREITOS - Infraestrutura' },
      { subclasse: 'LGBTQIA+', rotulo: 'GARANTIA DE DIREITOS - LGBTQIA+' },
      { subclasse: 'Mobilidade urbana', rotulo: 'GARANTIA DE DIREITOS - Mobilidade urbana' },
      { subclasse: 'Moradia digna', rotulo: 'GARANTIA DE DIREITOS - Moradia digna' },
      { subclasse: 'Povos indígenas', rotulo: 'GARANTIA DE DIREITOS - Povos indígenas' },
      { subclasse: 'Povos quilombolas', rotulo: 'GARANTIA DE DIREITOS - Povos quilombolas' },
      { subclasse: 'Religiões de matriz africana', rotulo: 'GARANTIA DE DIREITOS - Religiões de matriz africana' },
      { subclasse: 'Segurança pública', rotulo: 'GARANTIA DE DIREITOS - Segurança pública' },
      { subclasse: 'Sindicatos e servidores', rotulo: 'GARANTIA DE DIREITOS - Sindicatos e servidores' },
      { subclasse: 'Tarifa zero', rotulo: 'GARANTIA DE DIREITOS - Tarifa zero' },
    ],
  },
  {
    id: 'saude_integral',
    nome: 'SAÚDE INTEGRAL E SISTÊMICA',
    curto: 'Saúde Integral',
    cor: '#14B8A6',
    corClara: '#CCFBF1',
    corTexto: '#0F766E',
    badge: 'bg-teal-500 text-slate-950',
    borda: 'border-t-teal-500',
    desc: 'Saúde mental, bem nascer e justiça reprodutiva, cannabis medicinal, PICS e hortos medicinais.',
    subclasses: [
      { subclasse: '(geral)', rotulo: 'SAÚDE INTEGRAL E SISTÊMICA - Geral' },
      { subclasse: 'Saúde mental', rotulo: 'SAÚDE INTEGRAL E SISTÊMICA - Saúde mental' },
      { subclasse: 'Bem nascer e Justiça reprodutiva', rotulo: 'SAÚDE INTEGRAL E SISTÊMICA - Bem nascer e Justiça reprodutiva' },
      { subclasse: 'Cannabis medicinal', rotulo: 'SAÚDE INTEGRAL E SISTÊMICA - Cannabis medicinal' },
      { subclasse: 'PICS e hortos medicinais', rotulo: 'SAÚDE INTEGRAL E SISTÊMICA - PICS e hortos medicinais' },
    ],
  },
  {
    id: 'retomada_economica',
    nome: 'RETOMADA ECONÔMICA SOLIDÁRIA',
    curto: 'Economia Solidária',
    cor: '#A16207',
    corClara: '#FEF3C7',
    corTexto: '#78350F',
    badge: 'bg-amber-700 text-white',
    borda: 'border-t-amber-700',
    desc: 'Cultura, turismo de base comunitária, pesca artesanal e maricultura, cooperativas, economia solidária e mundo do trabalho.',
    subclasses: [
      { subclasse: '(geral)', rotulo: 'RETOMADA ECONÔMICA SOLIDÁRIA - Geral' },
      { subclasse: 'Cultura', rotulo: 'RETOMADA ECONÔMICA SOLIDÁRIA - Cultura' },
      { subclasse: 'Maricultura e pesca artesanal', rotulo: 'RETOMADA ECONÔMICA SOLIDÁRIA - Maricultura e pesca artesanal' },
      { subclasse: 'Turismo de Base Comunitária', rotulo: 'RETOMADA ECONÔMICA SOLIDÁRIA - Turismo de Base Comunitária' },
      { subclasse: 'Cervejeiros', rotulo: 'RETOMADA ECONÔMICA SOLIDÁRIA - Cervejeiros' },
      { subclasse: 'Cooperativas e associações', rotulo: 'RETOMADA ECONÔMICA SOLIDÁRIA - Cooperativas e associações' },
      { subclasse: 'Economia criativa, startups, empreendedorismo e tecnologia', rotulo: 'RETOMADA ECONÔMICA SOLIDÁRIA - Economia criativa, startups, empreendedorismo e tecnologia' },
      { subclasse: 'Economia solidária', rotulo: 'RETOMADA ECONÔMICA SOLIDÁRIA - Economia solidária' },
      { subclasse: 'Mundo do trabalho (escala 6x1, trabalhadores por aplicativo)', rotulo: 'RETOMADA ECONÔMICA SOLIDÁRIA - Mundo do trabalho (escala 6x1, trabalhadores por aplicativo)' },
    ],
  },
];

export const CLASSE_POR_NOME = new Map(CLASSES_TEMAS.map((c) => [normTema(c.nome), c]));
export const CLASSE_POR_ID = new Map(CLASSES_TEMAS.map((c) => [c.id, c]));

export const CATALOGO_TEMAS = [];
export const TEMA_POR_NORM = new Map();

CLASSES_TEMAS.forEach((cl) => {
  cl.subclasses.forEach((sub, idx) => {
    const item = {
      rotulo: sub.rotulo,
      norm: normTema(sub.rotulo),
      classe: cl.nome,
      classeCurto: cl.curto,
      classeId: cl.id,
      cor: cl.cor,
      badge: cl.badge,
      subclasse: sub.subclasse === '(geral)' ? 'Geral' : sub.subclasse,
      ordem: idx,
    };
    CATALOGO_TEMAS.push(item);
    TEMA_POR_NORM.set(item.norm, item);
  });
});

export function resolverTema(raw) {
  const txt = String(raw || '').trim();
  if (!txt) return null;
  const k = normTema(txt);
  if (TEMA_POR_NORM.has(k)) return TEMA_POR_NORM.get(k);

  // Fallback se vier só o nome da classe ou uma nova subclasse no formato "CLASSE - Subclasse"
  const partes = txt.split(/\s*[-–—]\s*/);
  const clObj = CLASSE_POR_NOME.get(normTema(partes[0]));
  if (!clObj) return null;
  if (partes.length === 1) {
    return TEMA_POR_NORM.get(normTema(`${clObj.nome} - Geral`)) || null;
  }
  const sub = partes.slice(1).join(' - ').trim();
  return {
    rotulo: `${clObj.nome} - ${sub}`,
    norm: normTema(`${clObj.nome} - ${sub}`),
    classe: clObj.nome,
    classeCurto: clObj.curto,
    classeId: clObj.id,
    cor: clObj.cor,
    badge: clObj.badge,
    subclasse: sub,
    ordem: 99,
  };
}

/* --------------------- filtros e modos do Mapa Temático ------------------- */
export const FILTROS_TEMAS_PADRAO = {
  classeId: '',             // '' = todas as 5 classes
  rotuloNorm: '',           // '' = todas as subclasses da classe ativa
  escopo: 'todos',          // 'todos' | 'interior' | 'florianopolis'
  regioes: [],
  associacoes: [],
  municipios: [],
  periodoAgenda: '2023_2026',
  dataIni: '',
  dataFim: '',
  apenasPresenciais: true,
  incluirExecDireta: false,
  baseKey: '',
  compKey: '',
  criterio: 'media',        // 'media' | 'qualquer'
  busca: '',
  resTema: [],
};

export const MODOS_MAPA_TEMAS = [
  { key: 'matriz_atuacao', label: 'Atuação no Tema × Votos', tipo: 'matriz', campoY: 'indice', labelY: 'atuação', tituloY: 'Atuação no Tema (Emenda + Agenda + Leads)', fmtY: (v) => `${Math.round(v)} pts` },
  { key: 'matriz_emendas', label: 'Emendas no Tema × Votos', tipo: 'matriz', campoY: 'emendas', labelY: 'emendas', tituloY: 'Emendas no Tema (R$)', fmtY: fmtBRLCompact },
  { key: 'matriz_agendas', label: 'Agendas no Tema × Votos', tipo: 'matriz', campoY: 'agendas', labelY: 'agendas', tituloY: 'Agendas no Tema', fmtY: fmtInt },
  { key: 'matriz_leads', label: 'Leads no Tema × Votos', tipo: 'matriz', campoY: 'leads', labelY: 'leads', tituloY: 'Leads no Tema', fmtY: fmtInt },
  { key: 'conv_tema', label: 'Conversão Temática', tipo: 'conversao' },
];

export const RESULTADOS_TEMAS = {
  tema_converteu: {
    label: 'Atuou no tema e cresceu',
    cor: '#0F766E',
    texto: '#ffffff',
    badge: 'bg-teal-700 text-white',
    desc: 'Teve atuação no tema selecionado (emenda, agenda ou lead) e os votos cresceram acima da média do recorte',
  },
  tema_pouco: {
    label: 'Atuou no tema, cresceu pouco',
    cor: '#CA8A04',
    texto: '#0f172a',
    badge: 'bg-amber-400 text-slate-950',
    desc: 'Teve atuação no tema selecionado; ganhou votos, mas abaixo da média do recorte',
  },
  tema_nao_cresceu: {
    label: 'Atuou no tema e não cresceu',
    cor: '#9F1239',
    texto: '#ffffff',
    badge: 'bg-rose-800 text-white',
    desc: 'Teve atuação no tema selecionado, mas os votos ficaram estáveis ou recuaram',
  },
  cresceu_sem_tema: {
    label: 'Cresceu sem ação no tema',
    cor: '#5EEAD4',
    texto: '#0f172a',
    badge: 'bg-teal-200 text-teal-950 border border-teal-500',
    desc: 'Não teve registro neste tema, mas cresceu em votos (oportunidade de levar esta pauta)',
  },
  sem_tema_sem_cresc: {
    label: 'Sem ação no tema e sem crescimento',
    cor: '#FECDD3',
    texto: '#881337',
    badge: 'bg-rose-200 text-rose-950 border border-rose-300',
    desc: 'Sem ação registrada neste tema e sem crescimento de votos no período',
  },
};

/* ------------------------- matemática estatística ------------------------- */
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
  if (!validos.length) return { c1: 0, c2: 0, faixa: () => 0, labels: ['Baixo', 'Médio', 'Alto'] };

  if (tipo === 'variacao') {
    const pos = validos.filter((v) => v > 0);
    const c2 = pos.length ? percentile(pos, 50) : 1;
    return {
      c1: 0,
      c2,
      faixa: (v) => (v === null || v === undefined || !Number.isFinite(v) || v <= 0 ? 0 : v <= c2 ? 1 : 2),
      labels: ['Queda ou estável', `Crescimento até ${fmt(c2)}`, `Acima de ${fmt(c2)}`],
    };
  }

  const ativos = validos.filter((v) => v > 0);
  if (!ativos.length) return { c1: 0, c2: 0, faixa: () => 0, labels: ['Nenhum', '—', '—'] };

  const zeros = validos.length - ativos.length;
  if (zeros / validos.length >= 0.25) {
    const corteAlto = percentile(ativos, 50) || Math.min(...ativos);
    return {
      c1: 0,
      c2: corteAlto,
      faixa: (v) => (!v || v <= 0 ? 0 : v <= corteAlto ? 1 : 2),
      labels: ['Sem ação no tema', `Até ${fmt(corteAlto)}`, `Acima de ${fmt(corteAlto)}`],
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
    faixa: (v) => (v === null || v === undefined || !Number.isFinite(v) || v <= c1 ? 0 : v <= c2 ? 1 : 2),
    labels: [`Até ${fmt(c1)}`, `${fmt(c1)} a ${fmt(c2)}`, `Acima de ${fmt(c2)}`],
  };
}

function descreverRelacao(rho, assunto) {
  if (rho === null) return { nivel: 'Dados insuficientes', tom: 'slate', rho: null, frase: `Poucas cidades neste recorte para medir ${assunto}.` };
  const a = Math.abs(rho);
  if (rho < 0.15) return { nivel: 'Sem relação clara', tom: 'rose', rho, frase: `Neste recorte, ${assunto} ainda não mostram ligação direta com a variação de votos.` };
  if (a < 0.35) return { nivel: 'Relação leve', tom: 'amber', rho, frase: `Há um sinal leve de que ${assunto} acompanham mais votos.` };
  if (a < 0.55) return { nivel: 'Relação moderada', tom: 'tealLight', rho, frase: `Onde há atuação em ${assunto}, os votos costumam andar junto em boa parte das cidades.` };
  return { nivel: 'Relação forte', tom: 'teal', rho, frase: `Cidades com atuação em ${assunto} concentram claramente os melhores resultados nas urnas.` };
}

/* --------------------- motor principal de Temas --------------------------- */
export function calcularPainelTemas({
  emendasTodas = [],
  eleitoral = null,
  agenda = null,
  leads = null,
  filtros = FILTROS_TEMAS_PADRAO,
  modoMapa = 'matriz_atuacao',
  metricaX = 'vComp',
}) {
  const f = { ...FILTROS_TEMAS_PADRAO, ...filtros };
  const pad = eleitoral && eleitoral.eleicoes.length ? chavesPadrao(eleitoral) : { baseKey: '', compKey: '' };
  const baseKey = f.baseKey || pad.baseKey;
  const compKey = f.compKey || pad.compKey;
  const elBase = eleitoral ? eleitoral.eleicoes.find((e) => e.key === baseKey) || null : null;
  const elComp = eleitoral ? eleitoral.eleicoes.find((e) => e.key === compKey) || null : null;

  // Mapas de região e associação por município
  const regiaoMap = new Map();
  const assocMap = new Map();
  (emendasTodas || []).forEach((e) => {
    const k = norm(e['MUNICÍPIO']);
    const rg = String(e.REGIÃO || '').trim();
    if (k && rg && !SEM_MUNICIPIO.has(norm(rg)) && !regiaoMap.has(k)) regiaoMap.set(k, rg);
  });
  if (eleitoral) {
    eleitoral.munis.forEach((m) => {
      if (m.regiao) regiaoMap.set(m.norm, m.regiao);
      if (m.associacao) assocMap.set(m.norm, m.associacao);
    });
  }

  const rSet = new Set((f.regioes || []).map(norm));
  const aSet = new Set((f.associacoes || []).map(norm));
  const mSet = new Set((f.municipios || []).map(norm));
  const buscaNorm = normTema(f.busca);

  const passaTerritorio = (k, regFallback = '') => {
    if (f.escopo === 'interior' && k === 'FLORIANOPOLIS') return false;
    if (f.escopo === 'florianopolis' && k !== 'FLORIANOPOLIS') return false;
    if (mSet.size && !mSet.has(k)) return false;
    const reg = regiaoMap.get(k) || regFallback || '';
    if (rSet.size && !rSet.has(norm(reg))) return false;
    const assoc = assocMap.get(k) || '';
    if (aSet.size && !aSet.has(norm(assoc))) return false;
    return true;
  };

  // Base eleitoral dos municípios visíveis no recorte territorial
  const munisVisiveis = new Map();
  if (eleitoral) {
    eleitoral.munis.forEach((m) => {
      if (!passaTerritorio(m.norm, m.regiao)) return;
      const xb = baseKey && m.v[baseKey] ? m.v[baseKey] : null;
      const xc = compKey && m.v[compKey] ? m.v[compKey] : null;
      const vBase = xb ? xb.votos || 0 : 0;
      const vComp = xc ? xc.votos || 0 : 0;
      const delta = vComp - vBase;
      const deltaPct = vBase > 0 ? (delta / vBase) * 100 : null;
      munisVisiveis.set(m.norm, {
        norm: m.norm,
        nome: tituloMunicipio(m.nome),
        regiao: regiaoMap.get(m.norm) || m.regiao || '',
        associacao: assocMap.get(m.norm) || m.associacao || '',
        vBase,
        vComp,
        delta,
        deltaPct,
        deltaPctCalc: vBase > 0 ? deltaPct : vComp > 0 ? 100 : 0,
      });
    });
  }

  const totalVotosBaseRec = [...munisVisiveis.values()].reduce((s, m) => s + m.vBase, 0);
  const totalVotosCompRec = [...munisVisiveis.values()].reduce((s, m) => s + m.vComp, 0);
  const crescRecorte = totalVotosBaseRec > 0 ? ((totalVotosCompRec - totalVotosBaseRec) / totalVotosBaseRec) * 100 : null;

  // 1) EMENDAS classificadas por tema no recorte territorial
  const isExec = (e) => /execu[cç][aã]o direta/i.test(String(e.MODALIDADE || ''));
  const emendasValidas = [];
  let emendasSemTema = 0;

  (emendasTodas || []).forEach((e) => {
    if (!f.incluirExecDireta && isExec(e)) return;
    const kMun = norm(e['MUNICÍPIO']);
    const ehMunicipal = Boolean(kMun && !SEM_MUNICIPIO.has(kMun));
    if (ehMunicipal && !passaTerritorio(kMun, e.REGIÃO)) return;
    if (!ehMunicipal && (f.escopo === 'florianopolis' || mSet.size || rSet.size || aSet.size)) return;

    const temaObj = resolverTema(e.TEMA);
    if (!temaObj) {
      emendasSemTema += 1;
      return;
    }
    emendasValidas.push({
      ...e,
      kMun: ehMunicipal ? kMun : '',
      totalNum: parseCurrency(e.TOTAL),
      pagoNum: parseCurrency(e.PAGO),
      temaObj,
    });
  });

  // 2) AGENDAS classificadas por tema no recorte de período + território
  const periodoInfo = PERIODOS_AGENDA.find((p) => p.key === f.periodoAgenda);
  const dataIni = f.dataIni ? String(f.dataIni).trim() : (periodoInfo && periodoInfo.ini) || '';
  const dataFim = f.dataFim ? String(f.dataFim).trim() : (periodoInfo && periodoInfo.fim) || '';
  const anosSet = new Set(dataIni || dataFim ? [] : (periodoInfo && periodoInfo.anos) || []);

  const agendasValidas = [];
  let agendasSemTema = 0;

  (agenda && Array.isArray(agenda.eventos) ? agenda.eventos : []).forEach((ev) => {
    if (f.apenasPresenciais && ev.online) return;
    if (dataIni || dataFim) {
      if (!ev.data) return;
      if (dataIni && ev.data < dataIni) return;
      if (dataFim && ev.data > dataFim) return;
    } else if (anosSet.size && !anosSet.has(ev.ano)) {
      return;
    }

    if (ev.norm) {
      if (!passaTerritorio(ev.norm)) return;
    } else if (f.escopo === 'florianopolis' || mSet.size || rSet.size || aSet.size) {
      return;
    }

    const temaObj = resolverTema(ev.tema);
    if (!temaObj) {
      agendasSemTema += 1;
      return;
    }
    agendasValidas.push({ ...ev, temaObj });
  });

  // 3) LEADS classificados por tema no recorte territorial
  const scSet = eleitoral ? new Set(eleitoral.porNorm.keys()) : new Set();
  const leadsValidos = [];
  let leadsSemTema = 0;

  (leads && Array.isArray(leads.grupos) ? leads.grupos : []).forEach((g) => {
    if (g.norm) {
      if (scSet.size && !scSet.has(g.norm) && g.uf !== 'SC') return;
      if (!passaTerritorio(g.norm)) return;
    } else if (f.escopo === 'florianopolis' || mSet.size || rSet.size || aSet.size) {
      return;
    }

    const temaObj = resolverTema(g.tema);
    if (!temaObj) {
      leadsSemTema += Number(g.qtd) || 0;
      return;
    }
    leadsValidos.push({ ...g, qtdNum: Number(g.qtd) || 0, temaObj });
  });

  // Helper para calcular impacto eleitoral de um conjunto de municípios alcançados
  const avaliarImpactoEleitoral = (munisSet, emendasVal) => {
    const com = [];
    const sem = [];
    munisVisiveis.forEach((m, k) => {
      if (munisSet.has(k)) com.push(m);
      else sem.push(m);
    });
    const vBase = com.reduce((s, m) => s + m.vBase, 0);
    const vComp = com.reduce((s, m) => s + m.vComp, 0);
    const delta = vComp - vBase;
    const cresceram = com.filter((m) => m.delta > 0).length;
    return {
      municipiosAlcance: com.length,
      vBase,
      vComp,
      delta,
      deltaPct: vBase > 0 ? (delta / vBase) * 100 : null,
      crescMedianoCom: median(com.filter((m) => m.deltaPct !== null).map((m) => m.deltaPct)),
      crescMedianoSem: median(sem.filter((m) => m.deltaPct !== null).map((m) => m.deltaPct)),
      ganhoMedianoCom: median(com.map((m) => m.delta)),
      ganhoMedianoSem: median(sem.map((m) => m.delta)),
      taxaCresceram: com.length ? (cresceram / com.length) * 100 : null,
      roiAtual: vComp > 0 && emendasVal > 0 ? emendasVal / vComp : null,
    };
  };

  // 4) Agrega estatísticas para TODAS as 58 Subclasses
  const subMap = new Map();
  CATALOGO_TEMAS.forEach((t) => {
    subMap.set(t.norm, {
      ...t,
      emendasQtd: 0,
      emendasVal: 0,
      emendasPago: 0,
      agendas: 0,
      horas: 0,
      leads: 0,
      munisSet: new Set(),
      munisEmenda: new Set(),
      munisAgenda: new Set(),
      munisLeads: new Set(),
    });
  });

  const getOrAddSub = (t) => {
    if (!subMap.has(t.norm)) {
      subMap.set(t.norm, {
        ...t,
        emendasQtd: 0,
        emendasVal: 0,
        emendasPago: 0,
        agendas: 0,
        horas: 0,
        leads: 0,
        munisSet: new Set(),
        munisEmenda: new Set(),
        munisAgenda: new Set(),
        munisLeads: new Set(),
      });
    }
    return subMap.get(t.norm);
  };

  emendasValidas.forEach((e) => {
    const s = getOrAddSub(e.temaObj);
    s.emendasQtd += 1;
    s.emendasVal += e.totalNum;
    s.emendasPago += e.pagoNum;
    if (e.kMun && munisVisiveis.has(e.kMun)) {
      s.munisSet.add(e.kMun);
      s.munisEmenda.add(e.kMun);
    }
  });

  agendasValidas.forEach((ev) => {
    const s = getOrAddSub(ev.temaObj);
    s.agendas += 1;
    s.horas += Number(ev.horas) || 0;
    if (ev.norm && munisVisiveis.has(ev.norm)) {
      s.munisSet.add(ev.norm);
      s.munisAgenda.add(ev.norm);
    }
  });

  leadsValidos.forEach((g) => {
    const s = getOrAddSub(g.temaObj);
    s.leads += g.qtdNum;
    if (g.norm && munisVisiveis.has(g.norm)) {
      s.munisSet.add(g.norm);
      s.munisLeads.add(g.norm);
    }
  });

  const subclassesTodas = [...subMap.values()].map((s) => {
    const imp = avaliarImpactoEleitoral(s.munisSet, s.emendasVal);
    const totalRegistros = s.emendasQtd + s.agendas + s.leads;
    return {
      ...s,
      ...imp,
      totalRegistros,
      frentes: (s.emendasQtd > 0 ? 1 : 0) + (s.agendas > 0 ? 1 : 0) + (s.leads > 0 ? 1 : 0),
    };
  });

  // 5) Agrega estatísticas para as 5 grandes Classes
  const classesResumo = CLASSES_TEMAS.map((cl) => {
    const subs = subclassesTodas.filter((s) => s.classeId === cl.id);
    const munisSet = new Set();
    let emendasQtd = 0, emendasVal = 0, emendasPago = 0, agendas = 0, horas = 0, leadsQtd = 0;
    subs.forEach((s) => {
      emendasQtd += s.emendasQtd;
      emendasVal += s.emendasVal;
      emendasPago += s.emendasPago;
      agendas += s.agendas;
      horas += s.horas;
      leadsQtd += s.leads;
      s.munisSet.forEach((k) => munisSet.add(k));
    });
    const imp = avaliarImpactoEleitoral(munisSet, emendasVal);
    return {
      ...cl,
      subclassesQtd: subs.length,
      subclassesAtivas: subs.filter((s) => s.totalRegistros > 0).length,
      emendasQtd,
      emendasVal,
      emendasPago,
      agendas,
      horas,
      leads: leadsQtd,
      ...imp,
    };
  });

  // Subclasses filtradas pela Classe selecionada e pela busca
  const subclassesFiltradas = subclassesTodas
    .filter((s) => (!f.classeId || s.classeId === f.classeId))
    .filter((s) => (!buscaNorm || normTema(`${s.classe} ${s.subclasse}`).includes(buscaNorm)))
    .sort((a, b) => (b.municipiosAlcance - a.municipiosAlcance) || (b.emendasVal - a.emendasVal) || (b.agendas - a.agendas) || (b.leads - a.leads));

  // 6) Recorte temático ativo para o MAPA TEMÁTICO e FICHA DO TEMA
  const classeAtiva = f.classeId ? CLASSE_POR_ID.get(f.classeId) || null : null;
  const subAtiva = f.rotuloNorm ? subMap.get(f.rotuloNorm) || null : null;

  const casaTemaAtivo = (t) => {
    if (f.rotuloNorm) return t.norm === f.rotuloNorm;
    if (f.classeId) return t.classeId === f.classeId;
    return true;
  };

  const emendasTema = emendasValidas.filter((e) => casaTemaAtivo(e.temaObj));
  const agendasTema = agendasValidas.filter((ev) => casaTemaAtivo(ev.temaObj));
  const leadsTema = leadsValidos.filter((g) => casaTemaAtivo(g.temaObj));

  // Agrega por município para o tema/classe selecionado
  const munAgg = new Map();
  const getMunAgg = (k) => {
    if (!munAgg.has(k)) {
      munAgg.set(k, {
        emendasQtd: 0,
        emendas: 0,
        pago: 0,
        agendas: 0,
        horas: 0,
        leads: 0,
        temasCount: new Map(),
      });
    }
    return munAgg.get(k);
  };

  emendasTema.forEach((e) => {
    if (!e.kMun || !munisVisiveis.has(e.kMun)) return;
    const g = getMunAgg(e.kMun);
    g.emendasQtd += 1;
    g.emendas += e.totalNum;
    g.pago += e.pagoNum;
    g.temasCount.set(e.temaObj.subclasse, (g.temasCount.get(e.temaObj.subclasse) || 0) + 1);
  });

  agendasTema.forEach((ev) => {
    if (!ev.norm || !munisVisiveis.has(ev.norm)) return;
    const g = getMunAgg(ev.norm);
    g.agendas += 1;
    g.horas += Number(ev.horas) || 0;
    g.temasCount.set(ev.temaObj.subclasse, (g.temasCount.get(ev.temaObj.subclasse) || 0) + 1);
  });

  leadsTema.forEach((ld) => {
    if (!ld.norm || !munisVisiveis.has(ld.norm)) return;
    const g = getMunAgg(ld.norm);
    g.leads += ld.qtdNum;
    g.temasCount.set(ld.temaObj.subclasse, (g.temasCount.get(ld.temaObj.subclasse) || 0) + 1);
  });

  const cidadesBase = [];
  munisVisiveis.forEach((m, k) => {
    const a = munAgg.get(k);
    const emendasQtd = a ? a.emendasQtd : 0;
    const emendas = a ? a.emendas : 0;
    const pago = a ? a.pago : 0;
    const agendas = a ? a.agendas : 0;
    const horas = a ? a.horas : 0;
    const leadsQtd = a ? a.leads : 0;
    const frentes = (emendasQtd > 0 ? 1 : 0) + (agendas > 0 ? 1 : 0) + (leadsQtd > 0 ? 1 : 0);
    const atuou = frentes > 0;

    const cresceu = m.delta > 0;
    const acimaMedia = m.vBase === 0 || crescRecorte === null || f.criterio === 'qualquer' || (m.deltaPct !== null && m.deltaPct > crescRecorte);

    const resTema = atuou
      ? (cresceu ? (acimaMedia ? 'tema_converteu' : 'tema_pouco') : 'tema_nao_cresceu')
      : (cresceu ? 'cresceu_sem_tema' : 'sem_tema_sem_cresc');

    let topSubtema = '';
    let topQ = 0;
    if (a && a.temasCount.size) {
      a.temasCount.forEach((q, nome) => {
        if (q > topQ) { topQ = q; topSubtema = nome; }
      });
    }

    cidadesBase.push({
      ...m,
      emendasQtd,
      emendas,
      pago,
      agendas,
      horas,
      leads: leadsQtd,
      frentes,
      atuou,
      topSubtema,
      roiAtual: m.vComp > 0 && emendas > 0 ? emendas / m.vComp : null,
      resTema,
      indice: 0,
    });
  });

  // Índice de Atuação Temática (0–100) combinando Emendas + Agendas + Leads no tema ativo
  const sEm = scoreAtivos(cidadesBase.map((c) => c.emendas));
  const sAg = scoreAtivos(cidadesBase.map((c) => c.agendas));
  const sLd = scoreAtivos(cidadesBase.map((c) => c.leads));
  cidadesBase.forEach((c, i) => {
    c.indice = (sEm[i] + sAg[i] + sLd[i]) / 3;
  });

  // Contagem dos resultados de conversão temática
  const contagemResTema = {};
  Object.keys(RESULTADOS_TEMAS).forEach((k) => { contagemResTema[k] = 0; });
  cidadesBase.forEach((c) => { contagemResTema[c.resTema] += 1; });

  const cidadesMapa = f.resTema.length
    ? cidadesBase.filter((c) => f.resTema.includes(c.resTema))
    : cidadesBase;

  // Matriz 3×3 para o Mapa Temático
  const modoInfo = MODOS_MAPA_TEMAS.find((m) => m.key === modoMapa) || MODOS_MAPA_TEMAS[0];
  const campoY = modoInfo.campoY || 'indice';
  const fmtY = modoInfo.fmtY || fmtInt;
  const metaX = METRICAS_ELEITORAIS.find((m) => m.key === metricaX) || METRICAS_ELEITORAIS[0];

  const getValY = (r) => r[campoY] || 0;
  const getValX = (r) => (metaX.key === 'deltaPct' ? r.deltaPctCalc : r[metaX.key]);

  const faixasY = calcularFaixas3(cidadesMapa.map(getValY), 'positivo', fmtY);
  const faixasX = calcularFaixas3(cidadesMapa.map(getValX), metaX.tipo, metaX.fmt);

  const contagemCelulas = {};
  Object.keys(MATRIZ_3X3).forEach((k) => { contagemCelulas[k] = 0; });

  cidadesMapa.forEach((r) => {
    r.valY = getValY(r);
    r.valX = getValX(r);
    r.fy = faixasY.faixa(r.valY);
    r.fx = faixasX.faixa(r.valX);
    r.celId = `${r.fy}_${r.fx}`;
    contagemCelulas[r.celId] += 1;
  });

  // 7) Insights temáticos (cidades COM atuação no tema vs SEM atuação no tema)
  const comTema = cidadesMapa.filter((c) => c.atuou);
  const semTema = cidadesMapa.filter((c) => !c.atuou);
  const comEm = cidadesMapa.filter((c) => c.emendas > 0);
  const comAg = cidadesMapa.filter((c) => c.agendas > 0);
  const comLd = cidadesMapa.filter((c) => c.leads > 0);

  const rhoIndiceDelta = spearman(cidadesMapa.map((c) => c.indice), cidadesMapa.map((c) => c.delta));
  const rhoEmDelta = spearman(cidadesMapa.map((c) => c.emendas), cidadesMapa.map((c) => c.delta));
  const rhoAgDelta = spearman(cidadesMapa.map((c) => c.agendas), cidadesMapa.map((c) => c.delta));
  const rhoLdDelta = spearman(cidadesMapa.map((c) => c.leads), cidadesMapa.map((c) => c.delta));

  const nomeTemaAtivo = subAtiva
    ? subAtiva.rotulo
    : classeAtiva
    ? classeAtiva.nome
    : 'Todos os Temas Classificados';

  const insights = {
    geral: descreverRelacao(rhoIndiceDelta, `atuação em ${nomeTemaAtivo}`),
    emendas: descreverRelacao(rhoEmDelta, 'emendas no tema'),
    agendas: descreverRelacao(rhoAgDelta, 'agendas no tema'),
    leads: descreverRelacao(rhoLdDelta, 'leads no tema'),
    crescComTema: median(comTema.filter((c) => c.deltaPct !== null).map((c) => c.deltaPct)),
    crescSemTema: median(semTema.filter((c) => c.deltaPct !== null).map((c) => c.deltaPct)),
    ganhoComTema: median(comTema.map((c) => c.delta)),
    ganhoSemTema: median(semTema.map((c) => c.delta)),
    taxaCresceramCom: comTema.length ? (comTema.filter((c) => c.delta > 0).length / comTema.length) * 100 : null,
    taxaCresceramSem: semTema.length ? (semTema.filter((c) => c.delta > 0).length / semTema.length) * 100 : null,
    notaTecnica: { n: cidadesMapa.length, rhoIndiceDelta, rhoEmDelta, rhoAgDelta, rhoLdDelta },
  };

  // 8) Resumo por Região de SC no tema ativo
  const regAgg = new Map();
  cidadesMapa.forEach((c) => {
    const k = c.regiao || 'Sem região definida';
    let g = regAgg.get(k);
    if (!g) {
      g = {
        nome: k,
        definida: Boolean(c.regiao),
        munis: 0,
        comTema: 0,
        emendasQtd: 0,
        emendas: 0,
        agendas: 0,
        horas: 0,
        leads: 0,
        vBase: 0,
        vComp: 0,
      };
      regAgg.set(k, g);
    }
    g.munis += 1;
    if (c.atuou) g.comTema += 1;
    g.emendasQtd += c.emendasQtd;
    g.emendas += c.emendas;
    g.agendas += c.agendas;
    g.horas += c.horas;
    g.leads += c.leads;
    g.vBase += c.vBase;
    g.vComp += c.vComp;
  });
  const regioesTema = [...regAgg.values()]
    .map((g) => ({
      ...g,
      delta: g.vComp - g.vBase,
      deltaPct: g.vBase > 0 ? ((g.vComp - g.vBase) / g.vBase) * 100 : null,
    }))
    .sort((a, b) => (b.comTema - a.comTema) || (b.emendas - a.emendas) || (b.leads - a.leads));

  // 9) Listas de ação imediata no tema ativo
  const destaques = {
    maioresGanhosNoTema: comTema
      .filter((c) => c.delta > 0)
      .sort((a, b) => b.delta - a.delta)
      .slice(0, 8),
    sinergia3Frentes: comTema
      .filter((c) => c.frentes >= 2)
      .sort((a, b) => (b.frentes - a.frentes) || (b.delta - a.delta))
      .slice(0, 8),
    baseForteSemTema: semTema
      .filter((c) => c.vComp > 0)
      .sort((a, b) => b.vComp - a.vComp)
      .slice(0, 8),
    atencaoNoTema: comTema
      .filter((c) => c.delta <= 0)
      .sort((a, b) => (b.emendas - a.emendas) || (b.agendas - a.agendas) || (b.leads - a.leads))
      .slice(0, 8),
  };

  // 10) Resumo geral do tema ativo
  const emendasTotalTema = emendasTema.reduce((s, e) => s + e.totalNum, 0);
  const emendasPagoTema = emendasTema.reduce((s, e) => s + e.pagoNum, 0);
  const horasTotalTema = agendasTema.reduce((s, e) => s + (Number(e.horas) || 0), 0);
  const leadsTotalTema = leadsTema.reduce((s, g) => s + g.qtdNum, 0);
  const vBaseAlcance = comTema.reduce((s, c) => s + c.vBase, 0);
  const vCompAlcance = comTema.reduce((s, c) => s + c.vComp, 0);

  return {
    elBase,
    elComp,
    baseKey,
    compKey,
    crescRecorte,
    classeAtiva,
    subAtiva,
    nomeTemaAtivo,
    classesResumo,
    subclassesTodas,
    subclassesFiltradas,
    cidadesMapa,
    regioesTema,
    emendasTema,
    agendasTema,
    leadsTema,
    contagemResTema,
    contagemCelulas,
    faixasY,
    faixasX,
    modoInfo,
    metaX,
    insights,
    destaques,
    semTemaStats: { emendasSemTema, agendasSemTema, leadsSemTema },
    resumoAtivo: {
      municipiosNoRecorte: cidadesMapa.length,
      municipiosComTema: comTema.length,
      municipiosComEmenda: comEm.length,
      municipiosComAgenda: comAg.length,
      municipiosComLeads: comLd.length,
      emendasQtd: emendasTema.length,
      emendasVal: emendasTotalTema,
      emendasPago: emendasPagoTema,
      agendasQtd: agendasTema.length,
      horas: horasTotalTema,
      leadsQtd: leadsTotalTema,
      votosBaseAlcance: vBaseAlcance,
      votosCompAlcance: vCompAlcance,
      deltaAlcance: vCompAlcance - vBaseAlcance,
      deltaPctAlcance: vBaseAlcance > 0 ? ((vCompAlcance - vBaseAlcance) / vBaseAlcance) * 100 : null,
      coberturaVotos: totalVotosCompRec > 0 ? (vCompAlcance / totalVotosCompRec) * 100 : null,
    },
  };
}
