import { norm } from './eleitoral.jsx';
import { mobilizacaoParaPainel } from './motorMobilizacao.js';
import {
  fmtInt, fmtBRL, fmtBRLCompact, fmtPct, fmtSigned, fmtSignedPct,
  parseCurrency, MATRIZ_3X3, METRICAS_ELEITORAIS,
  RESULTADOS_EMENDAS, RESULTADOS_AGENDAS, RESULTADOS_LEADS,
} from './motorUnificado.js';

/* ==========================================================================
   TABULUM — Motor de Inteligência de Florianópolis (56 Bairros REPLAN)
   Cruza Votos (6 eleições) × Mobilização × Agendas × Leads × Emendas
   por Bairro REPLAN, Distrito, Região Administrativa, Zona e Colégio.
   ========================================================================== */

export { MATRIZ_3X3, METRICAS_ELEITORAIS, RESULTADOS_EMENDAS, RESULTADOS_AGENDAS, RESULTADOS_LEADS };

/* ---- 56 bairros oficiais REPLAN + coordenadas geográficas (WGS84) -------- */
export const BAIRROS_REPLAN_GEO = [
  { bairro: 'Abraão', distrito: 'Coqueiros', regiao: 'Continental', ilha: false, lon: -48.5975, lat: -27.6065 },
  { bairro: 'Agronômica', distrito: 'Sede Insular', regiao: 'Central', ilha: true, lon: -48.5405, lat: -27.5765 },
  { bairro: 'Alto Ribeirão', distrito: 'Ribeirão da Ilha', regiao: 'Sul', ilha: true, lon: -48.5450, lat: -27.6940 },
  { bairro: 'Armação', distrito: 'Pântano do Sul', regiao: 'Sul', ilha: true, lon: -48.5045, lat: -27.7430 },
  { bairro: 'Balneário', distrito: 'Estreito', regiao: 'Continental', ilha: false, lon: -48.5835, lat: -27.5750 },
  { bairro: 'Barra da Lagoa', distrito: 'Barra da Lagoa', regiao: 'Leste', ilha: true, lon: -48.4310, lat: -27.5750 },
  { bairro: 'Bom Abrigo', distrito: 'Coqueiros', regiao: 'Continental', ilha: false, lon: -48.5970, lat: -27.6155 },
  { bairro: 'Cachoeira do Bom Jesus', distrito: 'Cachoeira do Bom Jesus', regiao: 'Norte', ilha: true, lon: -48.4330, lat: -27.4340 },
  { bairro: 'Cacupé', distrito: 'Santo Antônio de Lisboa', regiao: 'Norte', ilha: true, lon: -48.5145, lat: -27.5210 },
  { bairro: 'Campeche', distrito: 'Campeche', regiao: 'Sul', ilha: true, lon: -48.4885, lat: -27.6820 },
  { bairro: 'Canasvieiras', distrito: 'Canasvieiras', regiao: 'Norte', ilha: true, lon: -48.4615, lat: -27.4320 },
  { bairro: 'Canto', distrito: 'Estreito', regiao: 'Continental', ilha: false, lon: -48.5905, lat: -27.5835 },
  { bairro: 'Capoeiras', distrito: 'Estreito', regiao: 'Continental', ilha: false, lon: -48.5985, lat: -27.5960 },
  { bairro: 'Capoeiras Oeste', distrito: 'Coqueiros', regiao: 'Continental', ilha: false, lon: -48.6095, lat: -27.6025 },
  { bairro: 'Carianos', distrito: 'Campeche', regiao: 'Sul', ilha: true, lon: -48.5430, lat: -27.6615 },
  { bairro: 'Carvoeira', distrito: 'Trindade', regiao: 'Central', ilha: true, lon: -48.5235, lat: -27.6065 },
  { bairro: 'Centro', distrito: 'Sede Insular', regiao: 'Central', ilha: true, lon: -48.5505, lat: -27.5965 },
  { bairro: 'Coloninha', distrito: 'Estreito', regiao: 'Continental', ilha: false, lon: -48.5945, lat: -27.5895 },
  { bairro: 'Coqueiros', distrito: 'Coqueiros', regiao: 'Continental', ilha: false, lon: -48.5840, lat: -27.6050 },
  { bairro: 'Córrego Grande', distrito: 'Trindade', regiao: 'Central', ilha: true, lon: -48.5080, lat: -27.6005 },
  { bairro: 'Costa da Lagoa', distrito: 'Lagoa da Conceição', regiao: 'Leste', ilha: true, lon: -48.4680, lat: -27.5520 },
  { bairro: 'Costeira do Pirajubaé', distrito: 'Saco dos Limões', regiao: 'Sul', ilha: true, lon: -48.5260, lat: -27.6380 },
  { bairro: 'Daniela', distrito: 'Canasvieiras', regiao: 'Norte', ilha: true, lon: -48.5320, lat: -27.4540 },
  { bairro: 'Estreito', distrito: 'Estreito', regiao: 'Continental', ilha: false, lon: -48.5800, lat: -27.5875 },
  { bairro: 'Ingleses', distrito: 'Ingleses', regiao: 'Norte', ilha: true, lon: -48.3955, lat: -27.4420 },
  { bairro: 'Itacorubi', distrito: 'Trindade', regiao: 'Central', ilha: true, lon: -48.5065, lat: -27.5805 },
  { bairro: 'Itaguaçu', distrito: 'Coqueiros', regiao: 'Continental', ilha: false, lon: -48.5895, lat: -27.6145 },
  { bairro: 'Jardim Atlântico', distrito: 'Estreito', regiao: 'Continental', ilha: false, lon: -48.5960, lat: -27.5735 },
  { bairro: 'João Paulo', distrito: 'Saco Grande', regiao: 'Central', ilha: true, lon: -48.5165, lat: -27.5585 },
  { bairro: 'José Mendes', distrito: 'Sede Insular', regiao: 'Central', ilha: true, lon: -48.5445, lat: -27.6075 },
  { bairro: 'Jurerê', distrito: 'Canasvieiras', regiao: 'Norte', ilha: true, lon: -48.4930, lat: -27.4415 },
  { bairro: 'Lagoa da Conceição', distrito: 'Lagoa da Conceição', regiao: 'Leste', ilha: true, lon: -48.4630, lat: -27.6020 },
  { bairro: 'Moçambique', distrito: 'Rio Vermelho', regiao: 'Norte', ilha: true, lon: -48.4140, lat: -27.5300 },
  { bairro: 'Monte Cristo', distrito: 'Estreito', regiao: 'Continental', ilha: false, lon: -48.6065, lat: -27.5890 },
  { bairro: 'Monte Verde', distrito: 'Saco Grande', regiao: 'Central', ilha: true, lon: -48.4975, lat: -27.5520 },
  { bairro: 'Morro das Pedras', distrito: 'Campeche', regiao: 'Sul', ilha: true, lon: -48.5020, lat: -27.7175 },
  { bairro: 'Pantanal', distrito: 'Trindade', regiao: 'Central', ilha: true, lon: -48.5210, lat: -27.6165 },
  { bairro: 'Pântano do Sul', distrito: 'Pântano do Sul', regiao: 'Sul', ilha: true, lon: -48.5170, lat: -27.7810 },
  { bairro: 'Ponta das Canas', distrito: 'Cachoeira do Bom Jesus', regiao: 'Norte', ilha: true, lon: -48.4320, lat: -27.4000 },
  { bairro: 'Praia Brava', distrito: 'Cachoeira do Bom Jesus', regiao: 'Norte', ilha: true, lon: -48.4140, lat: -27.3990 },
  { bairro: 'Praia do Forte', distrito: 'Canasvieiras', regiao: 'Norte', ilha: true, lon: -48.5180, lat: -27.4355 },
  { bairro: 'Ratones', distrito: 'Ratones', regiao: 'Norte', ilha: true, lon: -48.4770, lat: -27.4980 },
  { bairro: 'Ribeirão da Ilha', distrito: 'Ribeirão da Ilha', regiao: 'Sul', ilha: true, lon: -48.5620, lat: -27.7480 },
  { bairro: 'Rio Tavares', distrito: 'Campeche', regiao: 'Sul', ilha: true, lon: -48.4980, lat: -27.6495 },
  { bairro: 'Rio Vermelho', distrito: 'Rio Vermelho', regiao: 'Norte', ilha: true, lon: -48.4170, lat: -27.4840 },
  { bairro: 'Saco dos Limões', distrito: 'Saco dos Limões', regiao: 'Central', ilha: true, lon: -48.5325, lat: -27.6135 },
  { bairro: 'Saco Grande', distrito: 'Saco Grande', regiao: 'Central', ilha: true, lon: -48.5015, lat: -27.5390 },
  { bairro: 'Sambaqui', distrito: 'Santo Antônio de Lisboa', regiao: 'Norte', ilha: true, lon: -48.5240, lat: -27.4870 },
  { bairro: 'Santa Mônica', distrito: 'Trindade', regiao: 'Central', ilha: true, lon: -48.5145, lat: -27.5910 },
  { bairro: 'Santinho', distrito: 'Ingleses', regiao: 'Norte', ilha: true, lon: -48.3785, lat: -27.4605 },
  { bairro: 'Santo Antônio de Lisboa', distrito: 'Santo Antônio de Lisboa', regiao: 'Norte', ilha: true, lon: -48.5170, lat: -27.5060 },
  { bairro: 'Tapera da Base', distrito: 'Tapera da Base', regiao: 'Sul', ilha: true, lon: -48.5540, lat: -27.6810 },
  { bairro: 'Trindade', distrito: 'Trindade', regiao: 'Central', ilha: true, lon: -48.5225, lat: -27.5880 },
  { bairro: 'Vargem do Bom Jesus', distrito: 'Cachoeira do Bom Jesus', regiao: 'Norte', ilha: true, lon: -48.4380, lat: -27.4540 },
  { bairro: 'Vargem Grande', distrito: 'Ratones', regiao: 'Norte', ilha: true, lon: -48.4585, lat: -27.4720 },
  { bairro: 'Vargem Pequena', distrito: 'Canasvieiras', regiao: 'Norte', ilha: true, lon: -48.4810, lat: -27.4690 },
].map((b) => ({ ...b, norm: norm(b.bairro) }));

export const BAIRRO_GEO_POR_NORM = new Map(BAIRROS_REPLAN_GEO.map((b) => [b.norm, b]));

/* ---------------------- constantes de filtros e modos --------------------- */
export const FILTROS_FLORIPA_PADRAO = {
  regioes: [],        // ['Central', 'Sul', 'Norte', 'Continental', 'Leste']
  distritos: [],
  bairros: [],
  zonas: [],          // ['12', '13', '100', '101']
  equipes: [],        // equipes da mobilização
  dataIni: '',        // YYYY-MM-DD (aplica a mobilização e agendas)
  dataFim: '',        // YYYY-MM-DD
  ocultarAlesc: true, // oculta agendas internas na ALESC / Gabinete / Plenário
  apenasPresenciais: true,
  incluirCancelados: false,
  incluirExecDireta: false,
  baseKey: '2022_DE',
  compKey: '2026_DE',
  criterio: 'media',  // 'media' | 'qualquer'
  busca: '',
  resMob: [],
  resAgenda: [],
  resLeads: [],
  resEmenda: [],
};

export const MODOS_MAPA_FLORIPA = [
  { key: 'matriz_mobilizacao', label: 'Mobilização × Votos', tipo: 'matriz', campoY: 'mobilizacao', labelY: 'ações de rua', tituloY: 'Mobilização de Rua', fmtY: fmtInt },
  { key: 'matriz_agendas', label: 'Agendas × Votos', tipo: 'matriz', campoY: 'agendas', labelY: 'agendas', tituloY: 'Agendas no Território', fmtY: fmtInt },
  { key: 'matriz_leads', label: 'Leads × Votos', tipo: 'matriz', campoY: 'leads', labelY: 'leads', tituloY: 'Leads Cadastrados', fmtY: fmtInt },
  { key: 'matriz_emendas', label: 'Emendas × Votos', tipo: 'matriz', campoY: 'emendas', labelY: 'emendas', tituloY: 'Emendas por Bairro', fmtY: fmtBRLCompact },
  { key: 'matriz_combinado', label: 'Atuação Total × Votos', tipo: 'matriz', campoY: 'indice', labelY: 'atuação', tituloY: 'Atuação Total (Mob. + Agenda + Leads + Emenda)', fmtY: (v) => `${Math.round(v)} pts` },
  { key: 'conv_mobilizacao', label: 'Conversão da Mobilização', tipo: 'mobilizacao' },
  { key: 'conv_agendas', label: 'Conversão das Agendas', tipo: 'agendas' },
  { key: 'conv_leads', label: 'Conversão dos Leads', tipo: 'leads' },
  { key: 'conv_emendas', label: 'Conversão das Emendas', tipo: 'emendas' },
];

export const RESULTADOS_MOBILIZACAO = {
  mob_cresceu: {
    label: 'Mobilizado e cresceu',
    cor: '#0F766E',
    texto: '#ffffff',
    badge: 'bg-teal-700 text-white',
    desc: 'Teve mobilização de rua e os votos cresceram acima da média da capital',
  },
  mob_pouco: {
    label: 'Mobilizado, cresceu pouco',
    cor: '#CA8A04',
    texto: '#0f172a',
    badge: 'bg-amber-400 text-slate-950',
    desc: 'Teve mobilização de rua; os votos cresceram, mas abaixo da média da capital',
  },
  mob_caiu: {
    label: 'Mobilizado e não cresceu',
    cor: '#9F1239',
    texto: '#ffffff',
    badge: 'bg-rose-800 text-white',
    desc: 'Teve mobilização de rua e os votos ficaram estáveis ou caíram',
  },
  cresceu_sem_mob: {
    label: 'Cresceu sem mobilização',
    cor: '#5EEAD4',
    texto: '#0f172a',
    badge: 'bg-teal-200 text-teal-950 border border-teal-500',
    desc: 'Não teve mobilização de rua registrada, mas os votos cresceram (base espontânea)',
  },
  sem_mob_sem_cresc: {
    label: 'Sem mobilização e sem crescimento',
    cor: '#FECDD3',
    texto: '#881337',
    badge: 'bg-rose-200 text-rose-950 border border-rose-300',
    desc: 'Sem mobilização de rua registrada e sem crescimento de votos',
  },
};

/* ------------ detecção de Bairro REPLAN em textos livres ------------------ */
function limparTexto(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function ehAgendaAlesc(ev) {
  const txt = limparTexto(`${ev.local || ''} ${ev.titulo || ''}`);
  return /\b(alesc|assembleia legislativa|plenario|plenarinho|gabinete|sala das comissoes|palacio barriga verde|anexo da alesc|comissao de)\b/.test(txt);
}

const APELIDOS_BAIRROS = [
  ['Campeche', /\b(novo campeche|pacuca|pequeno principe|pqp|praca areias|sacolao (da )?areias|jose amaro|joao poeta|igreja (de )?pedra|auroreal|oka|brigadeiro eduardo|avenida da capela)\b/],
  ['Centro', /\b(centro leste|centro-leste|esquina democrat|alfandega|ticen|ifsc centro|beira mar norte|beira-mar norte|beira mar|beira-mar|celso ramos|bocaiuva|castelmar|hercilio luz|mercado publico|praca xv|praca 15|prainha|morro da caixa|mont serrat|mauro ramos|esteves junior|instituto estadual de educacao|ciee|catedral|cic)\b/],
  ['Agronômica', /\b(beiramar shopping|hospital infantil|joana de gusmao|hospital celso ramos|rui barbosa|padre anchieta|cic|centro integrado de cultura)\b/],
  ['Trindade', /\b(ufsc|ccs|hospital universitario|\bhu\b|praca da trindade|lauro linhares|simao hess|hilda teodoro|shopping iguatemi|villa romana)\b/],
  ['Itacorubi', /\b(udesc|esag|faed|ceart|cca|anaba|jardim botanico|epagri|cidasc|admar gonzaga|comcap|fiesc)\b/],
  ['Santa Mônica', /\b(madre benvenuta|madre bem venuta|acojar|shopping santa monica)\b/],
  ['Carvoeira', /\b(serrinha|colegio de aplicacao)\b/],
  ['Córrego Grande', /\b(corrego grande|parque ecologico do corrego|joao pio duarte)\b/],
  ['Saco Grande', /\b(saco grande ii|floripa shopping|senai ctai|virgilio varzea)\b/],
  ['Monte Verde', /\b(laura lima|monte verde)\b/],
  ['João Paulo', /\b(joao paulo|jose do valle pereira)\b/],
  ['Canasvieiras', /\b(tican|canasvieiras|osmar cunha|virgilio varzea)\b/],
  ['Rio Vermelho', /\b(rio vermelho|travessao|redpark|muquem|joao gualberto soares)\b/],
  ['Ingleses', /\b(ingleses|capivari|herondina|dom joao becker|dario manoel cardoso)\b/],
  ['Santinho', /\b(santinho|aranhas|onildo lemos)\b/],
  ['Santo Antônio de Lisboa', /\b(santo antonio de lisboa|santo antonio|paulo fontes)\b/],
  ['Barra da Lagoa', /\b(barra da lagoa|fortaleza da barra|acacio garibaldi|canal da barra)\b/],
  ['Lagoa da Conceição', /\b(lagoa da conceicao|centrinho da lagoa|feirinha da lagoa|feira da lagoa|canto da lagoa|porto da lagoa|retiro da lagoa|henrique veras|joaquina|mole)\b/],
  ['Monte Cristo', /\b(monte cristo|america dutra|pasto do gado|novo horizonte|chico mendes|promorar)\b/],
  ['Estreito', /\b(estreito|pedro demoro|max schramm|jose boiteux|aderbal ramos|fatima)\b/],
  ['Coqueiros', /\b(coqueiros|cefid|ifsc continente|almirante carvalhal|parque de coqueiros|via gastronomica)\b/],
  ['Capoeiras', /\b(capoeiras|ivo silveira|dib cherem|dom orione|anibal nunes pires)\b/],
  ['Coloninha', /\b(coloninha|maria barreiros)\b/],
  ['Jardim Atlântico', /\b(jardim atlantico|rosa torres)\b/],
  ['Carianos', /\b(carianos|aeroporto|hercilio luz aeroporto|ildefonso linhares|estadio da ressacada|ressacada)\b/],
  ['Tapera da Base', /\b(tapera|tenente almachio|base aerea)\b/],
  ['Armação', /\b(armacao|dilma lucia|matadeiro)\b/],
  ['Pântano do Sul', /\b(pantano do sul|costa de dentro|acores|solidao|severo honorato)\b/],
  ['Morro das Pedras', /\b(morro das pedras|lagoa do peri)\b/],
  ['Alto Ribeirão', /\b(alto ribeirao|batista pereira)\b/],
  ['Ribeirão da Ilha', /\b(ribeirao da ilha|caiacanga|caieira da barra|baldicero filomeno|freguesia do ribeirao)\b/],
  ['Rio Tavares', /\b(rio tavares|pedrita|tirio|fazenda do rio tavares|oscar manoel|joao goncalves pinheiro)\b/],
  ['Costeira do Pirajubaé', /\b(costeira do pirajubae|costeira|jorge lacerda)\b/],
  ['Saco dos Limões', /\b(saco dos limoes|getulio vargas|joao motta espezim)\b/],
  ['Jurerê', /\b(jurere internacional|jurere tradicional|jurere)\b/],
  ['Cachoeira do Bom Jesus', /\b(cachoeira do bom jesus|leonel pereira)\b/],
  ['Ponta das Canas', /\b(ponta das canas|luiz boiteux piazza)\b/],
  ['Vargem do Bom Jesus', /\b(vargem do bom jesus|vila uniao)\b/],
  ['Vargem Grande', /\b(vargem grande|jaco anderle|cristovao machado)\b/],
  ['Vargem Pequena', /\b(vargem pequena)\b/],
  ['Ratones', /\b(ratones|mancio costa)\b/],
  ['Sambaqui', /\b(sambaqui|barra do sambaqui)\b/],
];

const RE_BAIRROS_OFICIAIS = BAIRROS_REPLAN_GEO.map((b) => {
  const n = limparTexto(b.bairro).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [b.bairro, new RegExp(`\\b${n}\\b`)];
});

// Identificação de um evento de agenda / de uma emenda, para contar cada um UMA vez por nível
// (um evento que cita 3 bairros do mesmo distrito conta 3 nos bairros, mas 1 no distrito).
export const chaveEventoAgenda = (ev) => `${ev.data || ''}|${ev.titulo || ''}|${ev.local || ''}`;
export const chaveItemEmenda = (e) =>
  String(e['NÚMERO DA EMENDA'] || e.id || `${e.OBJETO || ''}|${e['RAZÃO SOCIAL'] || ''}`).trim();

export function detectarBairrosTexto(texto) {
  const t = limparTexto(texto);
  if (!t) return [];
  const tLimpo = t
    .replace(/centro\s+comercial/g, 'comercio')
    .replace(/centro\s+de\s+eventos/g, 'eventos')
    .replace(/centro\s+comunitario/g, 'comunitario')
    .replace(/bugio\s+trindade/g, 'trindade')
    .replace(/comcap\s+estreito/g, 'estreito');

  const achados = new Set();
  for (let i = 0; i < RE_BAIRROS_OFICIAIS.length; i++) {
    if (RE_BAIRROS_OFICIAIS[i][1].test(tLimpo)) achados.add(RE_BAIRROS_OFICIAIS[i][0]);
  }
  for (let i = 0; i < APELIDOS_BAIRROS.length; i++) {
    if (APELIDOS_BAIRROS[i][1].test(tLimpo)) achados.add(APELIDOS_BAIRROS[i][0]);
  }
  // Evita marcar "Capoeiras" quando só apareceu "Capoeiras Oeste", ou "Ribeirão da Ilha" quando só "Alto Ribeirão"
  if (achados.has('Capoeiras Oeste') && !/\bcapoeiras\b(?!\s+oeste)/.test(tLimpo)) {
    achados.delete('Capoeiras');
  }
  return [...achados];
}

export function normalizarBairroLead(raw) {
  if (!raw) return '';
  const k = norm(raw);
  if (BAIRRO_GEO_POR_NORM.has(k)) return BAIRRO_GEO_POR_NORM.get(k).bairro;
  const achados = detectarBairrosTexto(raw);
  return achados.length ? achados[0] : '';
}

/* ------------------------- matemática interna ----------------------------- */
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
      faixa: (v) => {
        if (v === null || v === undefined || !Number.isFinite(v) || v <= 0) return 0;
        return v <= c2 ? 1 : 2;
      },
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
    faixa: (v) => (v === null || v === undefined || !Number.isFinite(v) || v <= c1 ? 0 : v <= c2 ? 1 : 2),
    labels: [`Até ${fmt(c1)}`, `${fmt(c1)} a ${fmt(c2)}`, `Acima de ${fmt(c2)}`],
  };
}

function descreverRelacao(rho, assunto) {
  if (rho === null) {
    return { nivel: 'Dados insuficientes', tom: 'slate', rho: null, frase: `Poucos bairros neste recorte para avaliar ${assunto}.` };
  }
  const a = Math.abs(rho);
  if (rho < 0.15) return { nivel: 'Sem relação clara', tom: 'rose', rho, frase: `Neste recorte, ${assunto} ainda não mostram ligação direta com a variação de votos.` };
  if (a < 0.35) return { nivel: 'Relação leve', tom: 'amber', rho, frase: `Há um sinal leve de que mais ${assunto} acompanham mais votos.` };
  if (a < 0.55) return { nivel: 'Relação moderada', tom: 'tealLight', rho, frase: `Nos bairros com mais ${assunto}, os votos costumam andar junto.` };
  return { nivel: 'Relação forte', tom: 'teal', rho, frase: `Bairros com mais ${assunto} concentram claramente os melhores resultados nas urnas.` };
}

/* --------------------- motor principal de Florianópolis ------------------- */
export function calcularPainelFloripa({
  floripaData = null,
  mobilizacao = null,
  agenda = null,
  leads = null,
  emendasTodas = [],
  filtros = FILTROS_FLORIPA_PADRAO,
  modoMapa = 'matriz_mobilizacao',
  metricaX = 'vComp',
}) {
  const f = { ...FILTROS_FLORIPA_PADRAO, ...filtros };
  const eleicoes = (floripaData && Array.isArray(floripaData.eleicoes) && floripaData.eleicoes.length)
    ? floripaData.eleicoes
    : [
        { key: '2016_V', ano: 2016, cargo: 'Vereador', label: '2016 · Vereador' },
        { key: '2018_DE', ano: 2018, cargo: 'Deputado Estadual', label: '2018 · Dep. Estadual' },
        { key: '2020_V', ano: 2020, cargo: 'Vereador', label: '2020 · Vereador' },
        { key: '2022_DE', ano: 2022, cargo: 'Deputado Estadual', label: '2022 · Dep. Estadual' },
        { key: '2024_P', ano: 2024, cargo: 'Prefeito', label: '2024 · Prefeito' },
        { key: '2026_DE', ano: 2026, cargo: 'Deputado Estadual', label: '2026 · Dep. Estadual' },
      ];

  const baseKey = f.baseKey || '2022_DE';
  const compKey = f.compKey || '2026_DE';
  const elBase = eleicoes.find((e) => e.key === baseKey) || eleicoes[3] || eleicoes[0];
  const elComp = eleicoes.find((e) => e.key === compKey) || eleicoes[eleicoes.length - 1];

  const rSet = new Set(f.regioes || []);
  const dSet = new Set(f.distritos || []);
  const bSet = new Set((f.bairros || []).map(norm));
  const zSet = new Set((f.zonas || []).map(String));
  const eqSet = new Set(f.equipes || []);
  const buscaNorm = norm(f.busca);
  const fIni = String(f.dataIni || '').trim();
  const fFim = String(f.dataFim || '').trim();

  // Mapa de dados eleitorais dos 56 bairros vindos de /api/floripa
  const votosPorBairro = new Map();
  if (floripaData && Array.isArray(floripaData.bairros)) {
    floripaData.bairros.forEach((b) => {
      votosPorBairro.set(norm(b.bairro), b);
    });
  }

  // 1) MOBILIZAÇÃO — calculada pelo motor único (motorMobilizacao.js), o mesmo da aba Mobilização.
  //    Cada evento conta 1x por nível (bairro, distrito, região).
  const mobPainel = mobilizacaoParaPainel(mobilizacao, {
    dataIni: fIni,
    dataFim: fFim,
    incluirCancelados: Boolean(f.incluirCancelados),
    equipes: eqSet.size ? eqSet : null,
    bairrosFallback: BAIRROS_REPLAN_GEO.map((b) => ({ bairro: b.bairro, regiao: b.regiao, distrito: b.distrito })),
  });
  const mobMap = mobPainel.porBairro;
  const acoesMobFiltradas = mobPainel.acoesFiltradas;

  // 2) AGENDAS em Florianópolis (com filtro opcional de ocultar ALESC/Gabinete)
  const agMap = new Map();
  let agendasAlescOcultadas = 0;
  let agendasFloripaSemBairro = 0;
  const agendasFloripaFiltradas = [];

  (agenda && Array.isArray(agenda.eventos) ? agenda.eventos : []).forEach((ev) => {
    if (ev.norm !== 'FLORIANOPOLIS') return;
    if (f.apenasPresenciais && ev.online) return;
    if (fIni && ev.data && ev.data < fIni) return;
    if (fFim && ev.data && ev.data > fFim) return;

    const alesc = ehAgendaAlesc(ev);
    if (f.ocultarAlesc && alesc) {
      agendasAlescOcultadas += 1;
      return;
    }

    const bairrosDetectados = detectarBairrosTexto(`${ev.local || ''} ${ev.titulo || ''}`);
    const evEnriq = { ...ev, bairrosDetectados, alesc };
    agendasFloripaFiltradas.push(evEnriq);

    if (!bairrosDetectados.length) {
      agendasFloripaSemBairro += 1;
      return;
    }

    bairrosDetectados.forEach((bNome) => {
      const kb = norm(bNome);
      if (!BAIRRO_GEO_POR_NORM.has(kb)) return;
      let g = agMap.get(kb);
      if (!g) {
        g = { qtd: 0, horas: 0, ultimaData: '', lista: [] };
        agMap.set(kb, g);
      }
      g.qtd += 1;
      g.horas += Number(ev.horas) || 0;
      if (ev.data && (!g.ultimaData || ev.data > g.ultimaData)) g.ultimaData = ev.data;
      g.lista.push(evEnriq);
    });
  });

  // 3) LEADS em Florianópolis por Bairro REPLAN
  const ldMap = new Map();
  let leadsFloripaSemBairro = 0;
  (leads && Array.isArray(leads.grupos) ? leads.grupos : []).forEach((g) => {
    if (g.norm !== 'FLORIANOPOLIS') return;
    const bOficial = normalizarBairroLead(g.bairro);
    if (!bOficial) {
      leadsFloripaSemBairro += Number(g.qtd) || 0;
      return;
    }
    const kb = norm(bOficial);
    let m = ldMap.get(kb);
    if (!m) {
      m = { qtd: 0, temas: new Map() };
      ldMap.set(kb, m);
    }
    const q = Number(g.qtd) || 0;
    m.qtd += q;
    if (g.tema) m.temas.set(g.tema, (m.temas.get(g.tema) || 0) + q);
  });

  // 4) EMENDAS em Florianópolis (localizadas por bairro vs. cidade inteira/institucional)
  const emMap = new Map();
  const isExec = (e) => /execu[cç][aã]o direta/i.test(String(e.MODALIDADE || ''));
  let emendasCidadeInteira = { qtd: 0, total: 0, pago: 0 };
  const emendasFloripaLista = [];

  (emendasTodas || []).forEach((e) => {
    if (norm(e['MUNICÍPIO']) !== 'FLORIANOPOLIS') return;
    if (!f.incluirExecDireta && isExec(e)) return;
    const total = parseCurrency(e.TOTAL);
    const pago = parseCurrency(e.PAGO);
    const bairrosDetectados = detectarBairrosTexto(`${e.OBJETO || ''} ${e['RAZÃO SOCIAL'] || ''} ${e['Observação'] || ''}`);
    const item = { ...e, bairrosDetectados, totalNum: total, pagoNum: pago };
    emendasFloripaLista.push(item);

    if (!bairrosDetectados.length) {
      emendasCidadeInteira.qtd += 1;
      emendasCidadeInteira.total += total;
      emendasCidadeInteira.pago += pago;
      return;
    }

    const peso = bairrosDetectados.length;
    bairrosDetectados.forEach((bNome) => {
      const kb = norm(bNome);
      if (!BAIRRO_GEO_POR_NORM.has(kb)) return;
      let g = emMap.get(kb);
      if (!g) {
        g = { qtd: 0, total: 0, pago: 0, lista: [] };
        emMap.set(kb, g);
      }
      g.qtd += 1;
      g.total += total / peso;
      g.pago += pago / peso;
      g.lista.push(item);
    });
  });

  // Crescimento médio de Florianópolis (régua de conversão)
  let totalFlnBase = 0;
  let totalFlnComp = 0;
  votosPorBairro.forEach((b) => {
    totalFlnBase += (b.v && b.v[baseKey] && b.v[baseKey].votos) || 0;
    totalFlnComp += (b.v && b.v[compKey] && b.v[compKey].votos) || 0;
  });
  const crescCapital = totalFlnBase > 0 ? ((totalFlnComp - totalFlnBase) / totalFlnBase) * 100 : null;

  // 5) Monta as 56 linhas de Bairro REPLAN
  const bairrosBase = [];
  BAIRROS_REPLAN_GEO.forEach((geo) => {
    const k = geo.norm;
    const vot = votosPorBairro.get(k);
    const zonas = (vot && Array.isArray(vot.zonas)) ? vot.zonas : [];

    if (rSet.size && !rSet.has(geo.regiao)) return;
    if (dSet.size && !dSet.has(geo.distrito)) return;
    if (bSet.size && !bSet.has(k)) return;
    if (zSet.size && !zonas.some((z) => zSet.has(String(z)))) return;

    const mob = mobMap.get(k);
    const ag = agMap.get(k);
    const ld = ldMap.get(k);
    const em = emMap.get(k);

    const equipesStr = mob ? [...mob.equipesSet].sort((a, b) => a.localeCompare(b, 'pt-BR')).join(', ') : '';
    if (
      buscaNorm &&
      !k.includes(buscaNorm) &&
      !norm(geo.distrito).includes(buscaNorm) &&
      !norm(geo.regiao).includes(buscaNorm) &&
      !norm(equipesStr).includes(buscaNorm)
    ) {
      return;
    }

    const vObj = (vot && vot.v) || {};
    const vBase = (vObj[baseKey] && vObj[baseKey].votos) || 0;
    const vComp = (vObj[compKey] && vObj[compKey].votos) || 0;
    const cComp = (vObj[compKey] && vObj[compKey].comp) || 0;
    const delta = vComp - vBase;
    const deltaPct = vBase > 0 ? (delta / vBase) * 100 : null;
    const deltaPctCalc = vBase > 0 ? deltaPct : vComp > 0 ? 100 : 0;

    const mobQtd = mob ? mob.qtd : 0;
    const mobDias = mob ? mob.diasSet.size : 0;
    const agQtd = ag ? ag.qtd : 0;
    const agHoras = ag ? ag.horas : 0;
    const ldQtd = ld ? ld.qtd : 0;
    const emQtd = em ? em.qtd : 0;
    const emVal = em ? em.total : 0;
    const emPago = em ? em.pago : 0;

    let leadsTopTema = '';
    let topTemaQtd = 0;
    if (ld && ld.temas.size) {
      ld.temas.forEach((q, t) => {
        if (q > topTemaQtd) { topTemaQtd = q; leadsTopTema = t; }
      });
    }

    const cresceu = delta > 0;
    const acimaMedia = vBase === 0 || crescCapital === null || f.criterio === 'qualquer' || (deltaPct !== null && deltaPct > crescCapital);

    const resMob = mobQtd > 0
      ? (cresceu ? (acimaMedia ? 'mob_cresceu' : 'mob_pouco') : 'mob_caiu')
      : (cresceu ? 'cresceu_sem_mob' : 'sem_mob_sem_cresc');

    const resAgenda = agQtd > 0
      ? (cresceu ? (acimaMedia ? 'visitado_cresceu' : 'visitado_pouco') : 'visitado_caiu')
      : (cresceu ? 'cresceu_sem_visita' : 'sem_visita_sem_cresc');

    const resLeads = ldQtd > 0
      ? (cresceu ? (acimaMedia ? 'lead_cresceu' : 'lead_pouco') : 'lead_nao_cresceu')
      : (cresceu ? 'cresceu_sem_lead' : 'sem_lead_sem_cresc');

    const resEmenda = emVal > 0
      ? (cresceu ? (acimaMedia ? 'converteu' : 'cresceu_pouco') : 'nao_converteu')
      : (cresceu ? 'organico' : 'sem_nada');

    bairrosBase.push({
      norm: k,
      bairro: geo.bairro,
      distrito: geo.distrito,
      regiao: geo.regiao,
      ilha: geo.ilha,
      lon: geo.lon,
      lat: geo.lat,
      secoes: (vot && vot.secoes) || 0,
      temUrna: Boolean(vot && vot.secoes > 0),
      zonas,
      zonasLabel: zonas.length ? zonas.map((z) => `Z${z}`).join(', ') : '—',
      v: vObj,
      vBase,
      vComp,
      cComp,
      delta,
      deltaPct,
      deltaPctCalc,
      pctComp: cComp > 0 ? (vComp / cComp) * 100 : null,
      shareCapital: totalFlnComp > 0 ? (vComp / totalFlnComp) * 100 : null,
      mobilizacao: mobQtd,
      mobDias,
      mobEquipesQtd: mob ? mob.equipesSet.size : 0,
      mobEquipes: equipesStr,
      mobUltimaData: mob ? mob.ultimaData : '',
      mobLista: mob ? mob.lista : [],
      agendas: agQtd,
      agHoras,
      agUltimaData: ag ? ag.ultimaData : '',
      agLista: ag ? ag.lista : [],
      leads: ldQtd,
      leadsTopTema,
      emendasQtd: emQtd,
      emendas: emVal,
      pago: emPago,
      emLista: em ? em.lista : [],
      roiAtual: vComp > 0 && emVal > 0 ? emVal / vComp : null,
      resMob,
      resAgenda,
      resLeads,
      resEmenda,
      indice: 0,
    });
  });

  // Índice de Atuação Total (0–100) combinando Mobilização + Agendas + Leads + Emendas
  const sMob = scoreAtivos(bairrosBase.map((b) => b.mobilizacao));
  const sAg = scoreAtivos(bairrosBase.map((b) => b.agendas));
  const sLd = scoreAtivos(bairrosBase.map((b) => b.leads));
  const sEm = scoreAtivos(bairrosBase.map((b) => b.emendas));
  bairrosBase.forEach((b, i) => {
    b.indice = (sMob[i] * 0.4 + sAg[i] * 0.25 + sLd[i] * 0.2 + sEm[i] * 0.15);
  });

  // Contagens dos atalhos
  const contagemMob = {};
  Object.keys(RESULTADOS_MOBILIZACAO).forEach((k) => { contagemMob[k] = 0; });
  const contagemAgendas = {};
  Object.keys(RESULTADOS_AGENDAS).forEach((k) => { contagemAgendas[k] = 0; });
  const contagemLeads = {};
  Object.keys(RESULTADOS_LEADS).forEach((k) => { contagemLeads[k] = 0; });
  const contagemEmendas = {};
  Object.keys(RESULTADOS_EMENDAS).forEach((k) => { contagemEmendas[k] = 0; });

  bairrosBase.forEach((b) => {
    contagemMob[b.resMob] += 1;
    contagemAgendas[b.resAgenda] += 1;
    contagemLeads[b.resLeads] += 1;
    contagemEmendas[b.resEmenda] += 1;
  });

  // Aplica atalhos de conversão
  const bairrosFiltrados = bairrosBase.filter((b) => {
    if (f.resMob.length && !f.resMob.includes(b.resMob)) return false;
    if (f.resAgenda.length && !f.resAgenda.includes(b.resAgenda)) return false;
    if (f.resLeads.length && !f.resLeads.includes(b.resLeads)) return false;
    if (f.resEmenda.length && !f.resEmenda.includes(b.resEmenda)) return false;
    return true;
  });

  const bairrosVisiveisSet = new Set(bairrosFiltrados.map((b) => b.norm));

  // 6) Matriz Bivariada 3×3
  const modoInfo = MODOS_MAPA_FLORIPA.find((m) => m.key === modoMapa) || MODOS_MAPA_FLORIPA[0];
  const campoY = modoInfo.campoY || 'mobilizacao';
  const fmtY = modoInfo.fmtY || fmtInt;
  const metaX = METRICAS_ELEITORAIS.find((m) => m.key === metricaX) || METRICAS_ELEITORAIS[0];

  const getValY = (b) => b[campoY] || 0;
  const getValX = (b) => (metaX.key === 'deltaPct' ? b.deltaPctCalc : b[metaX.key]);

  const faixasY = calcularFaixas3(bairrosFiltrados.map(getValY), 'positivo', fmtY);
  const faixasX = calcularFaixas3(bairrosFiltrados.map(getValX), metaX.tipo, metaX.fmt);

  const contagemCelulas = {};
  Object.keys(MATRIZ_3X3).forEach((k) => { contagemCelulas[k] = 0; });

  bairrosFiltrados.forEach((b) => {
    b.valY = getValY(b);
    b.valX = getValX(b);
    b.fy = faixasY.faixa(b.valY);
    b.fx = faixasX.faixa(b.valX);
    b.celId = `${b.fy}_${b.fx}`;
    contagemCelulas[b.celId] += 1;
  });

  // 7) Colégios Eleitorais filtrados (os 181 locais de votação)
  const colegiosFiltrados = (floripaData && Array.isArray(floripaData.colegios) ? floripaData.colegios : [])
    .filter((c) => {
      const kb = norm(c.bairro);
      if (!bairrosVisiveisSet.has(kb)) return false;
      if (zSet.size && !zSet.has(String(c.zona))) return false;
      return true;
    })
    .map((c) => {
      const vObj = c.v || {};
      const vBase = (vObj[baseKey] && vObj[baseKey].votos) || 0;
      const vComp = (vObj[compKey] && vObj[compKey].votos) || 0;
      const cComp = (vObj[compKey] && vObj[compKey].comp) || 0;
      const delta = vComp - vBase;
      return {
        ...c,
        bairroNorm: norm(c.bairro),
        vBase,
        vComp,
        cComp,
        delta,
        deltaPct: vBase > 0 ? (delta / vBase) * 100 : null,
        pctComp: cComp > 0 ? (vComp / cComp) * 100 : null,
      };
    })
    .sort((a, b) => b.vComp - a.vComp);

  // 8) Resumo por Região Administrativa (5) e por Distrito (18)
  // Se algum filtro reduziu a lista de bairros, as ações do grupo são contadas só entre os bairros
  // que sobraram; sem filtro, usa-se o total do motor (que inclui ações registradas só até o
  // distrito ou a região).
  const filtradoPorTerritorio = bairrosFiltrados.length < BAIRROS_REPLAN_GEO.length;
  const agregarGrupo = (chaveFn, mobDoMotor) => {
    const m = new Map();
    bairrosFiltrados.forEach((b) => {
      const k = chaveFn(b);
      let g = m.get(k);
      if (!g) {
        g = {
          nome: k,
          regiao: b.regiao,
          bairros: 0,
          comUrna: 0,
          comMob: 0,
          secoes: 0,
          vBase: 0,
          vComp: 0,
          mobilizacao: 0,
          idsMob: new Set(),
          idsAg: new Set(),
          idsEm: new Set(),
          agendas: 0,
          leads: 0,
          emendasQtd: 0,
          emendas: 0,
          topBairro: null,
        };
        m.set(k, g);
      }
      g.bairros += 1;
      if (b.temUrna) g.comUrna += 1;
      if (b.mobilizacao > 0) g.comMob += 1;
      g.secoes += b.secoes;
      g.vBase += b.vBase;
      g.vComp += b.vComp;
      (b.mobLista || []).forEach((a) => g.idsMob.add(a.id));
      (b.agLista || []).forEach((ev) => g.idsAg.add(chaveEventoAgenda(ev)));
      (b.emLista || []).forEach((e) => g.idsEm.add(chaveItemEmenda(e)));
      g.agendas += b.agendas;
      g.leads += b.leads;
      g.emendasQtd += b.emendasQtd;
      g.emendas += b.emendas;
      if (!g.topBairro || b.vComp > g.topBairro.vComp) g.topBairro = b;
    });
    return [...m.values()]
      .map(({ idsMob, idsAg, idsEm, ...g }) => {
        const delta = g.vComp - g.vBase;
        const doMotor = mobDoMotor.get(norm(g.nome));
        return {
          ...g,
          // Agendas e emendas: cada evento conta 1x no distrito/região (como a mobilização)
          agendas: idsAg.size,
          emendasQtd: idsEm.size,
          mobilizacao: filtradoPorTerritorio || doMotor === undefined ? idsMob.size : doMotor,
          delta,
          deltaPct: g.vBase > 0 ? (delta / g.vBase) * 100 : null,
          shareCapital: totalFlnComp > 0 ? (g.vComp / totalFlnComp) * 100 : null,
          coberturaMob: g.bairros > 0 ? (g.comMob / g.bairros) * 100 : 0,
        };
      })
      .sort((a, b) => b.vComp - a.vComp);
  };

  const resumoRegioes = agregarGrupo((b) => b.regiao, mobPainel.porRegiao);
  const resumoDistritos = agregarGrupo((b) => b.distrito, mobPainel.porDistrito);

  // 9) Insights em linguagem natural (somente bairros com urna para não distorcer correlação)
  const comUrna = bairrosFiltrados.filter((b) => b.temUrna);
  const comMob = comUrna.filter((b) => b.mobilizacao > 0);
  const semMob = comUrna.filter((b) => b.mobilizacao === 0);
  const comAg = comUrna.filter((b) => b.agendas > 0);
  const semAg = comUrna.filter((b) => b.agendas === 0);
  const comLd = comUrna.filter((b) => b.leads > 0);
  const semLd = comUrna.filter((b) => b.leads === 0);

  const rhoMobDelta = spearman(comUrna.map((b) => b.mobilizacao), comUrna.map((b) => b.delta));
  const rhoMobVotos = spearman(comUrna.map((b) => b.mobilizacao), comUrna.map((b) => b.vComp));
  const rhoAgDelta = spearman(comUrna.map((b) => b.agendas), comUrna.map((b) => b.delta));
  const rhoLdDelta = spearman(comUrna.map((b) => b.leads), comUrna.map((b) => b.delta));
  const rhoCombDelta = spearman(comUrna.map((b) => b.indice), comUrna.map((b) => b.delta));

  const insights = {
    mobilizacao: descreverRelacao(rhoMobDelta, 'ações de mobilização'),
    agendas: descreverRelacao(rhoAgDelta, 'agendas no bairro'),
    leads: descreverRelacao(rhoLdDelta, 'leads cadastrados'),
    combinado: descreverRelacao(rhoCombDelta, 'presença total no bairro'),
    crescMob: median(comMob.filter((b) => b.deltaPct !== null).map((b) => b.deltaPct)),
    crescSemMob: median(semMob.filter((b) => b.deltaPct !== null).map((b) => b.deltaPct)),
    ganhoMob: median(comMob.map((b) => b.delta)),
    ganhoSemMob: median(semMob.map((b) => b.delta)),
    crescAg: median(comAg.filter((b) => b.deltaPct !== null).map((b) => b.deltaPct)),
    crescSemAg: median(semAg.filter((b) => b.deltaPct !== null).map((b) => b.deltaPct)),
    crescLd: median(comLd.filter((b) => b.deltaPct !== null).map((b) => b.deltaPct)),
    crescSemLd: median(semLd.filter((b) => b.deltaPct !== null).map((b) => b.deltaPct)),
    notaTecnica: { n: comUrna.length, rhoMobDelta, rhoMobVotos, rhoAgDelta, rhoLdDelta, rhoCombDelta },
  };

  // 10) Listas de ação prática para Florianópolis
  const destaques = {
    mobConverteu: comUrna
      .filter((b) => b.mobilizacao > 0 && b.delta > 0)
      .sort((a, b) => b.delta - a.delta)
      .slice(0, 8),
    altaVotacaoSemMob: comUrna
      .filter((b) => b.mobilizacao === 0 && b.vComp > 0)
      .sort((a, b) => b.vComp - a.vComp)
      .slice(0, 8),
    cresceuSemMob: comUrna
      .filter((b) => b.mobilizacao === 0 && b.delta > 0)
      .sort((a, b) => b.delta - a.delta)
      .slice(0, 8),
    mobAtencao: comUrna
      .filter((b) => b.mobilizacao > 0 && (b.resMob === 'mob_caiu' || b.resMob === 'mob_pouco'))
      .sort((a, b) => (b.mobilizacao - a.mobilizacao) || (a.delta - b.delta))
      .slice(0, 8),
  };

  // 11) Resumo geral
  const vBaseTot = bairrosFiltrados.reduce((s, b) => s + b.vBase, 0);
  const vCompTot = bairrosFiltrados.reduce((s, b) => s + b.vComp, 0);
  const deltaTot = vCompTot - vBaseTot;
  const emendasBairroTot = bairrosFiltrados.reduce((s, b) => s + b.emendas, 0);
  const emendasTotalFln = emendasBairroTot + emendasCidadeInteira.total;

  return {
    eleicoes,
    baseKey,
    compKey,
    elBase,
    elComp,
    crescCapital,
    bairrosBase,
    bairrosFiltrados,
    colegiosFiltrados,
    acoesMobFiltradas,
    agendasFloripaFiltradas,
    emendasFloripaLista,
    resumoRegioes,
    resumoDistritos,
    contagemMob,
    contagemAgendas,
    contagemLeads,
    contagemEmendas,
    contagemCelulas,
    faixasY,
    faixasX,
    modoInfo,
    metaX,
    insights,
    destaques,
    agendasAlescOcultadas,
    agendasFloripaSemBairro,
    leadsFloripaSemBairro,
    emendasCidadeInteira,
    resumoGeral: {
      bairros: bairrosFiltrados.length,
      bairrosComUrna: comUrna.length,
      bairrosMobilizados: bairrosFiltrados.filter((b) => b.mobilizacao > 0).length,
      bairrosComAgenda: bairrosFiltrados.filter((b) => b.agendas > 0).length,
      bairrosComLeads: bairrosFiltrados.filter((b) => b.leads > 0).length,
      colegios: colegiosFiltrados.length,
      votosBase: vBaseTot,
      votosComp: vCompTot,
      deltaVotos: deltaTot,
      deltaPct: vBaseTot > 0 ? (deltaTot / vBaseTot) * 100 : null,
      // Eventos distintos (cada ação conta 1x, mesmo passando por vários bairros)
      mobTotal: filtradoPorTerritorio
        ? new Set(bairrosFiltrados.flatMap((b) => (b.mobLista || []).map((a) => a.id))).size
        : mobPainel.eventosDistintos,
      // Presenças em bairros (uma ação em 3 bairros = 3 presenças)
      mobPresencas: bairrosFiltrados.reduce((s, b) => s + b.mobilizacao, 0),
      agendasTotal: new Set(bairrosFiltrados.flatMap((b) => (b.agLista || []).map(chaveEventoAgenda))).size,
      agendasPresencas: bairrosFiltrados.reduce((s, b) => s + b.agendas, 0),
      leadsTotal: bairrosFiltrados.reduce((s, b) => s + b.leads, 0),
      emendasBairro: emendasBairroTot,
      emendasTotalFln,
      roiFloripa: vCompTot > 0 && emendasTotalFln > 0 ? emendasTotalFln / vCompTot : null,
    },
  };
}
