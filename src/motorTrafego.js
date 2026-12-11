import { useMemo } from 'react';
import { useFonteDados } from './useFonteDados.js';
import { norm, tituloMunicipio } from './eleitoral.jsx';
import { DIRETORIO_POR_NORM } from './diretoriosPsol.jsx';
import { resolverTema, CLASSES_TEMAS } from './motorTemas.js';
import {
  fmtInt, fmtDec, fmtBRL, fmtBRLCompact, fmtPct, fmtSigned, fmtSignedPct, fmtDataBr,
  parseCurrency, METRICAS_ELEITORAIS,
} from './motorUnificado.js';

/* ==========================================================================
   TABULUM — Motor de Inteligência de Tráfego Online (BN3 / Meta)
   Paleta oficial: Azul Esverdeado (teal), Carmesim (rose), Amarelo (amber)
   e neutros (slate). Roxo (purple) reservado EXCLUSIVAMENTE ao PSOL.

   Conecta as 4 abas da planilha TABULUM_Trafego_Online (/api/trafego):
     1) Resumo_Periodos      (Campanha 2026, Leituras contínuas)
     2) Regioes_Envolvidos   (24 RGIs IBGE 2017 -> 295 municípios de SC)
     3) Evolucao_Publicos    (Curva histórica de Envolvidos E7D/30D/90D/180D)
     4) Posts_Anuncios       (Posts orgânicos/impulsionados -> Temas & Cidades)
   ========================================================================== */

export {
  fmtInt, fmtDec, fmtBRL, fmtBRLCompact, fmtPct, fmtSigned, fmtSignedPct, fmtDataBr,
  METRICAS_ELEITORAIS,
};

/* ---------------- 24 RGIs oficiais IBGE 2017 (295 municípios SC) ---------- */
export const RGI_MUNICIPIOS_SC = {
  'Florianópolis': [
    'Águas Mornas', 'Alfredo Wagner', 'Angelina', 'Anitápolis', 'Antônio Carlos',
    'Biguaçu', 'Florianópolis', 'Garopaba', 'Governador Celso Ramos', 'Imbituba',
    'Palhoça', 'Paulo Lopes', 'Rancho Queimado', 'Santo Amaro da Imperatriz',
    'São Bonifácio', 'São José', 'São Pedro de Alcântara',
  ],
  'Criciúma': [
    'Balneário Rincão', 'Cocal do Sul', 'Criciúma', 'Forquilhinha', 'Içara',
    'Lauro Müller', 'Maracajá', 'Morro da Fumaça', 'Nova Veneza', 'Orleans',
    'Siderópolis', 'Treviso', 'Urussanga',
  ],
  'Tubarão': [
    'Armazém', 'Braço do Norte', 'Capivari de Baixo', 'Grão-Pará', 'Gravatal',
    'Imaruí', 'Jaguaruna', 'Laguna', 'Pedras Grandes', 'Pescaria Brava',
    'Rio Fortuna', 'Sangão', 'Santa Rosa de Lima', 'São Ludgero', 'São Martinho',
    'Treze de Maio', 'Tubarão',
  ],
  'Araranguá': [
    'Araranguá', 'Balneário Arroio do Silva', 'Balneário Gaivota', 'Ermo',
    'Jacinto Machado', 'Meleiro', 'Morro Grande', 'Passo de Torres', 'Praia Grande',
    'Santa Rosa do Sul', 'São João do Sul', 'Sombrio', 'Timbé do Sul', 'Turvo',
  ],
  'Lages': [
    'Anita Garibaldi', 'Bocaina do Sul', 'Bom Jardim da Serra', 'Bom Retiro',
    'Campo Belo do Sul', 'Capão Alto', 'Cerro Negro', 'Correia Pinto', 'Lages',
    'Otacílio Costa', 'Painel', 'Palmeira', 'Ponte Alta', 'Rio Rufino',
    'São Joaquim', 'São José do Cerrito', 'Urubici', 'Urupema',
  ],
  'Curitibanos': [
    'Brunópolis', 'Curitibanos', 'Frei Rogério', 'Ponte Alta do Norte',
    'Santa Cecília', 'São Cristóvão do Sul',
  ],
  'Chapecó': [
    'Águas de Chapecó', 'Águas Frias', 'Arvoredo', 'Caibi', 'Caxambu do Sul',
    'Chapecó', 'Cordilheira Alta', 'Coronel Freitas', 'Cunha Porã', 'Cunhataí',
    'Formosa do Sul', 'Guatambu', 'Irati', 'Jardinópolis', 'Modelo',
    'Nova Erechim', 'Nova Itaberaba', 'Paial', 'Palmitos', 'Pinhalzinho',
    'Planalto Alegre', 'Quilombo', 'Riqueza', 'Santiago do Sul', 'São Carlos',
    'Saudades', 'Serra Alta', 'Sul Brasil', 'Tigrinhos', 'União do Oeste',
    'Xavantina', 'Xaxim',
  ],
  'São Miguel do Oeste': [
    'Anchieta', 'Bandeirante', 'Barra Bonita', 'Belmonte', 'Descanso',
    'Dionísio Cerqueira', 'Guaraciaba', 'Guarujá do Sul', 'Iporã do Oeste',
    'Itapiranga', 'Mondaí', 'Palma Sola', 'Paraíso', 'Princesa', 'Romelândia',
    'Santa Helena', 'São João do Oeste', 'São José do Cedro', 'São Miguel do Oeste',
    'Tunápolis',
  ],
  'Xanxerê': [
    'Abelardo Luz', 'Bom Jesus', 'Entre Rios', 'Faxinal dos Guedes', 'Ipuaçu',
    'Lajeado Grande', 'Marema', 'Ouro Verde', 'Passos Maia', 'Ponte Serrada',
    'São Domingos', 'Vargeão', 'Xanxerê',
  ],
  'Concórdia': [
    'Alto Bela Vista', 'Arabutã', 'Concórdia', 'Ipira', 'Ipumirim',
    'Irani', 'Itá', 'Lindóia do Sul', 'Peritiba', 'Piratuba',
    'Presidente Castello Branco', 'Seara',
  ],
  'Maravilha': [
    'Bom Jesus do Oeste', 'Campo Erê', 'Flor do Sertão', 'Iraceminha',
    'Maravilha', 'Saltinho', 'Santa Terezinha do Progresso', 'São Miguel da Boa Vista',
  ],
  'São Lourenço do Oeste': [
    'Coronel Martins', 'Galvão', 'Jupiá', 'Novo Horizonte',
    'São Bernardino', 'São Lourenço do Oeste',
  ],
  "Joaçaba - Herval d'Oeste": [
    'Abdon Batista', 'Água Doce', 'Campos Novos', 'Capinzal', 'Catanduvas',
    'Celso Ramos', 'Erval Velho', "Herval d'Oeste", 'Ibicaré', 'Jaborá',
    'Joaçaba', 'Lacerdópolis', 'Luzerna', 'Ouro', 'Treze Tílias',
    'Vargem', 'Vargem Bonita', 'Zortéa',
  ],
  'Videira': [
    'Arroio Trinta', 'Fraiburgo', 'Ibiam', 'Iomerê', 'Monte Carlo',
    'Pinheiro Preto', 'Rio das Antas', 'Salto Veloso', 'Tangará', 'Videira',
  ],
  'Caçador': [
    'Caçador', 'Calmon', 'Lebon Régis', 'Macieira', 'Matos Costa', 'Timbó Grande',
  ],
  'Joinville': [
    'Araquari', 'Balneário Barra do Sul', 'Corupá', 'Garuva', 'Guaramirim',
    'Itapoá', 'Jaraguá do Sul', 'Joinville', 'Massaranduba', 'São Francisco do Sul',
    'São João do Itaperiú', 'Schroeder',
  ],
  'Mafra': [
    'Bela Vista do Toldo', 'Canoinhas', 'Irineópolis', 'Itaiópolis', 'Mafra',
    'Major Vieira', 'Monte Castelo', 'Papanduva', 'Porto União', 'Três Barras',
  ],
  'São Bento do Sul - Rio Negrinho': [
    'Campo Alegre', 'Rio Negrinho', 'São Bento do Sul',
  ],
  'Blumenau': [
    'Apiúna', 'Ascurra', 'Benedito Novo', 'Blumenau', 'Doutor Pedrinho',
    'Gaspar', 'Indaial', 'Luiz Alves', 'Pomerode', 'Rio dos Cedros',
    'Rodeio', 'Timbó',
  ],
  'Itajaí': [
    'Balneário Camboriú', 'Balneário Piçarras', 'Barra Velha', 'Bombinhas', 'Camboriú',
    'Ilhota', 'Itajaí', 'Itapema', 'Navegantes', 'Penha', 'Porto Belo', 'Tijucas',
  ],
  'Brusque': [
    'Botuverá', 'Brusque', 'Canelinha', 'Guabiruba', 'Major Gercino',
    'Nova Trento', 'São João Batista',
  ],
  'Rio do Sul': [
    'Agrolândia', 'Agronômica', 'Atalanta', 'Aurora', 'Braço do Trombudo',
    'Laurentino', 'Lontras', 'Mirim Doce', 'Pouso Redondo', 'Presidente Nereu',
    'Rio do Campo', 'Rio do Oeste', 'Rio do Sul', 'Salete', 'Santa Terezinha',
    'Taió', 'Trombudo Central',
  ],
  'Ibirama - Presidente Getúlio': [
    'Dona Emma', 'Ibirama', 'José Boiteux', 'Presidente Getúlio',
    'Vitor Meireles', 'Witmarsum',
  ],
  'Ituporanga': [
    'Chapadão do Lageado', 'Imbuia', 'Ituporanga', 'Leoberto Leal',
    'Petrolândia', 'Vidal Ramos',
  ],
};

export const RGI_POR_MUNICIPIO_NORM = new Map();
export const MUNICIPIO_NOME_POR_NORM = new Map();
export const RGI_NOME_POR_NORM = new Map();

Object.entries(RGI_MUNICIPIOS_SC).forEach(([rgiNome, lista]) => {
  RGI_NOME_POR_NORM.set(norm(rgiNome), rgiNome);
  lista.forEach((mun) => {
    const k = norm(mun);
    RGI_POR_MUNICIPIO_NORM.set(k, rgiNome);
    MUNICIPIO_NOME_POR_NORM.set(k, mun);
  });
});

export function obterRgiMunicipio(nomeOuNorm) {
  return RGI_POR_MUNICIPIO_NORM.get(norm(nomeOuNorm)) || '';
}

/* ---------------- Classificações (Paleta Carmesim / Teal / Amarelo) ------- */
export const RESULTADOS_TRAFEGO = {
  trafego_cresceu: {
    label: 'Tráfego forte e cresceu',
    curto: 'Converteu',
    cor: '#0f766e',
    badge: 'bg-teal-700 text-white',
    desc: 'Região com engajamento digital acima do corte estadual e votação cresceu acima da média.',
  },
  trafego_pouco: {
    label: 'Tráfego forte, cresceu pouco',
    curto: 'Cresceu pouco',
    cor: '#f59e0b',
    badge: 'bg-amber-400 text-slate-950',
    desc: 'Região com engajamento digital forte e aumento de votos, mas abaixo da média estadual.',
  },
  trafego_caiu: {
    label: 'Tráfego forte, não converteu',
    curto: 'Não converteu',
    cor: '#be123c',
    badge: 'bg-rose-700 text-white',
    desc: 'Região com engajamento digital forte, mas sem ganho de votos no período.',
  },
  cresceu_sem_trafego: {
    label: 'Cresceu sem tráfego forte',
    curto: 'Orgânico/Rua',
    cor: '#14b8a6',
    badge: 'bg-teal-100 text-teal-900 border border-teal-400',
    desc: 'Região com baixa cobertura digital (ou <1 mil envolvidos), mas a votação cresceu acima da média.',
  },
  sem_trafego: {
    label: 'Baixo tráfego / sem leitura',
    curto: 'Baixo/Sem leitura',
    cor: '#cbd5e1',
    badge: 'bg-slate-200 text-slate-700',
    desc: 'Região com cobertura abaixo do corte ou menos de 1 mil envolvidos medidos pela Meta.',
  },
};

// Matriz 3×3 estritamente na paleta Carmesim, Azul Esverdeado e Amarelo
export const MATRIZ_3X3_TRAFEGO = {
  '2_2': { id: '2_2', fy: 2, fx: 2, titulo: 'Alta Cobertura + Alto Voto', curto: 'Fortaleza Digital', cor: '#9f1239', texto: '#ffffff', desc: 'Base digital forte convertendo em alta votação.' },
  '2_1': { id: '2_1', fy: 2, fx: 1, titulo: 'Alta Cobertura + Voto Médio', curto: 'Em Conversão', cor: '#e11d48', texto: '#ffffff', desc: 'Forte presença nas redes com espaço para ampliar votos.' },
  '2_0': { id: '2_0', fy: 2, fx: 0, titulo: 'Alta Cobertura + Voto Baixo', curto: 'Gap Digital → Urna', cor: '#fbbf24', texto: '#0f172a', desc: 'Audiência engajada online que ainda não se refletiu em votos.' },
  '1_2': { id: '1_2', fy: 1, fx: 2, titulo: 'Cobertura Média + Alto Voto', curto: 'Base Sólida', cor: '#0f766e', texto: '#ffffff', desc: 'Alta votação com engajamento digital intermediário.' },
  '1_1': { id: '1_1', fy: 1, fx: 1, titulo: 'Cobertura Média + Voto Médio', curto: 'Equilíbrio', cor: '#fcd34d', texto: '#0f172a', desc: 'Tráfego e votação em patamar intermediário.' },
  '1_0': { id: '1_0', fy: 1, fx: 0, titulo: 'Cobertura Média + Voto Baixo', curto: 'Semente Digital', cor: '#fef3c7', texto: '#0f172a', desc: 'Tráfego começando a formar base eleitoral.' },
  '0_2': { id: '0_2', fy: 0, fx: 2, titulo: 'Baixa Cobertura + Alto Voto', curto: 'Voto Orgânico/Rua', cor: '#14b8a6', texto: '#0f172a', desc: 'Votação forte puxada por rua/emendas, com baixa cobertura digital.' },
  '0_1': { id: '0_1', fy: 0, fx: 1, titulo: 'Baixa Cobertura + Voto Médio', curto: 'Subexplorada Online', cor: '#ccfbf1', texto: '#0f172a', desc: 'Potencial de crescer investindo em mídia regional.' },
  '0_0': { id: '0_0', fy: 0, fx: 0, titulo: 'Baixa Cobertura + Voto Baixo', curto: 'Fronteira Aberta', cor: '#f1f5f9', texto: '#334155', desc: 'Sem leitura digital relevante (<1k) e baixa votação.' },
};

/* ---------------- Parsing resiliente (inclui correção pt-BR) -------------- */
export function parseNumFlex(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const s = String(v).trim();
  if (!s || s === '-' || s === '—') return 0;
  // Se tiver vírgula e ponto, assume formato BR (1.234,56)
  if (s.includes(',') && s.includes('.')) {
    return parseFloat(s.replace(/[R$\s.%]/g, '').replace(',', '.')) || 0;
  }
  // Se tiver só vírgula, troca por ponto
  if (s.includes(',')) {
    return parseFloat(s.replace(/[R$\s%]/g, '').replace(',', '.')) || 0;
  }
  return parseFloat(s.replace(/[R$\s%]/g, '')) || 0;
}

/**
 * Corrige automaticamente o caso em que o Google Sheets pt-BR transforma
 * decimais como "10.5", "2.9" ou "1.2" em datas ("2026-05-10", "2026-09-02").
 */
export function parsePctSeguro(v, envolvidosFallback = 0, eleitoradoFallback = 0) {
  if (v !== null && v !== undefined && v !== '') {
    if (typeof v === 'number' && Number.isFinite(v)) {
      return v > 0 && v < 0.5 && envolvidosFallback > 0 && eleitoradoFallback > 0 && (envolvidosFallback / eleitoradoFallback) * 100 > 0.5
        ? v * 100
        : v;
    }
    const s = String(v).trim();
    // Detecta data ISO gerada pelo Sheets a partir de "dia.mes" (ex: 10.5 -> 2026-05-10)
    const mIso = s.match(/^\d{4}-(\d{2})-(\d{2})$/);
    if (mIso) {
      const mes = parseInt(mIso[1], 10);
      const dia = parseInt(mIso[2], 10);
      if (dia >= 0 && dia <= 31 && mes >= 1 && mes <= 12) {
        return parseFloat(`${dia}.${mes}`);
      }
    }
    const n = parseNumFlex(s);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  if (envolvidosFallback > 0 && eleitoradoFallback > 0) {
    return (envolvidosFallback / eleitoradoFallback) * 100;
  }
  return 0;
}

/* ---------------- Classificador temático/territorial de posts ------------- */
const REGRAS_TEMA_TEXTO = [
  { classe: 'CUIDADO COM A NATUREZA', sub: 'Emergência climática', rx: /\b(granizo|temporal|temporais|enchente|chuva|climatic|clima|alagamento|defesa civil|desastre)\b/i },
  { classe: 'CUIDADO COM A NATUREZA', sub: 'Saneamento', rx: /\b(falta de agua|agua|esgoto|saneamento|casan|baia|bacia|rio |rios )\b/i },
  { classe: 'CUIDADO COM A NATUREZA', sub: 'Compostagem e gestão de resíduos', rx: /\b(recicla|catador|catadoras|residuo|lixo|compostag|aterro)\b/i },
  { classe: 'CUIDADO COM A NATUREZA', sub: 'Denúncias ambientais', rx: /\b(corte de arv|desmat|natureza|floresta|mata atlantica|ambiental|socioambiental|praia|duna|mangue|barra do sai|babitonga)\b/i },
  { classe: 'COMIDA DE VERDADE', sub: 'Agroecologia', rx: /\b(agroecolog|organico|alimento|alimentar|horta|agricultura|pesca artesanal|engenho|farinha|comida de verdade)\b/i },
  { classe: 'GARANTIA DE DIREITOS', sub: 'Mulheres', rx: /\b(mulher|mulheres|catarina|feminicid|delegacia|violencia contra|machismo|creche|maternidade)\b/i },
  { classe: 'GARANTIA DE DIREITOS', sub: 'Povos indígenas', rx: /\b(xokleng|kaingang|guarani|indigena|retomada|flona|terra indigena)\b/i },
  { classe: 'GARANTIA DE DIREITOS', sub: 'Núcleo Negro Professora Jeruse Romão', rx: /\b(negr|quilomb|cotas|racismo|afro|consciencia negra|hip hop|samba|jeruse)\b/i },
  { classe: 'GARANTIA DE DIREITOS', sub: 'Educação básica e escolas do mar', rx: /\b(escola|escolas|aluno|alunos|professor|ufsc|udesc|universidade|educacao|creche|criancas)\b/i },
  { classe: 'GARANTIA DE DIREITOS', sub: 'Servidores públicos', rx: /\b(14%|aposentad|servidor|servidores|servico publico|bombeir|saude publica|sus)\b/i },
  { classe: 'GARANTIA DE DIREITOS', sub: 'Direitos humanos', rx: /\b(erika hilton|odio|direitos humanos|lgbt|trans|acessibilidade|moradia|assistencia social)\b/i },
  { classe: 'RETOMADA ECONÔMICA SOLIDÁRIA', sub: 'Cultura', rx: /\b(teatro|cultura|arte|dazaranha|daza|moriel|musica|cinema|carnaval|patrimonio|artista)\b/i },
  { classe: 'RETOMADA ECONÔMICA SOLIDÁRIA', sub: 'Mobilidade e cidade', rx: /\b(bicicleta|onibus|transporte|mobilidade|plano diretor|cidade|urban|moradia|itapoa)\b/i },
];

export function classificarTemaPost(temaManual, legenda) {
  if (temaManual && String(temaManual).trim()) {
    const t = resolverTema(temaManual);
    if (t) return { classe: t.classeCurto, classeId: t.classeId, subclasse: t.subclasse, origem: 'manual' };
  }
  const limpo = String(legenda || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  for (const r of REGRAS_TEMA_TEXTO) {
    if (r.rx.test(limpo)) {
      const t = resolverTema(`${r.classe} - ${r.sub}`);
      if (t) return { classe: t.classeCurto, classeId: t.classeId, subclasse: t.subclasse, origem: 'automatico' };
    }
  }
  return { classe: 'Mandato & Campanha', classeId: 'mandato_campanha', subclasse: 'Campanha / Institucional', origem: 'padrao' };
}

const ALIASES_CIDADE_POST = [
  { rx: /\b(floripa|florianopolis)\b/i, cidade: 'Florianópolis' },
  { rx: /\b(joinville)\b/i, cidade: 'Joinville' },
  { rx: /\b(jaragua do sul)\b/i, cidade: 'Jaraguá do Sul' },
  { rx: /\b(balneario camboriu)\b/i, cidade: 'Balneário Camboriú' },
  { rx: /\b(itajai)\b/i, cidade: 'Itajaí' },
  { rx: /\b(blumenau)\b/i, cidade: 'Blumenau' },
  { rx: /\b(criciuma)\b/i, cidade: 'Criciúma' },
  { rx: /\b(chapeco)\b/i, cidade: 'Chapecó' },
  { rx: /\b(lages)\b/i, cidade: 'Lages' },
  { rx: /\b(tubarao)\b/i, cidade: 'Tubarão' },
  { rx: /\b(itapoa|barra do sai|babitonga)\b/i, cidade: 'Itapoá' },
  { rx: /\b(ibirama|jug og)\b/i, cidade: 'Ibirama' },
  { rx: /\b(garopaba)\b/i, cidade: 'Garopaba' },
  { rx: /\b(imbituba)\b/i, cidade: 'Imbituba' },
  { rx: /\b(sao jose)\b/i, cidade: 'São José' },
  { rx: /\b(palhoca)\b/i, cidade: 'Palhoça' },
  { rx: /\b(brusque)\b/i, cidade: 'Brusque' },
];

export function detectarCidadePost(municipioManual, legenda) {
  const m = String(municipioManual || '').trim();
  if (m && norm(m) !== 'ESTADUAL') {
    const canon = MUNICIPIO_NOME_POR_NORM.get(norm(m)) || m;
    return { cidade: canon, normCidade: norm(canon), rgi: obterRgiMunicipio(canon), ehEstadual: false };
  }
  const limpo = String(legenda || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  for (const a of ALIASES_CIDADE_POST) {
    if (a.rx.test(limpo)) {
      return { cidade: a.cidade, normCidade: norm(a.cidade), rgi: obterRgiMunicipio(a.cidade), ehEstadual: false };
    }
  }
  return { cidade: 'Estadual (SC)', normCidade: '', rgi: '', ehEstadual: true };
}

/* ---------------- Estatísticas auxiliares (Mediana & Spearman) ------------ */
function mediana(nums) {
  const arr = nums.filter((v) => v !== null && v !== undefined && Number.isFinite(v)).sort((a, b) => a - b);
  if (!arr.length) return null;
  const m = Math.floor(arr.length / 2);
  return arr.length % 2 ? arr[m] : (arr[m - 1] + arr[m]) / 2;
}

function spearman(xs, ys) {
  const pares = [];
  for (let i = 0; i < xs.length; i++) {
    if (Number.isFinite(xs[i]) && Number.isFinite(ys[i])) pares.push([xs[i], ys[i]]);
  }
  const n = pares.length;
  if (n < 5) return null;
  const rankear = (vals) => {
    const idx = vals.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
    const r = new Array(n);
    for (let i = 0; i < n;) {
      let j = i;
      while (j + 1 < n && idx[j + 1][0] === idx[i][0]) j++;
      const med = (i + j) / 2 + 1;
      for (let k = i; k <= j; k++) r[idx[k][1]] = med;
      i = j + 1;
    }
    return r;
  };
  const rx = rankear(pares.map((p) => p[0]));
  const ry = rankear(pares.map((p) => p[1]));
  const mx = rx.reduce((s, v) => s + v, 0) / n;
  const my = ry.reduce((s, v) => s + v, 0) / n;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) {
    const a = rx[i] - mx, b = ry[i] - my;
    num += a * b; dx += a * a; dy += b * b;
  }
  return dx > 0 && dy > 0 ? num / Math.sqrt(dx * dy) : null;
}

function classificarFaixa3(valor, p33, p66) {
  if (!Number.isFinite(valor) || valor <= 0) return 0;
  if (valor >= p66) return 2;
  if (valor >= p33) return 1;
  return 0;
}

function quantilPositivo(valores, q) {
  const pos = valores.filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  if (!pos.length) return 0;
  const posIdx = Math.min(pos.length - 1, Math.max(0, Math.floor(pos.length * q)));
  return pos[posIdx];
}

/* ---------------- Normalizador do payload /api/trafego -------------------- */
export function normalizarPayloadTrafego(payload) {
  if (!payload || payload.ok === false) return null;

  const periodos = (payload.resumoPeriodos || []).map((p) => {
    const investimento = parseNumFlex(p.Investimento_Media);
    const vizTotal = parseNumFlex(p.Viz_Total);
    const vizOrg = parseNumFlex(p.Viz_Organica);
    const vizPaga = parseNumFlex(p.Viz_Paga);
    const intTotal = parseNumFlex(p.Int_Total);
    const intOrg = parseNumFlex(p.Int_Organica);
    const intPaga = parseNumFlex(p.Int_Paga);
    const invEnv = parseNumFlex(p.Inv_Envolvidos);
    const intEnv = parseNumFlex(p.Int_Envolvidos);
    const invNovos = parseNumFlex(p.Inv_Novos_Publicos);
    const intNovos = parseNumFlex(p.Int_Novos_Publicos);
    const invAberto = parseNumFlex(p.Inv_Aberto);
    const intAberto = parseNumFlex(p.Int_Aberto);
    const invDarks = parseNumFlex(p.Inv_Darks);
    const intDarks = parseNumFlex(p.Int_Darks);
    const ret25 = parseNumFlex(p.Retencao_25);
    const ret50 = parseNumFlex(p.Retencao_50);
    const ret75 = parseNumFlex(p.Retencao_75);
    const ret100 = parseNumFlex(p.Retencao_100);

    return {
      id: String(p.Periodo_ID || '').trim() || `p_${Math.random().toString(36).slice(2, 6)}`,
      rotulo: String(p.Rotulo || p.Periodo_ID || 'Período').trim(),
      dataInicio: String(p.Data_Inicio || '').trim(),
      dataFim: String(p.Data_Fim || '').trim(),
      tipo: String(p.Tipo || 'Campanha').trim(),
      investimento,
      vizTotal, vizOrg, vizPaga,
      pctVizPaga: vizTotal > 0 ? (vizPaga / vizTotal) * 100 : 0,
      intTotal, intOrg, intPaga,
      pctIntPaga: intTotal > 0 ? (intPaga / intTotal) * 100 : 0,
      taxaIntGeral: vizTotal > 0 ? (intTotal / vizTotal) * 100 : 0,
      cpm: vizPaga > 0 && investimento > 0 ? (investimento / vizPaga) * 1000 : null,
      cpi: intPaga > 0 && investimento > 0 ? investimento / intPaga : null,
      cpi100: intPaga > 0 && investimento > 0 ? (investimento / intPaga) * 100 : null,
      reacoesTotal: parseNumFlex(p.Reacoes_Total),
      reacoesPagas: parseNumFlex(p.Reacoes_Pagas),
      comentariosTotal: parseNumFlex(p.Comentarios_Total),
      comentariosPagos: parseNumFlex(p.Comentarios_Pagos),
      compartilhamentosTotal: parseNumFlex(p.Compartilhamentos_Total),
      compartilhamentosPagos: parseNumFlex(p.Compartilhamentos_Pagos),
      salvamentosTotal: parseNumFlex(p.Salvamentos_Total),
      salvamentosPagos: parseNumFlex(p.Salvamentos_Pagos),
      postsPublicados: parseNumFlex(p.Posts_Publicados),
      postsImpulsionados: parseNumFlex(p.Posts_Impulsionados),
      publicos: [
        { id: 'envolvidos', label: 'Envolvidos', investido: invEnv, interacoes: intEnv, cpi100: intEnv > 0 ? (invEnv / intEnv) * 100 : null },
        { id: 'novos', label: 'Novos Públicos', investido: invNovos, interacoes: intNovos, cpi100: intNovos > 0 ? (invNovos / intNovos) * 100 : null },
        { id: 'aberto', label: 'Aberto', investido: invAberto, interacoes: intAberto, cpi100: intAberto > 0 ? (invAberto / intAberto) * 100 : null },
      ],
      invDarks, intDarks,
      cpiDarks: intDarks > 0 && invDarks > 0 ? invDarks / intDarks : null,
      formatos: [
        { id: 'reels', label: 'Reels', viz: parseNumFlex(p.Viz_Reels) },
        { id: 'carrossel', label: 'Carrossel', viz: parseNumFlex(p.Viz_Carrossel) },
        { id: 'imagem', label: 'Imagem', viz: parseNumFlex(p.Viz_Imagem) },
        { id: 'video', label: 'Vídeo', viz: parseNumFlex(p.Viz_Video) },
      ],
      redes: [
        { id: 'instagram', label: 'Instagram', viz: parseNumFlex(p.Viz_Instagram) },
        { id: 'facebook', label: 'Facebook', viz: parseNumFlex(p.Viz_Facebook) },
      ],
      retencao: {
        v25: ret25, v50: ret50, v75: ret75, v100: ret100,
        pct50: ret25 > 0 ? (ret50 / ret25) * 100 : 0,
        pct75: ret25 > 0 ? (ret75 / ret25) * 100 : 0,
        pct100: ret25 > 0 ? (ret100 / ret25) * 100 : 0,
      },
    };
  });

  const regioes = (payload.regioesEnvolvidos || []).map((r) => {
    const nome = RGI_NOME_POR_NORM.get(norm(r.RGI)) || String(r.RGI || '').trim();
    const envInicio = parseNumFlex(r.Envolvidos_Inicio_16_07);
    const envFinal = parseNumFlex(r.Envolvidos_Final_04_10);
    const envMinAtual = parseNumFlex(r.Envolvidos_Min_Atual);
    const envMaxAtual = parseNumFlex(r.Envolvidos_Max_Atual);
    const envAtualMedio = envMinAtual > 0 || envMaxAtual > 0 ? Math.round((envMinAtual + envMaxAtual) / 2) : envFinal;
    const eleitoradoRegiao = parseNumFlex(r.Eleitorado_Regiao);
    const status = String(r.Status_Leitura || '').trim();
    const semLeitura = norm(status).includes('MENOS') || (envFinal <= 0 && envMinAtual <= 0);
    const coberturaPct = semLeitura ? 0 : parsePctSeguro(r.Cobertura_Eleitorado_Pct, envFinal || envAtualMedio, eleitoradoRegiao);
    const envReferencia = envFinal > 0 ? envFinal : (semLeitura ? 0 : envAtualMedio);
    const crescEnvPct = envInicio > 0 && envFinal > 0 ? ((envFinal - envInicio) / envInicio) * 100 : null;

    return {
      rgi: nome,
      normRgi: norm(nome),
      municipiosQtd: parseNumFlex(r.Municipios_Qtd) || (RGI_MUNICIPIOS_SC[nome]?.length || 0),
      envInicio,
      envFinal,
      envMinAtual,
      envMaxAtual,
      envAtualMedio,
      envReferencia,
      eleitoradoRegiao,
      coberturaPct,
      crescEnvPct,
      semLeitura,
      statusLeitura: status || (semLeitura ? 'Menos de mil' : 'Medida'),
      dataLeitura: String(r.Data_Leitura || '').trim(),
    };
  });

  const regiaoPorNorm = new Map(regioes.map((r) => [r.normRgi, r]));

  const evolucao = (payload.evolucaoPublicos || [])
    .map((e) => ({
      data: String(e.Data || '').trim(),
      fase: String(e.Fase || '').trim(),
      e180: parseNumFlex(e.E180D_Total),
      e90: parseNumFlex(e.E90D_Total),
      e30: parseNumFlex(e.E30D_Total),
      e7: parseNumFlex(e.E7D_Total),
      ig90: parseNumFlex(e.IG_E90D),
      fb90: parseNumFlex(e.FB_E90D),
    }))
    .filter((e) => e.data)
    .sort((a, b) => a.data.localeCompare(b.data));

  const posts = (payload.postsAnuncios || []).map((p, idx) => {
    const vizOrg = parseNumFlex(p.Viz_Organica);
    const vizPaga = parseNumFlex(p.Viz_Paga);
    const intOrg = parseNumFlex(p.Int_Organica);
    const intPaga = parseNumFlex(p.Int_Paga);
    const investido = parseNumFlex(p.Investido);
    const vizTotal = vizOrg + vizPaga;
    const intTotal = intOrg + intPaga;
    const tema = classificarTemaPost(p.Tema_Manual, p.Legenda);
    const loc = detectarCidadePost(p.Municipio_Citado, p.Legenda);

    return {
      id: `post_${idx + 1}`,
      data: String(p.Data || '').trim(),
      periodo: String(p.Periodo || '').trim(),
      rede: String(p.Rede || 'Instagram').trim(),
      formato: String(p.Formato || 'Post').trim(),
      origem: String(p.Origem || (investido > 0 || vizPaga > 0 ? 'Impulsionado' : 'Orgânico')).trim(),
      legenda: String(p.Legenda || '').trim(),
      vizOrg, vizPaga, vizTotal,
      intOrg, intPaga, intTotal,
      taxaInt: vizTotal > 0 ? (intTotal / vizTotal) * 100 : 0,
      pctPago: vizTotal > 0 ? (vizPaga / vizTotal) * 100 : 0,
      investido,
      cpi: intPaga > 0 && investido > 0 ? investido / intPaga : null,
      retencao100: parseNumFlex(p.Retencao_100_Pct),
      cidade: loc.cidade,
      normCidade: loc.normCidade,
      rgi: loc.rgi,
      ehEstadual: loc.ehEstadual,
      temaClasse: tema.classe,
      temaClasseId: tema.classeId,
      temaSub: tema.subclasse,
      temaOrigem: tema.origem,
      url: String(p.URL_Post || '').trim(),
    };
  });

  const campanha = periodos.find((p) => norm(p.id).includes('CAMPANHA') || norm(p.tipo) === 'CAMPANHA') || periodos[0] || null;
  const totalEnvCampanha = regioes.reduce((s, r) => s + (r.envFinal || 0), 0);
  const totalEnvAtual = regioes.reduce((s, r) => s + (r.semLeitura ? 0 : r.envAtualMedio), 0);

  return {
    atualizadoEm: payload.atualizadoEm || '',
    periodos,
    campanha,
    regioes,
    regiaoPorNorm,
    evolucao,
    posts,
    totalEnvCampanha,
    totalEnvAtual,
    rgisMedidas: regioes.filter((r) => !r.semLeitura).length,
    rgisSemLeitura: regioes.filter((r) => r.semLeitura).length,
  };
}

/* ---------------- Hook React (padrão useFonteDados) ----------------------- */
export function useTrafegoData() {
  const { payload, status, erro, recarregar } = useFonteDados({
    url: '/api/trafego',
    chaveCache: 'tabulum_trafego_cache_v1',
    validar: (p) => Boolean(p && p.ok !== false && (Array.isArray(p.regioesEnvolvidos) || Array.isArray(p.resumoPeriodos))),
    msgInvalida: 'A planilha de Tráfego Online não retornou as abas esperadas.',
  });

  const trafego = useMemo(() => (payload ? normalizarPayloadTrafego(payload) : null), [payload]);
  return { trafego, status, erro, recarregar };
}

/* ---------------- Motor Analítico Completo (RGIs × Municípios × Temas) ---- */
export function calcularAnaliseTrafego({
  trafego,
  dadosBase,
  emendasTodas = [],
  agenda,
  leads,
  metricaX = 'vComp',
  criterio = 'media',
  excluirFloripa = false,
}) {
  if (!trafego) return null;

  const cidadesTodas = dadosBase?.cidadesBase || [];
  const crescEstado = dadosBase?.crescEstado ?? 62;
  const anoBase = dadosBase?.elBase?.ano || '2022';
  const anoComp = dadosBase?.elComp?.ano || '2026';

  // Corte estadual de cobertura digital (mediana das RGIs medidas, igual ao relatório BN3: 1,3%)
  const coberturasMedidas = trafego.regioes.filter((r) => !r.semLeitura && r.coberturaPct > 0).map((r) => r.coberturaPct);
  const corteCobertura = mediana(coberturasMedidas) || 1.3;

  // Posts por cidade e por RGI
  const postsPorCidade = new Map();
  const postsPorRgi = new Map();
  trafego.posts.forEach((p) => {
    if (p.normCidade) {
      const cur = postsPorCidade.get(p.normCidade) || { qtd: 0, viz: 0, inter: 0, inv: 0 };
      cur.qtd += 1; cur.viz += p.vizTotal; cur.inter += p.intTotal; cur.inv += p.investido;
      postsPorCidade.set(p.normCidade, cur);
    }
    if (p.rgi) {
      const k = norm(p.rgi);
      const cur = postsPorRgi.get(k) || { qtd: 0, viz: 0, inter: 0, inv: 0 };
      cur.qtd += 1; cur.viz += p.vizTotal; cur.inter += p.intTotal; cur.inv += p.investido;
      postsPorRgi.set(k, cur);
    }
  });

  // Agrupa os 295 municípios nas 24 RGIs para consolidar votos, emendas, agendas, diárias, leads e PSOL
  const cidadesPorRgi = new Map();
  cidadesTodas.forEach((c) => {
    const rgi = obterRgiMunicipio(c.norm);
    if (!rgi) return;
    if (!cidadesPorRgi.has(rgi)) cidadesPorRgi.set(rgi, []);
    cidadesPorRgi.get(rgi).push(c);
  });

  // 1) Consolidação das 24 RGIs
  const rgisCruas = trafego.regioes.map((reg) => {
    const lista = cidadesPorRgi.get(reg.rgi) || [];
    const vBase = lista.reduce((s, c) => s + (c.vBase || 0), 0);
    const vComp = lista.reduce((s, c) => s + (c.vComp || 0), 0);
    const compEleitores = lista.reduce((s, c) => s + (c.cComp || 0), 0);
    const delta = vComp - vBase;
    const deltaPct = vBase > 0 ? (delta / vBase) * 100 : (vComp > 0 ? 100 : 0);
    const emendasQtd = lista.reduce((s, c) => s + (c.emendasQtd || 0), 0);
    const emendas = lista.reduce((s, c) => s + (c.emendas || 0), 0);
    const pago = lista.reduce((s, c) => s + (c.pago || 0), 0);
    const agendas = lista.reduce((s, c) => s + (c.agendas || 0), 0);
    const diarias = lista.reduce((s, c) => s + (c.diariasAgenda || 0), 0);
    const leadsQtd = lista.reduce((s, c) => s + (c.leads || 0), 0);
    const psolQtd = lista.filter((c) => c.diretorioPsol || DIRETORIO_POR_NORM.has(c.norm)).length;
    const postInfo = postsPorRgi.get(reg.normRgi) || { qtd: 0, viz: 0, inter: 0, inv: 0 };

    const votosPorEnvolvido = reg.envReferencia > 0 ? vComp / reg.envReferencia : null;
    const envolvidosPorVoto = vComp > 0 && reg.envReferencia > 0 ? reg.envReferencia / vComp : null;
    const pctValidosComp = compEleitores > 0 ? (vComp / compEleitores) * 100 : null;
    const trafegoForte = !reg.semLeitura && reg.coberturaPct >= corteCobertura;
    const cresceuAcima = criterio === 'qualquer' ? delta > 0 : (delta > 0 && deltaPct >= crescEstado);

    let resTrafego = 'sem_trafego';
    if (trafegoForte) {
      if (cresceuAcima) resTrafego = 'trafego_cresceu';
      else if (delta > 0) resTrafego = 'trafego_pouco';
      else resTrafego = 'trafego_caiu';
    } else if (cresceuAcima) {
      resTrafego = 'cresceu_sem_trafego';
    }

    return {
      ...reg,
      vBase, vComp, compEleitores, delta, deltaPct, pctValidosComp,
      emendasQtd, emendas, pago,
      roiEmendas: vComp > 0 && emendas > 0 ? emendas / vComp : null,
      agendas, diarias, leads: leadsQtd, psolQtd,
      postsQtd: postInfo.qtd, postsViz: postInfo.viz, postsInt: postInfo.inter,
      votosPorEnvolvido, envolvidosPorVoto,
      trafegoForte,
      resTrafego,
      cidadesLista: lista,
    };
  });

  const rgisEscopo = excluirFloripa ? rgisCruas.filter((r) => r.normRgi !== 'FLORIANOPOLIS') : rgisCruas;

  // Matriz 3×3 nas RGIs (Eixo Y = Cobertura Digital %, Eixo X = Métrica Eleitoral escolhida)
  const getValX = (item) => {
    if (metricaX === 'delta') return item.delta || 0;
    if (metricaX === 'deltaPct') return item.deltaPct || 0;
    if (metricaX === 'pctComp') return item.pctValidosComp || 0;
    return item.vComp || 0;
  };

  const p33Y_rgi = quantilPositivo(rgisEscopo.map((r) => r.coberturaPct), 0.33);
  const p66Y_rgi = quantilPositivo(rgisEscopo.map((r) => r.coberturaPct), 0.66);
  const p33X_rgi = quantilPositivo(rgisEscopo.map(getValX), 0.33);
  const p66X_rgi = quantilPositivo(rgisEscopo.map(getValX), 0.66);

  const contagemCelulasRgi = {};
  const rgis = rgisEscopo.map((r) => {
    const fy = r.semLeitura ? 0 : classificarFaixa3(r.coberturaPct, p33Y_rgi, p66Y_rgi);
    const fx = classificarFaixa3(getValX(r), p33X_rgi, p66X_rgi);
    const celId = `${fy}_${fx}`;
    contagemCelulasRgi[celId] = (contagemCelulasRgi[celId] || 0) + 1;
    return { ...r, fy, fx, celId };
  });

  const rgiCalculadaPorNorm = new Map(rgisCruas.map((r) => [r.normRgi, r]));

  // 2) Projeção por Município (295 cidades) — permite cruzar no Mapa de SC e na Ficha do Município
  const cidadesBase = cidadesTodas
    .filter((c) => (!excluirFloripa ? true : c.norm !== 'FLORIANOPOLIS'))
    .map((c) => {
      const rgiNome = obterRgiMunicipio(c.norm);
      const reg = rgiCalculadaPorNorm.get(norm(rgiNome)) || null;
      const pesoMun = reg && reg.compEleitores > 0 && c.cComp > 0 ? c.cComp / reg.compEleitores : 0;
      const envEstimado = reg && !reg.semLeitura ? Math.round(reg.envReferencia * pesoMun) : 0;
      const coberturaRgi = reg ? reg.coberturaPct : 0;
      const trafegoForte = Boolean(reg && reg.trafegoForte);
      const cresceuAcima = criterio === 'qualquer' ? c.delta > 0 : (c.delta > 0 && (c.deltaPct || 0) >= crescEstado);
      const postMun = postsPorCidade.get(c.norm) || { qtd: 0, viz: 0, inter: 0, inv: 0 };

      let resTrafego = 'sem_trafego';
      if (trafegoForte) {
        if (cresceuAcima) resTrafego = 'trafego_cresceu';
        else if (c.delta > 0) resTrafego = 'trafego_pouco';
        else resTrafego = 'trafego_caiu';
      } else if (cresceuAcima) {
        resTrafego = 'cresceu_sem_trafego';
      }

      return {
        ...c,
        rgi: rgiNome,
        coberturaRgi,
        envRgi: reg ? reg.envReferencia : 0,
        crescEnvRgiPct: reg ? reg.crescEnvPct : null,
        semLeituraRgi: reg ? reg.semLeitura : true,
        envEstimado,
        trafegoForte,
        resTrafego,
        postsMunQtd: postMun.qtd,
        postsMunViz: postMun.viz,
        postsMunInt: postMun.inter,
      };
    });

  const p33Y_mun = quantilPositivo(cidadesBase.map((c) => c.coberturaRgi), 0.33);
  const p66Y_mun = quantilPositivo(cidadesBase.map((c) => c.coberturaRgi), 0.66);
  const p33X_mun = quantilPositivo(cidadesBase.map(getValX), 0.33);
  const p66X_mun = quantilPositivo(cidadesBase.map(getValX), 0.66);

  const contagemCelulasMun = {};
  const contagemResultadosMun = {};
  Object.keys(RESULTADOS_TRAFEGO).forEach((k) => { contagemResultadosMun[k] = 0; });

  const cidades = cidadesBase.map((c) => {
    const fy = c.semLeituraRgi ? 0 : classificarFaixa3(c.coberturaRgi, p33Y_mun, p66Y_mun);
    const fx = classificarFaixa3(getValX(c), p33X_mun, p66X_mun);
    const celId = `${fy}_${fx}`;
    contagemCelulasMun[celId] = (contagemCelulasMun[celId] || 0) + 1;
    contagemResultadosMun[c.resTrafego] = (contagemResultadosMun[c.resTrafego] || 0) + 1;
    return { ...c, fy, fx, celId };
  });

  const cidadePorNorm = new Map(cidades.map((c) => [c.norm, c]));

  // 3) Efeito do Tráfego Online × Outros Ativos (Emendas, Agendas, Leads, PSOL)
  const comTraf = cidades.filter((c) => c.trafegoForte);
  const semTraf = cidades.filter((c) => !c.trafegoForte);
  const trafMaisEmenda = cidades.filter((c) => c.trafegoForte && c.emendas > 0);
  const trafMaisAgenda = cidades.filter((c) => c.trafegoForte && c.agendas > 0);
  const trafMaisLeads = cidades.filter((c) => c.trafegoForte && c.leads > 0);
  const nenhumAtivo = cidades.filter((c) => !c.trafegoForte && !(c.emendas > 0) && !(c.agendas > 0));

  const efeito = {
    corteCobertura,
    comTrafQtd: comTraf.length,
    semTrafQtd: semTraf.length,
    crescTipicoComTraf: mediana(comTraf.map((c) => c.deltaPct)),
    crescTipicoSemTraf: mediana(semTraf.map((c) => c.deltaPct)),
    ganhoMedianoComTraf: mediana(comTraf.map((c) => c.delta)),
    ganhoMedianoSemTraf: mediana(semTraf.map((c) => c.delta)),
    taxaCresceramComTraf: comTraf.length ? (comTraf.filter((c) => c.delta > 0).length / comTraf.length) * 100 : null,
    crescTrafMaisEmenda: mediana(trafMaisEmenda.map((c) => c.deltaPct)),
    crescTrafMaisAgenda: mediana(trafMaisAgenda.map((c) => c.deltaPct)),
    crescTrafMaisLeads: mediana(trafMaisLeads.map((c) => c.deltaPct)),
    crescNenhum: mediana(nenhumAtivo.map((c) => c.deltaPct)),
    qtdTrafMaisEmenda: trafMaisEmenda.length,
    qtdTrafMaisAgenda: trafMaisAgenda.length,
    qtdTrafMaisLeads: trafMaisLeads.length,
    rhoRgiCoberturaVotos: spearman(rgis.filter((r) => !r.semLeitura).map((r) => r.coberturaPct), rgis.filter((r) => !r.semLeitura).map((r) => r.vComp)),
    rhoRgiCoberturaPctVal: spearman(rgis.filter((r) => !r.semLeitura).map((r) => r.coberturaPct), rgis.filter((r) => !r.semLeitura).map((r) => r.pctValidosComp || 0)),
    rhoMunCoberturaDelta: spearman(cidades.map((c) => c.coberturaRgi), cidades.map((c) => c.delta)),
    votosEmRgisMedidas: rgis.filter((r) => !r.semLeitura).reduce((s, r) => s + r.vComp, 0),
    votosTotaisEscopo: rgis.reduce((s, r) => s + r.vComp, 0),
  };

  // 4) Cruzamento Temático: Posts/Anúncios × Emendas × Agendas × Leads
  const temasMap = new Map();
  const garantirTema = (classeId, classeNome) => {
    let t = temasMap.get(classeId);
    if (!t) {
      t = {
        classeId, classe: classeNome,
        posts: 0, vizTotal: 0, vizOrg: 0, vizPaga: 0, intTotal: 0, intOrg: 0, intPaga: 0, investido: 0,
        emendasQtd: 0, emendasVal: 0, agendasQtd: 0, leadsQtd: 0,
      };
      temasMap.set(classeId, t);
    }
    return t;
  };

  CLASSES_TEMAS.forEach((cl) => garantirTema(cl.id, cl.curto));

  trafego.posts.forEach((p) => {
    const t = garantirTema(p.temaClasseId, p.temaClasse);
    t.posts += 1; t.vizTotal += p.vizTotal; t.vizOrg += p.vizOrg; t.vizPaga += p.vizPaga;
    t.intTotal += p.intTotal; t.intOrg += p.intOrg; t.intPaga += p.intPaga; t.investido += p.investido;
  });

  (emendasTodas || []).forEach((e) => {
    const r = resolverTema(e.TEMA);
    if (!r) return;
    const t = garantirTema(r.classeId, r.classeCurto);
    t.emendasQtd += 1;
    t.emendasVal += parseCurrency(e.TOTAL);
  });

  (agenda?.eventos || []).forEach((ev) => {
    if (ev.online) return;
    const r = resolverTema(ev.tema);
    if (!r) return;
    garantirTema(r.classeId, r.classeCurto).agendasQtd += 1;
  });

  (leads?.grupos || []).forEach((g) => {
    const r = resolverTema(g.tema);
    if (!r) return;
    garantirTema(r.classeId, r.classeCurto).leadsQtd += g.qtd || 0;
  });

  const porTema = [...temasMap.values()]
    .filter((t) => t.posts > 0 || t.emendasQtd > 0 || t.agendasQtd > 0 || t.leadsQtd > 0)
    .map((t) => ({
      ...t,
      taxaInt: t.vizTotal > 0 ? (t.intTotal / t.vizTotal) * 100 : 0,
      cpi: t.intPaga > 0 && t.investido > 0 ? t.investido / t.intPaga : null,
    }))
    .sort((a, b) => b.intTotal - a.intTotal || b.vizTotal - a.vizTotal);

  return {
    anoBase, anoComp, crescEstado, corteCobertura,
    rgis,
    cidades,
    cidadePorNorm,
    rgiPorNorm: rgiCalculadaPorNorm,
    contagemCelulasRgi,
    contagemCelulasMun,
    contagemResultadosMun,
    faixasRgi: { p33Y: p33Y_rgi, p66Y: p66Y_rgi, p33X: p33X_rgi, p66X: p66X_rgi },
    faixasMun: { p33Y: p33Y_mun, p66Y: p66Y_mun, p33X: p33X_mun, p66X: p66X_mun },
    efeito,
    porTema,
  };
}

export function consultarTrafegoMunicipio(trafego, nomeOuNorm) {
  if (!trafego || !nomeOuNorm) return null;
  const k = norm(nomeOuNorm);
  const rgiNome = RGI_POR_MUNICIPIO_NORM.get(k);
  if (!rgiNome) return null;
  const reg = trafego.regiaoPorNorm.get(norm(rgiNome)) || null;
  const posts = trafego.posts.filter((p) => p.normCidade === k);
  return { rgi: rgiNome, regiao: reg, posts };
}
