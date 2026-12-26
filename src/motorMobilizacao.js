import { norm, tituloMunicipio, chavesPadrao, RESULTADOS } from './eleitoral.jsx';
import { DIRETORIO_POR_NORM } from './diretoriosPsol.jsx';
import { padronizarComCache, filtrarRegistros, agruparPorNivel } from './motorMobilizacao.js';
import {
  CIRCULOS_TERRITORIAIS, EVOLUCAO_CIRCULO,
  classificarCirculoPorVotos, calcularEvolucaoCirculo,
} from './estrategia.jsx';

/* ==========================================================================
   TABULUM — Motor Unificado
   Cruza Votos × Emendas × Agendas/Diárias × Leads × Diretórios PSOL × Círculos
   com ROI político ao vivo e recorte universal SC / Interior / Florianópolis.
   ========================================================================== */

export { CIRCULOS_TERRITORIAIS, EVOLUCAO_CIRCULO };

/* ------------------------------ formatadores ------------------------------ */
const nf0 = new Intl.NumberFormat('pt-BR');
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export const fmtInt = (n) =>
  n === null || n === undefined || Number.isNaN(n) ? '—' : nf0.format(Math.round(n));

export const fmtDec = (n) =>
  n === null || n === undefined || !Number.isFinite(n)
    ? '—'
    : n.toLocaleString('pt-BR', { minimumFractionDigits: n % 1 ? 1 : 0, maximumFractionDigits: 1 });

export const fmtBRL = (n) =>
  n === null || n === undefined || !Number.isFinite(n) ? '—' : brl.format(n);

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

export const dinheiroCsv = (n) =>
  n === null || n === undefined || !Number.isFinite(n) ? '' : n.toFixed(2).replace('.', ',');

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

/* --------------------- constantes de filtros e modos ---------------------- */
export const FILTROS_PADRAO = {
  // Território
  regioes: [],
  associacoes: [],
  municipios: [],
  excluirFloripa: false,
  recorteFloripa: 'todos', // 'todos' | 'interior' | 'florianopolis'
  diretorioPsol: 'todos',  // 'todos' | 'com' | 'sem'
  // Estratégia (Círculos Territoriais)
  circulos: [],            // ['semeadura', 'expansao', 'consolidacao']
  evolucaoCirculo: [],     // ['floresceu', 'subiu_consolidacao', 'subiu_expansao', 'expandiu_raizes', 'atencao_estagnou']
  // Presença & Equipe (Agenda + Diárias)
  articuladores: [],
  periodoAgenda: '2023_2026', // '2023_2026' | 'campanha_2026' | 'precamp_2026' | 'planilha_diarias' | '2025_2026' | '2019_2022' | 'todos' | 'custom' | 'datas'
  anosAgenda: [],
  dataAgendaIni: '',          // YYYY-MM-DD (filtro livre de data)
  dataAgendaFim: '',          // YYYY-MM-DD (filtro livre de data)
  minDiarias: 0,              // filtro mínimo de diárias na cidade (0 = todas)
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
  resMob: [],
  resTrafego: [],
  quadrante4: '',
};

export const PERIODOS_AGENDA = [
  { key: '2023_2026', label: 'Mandato atual (2023–2026)', anos: ['2023', '2024', '2025', '2026'] },
  { key: 'campanha_2026', label: 'Campanha 2026 (Ago–Out/26)', ini: '2026-08-01', fim: '2026-10-31' },
  { key: 'precamp_2026', label: 'Pré-campanha 2026 (Jan–Jul/26)', ini: '2026-01-01', fim: '2026-07-31' },
  { key: 'planilha_diarias', label: 'Período planilha (Fev/23–Dez/25)', ini: '2023-02-01', fim: '2025-12-31' },
  { key: '2025_2026', label: 'Biênio 2025–2026', anos: ['2025', '2026'] },
  { key: '2019_2022', label: 'Ciclo anterior (2019–2022)', anos: ['2019', '2020', '2021', '2022'] },
  { key: 'todos', label: 'Histórico completo', anos: null },
];

export const MODOS_MAPA = [
  { key: 'matriz_agendas', label: 'Agendas × Votos', tipo: 'matriz', campoY: 'agendas', labelY: 'agendas', tituloY: 'Visitas / Agendas', fmtY: fmtInt },
  { key: 'matriz_diarias', label: 'Diárias × Votos', tipo: 'matriz', campoY: 'diariasAgenda', labelY: 'diárias', tituloY: 'Diárias na Cidade (Agenda)', fmtY: fmtDec },
  { key: 'matriz_emendas', label: 'Emendas × Votos', tipo: 'matriz', campoY: 'emendas', labelY: 'emendas', tituloY: 'Valor em Emendas', fmtY: fmtBRLCompact },
  { key: 'matriz_leads', label: 'Leads × Votos', tipo: 'matriz', campoY: 'leads', labelY: 'leads', tituloY: 'Leads Cadastrados', fmtY: fmtInt },
  { key: 'matriz_mobilizacao', label: 'Mobilização × Votos', tipo: 'matriz', campoY: 'mobilizacao', labelY: 'ações', tituloY: 'Mobilização de Rua (ações / ativações)', fmtY: fmtInt },
  { key: 'matriz_trafego', label: 'Tráfego Online × Votos', tipo: 'matriz', campoY: 'coberturaTrafego', labelY: 'cobertura digital', tituloY: 'Tráfego Online (% Eleitorado RGI)', fmtY: (v) => fmtPct(v, 1) },
  { key: 'matriz_circulos', label: 'Círculos × Votos', tipo: 'matriz', campoY: 'circuloOrdem', labelY: 'círculo', tituloY: 'Círculo Territorial (Estratégia)', fmtY: (v) => (v === 3 ? 'Consolidação' : v === 2 ? 'Expansão' : 'Semeadura') },
  { key: 'matriz_combinado', label: 'Atuação Total × Votos', tipo: 'matriz', campoY: 'indice', labelY: 'atuação', tituloY: 'Atuação Total (Agenda + Emenda + Leads + Mobilização + Tráfego)', fmtY: (v) => `${Math.round(v)} pts` },
  { key: 'conv_circulos', label: 'Evolução dos Círculos', tipo: 'circulos' },
  { key: 'conv_emendas', label: 'Conversão das Emendas', tipo: 'emendas' },
  { key: 'conv_agendas', label: 'Conversão das Agendas', tipo: 'agendas' },
  { key: 'conv_leads', label: 'Conversão dos Leads', tipo: 'leads' },
  { key: 'conv_mobilizacao', label: 'Conversão da Mobilização', tipo: 'mobilizacao' },
  { key: 'conv_trafego', label: 'Conversão do Tráfego', tipo: 'trafego' },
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
    cor: '#0F766E',
    texto: '#ffffff',
    badge: 'bg-teal-700 text-white',
    desc: 'Teve visita do mandato e os votos cresceram acima da média do estado',
  },
  visitado_pouco: {
    label: 'Visitado, cresceu pouco',
    cor: '#CA8A04',
    texto: '#0f172a',
    badge: 'bg-amber-400 text-slate-950',
    desc: 'Teve visita do mandato; os votos cresceram, mas abaixo da média do estado',
  },
  visitado_caiu: {
    label: 'Visitado e não cresceu',
    cor: '#9F1239',
    texto: '#ffffff',
    badge: 'bg-rose-800 text-white',
    desc: 'Teve visita do mandato e os votos caíram ou ficaram estáveis',
  },
  cresceu_sem_visita: {
    label: 'Cresceu sem visita',
    cor: '#5EEAD4',
    texto: '#0f172a',
    badge: 'bg-teal-200 text-teal-950 border border-teal-500',
    desc: 'Não teve visita no período, mas os votos cresceram (base espontânea)',
  },
  sem_visita_sem_cresc: {
    label: 'Sem visita e sem crescimento',
    cor: '#FECDD3',
    texto: '#881337',
    badge: 'bg-rose-200 text-rose-950 border border-rose-300',
    desc: 'Não teve visita no período e os votos não cresceram',
  },
};

export const RESULTADOS_LEADS = {
  lead_cresceu: {
    label: 'Com leads e cresceu',
    cor: '#0F766E',
    texto: '#ffffff',
    badge: 'bg-teal-700 text-white',
    desc: 'Tem leads cadastrados e os votos cresceram acima da média do estado',
  },
  lead_pouco: {
    label: 'Com leads, cresceu pouco',
    cor: '#CA8A04',
    texto: '#0f172a',
    badge: 'bg-amber-400 text-slate-950',
    desc: 'Tem leads cadastrados; cresceu em votos, mas abaixo da média do estado',
  },
  lead_nao_cresceu: {
    label: 'Com leads e não cresceu',
    cor: '#9F1239',
    texto: '#ffffff',
    badge: 'bg-rose-800 text-white',
    desc: 'Tem leads cadastrados, mas os votos ficaram estáveis ou caíram',
  },
  cresceu_sem_lead: {
    label: 'Cresceu sem leads',
    cor: '#5EEAD4',
    texto: '#0f172a',
    badge: 'bg-teal-200 text-teal-950 border border-teal-500',
    desc: 'Não tem leads cadastrados, mas cresceu nas urnas (oportunidade de captação)',
  },
  sem_lead_sem_cresc: {
    label: 'Sem leads e sem crescimento',
    cor: '#FECDD3',
    texto: '#881337',
    badge: 'bg-rose-200 text-rose-950 border border-rose-300',
    desc: 'Não tem leads cadastrados e os votos não cresceram',
  },
};

export const RESULTADOS_MOBILIZACAO = {
  mob_cresceu: {
    label: 'Mobilizado e cresceu',
    cor: '#0F766E',
    texto: '#ffffff',
    badge: 'bg-teal-700 text-white',
    desc: 'Teve mobilização de rua e os votos cresceram acima da média do estado',
  },
  mob_pouco: {
    label: 'Mobilizado, cresceu pouco',
    cor: '#CA8A04',
    texto: '#0f172a',
    badge: 'bg-amber-400 text-slate-950',
    desc: 'Teve mobilização de rua; os votos cresceram, mas abaixo da média do estado',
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

export const RESULTADOS_TRAFEGO = {
  trafego_cresceu: {
    label: 'Tráfego forte e cresceu',
    curto: 'Converteu',
    cor: '#0F766E',
    texto: '#ffffff',
    badge: 'bg-teal-700 text-white',
    desc: 'Região com engajamento digital acima do corte estadual e votação cresceu acima da média',
  },
  trafego_pouco: {
    label: 'Tráfego forte, cresceu pouco',
    curto: 'Cresceu pouco',
    cor: '#CA8A04',
    texto: '#0f172a',
    badge: 'bg-amber-400 text-slate-950',
    desc: 'Região com engajamento digital forte e aumento de votos, mas abaixo da média estadual',
  },
  trafego_caiu: {
    label: 'Tráfego forte, não converteu',
    curto: 'Não converteu',
    cor: '#9F1239',
    texto: '#ffffff',
    badge: 'bg-rose-800 text-white',
    desc: 'Região com engajamento digital forte, mas sem ganho de votos no período',
  },
  cresceu_sem_trafego: {
    label: 'Cresceu sem tráfego forte',
    curto: 'Orgânico/Rua',
    cor: '#5EEAD4',
    texto: '#0f172a',
    badge: 'bg-teal-200 text-teal-950 border border-teal-500',
    desc: 'Região com baixa cobertura digital (ou <1 mil envolvidos), mas cresceu acima da média',
  },
  sem_trafego: {
    label: 'Baixo tráfego / sem leitura',
    curto: 'Baixo/Sem leitura',
    cor: '#FECDD3',
    texto: '#881337',
    badge: 'bg-rose-200 text-rose-950 border border-rose-300',
    desc: 'Região com cobertura abaixo do corte ou menos de 1 mil envolvidos medidos pela Meta',
  },
};

const RGI_SC_LISTAS = {
  'Florianópolis': ['Águas Mornas', 'Alfredo Wagner', 'Angelina', 'Anitápolis', 'Antônio Carlos', 'Biguaçu', 'Florianópolis', 'Garopaba', 'Governador Celso Ramos', 'Imbituba', 'Palhoça', 'Paulo Lopes', 'Rancho Queimado', 'Santo Amaro da Imperatriz', 'São Bonifácio', 'São José', 'São Pedro de Alcântara'],
  'Criciúma': ['Balneário Rincão', 'Cocal do Sul', 'Criciúma', 'Forquilhinha', 'Içara', 'Lauro Müller', 'Maracajá', 'Morro da Fumaça', 'Nova Veneza', 'Orleans', 'Siderópolis', 'Treviso', 'Urussanga'],
  'Tubarão': ['Armazém', 'Braço do Norte', 'Capivari de Baixo', 'Grão-Pará', 'Gravatal', 'Imaruí', 'Jaguaruna', 'Laguna', 'Pedras Grandes', 'Pescaria Brava', 'Rio Fortuna', 'Sangão', 'Santa Rosa de Lima', 'São Ludgero', 'São Martinho', 'Treze de Maio', 'Tubarão'],
  'Araranguá': ['Araranguá', 'Balneário Arroio do Silva', 'Balneário Gaivota', 'Ermo', 'Jacinto Machado', 'Meleiro', 'Morro Grande', 'Passo de Torres', 'Praia Grande', 'Santa Rosa do Sul', 'São João do Sul', 'Sombrio', 'Timbé do Sul', 'Turvo'],
  'Lages': ['Anita Garibaldi', 'Bocaina do Sul', 'Bom Jardim da Serra', 'Bom Retiro', 'Campo Belo do Sul', 'Capão Alto', 'Cerro Negro', 'Correia Pinto', 'Lages', 'Otacílio Costa', 'Painel', 'Palmeira', 'Ponte Alta', 'Rio Rufino', 'São Joaquim', 'São José do Cerrito', 'Urubici', 'Urupema'],
  'Curitibanos': ['Brunópolis', 'Curitibanos', 'Frei Rogério', 'Ponte Alta do Norte', 'Santa Cecília', 'São Cristóvão do Sul'],
  'Chapecó': ['Águas de Chapecó', 'Águas Frias', 'Arvoredo', 'Caibi', 'Caxambu do Sul', 'Chapecó', 'Cordilheira Alta', 'Coronel Freitas', 'Cunha Porã', 'Cunhataí', 'Formosa do Sul', 'Guatambu', 'Irati', 'Jardinópolis', 'Modelo', 'Nova Erechim', 'Nova Itaberaba', 'Paial', 'Palmitos', 'Pinhalzinho', 'Planalto Alegre', 'Quilombo', 'Riqueza', 'Santiago do Sul', 'São Carlos', 'Saudades', 'Serra Alta', 'Sul Brasil', 'Tigrinhos', 'União do Oeste', 'Xavantina', 'Xaxim'],
  'São Miguel do Oeste': ['Anchieta', 'Bandeirante', 'Barra Bonita', 'Belmonte', 'Descanso', 'Dionísio Cerqueira', 'Guaraciaba', 'Guarujá do Sul', 'Iporã do Oeste', 'Itapiranga', 'Mondaí', 'Palma Sola', 'Paraíso', 'Princesa', 'Romelândia', 'Santa Helena', 'São João do Oeste', 'São José do Cedro', 'São Miguel do Oeste', 'Tunápolis'],
  'Xanxerê': ['Abelardo Luz', 'Bom Jesus', 'Entre Rios', 'Faxinal dos Guedes', 'Ipuaçu', 'Lajeado Grande', 'Marema', 'Ouro Verde', 'Passos Maia', 'Ponte Serrada', 'São Domingos', 'Vargeão', 'Xanxerê'],
  'Concórdia': ['Alto Bela Vista', 'Arabutã', 'Concórdia', 'Ipira', 'Ipumirim', 'Irani', 'Itá', 'Lindóia do Sul', 'Peritiba', 'Piratuba', 'Presidente Castello Branco', 'Seara'],
  'Maravilha': ['Bom Jesus do Oeste', 'Campo Erê', 'Flor do Sertão', 'Iraceminha', 'Maravilha', 'Saltinho', 'Santa Terezinha do Progresso', 'São Miguel da Boa Vista'],
  'São Lourenço do Oeste': ['Coronel Martins', 'Galvão', 'Jupiá', 'Novo Horizonte', 'São Bernardino', 'São Lourenço do Oeste'],
  "Joaçaba - Herval d'Oeste": ['Abdon Batista', 'Água Doce', 'Campos Novos', 'Capinzal', 'Catanduvas', 'Celso Ramos', 'Erval Velho', "Herval d'Oeste", 'Ibicaré', 'Jaborá', 'Joaçaba', 'Lacerdópolis', 'Luzerna', 'Ouro', 'Treze Tílias', 'Vargem', 'Vargem Bonita', 'Zortéa'],
  'Videira': ['Arroio Trinta', 'Fraiburgo', 'Ibiam', 'Iomerê', 'Monte Carlo', 'Pinheiro Preto', 'Rio das Antas', 'Salto Veloso', 'Tangará', 'Videira'],
  'Caçador': ['Caçador', 'Calmon', 'Lebon Régis', 'Macieira', 'Matos Costa', 'Timbó Grande'],
  'Joinville': ['Araquari', 'Balneário Barra do Sul', 'Corupá', 'Garuva', 'Guaramirim', 'Itapoá', 'Jaraguá do Sul', 'Joinville', 'Massaranduba', 'São Francisco do Sul', 'São João do Itaperiú', 'Schroeder'],
  'Mafra': ['Bela Vista do Toldo', 'Canoinhas', 'Irineópolis', 'Itaiópolis', 'Mafra', 'Major Vieira', 'Monte Castelo', 'Papanduva', 'Porto União', 'Três Barras'],
  'São Bento do Sul - Rio Negrinho': ['Campo Alegre', 'Rio Negrinho', 'São Bento do Sul'],
  'Blumenau': ['Apiúna', 'Ascurra', 'Benedito Novo', 'Blumenau', 'Doutor Pedrinho', 'Gaspar', 'Indaial', 'Luiz Alves', 'Pomerode', 'Rio dos Cedros', 'Rodeio', 'Timbó'],
  'Itajaí': ['Balneário Camboriú', 'Balneário Piçarras', 'Barra Velha', 'Bombinhas', 'Camboriú', 'Ilhota', 'Itajaí', 'Itapema', 'Navegantes', 'Penha', 'Porto Belo', 'Tijucas'],
  'Brusque': ['Botuverá', 'Brusque', 'Canelinha', 'Guabiruba', 'Major Gercino', 'Nova Trento', 'São João Batista'],
  'Rio do Sul': ['Agrolândia', 'Agronômica', 'Atalanta', 'Aurora', 'Braço do Trombudo', 'Laurentino', 'Lontras', 'Mirim Doce', 'Pouso Redondo', 'Presidente Nereu', 'Rio do Campo', 'Rio do Oeste', 'Rio do Sul', 'Salete', 'Santa Terezinha', 'Taió', 'Trombudo Central'],
  'Ibirama - Presidente Getúlio': ['Dona Emma', 'Ibirama', 'José Boiteux', 'Presidente Getúlio', 'Vitor Meireles', 'Witmarsum'],
  'Ituporanga': ['Chapadão do Lageado', 'Imbuia', 'Ituporanga', 'Leoberto Leal', 'Petrolândia', 'Vidal Ramos'],
};

const RGI_LOOKUP_NORM = new Map();
Object.entries(RGI_SC_LISTAS).forEach(([rgiNome, munis]) => {
  munis.forEach((m) => RGI_LOOKUP_NORM.set(norm(m), rgiNome));
});

export const QUADRANTES_4 = {
  Q1: {
    id: 'Q1',
    label: 'Visita + Emenda',
    cor: '#0F766E',
    texto: '#ffffff',
    badge: 'bg-teal-700 text-white',
    desc: 'Cidades que receberam visitas e emendas no período',
  },
  Q2: {
    id: 'Q2',
    label: 'Emenda sem visita',
    cor: '#EAB308',
    texto: '#0f172a',
    badge: 'bg-amber-400 text-slate-950',
    desc: 'Receberam emendas, mas ainda não tiveram visita no período',
  },
  Q3: {
    id: 'Q3',
    label: 'Visita sem emenda',
    cor: '#5EEAD4',
    texto: '#0f172a',
    badge: 'bg-teal-200 text-teal-950 border border-teal-500',
    desc: 'Tiveram visitas do mandato, mas nenhuma emenda no período',
  },
  Q4: {
    id: 'Q4',
    label: 'Sem visita e sem emenda',
    cor: '#FFE4E6',
    texto: '#881337',
    badge: 'bg-rose-100 text-rose-900 border border-rose-300',
    desc: 'Sem visita e sem emenda registrada no recorte atual',
  },
};

/* ----------- matriz bivariada 3x3 (Mondrian Carmesim / Mostarda / Ciano) -- */
export const MATRIZ_3X3 = {
  '2_0': {
    id: '2_0', y: 2, x: 0, cor: '#9F1239', texto: '#ffffff',
    titulo: 'Faixa alta, poucos votos',
    curto: 'Esforço a converter',
    desc: 'Alta atuação ou círculo de Consolidação, mas com resultado ainda baixo ou queda. Vale priorizar conversa com as lideranças locais.',
  },
  '2_1': {
    id: '2_1', y: 2, x: 1, cor: '#CA8A04', texto: '#ffffff',
    titulo: 'Faixa alta, voto intermediário',
    curto: 'Em crescimento',
    desc: 'Base forte ou Consolidação com desempenho intermediário. Bom terreno para fortalecer e chegar ao topo.',
  },
  '2_2': {
    id: '2_2', y: 2, x: 2, cor: '#0F766E', texto: '#ffffff',
    titulo: 'Faixa alta e muitos votos',
    curto: 'Polo forte',
    desc: 'Cidades onde há forte trabalho/mobilização (ou Consolidação) e grande resposta nas urnas. Núcleo principal da base.',
  },
  '1_0': {
    id: '1_0', y: 1, x: 0, cor: '#FB7185', texto: '#0f172a',
    titulo: 'Faixa média, poucos votos',
    curto: 'Início de trabalho',
    desc: 'Atuação moderada (ou Expansão) com votação ainda inicial ou estável.',
  },
  '1_1': {
    id: '1_1', y: 1, x: 1, cor: '#EAB308', texto: '#0f172a',
    titulo: 'Faixa média e voto médio',
    curto: 'Faixa intermediária',
    desc: 'Municípios no meio da tabela nos dois critérios comparados.',
  },
  '1_2': {
    id: '1_2', y: 1, x: 2, cor: '#14B8A6', texto: '#0f172a',
    titulo: 'Faixa média, muitos votos',
    curto: 'Ótimo retorno',
    desc: 'Responde muito bem nas urnas mesmo em faixa intermediária (ou Expansão avançando forte).',
  },
  '0_0': {
    id: '0_0', y: 0, x: 0, cor: '#FFE4E6', texto: '#881337',
    titulo: 'Faixa baixa e poucos votos',
    curto: 'Baixa presença',
    desc: 'Território com pouca atuação registrada (ou Semeadura inicial) e votação baixa.',
  },
  '0_1': {
    id: '0_1', y: 0, x: 1, cor: '#FEF08A', texto: '#713f12',
    titulo: 'Faixa baixa, voto intermediário',
    curto: 'Voto espontâneo',
    desc: 'Já mostra resposta nas urnas mesmo na Semeadura ou com pouca atuação registrada.',
  },
  '0_2': {
    id: '0_2', y: 0, x: 2, cor: '#5EEAD4', texto: '#0f172a',
    titulo: 'Faixa baixa, muitos votos',
    curto: 'Germinou forte (prioridade!)',
    desc: 'Grande resposta nas urnas mesmo partindo de Semeadura ou sem atuação proporcional. Prioridade para fortalecer vínculo.',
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
  if (tipo === 'circulos') {
    return {
      c1: 1,
      c2: 2,
      faixa: (v) => (v >= 3 ? 2 : v === 2 ? 1 : 0),
      labels: ['Semeadura (<100)', 'Expansão (100–400)', 'Consolidação (>400)'],
    };
  }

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
    return { nivel: 'Sem relação clara', tom: 'rose', rho, frase: `Neste recorte, ${assunto} ainda não mostram ligação direta.` };
  }
  if (a < 0.35) {
    return { nivel: 'Relação leve', tom: 'amber', rho, frase: `Há um sinal leve de que mais ${assunto} acompanham mais votos.` };
  }
  if (a < 0.55) {
    return { nivel: 'Relação moderada', tom: 'tealLight', rho, frase: `Onde há mais ${assunto}, os votos costumam andar junto em boa parte das cidades.` };
  }
  return { nivel: 'Relação forte', tom: 'teal', rho, frase: `Cidades com mais ${assunto} concentram claramente os melhores resultados nas urnas.` };
}

function nomeMaisBonito(atual, novo) {
  if (!atual) return novo;
  if (!novo) return atual;
  const atualEhCaps = atual === atual.toUpperCase();
  const novoEhCaps = novo === novo.toUpperCase();
  if (atualEhCaps && !novoEhCaps) return novo;
  return atual;
}

function calcBlocoRoi(emendas, pago, vBase, vComp) {
  const delta = vComp - vBase;
  return {
    emendas,
    pago,
    vBase,
    vComp,
    delta,
    roiBase: vBase > 0 && emendas > 0 ? emendas / vBase : null,
    roiAtual: vComp > 0 && emendas > 0 ? emendas / vComp : null,
    roiPagoAtual: vComp > 0 && pago > 0 ? pago / vComp : null,
    roiNovo: delta > 0 && emendas > 0 ? emendas / delta : null,
  };
}

/* --------------------- motor principal de cruzamento ---------------------- */
export function calcularPainelUnificado({
  emendasTodas = [],
  eleitoral = null,
  agenda = null,
  leads = null,
  estrategia = null,
  trafego = null,
  mobilizacao = null,
  filtros = FILTROS_PADRAO,
  modoMapa = 'matriz_agendas',
  metricaX = 'vComp',
}) {
  const f = { ...FILTROS_PADRAO, ...filtros };
  const escopoFloripa =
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
  const circulosSet = new Set(f.circulos || []);
  const evolCircSet = new Set(f.evolucaoCirculo || []);
  const minDiarias = Number(f.minDiarias) || 0;
  const buscaNorm = norm(f.busca);
  const buscaLower = String(f.busca || '').trim().toLowerCase();

  const passaEscopoFloripa = (k) => {
    if (escopoFloripa === 'interior' && k === 'FLORIANOPOLIS') return false;
    if (escopoFloripa === 'florianopolis' && k !== 'FLORIANOPOLIS') return false;
    return true;
  };

  const passaTerritorio = (k, regFallback = '') => {
    if (!passaEscopoFloripa(k)) return false;
    if (dirFiltro === 'com' && !DIRETORIO_POR_NORM.has(k)) return false;
    if (dirFiltro === 'sem' && DIRETORIO_POR_NORM.has(k)) return false;
    if (mSet.size && !mSet.has(k)) return false;
    const reg = regiaoMap.get(k) || regFallback || '';
    if (rSet.size && !rSet.has(norm(reg))) return false;
    const assoc = assocMap.get(k) || '';
    if (aSet.size && !aSet.has(norm(assoc))) return false;
    return true;
  };

  // 1) Filtragem das EMENDAS
  const passaEmendaSemFloripa = (e) => {
    const k = norm(e['MUNICÍPIO']);
    if (dirFiltro === 'com' && (!k || SEM_MUNICIPIO.has(k) || !DIRETORIO_POR_NORM.has(k))) return false;
    if (dirFiltro === 'sem' && k && DIRETORIO_POR_NORM.has(k)) return false;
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
  };

  const isExecDireta = (e) => /execu[cç][aã]o direta/i.test(String(e.MODALIDADE || ''));

  const emendasSemFloripa = (emendasTodas || []).filter(passaEmendaSemFloripa);
  const emendasBase = emendasSemFloripa.filter((e) => {
    const k = norm(e['MUNICÍPIO']);
    if (k && !SEM_MUNICIPIO.has(k)) return passaEscopoFloripa(k);
    return escopoFloripa !== 'florianopolis';
  });
  const emendasCruzamento = f.incluirExecDireta ? emendasBase : emendasBase.filter((e) => !isExecDireta(e));

  // Comparativo de ROI nos 3 recortes (SC Inteira / Só Interior / Apenas Florianópolis)
  const emendasParaRoi = f.incluirExecDireta ? emendasSemFloripa : emendasSemFloripa.filter((e) => !isExecDireta(e));
  let emSc = 0, pgSc = 0, emInt = 0, pgInt = 0, emFln = 0, pgFln = 0;
  emendasParaRoi.forEach((e) => {
    const k = norm(e['MUNICÍPIO']);
    if (!k || SEM_MUNICIPIO.has(k)) return;
    const tot = parseCurrency(e.TOTAL);
    const pg = parseCurrency(e.PAGO);
    emSc += tot;
    pgSc += pg;
    if (k === 'FLORIANOPOLIS') {
      emFln += tot;
      pgFln += pg;
    } else {
      emInt += tot;
      pgInt += pg;
    }
  });
  let vBSc = 0, vCSc = 0, vBInt = 0, vCInt = 0, vBFln = 0, vCFln = 0;
  if (eleitoral) {
    eleitoral.munis.forEach((m) => {
      const vb = baseKey && m.v[baseKey] ? m.v[baseKey].votos || 0 : 0;
      const vc = compKey && m.v[compKey] ? m.v[compKey].votos || 0 : 0;
      vBSc += vb;
      vCSc += vc;
      if (m.norm === 'FLORIANOPOLIS') {
        vBFln += vb;
        vCFln += vc;
      } else {
        vBInt += vb;
        vCInt += vc;
      }
    });
  }
  const roiRecortes = {
    sc: calcBlocoRoi(emSc, pgSc, vBSc, vCSc),
    interior: calcBlocoRoi(emInt, pgInt, vBInt, vCInt),
    florianopolis: calcBlocoRoi(emFln, pgFln, vBFln, vCFln),
  };

  // 2) Filtragem das AGENDAS (com suporte a filtro livre de data De / Até)
  const periodoInfo = PERIODOS_AGENDA.find((p) => p.key === f.periodoAgenda);
  const usandoDatasLivres =
    f.periodoAgenda === 'datas' || Boolean(f.dataAgendaIni) || Boolean(f.dataAgendaFim);
  const dataIniEfetiva = usandoDatasLivres
    ? String(f.dataAgendaIni || '').trim()
    : (periodoInfo && periodoInfo.ini) || '';
  const dataFimEfetiva = usandoDatasLivres
    ? String(f.dataAgendaFim || '').trim()
    : (periodoInfo && periodoInfo.fim) || '';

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
    if (dataIniEfetiva || dataFimEfetiva) {
      if (!ev.data) return false;
      if (dataIniEfetiva && ev.data < dataIniEfetiva) return false;
      if (dataFimEfetiva && ev.data > dataFimEfetiva) return false;
    } else if (anosAgendaAtivos.size && !anosAgendaAtivos.has(ev.ano)) {
      return false;
    }

    if (f.apenasPresenciais && ev.online) return false;
    if (clsSet.size && !clsSet.has(ev.classe)) return false;
    if (artSet.size && !artSet.has(norm(ev.articulador))) return false;

    if (ev.norm) {
      if (!passaTerritorio(ev.norm)) return false;
    } else if (mSet.size || rSet.size || aSet.size || dirFiltro === 'com' || escopoFloripa === 'florianopolis') {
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
    } else if (mSet.size || rSet.size || aSet.size || dirFiltro === 'com' || escopoFloripa === 'florianopolis') {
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

  // 4) Agregação por Município (Emendas, Agendas + Diárias calculadas, Leads)
  const emMap = new Map();
  const semMunEmendas = { qtd: 0, total: 0, pago: 0 };
  emendasCruzamento.forEach((e) => {
    const k = norm(e['MUNICÍPIO']);
    const total = parseCurrency(e.TOTAL);
    const pago = parseCurrency(e.PAGO);
    if (!k || SEM_MUNICIPIO.has(k)) {
      semMunEmendas.qtd++;
      semMunEmendas.total += total;
      semMunEmendas.pago += pago;
      return;
    }
    let g = emMap.get(k);
    if (!g) {
      g = { nome: String(e['MUNICÍPIO']).trim(), qtd: 0, total: 0, pago: 0, arts: new Map(), porAno: {} };
      emMap.set(k, g);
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
        diasMap: new Map(), // data ISO -> { mins, qtd } para calcular Diárias
      };
      agMap.set(ev.norm, g);
    }
    g.qtd += 1;
    if (!ev.online) g.presenciais += 1;
    g.horas += ev.horas;
    if (ev.data) {
      if (ev.data <= hojeIso && (!g.ultimaVisita || ev.data > g.ultimaVisita)) g.ultimaVisita = ev.data;
      if (!ev.online) {
        const dia = g.diasMap.get(ev.data) || { mins: 0, qtd: 0 };
        dia.mins += Number(ev.duracao) || Math.round((ev.horas || 0) * 60);
        dia.qtd += 1;
        g.diasMap.set(ev.data, dia);
      }
    }
    if (ev.ano) g.porAno[ev.ano] = (g.porAno[ev.ano] || 0) + 1;
    if (ev.articulador) {
      const ak = norm(ev.articulador);
      if (ak) g.arts.set(ak, nomeMaisBonito(g.arts.get(ak), ev.articulador));
    }
  });

  // Converte dias presenciais em Diárias (<= 4h e < 3 agendas = 0,5 diária; acima disso = 1,0 diária)
  agMap.forEach((g) => {
    let diarias = 0;
    g.diasMap.forEach((d) => {
      diarias += d.mins > 240 || d.qtd >= 3 ? 1 : 0.5;
    });
    g.diasVisitados = g.diasMap.size;
    g.diariasAgenda = Math.round(diarias * 10) / 10;
  });

  // MOBILIZAÇÃO por município: mesmo motor da aba Mobilização, só ações de rua (sem bastidores e sem
  // canceladas) e o mesmo corte de datas da agenda. Interior = ativações (com estimativa semanal);
  // Florianópolis = ações. Cada evento conta uma vez no município.
  const mobMap = new Map();
  {
    const cacheMob = mobilizacao ? padronizarComCache(mobilizacao) : null;
    if (cacheMob) {
      let ini = dataIniEfetiva;
      let fim = dataFimEfetiva;
      if (!ini && !fim && anosAgendaAtivos.size) {
        const anos = [...anosAgendaAtivos].map(Number).filter(Number.isFinite).sort((a, b) => a - b);
        if (anos.length) {
          ini = `${anos[0]}-01-01`;
          fim = `${anos[anos.length - 1]}-12-31`;
        }
      }
      const recorte = filtrarRegistros(cacheMob.P.registros, { dataIni: ini, dataFim: fim, bastidores: 'separado', interior: 'incluir' });
      agruparPorNivel(recorte.registros, 'municipio').grupos.forEach((g) => {
        mobMap.set(g.chave, { nome: g.nome, qtd: g.quantidade, registros: g.registros });
      });
    }
  }
  const temBaseMobilizacao = mobMap.size > 0;

  const scSet = eleitoral ? new Set(eleitoral.porNorm.keys()) : new Set();
  const ldMap = new Map();
  let leadsForaSC = 0;
  let leadsSemCidade = 0;

  leadsBase.forEach((g) => {
    if (!g.norm) {
      leadsSemCidade += g.qtd;
      return;
    }
    if (scSet.size && !scSet.has(g.norm) && g.uf !== 'SC') {
      leadsForaSC += g.qtd;
      return;
    }
    let m = ldMap.get(g.norm);
    if (!m) {
      m = { nome: g.municipio, qtd: 0, temas: new Map(), origens: new Set() };
      ldMap.set(g.norm, m);
    }
    m.qtd += g.qtd;
    if (g.tema) m.temas.set(g.tema, (m.temas.get(g.tema) || 0) + g.qtd);
    if (g.origem) m.origens.add(g.origem);
  });

  const todasChaves = new Set([
    ...(eleitoral ? eleitoral.porNorm.keys() : []),
    ...emMap.keys(),
    ...agMap.keys(),
  ]);

  const tB = eleitoral && baseKey ? (eleitoral.totais[baseKey] || {}).votos || 0 : 0;
  const tC = eleitoral && compKey ? (eleitoral.totais[compKey] || {}).votos || 0 : 0;
  const crescEstado = tB > 0 ? ((tC - tB) / tB) * 100 : null;

  const filtroEmendaEspecifico =
    f.anosEmenda.length > 0 || f.situacoes.length > 0 || f.modalidades.length > 0 ||
    f.entidades.length > 0 || f.temas.length > 0 || f.uos.length > 0;
  const filtroAgendaEspecifico = clsSet.size > 0;
  const filtroLeadsEspecifico = temasLeadSet.size > 0 || origensLeadSet.size > 0;
  const filtroEquipe = artSet.size > 0;
  const temBaseEstrategia = Boolean(estrategia && estrategia.porNorm && estrategia.porNorm.size > 0);
  const temBaseTrafego = Boolean(trafego && trafego.regioes && trafego.regioes.length > 0);
  const cobMedidasTraf = temBaseTrafego
    ? trafego.regioes.filter((r) => !r.semLeitura && r.coberturaPct > 0).map((r) => r.coberturaPct)
    : [];
  const corteCoberturaTrafego = cobMedidasTraf.length ? median(cobMedidasTraf) : 1.3;
  const usandoBase2022 = !elBase || String(elBase.ano) === '2022';

  const cidadesBase = [];
  todasChaves.forEach((k) => {
    if (!k || SEM_MUNICIPIO.has(k)) return;
    if (!passaTerritorio(k)) return;

    const m = eleitoral ? eleitoral.porNorm.get(k) : null;
    const em = emMap.get(k);
    const ag = agMap.get(k);
    const ld = ldMap.get(k);
    const dirPsol = DIRETORIO_POR_NORM.get(k) || null;
    const est = estrategia && estrategia.porNorm ? estrategia.porNorm.get(k) : null;

    if (filtroEquipe && !em && !ag) return;
    if (filtroEmendaEspecifico && !em) return;
    if (filtroAgendaEspecifico && !ag) return;
    if (filtroLeadsEspecifico && !ld) return;
    if (
      buscaNorm &&
      !em &&
      !ag &&
      !ld &&
      !k.includes(buscaNorm) &&
      !norm(regiaoMap.get(k) || '').includes(buscaNorm) &&
      !(dirPsol && norm(dirPsol.responsavel).includes(buscaNorm)) &&
      !(est && norm(est.estrategia).includes(buscaNorm))
    ) {
      return;
    }

    const xb = m && baseKey ? m.v[baseKey] : null;
    const xc = m && compKey ? m.v[compKey] : null;
    const vBase = xb ? xb.votos || 0 : 0;
    const vComp = xc ? xc.votos || 0 : 0;
    const cComp = xc ? xc.comp || 0 : 0;
    const delta = vComp - vBase;
    const deltaPct = vBase > 0 ? ((vComp - vBase) / vBase) * 100 : null;
    const deltaPctCalc = vBase > 0 ? deltaPct : vComp > 0 ? 100 : 0;

    const agendas = ag ? ag.qtd : 0;
    const horas = ag ? ag.horas : 0;
    const diasVisitados = ag ? ag.diasVisitados || 0 : 0;
    const diariasAgenda = ag ? ag.diariasAgenda || 0 : 0;
    const diariasPlanilha = est ? est.diariasPlanilha || 0 : 0;

    if (minDiarias > 0 && diariasAgenda < minDiarias) return;

    const emendasQtd = em ? em.qtd : 0;
    const emendas = em ? em.total : 0;
    const pago = em ? em.pago : 0;
    const leadsQtd = ld ? ld.qtd : 0;
    const mobItem = mobMap.get(k);
    const mobQtd = mobItem ? mobItem.qtd : 0;

    let leadsTopTema = '';
    let topTemaQtd = 0;
    if (ld && ld.temas.size) {
      ld.temas.forEach((q, t) => {
        if (q > topTemaQtd) { topTemaQtd = q; leadsTopTema = t; }
      });
    }

    // Círculo Territorial (respeita promoções manuais da planilha DADOS GERAIS quando a base é 2022)
    const circuloRegraBase = classificarCirculoPorVotos(vBase);
    const circulo = usandoBase2022 && est && est.circuloId ? est.circuloId : circuloRegraBase;
    const circuloManual = Boolean(usandoBase2022 && est && est.circuloId && est.circuloId !== circuloRegraBase);
    const circuloAtual = classificarCirculoPorVotos(vComp);
    const circuloOrdem = (CIRCULOS_TERRITORIAIS[circulo] && CIRCULOS_TERRITORIAIS[circulo].ordem) || 1;
    const evolucaoCirculo = calcularEvolucaoCirculo(circulo, vBase, vComp);

    const cresceu = delta > 0;
    const acimaMedia = vBase === 0 || crescEstado === null || f.criterio === 'qualquer' || (deltaPct !== null && deltaPct > crescEstado);

    const resEmenda = emendas > 0
      ? (cresceu ? (acimaMedia ? 'converteu' : 'cresceu_pouco') : 'nao_converteu')
      : (cresceu ? 'organico' : 'sem_nada');

    const resAgenda = agendas > 0
      ? (cresceu ? (acimaMedia ? 'visitado_cresceu' : 'visitado_pouco') : 'visitado_caiu')
      : (cresceu ? 'cresceu_sem_visita' : 'sem_visita_sem_cresc');

    const resLeads = leadsQtd > 0
      ? (cresceu ? (acimaMedia ? 'lead_cresceu' : 'lead_pouco') : 'lead_nao_cresceu')
      : (cresceu ? 'cresceu_sem_lead' : 'sem_lead_sem_cresc');

    const resMob = mobQtd > 0
      ? (cresceu ? (acimaMedia ? 'mob_cresceu' : 'mob_pouco') : 'mob_caiu')
      : (cresceu ? 'cresceu_sem_mob' : 'sem_mob_sem_cresc');

    const rgiNome = RGI_LOOKUP_NORM.get(k) || '';
    const regTraf = temBaseTrafego && rgiNome && trafego.regiaoPorNorm ? trafego.regiaoPorNorm.get(norm(rgiNome)) : null;
    const semLeituraTrafego = !regTraf || Boolean(regTraf.semLeitura);
    const coberturaTrafego = semLeituraTrafego ? 0 : (regTraf.coberturaPct || 0);
    const envRgiTrafego = regTraf ? (regTraf.envReferencia || regTraf.envFinal || 0) : 0;
    const trafegoForte = !semLeituraTrafego && coberturaTrafego >= corteCoberturaTrafego;
    const resTrafego = trafegoForte
      ? (cresceu ? (acimaMedia ? 'trafego_cresceu' : 'trafego_pouco') : 'trafego_caiu')
      : (cresceu && acimaMedia ? 'cresceu_sem_trafego' : 'sem_trafego');

    const quad4 =
      agendas > 0 && emendas > 0
        ? 'Q1'
        : agendas === 0 && emendas > 0
        ? 'Q2'
        : agendas > 0 && emendas === 0
        ? 'Q3'
        : 'Q4';

    const artsUniao = new Map();
    if (em) em.arts.forEach((v, ak) => artsUniao.set(ak, v));
    if (ag) ag.arts.forEach((v, ak) => artsUniao.set(ak, nomeMaisBonito(artsUniao.get(ak), v)));

    const roiBase = vBase > 0 && emendas > 0 ? emendas / vBase : null;
    const roiAtual = vComp > 0 && emendas > 0 ? emendas / vComp : null;
    const roiPagoAtual = vComp > 0 && pago > 0 ? pago / vComp : null;
    const roiNovo = delta > 0 && emendas > 0 ? emendas / delta : null;

    cidadesBase.push({
      norm: k,
      nome: (em && em.nome) || (m && tituloMunicipio(m.nome)) || (ag && ag.nome) || (ld && ld.nome) || tituloMunicipio(k),
      regiao: regiaoMap.get(k) || '',
      associacao: assocMap.get(k) || '',
      diretorioPsol: dirPsol,
      temDiretorioPsol: Boolean(dirPsol),
      circulo,
      circuloManual,
      circuloAtual,
      circuloOrdem,
      evolucaoCirculo,
      estrategiaPlanilha: est ? est.estrategia : '',
      agendaPrevista: est ? est.agendaPrevista : '',
      circuloLeadPlanilha: est ? est.circuloLead : '',
      v: m ? m.v : {},
      vBase,
      vComp,
      cComp,
      delta,
      deltaPct,
      deltaPctCalc,
      pctComp: cComp > 0 ? (vComp / cComp) * 100 : null,
      shareEstado: tC > 0 ? (vComp / tC) * 100 : null,
      agendas,
      presenciais: ag ? ag.presenciais : 0,
      horas,
      diasVisitados,
      diariasAgenda,
      diariasPlanilha,
      ultimaVisita: ag ? ag.ultimaVisita : '',
      emendasQtd,
      emendas,
      pago,
      rsPorVoto: roiAtual,
      roiBase,
      roiAtual,
      roiPagoAtual,
      roiNovo,
      leads: leadsQtd,
      leadsTopTema,
      votosPorLead: leadsQtd > 0 ? vComp / leadsQtd : null,
      articuladores: [...artsUniao.values()].sort((a, b) => a.localeCompare(b, 'pt-BR')).join(', '),
      resEmenda,
      rgi: rgiNome,
      coberturaTrafego,
      envRgiTrafego,
      semLeituraTrafego,
      trafegoForte,
      resAgenda,
      resLeads,
      resMob,
      mobilizacao: mobQtd,
      resTrafego,
      quad4,
      indice: 0,
    });
  });

  // Índice de Atuação Total (0 a 100) combinando Agendas + Emendas + Leads + Mobilização + Tráfego Online
  const temBaseLeads = Boolean(leads && leads.grupos && leads.grupos.length > 0);
  const sAg = scoreAtivos(cidadesBase.map((r) => r.agendas));
  const sEm = scoreAtivos(cidadesBase.map((r) => r.emendas));
  const sLd = scoreAtivos(cidadesBase.map((r) => r.leads));
  const sTr = scoreAtivos(cidadesBase.map((r) => r.coberturaTrafego));
  const sMo = scoreAtivos(cidadesBase.map((r) => r.mobilizacao));
  cidadesBase.forEach((r, i) => {
    let soma = sAg[i] + sEm[i];
    let div = 2;
    if (temBaseLeads) { soma += sLd[i]; div += 1; }
    if (temBaseMobilizacao) { soma += sMo[i]; div += 1; }
    if (temBaseTrafego) { soma += sTr[i]; div += 1; }
    r.indice = soma / div;
  });

  // Contagens dos botões rápidos (antes de aplicar o próprio filtro de atalho)
  const contagemEmendas = {};
  Object.keys(RESULTADOS_EMENDAS).forEach((k) => { contagemEmendas[k] = 0; });
  const contagemAgendas = {};
  Object.keys(RESULTADOS_AGENDAS).forEach((k) => { contagemAgendas[k] = 0; });
  const contagemLeads = {};
  Object.keys(RESULTADOS_LEADS).forEach((k) => { contagemLeads[k] = 0; });
  const contagemMob = {};
  Object.keys(RESULTADOS_MOBILIZACAO).forEach((k) => { contagemMob[k] = 0; });
  const contagemTrafego = {};
  Object.keys(RESULTADOS_TRAFEGO).forEach((k) => { contagemTrafego[k] = 0; });
  const contagemCirculos = { semeadura: 0, expansao: 0, consolidacao: 0 };
  const contagemEvolucaoCirculo = {};
  Object.keys(EVOLUCAO_CIRCULO).forEach((k) => { contagemEvolucaoCirculo[k] = 0; });
  const contagemQuadrantes = { Q1: 0, Q2: 0, Q3: 0, Q4: 0 };

  cidadesBase.forEach((r) => {
    contagemEmendas[r.resEmenda] += 1;
    contagemAgendas[r.resAgenda] += 1;
    contagemLeads[r.resLeads] += 1;
    contagemMob[r.resMob] += 1;
    contagemTrafego[r.resTrafego] += 1;
    contagemCirculos[r.circulo] = (contagemCirculos[r.circulo] || 0) + 1;
    contagemEvolucaoCirculo[r.evolucaoCirculo] = (contagemEvolucaoCirculo[r.evolucaoCirculo] || 0) + 1;
    contagemQuadrantes[r.quad4] += 1;
  });

  // 5) Aplica os atalhos rápidos de conversão e Círculos Territoriais
  const temAtalho =
    f.resEmenda.length > 0 ||
    f.resAgenda.length > 0 ||
    f.resLeads.length > 0 ||
    (f.resMob && f.resMob.length > 0) ||
    (f.resTrafego && f.resTrafego.length > 0) ||
    circulosSet.size > 0 ||
    evolCircSet.size > 0 ||
    minDiarias > 0 ||
    Boolean(f.quadrante4);

  const cidadesFiltradas = cidadesBase.filter((r) => {
    if (f.resEmenda.length && !f.resEmenda.includes(r.resEmenda)) return false;
    if (f.resAgenda.length && !f.resAgenda.includes(r.resAgenda)) return false;
    if (f.resLeads.length && !f.resLeads.includes(r.resLeads)) return false;
    if (f.resMob && f.resMob.length && !f.resMob.includes(r.resMob)) return false;
    if (f.resTrafego && f.resTrafego.length && !f.resTrafego.includes(r.resTrafego)) return false;
    if (circulosSet.size && !circulosSet.has(r.circulo)) return false;
    if (evolCircSet.size && !evolCircSet.has(r.evolucaoCirculo)) return false;
    if (f.quadrante4 && r.quad4 !== f.quadrante4) return false;
    return true;
  });

  const chavesVisiveis = new Set(cidadesFiltradas.map((r) => r.norm));
  const emendasFiltradas = temAtalho
    ? emendasBase.filter((e) => chavesVisiveis.has(norm(e['MUNICÍPIO'])))
    : emendasBase;
  const agendasFiltradas = temAtalho
    ? agendasBase.filter((ev) => ev.norm && chavesVisiveis.has(ev.norm))
    : agendasBase;
  const leadsFiltrados = temAtalho
    ? leadsBase.filter((g) => g.norm && chavesVisiveis.has(g.norm))
    : leadsBase;

  // 6) Calcula a Matriz Bivariada 3×3 sobre as cidades visíveis
  const modoInfo = MODOS_MAPA.find((m) => m.key === modoMapa) || MODOS_MAPA[0];
  const campoY = modoInfo.campoY || 'agendas';
  const fmtY = modoInfo.fmtY || fmtInt;
  const metaX = METRICAS_ELEITORAIS.find((m) => m.key === metricaX) || METRICAS_ELEITORAIS[0];

  const getValY = (r) => r[campoY] || 0;
  const getValX = (r) => (metaX.key === 'deltaPct' ? r.deltaPctCalc : r[metaX.key]);

  const tipoFaixaY = campoY === 'circuloOrdem' ? 'circulos' : 'positivo';
  const faixasY = calcularFaixas3(cidadesFiltradas.map(getValY), tipoFaixaY, fmtY);
  const faixasX = calcularFaixas3(cidadesFiltradas.map(getValX), metaX.tipo, metaX.fmt);

  const contagemCelulas = {};
  Object.keys(MATRIZ_3X3).forEach((k) => { contagemCelulas[k] = 0; });

  cidadesFiltradas.forEach((r) => {
    r.valY = getValY(r);
    r.valX = getValX(r);
    r.fy = faixasY.faixa(r.valY);
    r.fx = faixasX.faixa(r.valX);
    r.celId = `${r.fy}_${r.fx}`;
    contagemCelulas[r.celId] += 1;
  });

  // 7) Resumo geral, ROI e Insights em linguagem natural
  const totalVotosComp = cidadesFiltradas.reduce((s, r) => s + r.vComp, 0);
  const totalVotosBase = cidadesFiltradas.reduce((s, r) => s + r.vBase, 0);
  const totalDeltaVotos = totalVotosComp - totalVotosBase;
  const totalDeltaPct = totalVotosBase > 0 ? (totalDeltaVotos / totalVotosBase) * 100 : null;
  const totalEmendasVal = cidadesFiltradas.reduce((s, r) => s + r.emendas, 0);
  const totalEmendasPago = cidadesFiltradas.reduce((s, r) => s + r.pago, 0);
  const totalEmendasQtd = cidadesFiltradas.reduce((s, r) => s + r.emendasQtd, 0);
  const totalAgendasQtd = cidadesFiltradas.reduce((s, r) => s + r.agendas, 0);
  const totalHoras = cidadesFiltradas.reduce((s, r) => s + r.horas, 0);
  const totalDiariasAgenda = Math.round(cidadesFiltradas.reduce((s, r) => s + r.diariasAgenda, 0) * 10) / 10;
  const totalDiariasPlanilha = Math.round(cidadesFiltradas.reduce((s, r) => s + r.diariasPlanilha, 0) * 10) / 10;
  const totalLeadsSC = cidadesFiltradas.reduce((s, r) => s + r.leads, 0);

  const visitados = cidadesFiltradas.filter((r) => r.agendas > 0);
  const naoVisitados = cidadesFiltradas.filter((r) => r.agendas === 0);
  const comDiaria = cidadesFiltradas.filter((r) => r.diariasAgenda > 0);
  const semDiaria = cidadesFiltradas.filter((r) => r.diariasAgenda === 0);
  const comEmenda = cidadesFiltradas.filter((r) => r.emendas > 0);
  const semEmenda = cidadesFiltradas.filter((r) => r.emendas === 0);
  const comLeads = cidadesFiltradas.filter((r) => r.leads > 0);
  const comMobilizacao = cidadesFiltradas.filter((r) => r.mobilizacao > 0);
  const totalMobilizacao = cidadesFiltradas.reduce((s, r) => s + r.mobilizacao, 0);
  const semLeads = cidadesFiltradas.filter((r) => r.leads === 0);
  const comTrafegoForte = cidadesFiltradas.filter((r) => r.trafegoForte);
  const semTrafegoForte = cidadesFiltradas.filter((r) => !r.trafegoForte);
  const comDirPsol = cidadesFiltradas.filter((r) => r.temDiretorioPsol);
  const semDirPsol = cidadesFiltradas.filter((r) => !r.temDiretorioPsol);
  const comAmbos = cidadesFiltradas.filter((r) => r.quad4 === 'Q1');
  const semNenhum = cidadesFiltradas.filter((r) => r.quad4 === 'Q4');

  const crescTipicoVisitados = median(visitados.filter((r) => r.deltaPct !== null).map((r) => r.deltaPct));
  const crescTipicoNaoVisitados = median(naoVisitados.filter((r) => r.deltaPct !== null).map((r) => r.deltaPct));
  const crescTipicoComDiaria = median(comDiaria.filter((r) => r.deltaPct !== null).map((r) => r.deltaPct));
  const crescTipicoSemDiaria = median(semDiaria.filter((r) => r.deltaPct !== null).map((r) => r.deltaPct));
  const ganhoMedianoComDiaria = median(comDiaria.map((r) => r.delta));
  const ganhoMedianoSemDiaria = median(semDiaria.map((r) => r.delta));
  const crescTipicoComEmenda = median(comEmenda.filter((r) => r.deltaPct !== null).map((r) => r.deltaPct));
  const crescTipicoSemEmenda = median(semEmenda.filter((r) => r.deltaPct !== null).map((r) => r.deltaPct));
  const semMobilizacao = cidadesFiltradas.filter((r) => !(r.mobilizacao > 0));
  const crescTipicoComMobilizacao = median(comMobilizacao.filter((r) => r.deltaPct !== null).map((r) => r.deltaPct));
  const crescTipicoSemMobilizacao = median(semMobilizacao.filter((r) => r.deltaPct !== null).map((r) => r.deltaPct));
  const crescTipicoComLeads = median(comLeads.filter((r) => r.deltaPct !== null).map((r) => r.deltaPct));
  const crescTipicoSemLeads = median(semLeads.filter((r) => r.deltaPct !== null).map((r) => r.deltaPct));
  const crescTipicoComTrafego = median(comTrafegoForte.filter((r) => r.deltaPct !== null).map((r) => r.deltaPct));
  const crescTipicoSemTrafego = median(semTrafegoForte.filter((r) => r.deltaPct !== null).map((r) => r.deltaPct));
  const ganhoMedianoComTrafego = median(comTrafegoForte.map((r) => r.delta));
  const ganhoMedianoSemTrafego = median(semTrafegoForte.map((r) => r.delta));
  const crescTipicoAmbos = median(comAmbos.filter((r) => r.deltaPct !== null).map((r) => r.deltaPct));
  const crescTipicoNenhum = median(semNenhum.filter((r) => r.deltaPct !== null).map((r) => r.deltaPct));

  const taxaCresceramVisitados = visitados.length
    ? (visitados.filter((r) => r.delta > 0).length / visitados.length) * 100
    : null;
  const taxaCresceramDiaria = comDiaria.length
    ? (comDiaria.filter((r) => r.delta > 0).length / comDiaria.length) * 100
    : null;
  const taxaCresceramEmendas = comEmenda.length
    ? (comEmenda.filter((r) => r.delta > 0).length / comEmenda.length) * 100
    : null;
  const taxaCresceramMobilizacao = comMobilizacao.length
    ? (comMobilizacao.filter((r) => r.delta > 0).length / comMobilizacao.length) * 100
    : null;
  const taxaCresceramLeads = comLeads.length
    ? (comLeads.filter((r) => r.delta > 0).length / comLeads.length) * 100
    : null;
  const taxaCresceramTrafego = comTrafegoForte.length
    ? (comTrafegoForte.filter((r) => r.delta > 0).length / comTrafegoForte.length) * 100
    : null;

  const votosComDir = comDirPsol.reduce((s, r) => s + r.vComp, 0);
  const diretoriosPsolInsight = {
    comQtd: comDirPsol.length,
    semQtd: semDirPsol.length,
    votosCom: votosComDir,
    pctVotosCom: totalVotosComp > 0 ? (votosComDir / totalVotosComp) * 100 : null,
    votoMedianoCom: median(comDirPsol.map((r) => r.vComp)),
    votoMedianoSem: median(semDirPsol.map((r) => r.vComp)),
    ganhoMedianoCom: median(comDirPsol.map((r) => r.delta)),
    ganhoMedianoSem: median(semDirPsol.map((r) => r.delta)),
    crescTipicoCom: median(comDirPsol.filter((r) => r.deltaPct !== null).map((r) => r.deltaPct)),
    crescTipicoSem: median(semDirPsol.filter((r) => r.deltaPct !== null).map((r) => r.deltaPct)),
    taxaCresceramCom: comDirPsol.length ? (comDirPsol.filter((r) => r.delta > 0).length / comDirPsol.length) * 100 : null,
    taxaCresceramSem: semDirPsol.length ? (semDirPsol.filter((r) => r.delta > 0).length / semDirPsol.length) * 100 : null,
  };

  const rhoAgVotos = spearman(cidadesFiltradas.map((r) => r.agendas), cidadesFiltradas.map((r) => r.vComp));
  const rhoAgDelta = spearman(cidadesFiltradas.map((r) => r.agendas), cidadesFiltradas.map((r) => r.delta));
  const rhoDiaVotos = spearman(cidadesFiltradas.map((r) => r.diariasAgenda), cidadesFiltradas.map((r) => r.vComp));
  const rhoDiaDelta = spearman(cidadesFiltradas.map((r) => r.diariasAgenda), cidadesFiltradas.map((r) => r.delta));
  const rhoEmVotos = spearman(cidadesFiltradas.map((r) => r.emendas), cidadesFiltradas.map((r) => r.vComp));
  const rhoEmDelta = spearman(cidadesFiltradas.map((r) => r.emendas), cidadesFiltradas.map((r) => r.delta));
  const rhoLdVotos = spearman(cidadesFiltradas.map((r) => r.leads), cidadesFiltradas.map((r) => r.vComp));
  const rhoLdDelta = spearman(cidadesFiltradas.map((r) => r.leads), cidadesFiltradas.map((r) => r.delta));
  const rhoMoVotos = spearman(cidadesFiltradas.map((r) => r.mobilizacao), cidadesFiltradas.map((r) => r.vComp));
  const rhoMoDelta = spearman(cidadesFiltradas.map((r) => r.mobilizacao), cidadesFiltradas.map((r) => r.delta));
  const rhoTrVotos = spearman(cidadesFiltradas.map((r) => r.coberturaTrafego), cidadesFiltradas.map((r) => r.vComp));
  const rhoTrDelta = spearman(cidadesFiltradas.map((r) => r.coberturaTrafego), cidadesFiltradas.map((r) => r.delta));
  const rhoCombDelta = spearman(cidadesFiltradas.map((r) => r.indice), cidadesFiltradas.map((r) => r.delta));

  const insights = {
    presenca: descreverRelacao(rhoAgDelta, 'visitas do mandato'),
    diarias: descreverRelacao(rhoDiaDelta, 'diárias do mandato na cidade'),
    emendas: descreverRelacao(rhoEmDelta, 'recursos de emendas'),
    leads: descreverRelacao(rhoLdDelta, 'leads cadastrados'),
    mobilizacao: descreverRelacao(rhoMoDelta, 'ações de mobilização de rua'),
    trafego: descreverRelacao(rhoTrDelta, 'cobertura de tráfego online (BN3)'),
    combinado: descreverRelacao(rhoCombDelta, 'visitas, emendas, leads, mobilização e tráfego juntos'),
    diretoriosPsol: diretoriosPsolInsight,
    crescTipicoVisitados,
    crescTipicoNaoVisitados,
    crescTipicoComDiaria,
    crescTipicoSemDiaria,
    ganhoMedianoComDiaria,
    ganhoMedianoSemDiaria,
    crescTipicoComEmenda,
    crescTipicoSemEmenda,
    crescTipicoComLeads,
    crescTipicoSemLeads,
    crescTipicoComMobilizacao,
    crescTipicoSemMobilizacao,
    crescTipicoComTrafego,
    crescTipicoSemTrafego,
    ganhoMedianoComTrafego,
    ganhoMedianoSemTrafego,
    crescTipicoAmbos,
    crescTipicoNenhum,
    taxaCresceramVisitados,
    taxaCresceramDiaria,
    taxaCresceramEmendas,
    taxaCresceramLeads,
    taxaCresceramMobilizacao,
    taxaCresceramTrafego,
    corteCoberturaTrafego,
    notaTecnica: {
      n: cidadesFiltradas.length,
      rhoAgVotos,
      rhoAgDelta,
      rhoDiaVotos,
      rhoDiaDelta,
      rhoEmVotos,
      rhoEmDelta,
      rhoLdVotos,
      rhoLdDelta,
      rhoMoVotos,
      rhoMoDelta,
      rhoTrVotos,
      rhoTrDelta,
      rhoCombDelta,
    },
  };

  // 8) Balanço dos 3 Círculos Territoriais (Semeadura / Expansão / Consolidação)
  const resumoCirculos = ['semeadura', 'expansao', 'consolidacao'].map((cid) => {
    const meta = CIRCULOS_TERRITORIAIS[cid];
    const grupo = cidadesFiltradas.filter((r) => r.circulo === cid);
    const cidadesAgora = cidadesFiltradas.filter((r) => r.circuloAtual === cid).length;
    const vB = grupo.reduce((s, r) => s + r.vBase, 0);
    const vC = grupo.reduce((s, r) => s + r.vComp, 0);
    const dV = vC - vB;
    const emV = grupo.reduce((s, r) => s + r.emendas, 0);
    const pgV = grupo.reduce((s, r) => s + r.pago, 0);
    const emQ = grupo.reduce((s, r) => s + r.emendasQtd, 0);
    const agQ = grupo.reduce((s, r) => s + r.agendas, 0);
    const hQ = grupo.reduce((s, r) => s + r.horas, 0);
    const diaAg = Math.round(grupo.reduce((s, r) => s + r.diariasAgenda, 0) * 10) / 10;
    const diaPl = Math.round(grupo.reduce((s, r) => s + r.diariasPlanilha, 0) * 10) / 10;
    const ldQ = grupo.reduce((s, r) => s + r.leads, 0);
    const cresceram = grupo.filter((r) => r.delta > 0).length;
    const subiramCirculo = grupo.filter(
      (r) =>
        (cid === 'semeadura' && (r.circuloAtual === 'expansao' || r.circuloAtual === 'consolidacao')) ||
        (cid === 'expansao' && r.circuloAtual === 'consolidacao')
    ).length;
    const zeradasBase = grupo.filter((r) => r.vBase === 0).length;
    const zeradasGerminaram = grupo.filter((r) => r.vBase === 0 && r.vComp > 0).length;

    return {
      ...meta,
      cidades: grupo.length,
      cidadesAgora,
      cresceram,
      pctCresceram: grupo.length ? (cresceram / grupo.length) * 100 : null,
      estavelCaiu: grupo.length - cresceram,
      vBase: vB,
      vComp: vC,
      delta: dV,
      deltaPct: vB > 0 ? (dV / vB) * 100 : null,
      crescMediano: median(grupo.filter((r) => r.deltaPct !== null).map((r) => r.deltaPct)),
      emendasQtd: emQ,
      emendas: emV,
      pago: pgV,
      comEmenda: grupo.filter((r) => r.emendas > 0).length,
      agendas: agQ,
      horas: hQ,
      diariasAgenda: diaAg,
      diariasPlanilha: diaPl,
      comDiaria: grupo.filter((r) => r.diariasAgenda > 0).length,
      leads: ldQ,
      comLeads: grupo.filter((r) => r.leads > 0).length,
      comDiretorio: grupo.filter((r) => r.temDiretorioPsol).length,
      subiramCirculo,
      zeradasBase,
      zeradasGerminaram,
      ...calcBlocoRoi(emV, pgV, vB, vC),
    };
  });

  // 9) Resumo por Região de SC
  const regAggMap = new Map();
  cidadesFiltradas.forEach((r) => {
    const k = r.regiao || 'Sem região definida';
    let g = regAggMap.get(k);
    if (!g) {
      g = {
        norm: norm(k),
        nome: k,
        definida: Boolean(r.regiao),
        munis: 0,
        comDiretorio: 0,
        visitados: 0,
        comEmenda: 0,
        comLeads: 0,
        comMobilizacao: 0,
        mobilizacao: 0,
        agendas: 0,
        horas: 0,
        diariasAgenda: 0,
        emendasQtd: 0,
        emendas: 0,
        pago: 0,
        leads: 0,
        vBase: 0,
        vComp: 0,
        top: null,
      };
      regAggMap.set(k, g);
    }
    g.munis += 1;
    if (r.temDiretorioPsol) g.comDiretorio += 1;
    if (r.agendas > 0) g.visitados += 1;
    if (r.emendas > 0) g.comEmenda += 1;
    if (r.leads > 0) g.comLeads += 1;
    if (r.mobilizacao > 0) g.comMobilizacao += 1;
    g.mobilizacao += r.mobilizacao;
    g.agendas += r.agendas;
    g.horas += r.horas;
    g.diariasAgenda = Math.round((g.diariasAgenda + r.diariasAgenda) * 10) / 10;
    g.emendasQtd += r.emendasQtd;
    g.emendas += r.emendas;
    g.pago += r.pago;
    g.leads += r.leads;
    g.vBase += r.vBase;
    g.vComp += r.vComp;
    if (!g.top || r.vComp > g.top.vComp) g.top = r;
  });
  const resumoRegioes = [...regAggMap.values()].map((g) => ({
    ...g,
    delta: g.vComp - g.vBase,
    deltaPct: g.vBase > 0 ? ((g.vComp - g.vBase) / g.vBase) * 100 : null,
    share: tC > 0 ? (g.vComp / tC) * 100 : null,
    roiAtual: g.vComp > 0 && g.emendas > 0 ? g.emendas / g.vComp : null,
  }));

  // 10) Resumo por Articulador
  const artAggMap = new Map();
  const cityByNorm = new Map(cidadesBase.map((r) => [r.norm, r]));

  const getOrCreateArt = (rawName) => {
    const clean = String(rawName || '').trim();
    const k = norm(clean);
    if (!k) return null;
    let a = artAggMap.get(k);
    if (!a) {
      a = {
        norm: k,
        nome: clean,
        agendas: 0,
        horas: 0,
        emendasQtd: 0,
        emendas: 0,
        pago: 0,
        munisSet: new Set(),
      };
      artAggMap.set(k, a);
    } else {
      a.nome = nomeMaisBonito(a.nome, clean);
    }
    return a;
  };

  agendasFiltradas.forEach((ev) => {
    const a = getOrCreateArt(ev.articulador);
    if (!a) return;
    a.agendas += 1;
    a.horas += ev.horas;
    if (ev.norm) a.munisSet.add(ev.norm);
  });

  emendasFiltradas.forEach((e) => {
    const a = getOrCreateArt(e.ARTICULADOR);
    if (!a) return;
    a.emendasQtd += 1;
    a.emendas += parseCurrency(e.TOTAL);
    a.pago += parseCurrency(e.PAGO);
    const mk = norm(e['MUNICÍPIO']);
    if (mk && !SEM_MUNICIPIO.has(mk)) a.munisSet.add(mk);
  });

  const resumoArticuladores = [...artAggMap.values()]
    .map((a) => {
      let vBase = 0, vComp = 0, cresceram = 0, comVotos = 0, leadsNasCidades = 0;
      a.munisSet.forEach((mk) => {
        const c = cityByNorm.get(mk);
        if (!c) return;
        vBase += c.vBase;
        vComp += c.vComp;
        leadsNasCidades += c.leads;
        if (c.vComp > 0) comVotos += 1;
        if (c.delta > 0) cresceram += 1;
      });
      const delta = vComp - vBase;
      return {
        norm: a.norm,
        nome: a.nome,
        municipios: a.munisSet.size,
        comVotos,
        cresceram,
        agendas: a.agendas,
        horas: a.horas,
        emendasQtd: a.emendasQtd,
        emendas: a.emendas,
        pago: a.pago,
        leads: leadsNasCidades,
        vBase,
        vComp,
        delta,
        deltaPct: vBase > 0 ? (delta / vBase) * 100 : null,
      };
    })
    .sort((a, b) => (b.agendas + b.emendasQtd) - (a.agendas + a.emendasQtd));

  // 11) Listas de ação imediata
  const destaques = {
    germinaram: cidadesFiltradas
      .filter((r) => r.circulo === 'semeadura' && r.vComp >= 100)
      .sort((a, b) => b.vComp - a.vComp)
      .slice(0, 8),
    viraramConsolidacao: cidadesFiltradas
      .filter((r) => r.circulo === 'expansao' && r.vComp > 400)
      .sort((a, b) => b.vComp - a.vComp)
      .slice(0, 8),
    emendaSemVisita: cidadesFiltradas
      .filter((r) => r.quad4 === 'Q2')
      .sort((a, b) => b.emendas - a.emendas)
      .slice(0, 8),
    baseOrganica: cidadesFiltradas
      .filter((r) => r.agendas === 0 && r.vComp > 0)
      .sort((a, b) => b.vComp - a.vComp)
      .slice(0, 8),
    votosSemDiretorio: cidadesFiltradas
      .filter((r) => !r.temDiretorioPsol && r.vComp > 0)
      .sort((a, b) => b.vComp - a.vComp)
      .slice(0, 8),
    votosSemLeads: cidadesFiltradas
      .filter((r) => r.leads === 0 && r.vComp > 0)
      .sort((a, b) => b.vComp - a.vComp)
      .slice(0, 8),
    leadsSemCrescimento: cidadesFiltradas
      .filter((r) => r.leads > 0 && r.delta <= 0)
      .sort((a, b) => b.leads - a.leads)
      .slice(0, 8),
    maioresGanhos: cidadesFiltradas
      .filter((r) => (r.agendas > 0 || r.emendas > 0 || r.leads > 0) && r.delta > 0)
      .sort((a, b) => b.delta - a.delta)
      .slice(0, 8),
    atencaoQueda: cidadesFiltradas
      .filter((r) => (r.agendas > 0 || r.emendas > 0) && r.delta <= 0)
      .sort((a, b) => (b.emendas - a.emendas) || (a.delta - b.delta))
      .slice(0, 8),
  };

  // 12) Evolução anual das agendas
  const agPorAno = {};
  agendasFiltradas.forEach((ev) => {
    if (!ev.ano) return;
    agPorAno[ev.ano] = (agPorAno[ev.ano] || 0) + 1;
  });
  const evolucaoAgendas = Object.keys(agPorAno)
    .sort()
    .map((ano) => ({ label: ano, valor: agPorAno[ano] }));

  const roiGeral = calcBlocoRoi(totalEmendasVal, totalEmendasPago, totalVotosBase, totalVotosComp);

  return {
    baseKey,
    compKey,
    elBase,
    elComp,
    escopoFloripa,
    crescEstado,
    temBaseLeads,
    temBaseEstrategia,
    temBaseTrafego,
    corteCoberturaTrafego,
    dataIniEfetiva,
    dataFimEfetiva,
    cidadesBase,
    cidadesFiltradas,
    emendasFiltradas,
    agendasFiltradas,
    leadsFiltrados,
    semMunEmendas,
    leadsForaSC,
    leadsSemCidade,
    contagemEmendas,
    contagemAgendas,
    contagemLeads,
    contagemMob,
    temBaseMobilizacao,
    contagemTrafego,
    contagemCirculos,
    contagemEvolucaoCirculo,
    contagemQuadrantes,
    contagemCelulas,
    faixasY,
    faixasX,
    modoInfo,
    metaX,
    roiRecortes,
    resumoGeral: {
      cidades: cidadesFiltradas.length,
      comDiretorioPsol: comDirPsol.length,
      visitados: visitados.length,
      comDiaria: comDiaria.length,
      comEmenda: comEmenda.length,
      comLeads: comLeads.length,
      comMobilizacao: comMobilizacao.length,
      mobilizacaoTotal: totalMobilizacao,
      comTrafegoForte: comTrafegoForte.length,
      comAmbos: comAmbos.length,
      emendaSemVisita: contagemQuadrantes.Q2,
      votosBase: totalVotosBase,
      votosComp: totalVotosComp,
      deltaVotos: totalDeltaVotos,
      deltaPct: totalDeltaPct,
      emendasQtd: totalEmendasQtd,
      emendasVal: totalEmendasVal,
      emendasPago: totalEmendasPago,
      agendasQtd: totalAgendasQtd,
      horas: totalHoras,
      diariasAgenda: totalDiariasAgenda,
      diariasPlanilha: totalDiariasPlanilha,
      leadsTotal: totalLeadsSC,
      roiBase: roiGeral.roiBase,
      roiAtual: roiGeral.roiAtual,
      roiPagoAtual: roiGeral.roiPagoAtual,
      roiNovo: roiGeral.roiNovo,
      coberturaVotosVisita: totalVotosComp > 0 ? (visitados.reduce((s, r) => s + r.vComp, 0) / totalVotosComp) * 100 : null,
      coberturaVotosEmenda: totalVotosComp > 0 ? (comEmenda.reduce((s, r) => s + r.vComp, 0) / totalVotosComp) * 100 : null,
      coberturaVotosLeads: totalVotosComp > 0 ? (comLeads.reduce((s, r) => s + r.vComp, 0) / totalVotosComp) * 100 : null,
      coberturaVotosMobilizacao: totalVotosComp > 0 ? (comMobilizacao.reduce((s, r) => s + r.vComp, 0) / totalVotosComp) * 100 : null,
      coberturaVotosTrafego: totalVotosComp > 0 ? (comTrafegoForte.reduce((s, r) => s + r.vComp, 0) / totalVotosComp) * 100 : null,
      envTotalTrafego: temBaseTrafego ? (trafego.totalEnvCampanha || 0) : 0,
      investimentoTrafego: temBaseTrafego && trafego.campanha ? (trafego.campanha.investimento || 0) : 0,
    },
    insights,
    resumoCirculos,
    resumoRegioes,
    resumoArticuladores,
    destaques,
    evolucaoAgendas,
  };
}
