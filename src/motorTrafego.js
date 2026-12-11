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
   TABULUM — Motor de Inteligência de Tráfego Online (BN3 / Meta — 7 Abas)
   Paleta oficial: Azul Esverdeado (teal), Carmesim (rose), Amarelo (amber)
   e neutros (slate). Roxo (purple) reservado EXCLUSIVAMENTE ao PSOL.

   Conecta todas as 7 abas da planilha TABULUM_Trafego_Online (/api/trafego):
     1) Resumo_Periodos      (Campanha 2026 + Leituras contínuas + Engajamento)
     2) Regioes_Envolvidos   (24 RGIs IBGE 2017 -> 295 municípios de SC)
     3) Evolucao_Publicos    (Curva histórica de Envolvidos E7D/30D/90D/180D)
     4) Posts_Anuncios       (Todos os posts/anúncios -> 54 regras TEMAS + Cidades/Bairros)
     5) Demografia_Publicos  (36 recortes Idade × Gênero × Público)
     6) Darks_Reconhecimento (Darks vs. Impulsionado, Retenção por público, Top Retenção, Reconhecimento)
     7) Serie_Diaria         (Investimento semanal da campanha + Interações diárias com MM7d)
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

/* ----------- Classificações (Mondrian Ciano / Mostarda / Carmesim) -------- */
export const RESULTADOS_TRAFEGO = {
  trafego_cresceu: {
    label: 'Tráfego forte e cresceu',
    curto: 'Converteu',
    cor: '#0F766E',
    texto: '#ffffff',
    badge: 'bg-teal-700 text-white',
    desc: 'Região com engajamento digital acima do corte estadual e votação cresceu acima da média.',
  },
  trafego_pouco: {
    label: 'Tráfego forte, cresceu pouco',
    curto: 'Cresceu pouco',
    cor: '#CA8A04',
    texto: '#0f172a',
    badge: 'bg-amber-400 text-slate-950',
    desc: 'Região com engajamento digital forte e aumento de votos, mas abaixo da média estadual.',
  },
  trafego_caiu: {
    label: 'Tráfego forte, não converteu',
    curto: 'Não converteu',
    cor: '#9F1239',
    texto: '#ffffff',
    badge: 'bg-rose-800 text-white',
    desc: 'Região com engajamento digital forte, mas sem ganho de votos no período.',
  },
  cresceu_sem_trafego: {
    label: 'Cresceu sem tráfego forte',
    curto: 'Orgânico/Rua',
    cor: '#5EEAD4',
    texto: '#0f172a',
    badge: 'bg-teal-200 text-teal-950 border border-teal-500',
    desc: 'Região com baixa cobertura digital (ou <1 mil envolvidos), mas a votação cresceu acima da média.',
  },
  sem_trafego: {
    label: 'Baixo tráfego / sem leitura',
    curto: 'Baixo/Sem leitura',
    cor: '#FECDD3',
    texto: '#881337',
    badge: 'bg-rose-200 text-rose-950 border border-rose-300',
    desc: 'Região com cobertura abaixo do corte ou menos de 1 mil envolvidos medidos pela Meta.',
  },
};

export const MATRIZ_3X3_TRAFEGO = {
  '2_2': { id: '2_2', fy: 2, fx: 2, titulo: 'Alta Cobertura + Alto Voto', curto: 'Fortaleza Digital', cor: '#0F766E', texto: '#ffffff', desc: 'Base digital forte convertendo em alta votação.' },
  '2_1': { id: '2_1', fy: 2, fx: 1, titulo: 'Alta Cobertura + Voto Médio', curto: 'Em Conversão', cor: '#CA8A04', texto: '#ffffff', desc: 'Forte presença nas redes com espaço para ampliar votos.' },
  '2_0': { id: '2_0', fy: 2, fx: 0, titulo: 'Alta Cobertura + Voto Baixo', curto: 'Gap Digital → Urna', cor: '#9F1239', texto: '#ffffff', desc: 'Audiência engajada online que ainda não se refletiu em votos.' },
  '1_2': { id: '1_2', fy: 1, fx: 2, titulo: 'Cobertura Média + Alto Voto', curto: 'Base Sólida', cor: '#14B8A6', texto: '#0f172a', desc: 'Alta votação com engajamento digital intermediário.' },
  '1_1': { id: '1_1', fy: 1, fx: 1, titulo: 'Cobertura Média + Voto Médio', curto: 'Equilíbrio', cor: '#EAB308', texto: '#0f172a', desc: 'Tráfego e votação em patamar intermediário.' },
  '1_0': { id: '1_0', fy: 1, fx: 0, titulo: 'Cobertura Média + Voto Baixo', curto: 'Semente Digital', cor: '#FB7185', texto: '#0f172a', desc: 'Tráfego começando a formar base eleitoral.' },
  '0_2': { id: '0_2', fy: 0, fx: 2, titulo: 'Baixa Cobertura + Alto Voto', curto: 'Voto Orgânico/Rua', cor: '#5EEAD4', texto: '#0f172a', desc: 'Votação forte puxada por rua/emendas, com baixa cobertura digital.' },
  '0_1': { id: '0_1', fy: 0, fx: 1, titulo: 'Baixa Cobertura + Voto Médio', curto: 'Subexplorada Online', cor: '#FEF08A', texto: '#713f12', desc: 'Potencial de crescer investindo em mídia regional.' },
  '0_0': { id: '0_0', fy: 0, fx: 0, titulo: 'Baixa Cobertura + Voto Baixo', curto: 'Fronteira Aberta', cor: '#FFE4E6', texto: '#881337', desc: 'Sem leitura digital relevante (<1k) e baixa votação.' },
};

/* ---------------- Parsing resiliente (inclui correção pt-BR) -------------- */
export function parseNumFlex(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const s = String(v).trim();
  if (!s || s === '-' || s === '—') return 0;
  if (s.includes(',') && s.includes('.')) {
    return parseFloat(s.replace(/[R$\s.%]/g, '').replace(',', '.')) || 0;
  }
  if (s.includes(',')) {
    return parseFloat(s.replace(/[R$\s%]/g, '').replace(',', '.')) || 0;
  }
  return parseFloat(s.replace(/[R$\s%]/g, '')) || 0;
}

export function parsePctSeguro(v, envolvidosFallback = 0, eleitoradoFallback = 0) {
  if (v !== null && v !== undefined && v !== '') {
    if (typeof v === 'number' && Number.isFinite(v)) {
      return v > 0 && v < 0.5 && envolvidosFallback > 0 && eleitoradoFallback > 0 && (envolvidosFallback / eleitoradoFallback) * 100 > 0.5
        ? v * 100
        : v;
    }
    const s = String(v).trim();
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

/* ---------------- 54 Regras Oficiais do TEMAS.csv (por prioridade) -------- */
const REGRAS_TEMAS_OFICIAIS_RAW = [
  ["COMIDA DE VERDADE - Segurança alimentar e nutricional", "seguranca alimentar|funsea|nutricional|alimentos? saudaveis|abastecimento (alimentar|popular)|cozinhas? (comunitaria|solidaria)|banco de alimentos|feira da mandioca|mandioca|alimento com carinho|merenda|\\balimentar\\b|alimentacao|mesa brasil|\\bpaa\\b|\\bpnae\\b|compras publicas"],
  ["COMIDA DE VERDADE - Agricultura urbana", "agricultura urbana|hortas? (comunitaria|urbana|escolar|escolares)|quintais? produtiv|plantando saude"],
  ["CUIDADO COM A NATUREZA - Educação ambiental", "educacao (socio)?ambiental|escola (ambiental|do meio ambiente)|ecologia integral|meio ambiente e|jornal .*meio ambiente|socioambiental|conscientizacao ambiental|agentes? ambientais"],
  ["CUIDADO COM A NATUREZA - Compostagem e gestão de resíduos", "residuo|compostagem|composteira|recicl|catador|coleta seletiva|\\blixo\\b|triagem|triturador|\\bfeccat\\b|economia circular|plasticos? de uso unico|compostave|praia limpa|mutiroes? .*limpeza|dia mundial da limpeza"],
  ["COMIDA DE VERDADE - Agroecologia", "agroecolog|agroflorest|agrofloresta|bioinsumo|semente|organic|bananicultura|olericultura|horticultura|hortifruti|cultivo|agricultura familiar|agricultor|agropecuar|agroindustri|implementos? agricolas?|equipamentos? agricolas?|maquinarios? agricolas?|maquinas,? implementos|\\btratores?\\b|inspecao municipal|produtor(es)? rural|assistencia tecnica|\\bepagri\\b|\\bmpa\\b|camponesa|juventude do campo|\\bacordi\\b|ecovida"],
  ["CUIDADO COM A NATUREZA - Agrotóxicos e transgênicos", "agrotoxic|transgenic|glifosato|\\bogm\\b|veneno"],
  ["CUIDADO COM A NATUREZA - Agenda 21, ODS e ESG", "agenda 21|\\bods\\b|\\besg\\b|objetivos de desenvolvimento sustentavel"],
  ["CUIDADO COM A NATUREZA - Abelhas sem ferrão", "abelha|meliponi|apicultur|\\bmel\\b"],
  ["CUIDADO COM A NATUREZA - Permacultura e bambu", "permacultur|bambu|bioconstrucao|ecovila|\\bpdc\\b|\\bekoa\\b"],
  ["CUIDADO COM A NATUREZA - Energias renováveis e transição energética", "energias? (renovav|limpa|solar|eolica|alternativa)|geracao de energia|fotovoltaic|\\bsolar\\b|eolic|biodigestor|biogas|transicao energetica"],
  ["CUIDADO COM A NATUREZA - Direitos do oceano", "oceano|oceanic|educamar|baleia|toninha|cetaceo|golfinho|tartaruga|limpeza dos mares|\\bmares\\b|veleiro|embarcacao|dia nacional do mar|limpeza de praia"],
  ["SAÚDE INTEGRAL E SISTÊMICA - PICS e hortos medicinais", "\\bpics\\b|praticas integrativas|planta(s)? medicina(l|is)|ervas? medicina(l|is)|\\bhortos?\\b|hortas? medicina(l|is)|fitoterap|acupuntura|medicina tradicional|homeopatia|\\bcpic\\b"],
  ["SAÚDE INTEGRAL E SISTÊMICA - Cannabis medicinal", "cannabis|canabis|cannabico|maconha|\\bcbd\\b"],
  ["SAÚDE INTEGRAL E SISTÊMICA - Bem nascer e Justiça reprodutiva", "contracepti|reprodutiv|obstetric|\\bparto\\b|gestante|gestacao|maternidade|planejamento familiar|bem nascer|aborto|parteira"],
  ["SAÚDE INTEGRAL E SISTÊMICA - Saúde mental", "saude mental|\\bcaps\\b|psicossocial|dependencia quimica|psiquiatr|suicidio|transtorno mental|terapeutico"],
  ["GARANTIA DE DIREITOS - Guarda-vidas", "guarda-? ?vidas|salva-? ?vidas|salvamento aquatico|afogamento"],
  ["GARANTIA DE DIREITOS - Tarifa zero", "tarifa zero|\\btarifa\\b"],
  ["RETOMADA ECONÔMICA SOLIDÁRIA - Mundo do trabalho (escala 6x1, trabalhadores por aplicativo)", "escala 6x1|6x1|trabalhadores? (por )?aplicativo|entregadores|motoboy|mundo do trabalho|direitos trabalhistas|trabalho precarizado|empregabilidade|geracao de emprego"],
  ["RETOMADA ECONÔMICA SOLIDÁRIA - Cervejeiros", "cervej|microcervejaria|\\blupulo\\b"],
  ["RETOMADA ECONÔMICA SOLIDÁRIA - Economia solidária", "economia solidaria|ecosol|redes? e cadeias|cadeias de producao|consumidores responsaveis|\\bccr\\b|\\bcepesi\\b|banco comunitario|moeda social|comercio justo|producao solidaria|feira solidaria|empreendimentos? solidario"],
  ["RETOMADA ECONÔMICA SOLIDÁRIA - Cooperativas e associações", "cooperativ|associativismo"],
  ["RETOMADA ECONÔMICA SOLIDÁRIA - Turismo de Base Comunitária", "turism|turistic|\\btbc\\b|cicloturismo|agroturismo|hospedagem|acolhida na colonia|caminhos do (grande )?oeste"],
  ["RETOMADA ECONÔMICA SOLIDÁRIA - Maricultura e pesca artesanal", "maricultur|\\bpesca\\b|pescador|pescado|\\bostras?\\b|mexilhao|marisco|aquicultur|\\bpeixes?\\b|macroalga|\\balgas?\\b|tainha|colonia de pescadores|maricultor"],
  ["GARANTIA DE DIREITOS - Povos quilombolas", "quilomb"],
  ["GARANTIA DE DIREITOS - Povos indígenas", "indigen|\\baldeia|\\btekoa\\b|\\bkonda\\b|xokleng|kaingang|guarani|povos? originari"],
  ["GARANTIA DE DIREITOS - Religiões de matriz africana", "matriz africana|matrizes africanas|candomble|umbanda|religioes? afro|\\bjurema\\b"],
  ["GARANTIA DE DIREITOS - Núcleo Negro Professora Jeruse Romão", "\\bnegr[oa]s?\\b|\\bafro|raciais|racismo|jeruse|ibatan|zumbi|genealogia|consciencia negra|novembro negro|encenacao negra|\\bcotas\\b|cotas raciais"],
  ["GARANTIA DE DIREITOS - Mulheres", "\\bmulher(es)?\\b|feminis|feminicid|violencia domestica|maria da penha|casa abrigo|tribunal popular feminista|importunacao sexual|lavadeiras?"],
  ["GARANTIA DE DIREITOS - LGBTQIA+", "lgbt|transgener|\\btrans\\b|travesti|homofob|diversidade sexual|intersexo"],
  ["GARANTIA DE DIREITOS - Imigrantes", "imigrante|refugiad|migrante|migracao|comunidade africana"],
  ["GARANTIA DE DIREITOS - População em situação de rua", "situacao de rua|moradores? de rua|populacao de rua|\\bpop rua\\b|moradia primeiro|centro pop|casa de passagem"],
  ["GARANTIA DE DIREITOS - Primeira infância", "primeira infancia|primeiros mil dias|brinquedoteca"],
  ["GARANTIA DE DIREITOS - Juventude", "juventude|\\bjovens\\b|participacao jovem|movimento jovem|adolescente|rito de passagem|gremio estudantil|politicas? (de|para) juventude"],
  ["GARANTIA DE DIREITOS - Sindicatos e servidores", "sindicato|servidor(es)? publico|\\bsitrampa\\b|sintufsc|sindsaude|\\bsintespe\\b|funcionalismo|sindical|aposentados|\\bcelesc\\b"],
  ["GARANTIA DE DIREITOS - Segurança pública", "bombeiro|corpo de bombeiros|\\bcbm\\b|policia|\\bpmsc\\b|seguranca publica|viatura|\\bdrone\\b|batalhao|\\bbpma\\b|guarda municipal|delegacia|policiamento"],
  ["RETOMADA ECONÔMICA SOLIDÁRIA - Cultura", "\\bcultura\\b|\\bcultural\\b|\\bculturais\\b|culturalmente|\\barte\\b|\\bartes\\b|artistic|teatro|teatral|musica|musical|\\bbanda\\b|fanfarra|orquestra|sinfonica|\\bsamba\\b|carnaval|blocos? (de rua|de carnaval|carnavalesc|afro)|\\bcirco\\b|palhaco|audiovisual|cinema|festival|documentario|\\bdanca\\b|hip-? ?hop|capoeira|\\bbois? de mamao|museu|patrimonio historico|casarao|engenho|cortejo|baile|\\blivro\\b|biblioteca|literatura|narrativa|fotografia|exposicao|\\bsarau|\\brap\\b|\\bchoro\\b|\\bshow\\b|forro|manifestacoes? culturais|\\bmemoria\\b|reggae|o coral\\b|canto coral|coral (municipal|universitari|infantil|juvenil|polifonic|acordes|da ufsc|da udesc)|podcast|bloquito|lei paulo gustavo|aldir blanc|elisabete anderle"],
  ["GARANTIA DE DIREITOS - Esportes", "esport|\\bquadra\\b|basquet|basketball|futebol|skate|atletismo|natacao|\\bsurf|rugby|bike polo|escalada|ciclismo|atleta|campeonato|voleibol|\\bvolei\\b|handebol|\\bjudo\\b|karate|jiu-?jitsu"],
  ["GARANTIA DE DIREITOS - Direitos humanos", "direitos humanos|\\bnudha\\b|diversidade|inclusao|acessibilidade|\\blibras\\b|pessoa(s)? com deficiencia|deficiencia|cidadania|prisional|encarcera|socioeducativ|tortura|autis|justica social"],
  ["CUIDADO COM A NATUREZA - Emergência climática", "climatic|emergencia climatica|mudancas? climaticas?|crise climatica|gedclima|el nino|la nina|desastre|resiliencia|enchente|inundacao|aquecimento global|gestao de risco|defesa civil|eventos extremos|\\bceped\\b|cop ?\\d|escola do clima"],
  ["GARANTIA DE DIREITOS - Educação superior e IES", "\\budesc\\b|\\bufsc\\b|\\bifsc\\b|\\bfurb\\b|\\bunesc\\b|\\bunibave\\b|universidade|ensino superior|grupo de pesquisa|\\bceart\\b|\\bfaed\\b|\\bceres\\b|\\blatec\\b|\\besag\\b|\\bmesc\\b|reitoria|\\bies\\b|centro academico|calourada|\\bdce\\b|\\bcav\\b|ciencias biologicas|\\bccb\\b"],
  ["GARANTIA DE DIREITOS - Educação básica e escolas do mar", "escola do (rio e )?mar|escolas do mar|\\bescolas?\\b|educacao basica|educacao infantil|educacao especial|educacao popular|educacao,? relacoes|creche|\\bensino\\b|sala de aula|professores|profissionais da educacao|secretaria (municipal )?de educacao|fundo municipal de educacao|multi-?letramento|unidades? escolar|alfabetiz|letramento|\\bwaldorf\\b|\\beducacao\\b|contexto escolar|ambientes? escolares?"],
  ["CUIDADO COM A NATUREZA - Saneamento", "saneament|esgot|cisterna|captacao|abastecimento de agua|tratamento de (agua|esgoto)|\\bfossa|sanitari|agua potavel|\\bwetland|drenagem urbana"],
  ["CUIDADO COM A NATUREZA - Denúncias ambientais", "denuncia.* ambiental|crime ambiental|poluicao|monitoramento (participativo )?d|balneabilidade|dano ambiental|contaminacao|guardioes das aguas|microrganismo|hidro-?dinamic"],
  ["CUIDADO COM A NATUREZA - Soluções baseadas na natureza", "solucoes baseadas|viveiro|\\bmudas?\\b|nascente|ecossistemic|restauracao (ecologica|florestal|de areas|de ecossistemas)|reflorest|biorremedia|reintroducao|bugio|\\bfauna|biodiversidade|germoplasma|mata atlantica|mangueza(l|is)|\\bmangue\\b|corredor ecologico|\\bfloresta|arborizacao urbana|araucaria|restinga"],
  ["CUIDADO COM A NATUREZA - Unidades de Conservação", "unidades? de conservacao|\\bucs?\\b|\\bapa\\b|parque (natural|estadual|municipal|nacional|ecologico|das dunas)|reserva (biologica|extrativista|particular)|refugio de vida|estacao ecologica|patrimonio ambiental|conservacao|preservacao|caminho das tropas|\\bquiriri\\b"],
  ["CUIDADO COM A NATUREZA - Proteção e bem-estar animal", "animal|animais|castracao|zoonose|veterinari|\\bpet\\b|bem-? ?estar animal|reabilitacao cao|abrigo animal|\\bcao\\b|\\bcachorro"],
  ["CUIDADO COM A NATUREZA - Denúncias de infraestrutura", "denuncia.* infraestrutura|obra irregular"],
  ["GARANTIA DE DIREITOS - Mobilidade urbana", "mobilidade|pavimenta|asfalt|rodovia|rodoviaria|\\bonibus\\b|ciclovia|ciclofaixa|ciclomobilidade|bicicleta|calcada|transporte (publico|coletivo)|terminal (urbano|de onibus)|\\bpedal|sem carro|ciclista|\\bsc[-_ ]?\\d{3}\\b"],
  ["GARANTIA DE DIREITOS - Moradia digna", "moradia|habitac|habitacional|casas? populares?|regularizacao fundiaria|\\breurb\\b|conjunto habitacional|aluguel social|\\bocupacoes?\\b|assentamento|\\bmtst\\b|\\bmab\\b|atingid[oa]s? por barragens"],
  ["GARANTIA DE DIREITOS - Assistência social", "assistencia social|\\bcras\\b|\\bcreas\\b|projeto social|vulnerabilidade|cesta basica|acolhimento|casa lar|lar de idosos|\\bidosos?\\b|socioassistencial|centro de convivencia|familias atipicas|\\bong\\b|instituto humanitario"],
  ["GARANTIA DE DIREITOS - Equipamentos públicos de saúde", "hospital|\\bubs\\b|unidade basica|unidade de saude|centro de saude|\\bsaude\\b|ambulancia|atencao (basica|primaria)|media complexidade|\\bsus\\b|clinica|farmacia|exames|consultas|ambulatorial|pronto atendimento|\\bupa\\b|medicina de familia|\\bsisan\\b|fiocruz"],
  ["GARANTIA DE DIREITOS - Infraestrutura", "infraestrutura|terraplen|terraplan|drenagem|ponte d[aoe]|\\bpontes\\b|passarela|bueiro|iluminacao|\\bobras?\\b|reforma|construcao|revitalizacao|saneamento basico|\\bpista\\b"],
  ["RETOMADA ECONÔMICA SOLIDÁRIA - Economia criativa, startups, empreendedorismo e tecnologia", "economia criativa|startup|empreendedor|incubadora|\\bhub\\b|tecnologia|inovacao|software|aplicativo|maker|costura|artesanato|negocios de impacto|terceiro setor|ambulantes|\\bacate\\b"],
  ["CUIDADO COM A NATUREZA - Geral", "comissao de meio ambiente|meio ambiente|socioambiental|\\bambiental\\b|sustentabilidade|mes do ambiente|dia da natureza"],
];

const REGRAS_TEMAS_OFICIAIS = REGRAS_TEMAS_OFICIAIS_RAW
  .map(([rotulo, pattern]) => {
    try {
      return { rotulo, rx: new RegExp(pattern, 'i') };
    } catch (e) {
      return null;
    }
  })
  .filter(Boolean);

const REGRAS_FALLBACK_POST = [
  { rotulo: 'GARANTIA DE DIREITOS - Mulheres', rx: /\b(catarina|mulher|mulheres|delegacia|feminicid|tania ramos|alexandra alencar)\b/i },
  { rotulo: 'GARANTIA DE DIREITOS - Direitos humanos', rx: /\b(erika hilton|odio|direitos humanos|lgbt)\b/i },
  { rotulo: 'RETOMADA ECONÔMICA SOLIDÁRIA - Cultura', rx: /\b(teatro|dazaranha|daza|moriel|samba|hip hop|cultura|arte|engenho|farinha|patrimonio)\b/i },
  { rotulo: 'GARANTIA DE DIREITOS - Sindicatos e servidores', rx: /\b(14%|aposentad|servidor|servidores|servico publico|bombeiro|hora do perigo)\b/i },
  { rotulo: 'GARANTIA DE DIREITOS - Povos indígenas', rx: /\b(xokleng|kaingang|guarani|indigena|retomada|jug og)\b/i },
  { rotulo: 'GARANTIA DE DIREITOS - Núcleo Negro Professora Jeruse Romão', rx: /\b(cotas|negritude|povo negro|afro|quilombo|consciencia negra|jeruse)\b/i },
  { rotulo: 'GARANTIA DE DIREITOS - Educação básica e escolas do mar', rx: /\b(escola|escolas|ufsc|udesc|criancas|alunos|educacao)\b/i },
  { rotulo: 'CUIDADO COM A NATUREZA - Emergência climática', rx: /\b(granizo|chuva|temporal|temporais|clima|enchente)\b/i },
  { rotulo: 'CUIDADO COM A NATUREZA - Compostagem e gestão de resíduos', rx: /\b(recicla|catadora|catadoras|residuo|lixo)\b/i },
  { rotulo: 'CUIDADO COM A NATUREZA - Saneamento', rx: /\b(falta de agua|agua|saneamento|esgoto)\b/i },
  { rotulo: 'CUIDADO COM A NATUREZA - Geral', rx: /\b(natureza|corte de|barra do sai|babitonga|marina silva|floresta|sumidouro)\b/i },
  { rotulo: 'COMIDA DE VERDADE - Segurança alimentar e nutricional', rx: /\b(alimentar|alimento|agroecolog)\b/i },
  { rotulo: 'GARANTIA DE DIREITOS - Mobilidade urbana', rx: /\b(bicicleta|plano diretor|cidade|itapoa|quem vive a cidade)\b/i },
  { rotulo: 'GARANTIA DE DIREITOS - Assistência social', rx: /\b(recursos federais|assistencia)\b/i },
];

export function classificarTemaPost(temaManual, legenda) {
  if (temaManual && String(temaManual).trim()) {
    const t = resolverTema(temaManual);
    if (t) return { classe: t.classeCurto, classeId: t.classeId, subclasse: t.subclasse, rotulo: t.rotulo, origem: 'manual' };
  }
  const limpo = String(legenda || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  for (const r of REGRAS_TEMAS_OFICIAIS) {
    if (r.rx.test(limpo)) {
      const t = resolverTema(r.rotulo);
      if (t) return { classe: t.classeCurto, classeId: t.classeId, subclasse: t.subclasse, rotulo: t.rotulo, origem: 'temas_oficial' };
    }
  }
  for (const r of REGRAS_FALLBACK_POST) {
    if (r.rx.test(limpo)) {
      const t = resolverTema(r.rotulo);
      if (t) return { classe: t.classeCurto, classeId: t.classeId, subclasse: t.subclasse, rotulo: t.rotulo, origem: 'automatico' };
    }
  }
  return {
    classe: 'Mandato & Campanha',
    classeId: 'mandato_campanha',
    subclasse: 'Institucional / Campanha',
    rotulo: 'Mandato & Campanha - Institucional',
    origem: 'padrao',
  };
}

const ALIASES_CIDADE_POST = [
  { rx: /\b(balneario camboriu)\b/i, cidade: 'Balneário Camboriú' },
  { rx: /\b(floripa|florianopolis|ufsc)\b/i, cidade: 'Florianópolis' },
  { rx: /\b(joinville)\b/i, cidade: 'Joinville' },
  { rx: /\b(jaragua do sul)\b/i, cidade: 'Jaraguá do Sul' },
  { rx: /\b(itajai)\b/i, cidade: 'Itajaí' },
  { rx: /\b(blumenau)\b/i, cidade: 'Blumenau' },
  { rx: /\b(criciuma)\b/i, cidade: 'Criciúma' },
  { rx: /\b(chapeco)\b/i, cidade: 'Chapecó' },
  { rx: /\b(lages)\b/i, cidade: 'Lages' },
  { rx: /\b(tubarao)\b/i, cidade: 'Tubarão' },
  { rx: /\b(itapoa|barra do sai|babitonga|praia do sumidouro)\b/i, cidade: 'Itapoá' },
  { rx: /\b(ibirama|jug og)\b/i, cidade: 'Ibirama' },
  { rx: /\b(garopaba)\b/i, cidade: 'Garopaba' },
  { rx: /\b(imbituba)\b/i, cidade: 'Imbituba' },
  { rx: /\b(sao jose)\b/i, cidade: 'São José' },
  { rx: /\b(palhoca)\b/i, cidade: 'Palhoça' },
  { rx: /\b(brusque)\b/i, cidade: 'Brusque' },
];

const BAIRROS_FLORIPA_SEGUROS = [
  'Trindade', 'Campeche', 'Lagoa da Conceição', 'Ingleses', 'Canasvieiras',
  'Coqueiros', 'Estreito', 'Itacorubi', 'Santa Mônica', 'Córrego Grande', 'Pantanal',
  'Saco dos Limões', 'Carvoeira', 'Agronômica', 'João Paulo', 'Monte Verde', 'Saco Grande',
  'Santo Antônio de Lisboa', 'Cacupé', 'Sambaqui', 'Barra da Lagoa', 'Rio Tavares',
  'Ribeirão da Ilha', 'Pântano do Sul', 'Tapera', 'Carianos', 'Costeira',
  'Capoeiras', 'Abraão', 'Itaguaçu', 'Bom Abrigo', 'Coloninha',
  'Jardim Atlântico', 'Monte Cristo', 'Ratones', 'Vargem Grande', 'Vargem Pequena',
  'Rio Vermelho', 'Santinho', 'Jurerê', 'Cachoeira do Bom Jesus', 'Ponta das Canas',
  'Lagoinha',
];

export function detectarCidadePost(municipioManual, legenda, bairroManual = '') {
  const limpo = String(legenda || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  let cidade = 'Estadual (SC)';
  let normCidade = '';
  let rgi = '';
  let ehEstadual = true;

  const m = String(municipioManual || '').trim();
  if (m && norm(m) !== 'ESTADUAL') {
    cidade = MUNICIPIO_NOME_POR_NORM.get(norm(m)) || m;
    normCidade = norm(cidade);
    rgi = obterRgiMunicipio(cidade);
    ehEstadual = false;
  } else {
    for (const a of ALIASES_CIDADE_POST) {
      if (a.rx.test(limpo)) {
        cidade = a.cidade;
        normCidade = norm(cidade);
        rgi = obterRgiMunicipio(cidade);
        ehEstadual = false;
        break;
      }
    }
  }

  let bairroFloripa = String(bairroManual || '').trim();
  if (!bairroFloripa && (normCidade === 'FLORIANOPOLIS' || ehEstadual)) {
    if (/\bufsc\b/i.test(limpo)) {
      bairroFloripa = 'Trindade';
      cidade = 'Florianópolis';
      normCidade = 'FLORIANOPOLIS';
      rgi = 'Florianópolis';
      ehEstadual = false;
    } else {
      for (const b of BAIRROS_FLORIPA_SEGUROS) {
        const bn = b.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        if (new RegExp(`\\b${bn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(limpo)) {
          bairroFloripa = b;
          cidade = 'Florianópolis';
          normCidade = 'FLORIANOPOLIS';
          rgi = 'Florianópolis';
          ehEstadual = false;
          break;
        }
      }
    }
  }

  return { cidade, normCidade, rgi, ehEstadual, bairroFloripa };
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

function diffDiasIso(isoA, isoB) {
  if (!isoA || !isoB) return 999;
  const a = Date.parse(`${String(isoA).slice(0, 10)}T12:00:00Z`);
  const b = Date.parse(`${String(isoB).slice(0, 10)}T12:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 999;
  return Math.round((a - b) / 86400000);
}

/* ---------------- Normalizador do payload /api/trafego (7 abas) ----------- */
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

    const reacoesTotal = parseNumFlex(p.Reacoes_Total);
    const reacoesPagas = parseNumFlex(p.Reacoes_Pagas);
    const comentariosTotal = parseNumFlex(p.Comentarios_Total);
    const comentariosPagos = parseNumFlex(p.Comentarios_Pagos);
    const compartilhamentosTotal = parseNumFlex(p.Compartilhamentos_Total);
    const compartilhamentosPagos = parseNumFlex(p.Compartilhamentos_Pagos);
    const salvamentosTotal = parseNumFlex(p.Salvamentos_Total);
    const salvamentosPagos = parseNumFlex(p.Salvamentos_Pagos);

    const invEnv = parseNumFlex(p.Inv_Envolvidos);
    const intEnv = parseNumFlex(p.Int_Envolvidos);
    const vizEnv = parseNumFlex(p.Viz_Envolvidos);
    const invNovos = parseNumFlex(p.Inv_Novos_Publicos);
    const intNovos = parseNumFlex(p.Int_Novos_Publicos);
    const vizNovos = parseNumFlex(p.Viz_Novos_Publicos);
    const invAberto = parseNumFlex(p.Inv_Aberto);
    const intAberto = parseNumFlex(p.Int_Aberto);
    const vizAberto = parseNumFlex(p.Viz_Aberto);

    const invDarks = parseNumFlex(p.Inv_Darks);
    const intDarks = parseNumFlex(p.Int_Darks);
    const impDarks = parseNumFlex(p.Imp_Darks);
    const invRec = parseNumFlex(p.Inv_Reconhecimento);
    const impRec = parseNumFlex(p.Imp_Reconhecimento);
    const reprRec = parseNumFlex(p.Repr_Reconhecimento);

    const ret25 = parseNumFlex(p.Retencao_25);
    const ret50 = parseNumFlex(p.Retencao_50);
    const ret75 = parseNumFlex(p.Retencao_75);
    const ret100 = parseNumFlex(p.Retencao_100);

    const mkTipoEng = (id, label, total, pago, peso) => {
      const org = Math.max(0, total - pago);
      return {
        id, label, total, org, pago, peso,
        pctPago: total > 0 ? (pago / total) * 100 : 0,
        pctOrg: total > 0 ? (org / total) * 100 : 0,
        shareTotal: intTotal > 0 ? (total / intTotal) * 100 : 0,
      };
    };

    const tiposEngajamento = [
      mkTipoEng('reacoes', 'Reações / Curtidas', reacoesTotal, reacoesPagas, 'Sinal rápido'),
      mkTipoEng('comentarios', 'Comentários', comentariosTotal, comentariosPagos, 'Conversa / Debate'),
      mkTipoEng('compartilhamentos', 'Compartilhamentos', compartilhamentosTotal, compartilhamentosPagos, 'Propagação orgânica'),
      mkTipoEng('salvamentos', 'Salvamentos', salvamentosTotal, salvamentosPagos, 'Alto interesse'),
    ];

    const engajamentoProfundo = comentariosTotal + compartilhamentosTotal + salvamentosTotal;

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
      reacoesTotal, reacoesPagas,
      comentariosTotal, comentariosPagos,
      compartilhamentosTotal, compartilhamentosPagos,
      salvamentosTotal, salvamentosPagos,
      tiposEngajamento,
      engajamentoProfundo,
      pctProfundo: intTotal > 0 ? (engajamentoProfundo / intTotal) * 100 : 0,
      postsPublicados: parseNumFlex(p.Posts_Publicados),
      postsImpulsionados: parseNumFlex(p.Posts_Impulsionados),
      publicos: [
        {
          id: 'envolvidos', label: 'Envolvidos',
          investido: invEnv, interacoes: intEnv, visualizacoes: vizEnv,
          taxaInt: vizEnv > 0 ? (intEnv / vizEnv) * 100 : null,
          cpi100: intEnv > 0 ? (invEnv / intEnv) * 100 : null,
        },
        {
          id: 'novos', label: 'Novos Públicos',
          investido: invNovos, interacoes: intNovos, visualizacoes: vizNovos,
          taxaInt: vizNovos > 0 ? (intNovos / vizNovos) * 100 : null,
          cpi100: intNovos > 0 ? (invNovos / intNovos) * 100 : null,
        },
        {
          id: 'aberto', label: 'Aberto',
          investido: invAberto, interacoes: intAberto, visualizacoes: vizAberto,
          taxaInt: vizAberto > 0 ? (intAberto / vizAberto) * 100 : null,
          cpi100: intAberto > 0 ? (invAberto / intAberto) * 100 : null,
        },
      ],
      invDarks, intDarks, impDarks,
      cpiDarks: intDarks > 0 && invDarks > 0 ? invDarks / intDarks : null,
      invReconhecimento: invRec,
      impReconhecimento: impRec,
      reprReconhecimento: reprRec,
      cpmReconhecimento: impRec > 0 && invRec > 0 ? (invRec / impRec) * 1000 : null,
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
      envInicio, envFinal, envMinAtual, envMaxAtual, envAtualMedio, envReferencia,
      eleitoradoRegiao, coberturaPct, crescEnvPct, semLeitura,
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
    const loc = detectarCidadePost(p.Municipio_Citado, p.Legenda, p.Bairro_Floripa);
    const oppRaw = norm(p.Oportunidade_Ads || '');
    const ehOportunidade = oppRaw === 'SIM' || oppRaw === 'TRUE' || oppRaw === '1';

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
      bairroFloripa: loc.bairroFloripa,
      temaClasse: tema.classe,
      temaClasseId: tema.classeId,
      temaSub: tema.subclasse,
      temaRotulo: tema.rotulo,
      temaOrigem: tema.origem,
      oportunidadeAds: ehOportunidade,
      destaqueBn3: String(p.Destaque_BN3 || '').trim(),
      url: String(p.URL_Post || '').trim(),
    };
  });

  // Aba 5: Demografia_Publicos
  const demografia = (payload.demografiaPublicos || []).map((d, idx) => ({
    id: `demo_${idx + 1}`,
    periodoId: String(d.Periodo_ID || 'campanha_2026').trim(),
    publico: String(d.Publico || '').trim(),
    faixa: String(d.Faixa_Etaria || '').trim(),
    genero: String(d.Genero || '').trim(),
    interacoes: parseNumFlex(d.Interacoes),
    investidoPublico: parseNumFlex(d.Investido_Publico),
    cpi100Publico: parseNumFlex(d.CPI_x100_Publico),
    destaque: String(d.Destaque_Recorte || '').trim(),
  })).filter((d) => d.publico && d.faixa);

  // Aba 6: Darks_Reconhecimento
  const darksRecRaw = (payload.darksReconhecimento || []).map((d, idx) => {
    const tema = classificarTemaPost(d.Tema_Relacionado, d.Nome_Item);
    return {
      id: `dr_${idx + 1}`,
      categoria: String(d.Categoria || '').trim(),
      nome: String(d.Nome_Item || '').trim(),
      tipo: String(d.Publico_Ou_Tipo || '').trim(),
      investido: parseNumFlex(d.Investido),
      impressoes: parseNumFlex(d.Impressoes),
      reproducoes: parseNumFlex(d.Reproducoes_Ou_Iniciados),
      interacoes: parseNumFlex(d.Interacoes),
      custoUnitario: parseNumFlex(d.Custo_Unitario),
      ret50: parseNumFlex(d.Retencao_50_Pct),
      ret75: parseNumFlex(d.Retencao_75_Pct),
      ret100: parseNumFlex(d.Retencao_100_Pct),
      temaClasse: tema.classe,
      temaSub: tema.subclasse,
      observacao: String(d.Observacao || '').trim(),
    };
  }).filter((d) => d.categoria && d.nome);

  const darksReconhecimento = {
    comparativoDarks: darksRecRaw.filter((d) => norm(d.categoria).includes('COMPARATIVODARKS')),
    retencaoPublico: darksRecRaw.filter((d) => norm(d.categoria).includes('RETENCAOPUBLICO')),
    topRetencao: darksRecRaw.filter((d) => norm(d.categoria).includes('TOPRETENCAO')),
    topReconhecimento: darksRecRaw.filter((d) => norm(d.categoria).includes('TOPRECONHECIMENTO')),
  };

  // Aba 7: Serie_Diaria
  const serieDiaria = (payload.serieDiaria || [])
    .map((s) => ({
      data: String(s.Data || '').trim(),
      periodo: String(s.Periodo || '').trim(),
      granularidade: String(s.Granularidade || 'Diaria').trim(),
      postsQtd: parseNumFlex(s.Posts_Qtd),
      vizOrg: parseNumFlex(s.Viz_Organica),
      vizPaga: parseNumFlex(s.Viz_Paga),
      intOrg: parseNumFlex(s.Int_Organica),
      intPaga: parseNumFlex(s.Int_Paga),
      investido: parseNumFlex(s.Investido),
      mm7d: parseNumFlex(s.Media_Movel_7d),
    }))
    .filter((s) => s.data)
    .sort((a, b) => a.data.localeCompare(b.data));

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
    demografia,
    darksReconhecimento,
    serieDiaria,
    semanasCampanha: serieDiaria.filter((s) => norm(s.granularidade) === 'SEMANAL'),
    diasContinuo: serieDiaria.filter((s) => norm(s.granularidade) !== 'SEMANAL'),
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
    chaveCache: 'tabulum_trafego_cache_v2',
    validar: (p) => Boolean(p && p.ok !== false && (Array.isArray(p.regioesEnvolvidos) || Array.isArray(p.resumoPeriodos))),
    msgInvalida: 'A planilha de Tráfego Online não retornou as abas esperadas.',
  });

  const trafego = useMemo(() => (payload ? normalizarPayloadTrafego(payload) : null), [payload]);
  return { trafego, status, erro, recarregar };
}

/* ---------------- Motor Analítico Completo (7 Abas × Mandato) ------------- */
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

  const coberturasMedidas = trafego.regioes.filter((r) => !r.semLeitura && r.coberturaPct > 0).map((r) => r.coberturaPct);
  const corteCobertura = mediana(coberturasMedidas) || 1.3;

  // Posts por cidade, por RGI e por Bairro de Florianópolis
  const postsPorCidade = new Map();
  const postsPorRgi = new Map();
  const bairrosFlnMap = new Map();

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
    if (p.bairroFloripa) {
      const bk = norm(p.bairroFloripa);
      const cur = bairrosFlnMap.get(bk) || { bairro: p.bairroFloripa, posts: 0, viz: 0, inter: 0 };
      cur.posts += 1; cur.viz += p.vizTotal; cur.inter += p.intTotal;
      bairrosFlnMap.set(bk, cur);
    }
  });

  // Agrupa os 295 municípios nas 24 RGIs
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

  // 2) Projeção por Município (295 cidades)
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

  // 3) Efeito do Tráfego Online × Outros Ativos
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

  // 4) Cruzamento Temático por Classe (5 Eixos) e por Subtema (58 Subclasses)
  const temasMap = new Map();
  const subtemasMap = new Map();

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

  const garantirSubtema = (rotulo, classeNome, subNome) => {
    const k = norm(rotulo);
    let s = subtemasMap.get(k);
    if (!s) {
      s = {
        chave: k, rotulo, classe: classeNome, subclasse: subNome,
        posts: 0, vizTotal: 0, intTotal: 0, investido: 0,
        emendasQtd: 0, emendasVal: 0, agendasQtd: 0, leadsQtd: 0,
      };
      subtemasMap.set(k, s);
    }
    return s;
  };

  CLASSES_TEMAS.forEach((cl) => garantirTema(cl.id, cl.curto));

  trafego.posts.forEach((p) => {
    const t = garantirTema(p.temaClasseId, p.temaClasse);
    t.posts += 1; t.vizTotal += p.vizTotal; t.vizOrg += p.vizOrg; t.vizPaga += p.vizPaga;
    t.intTotal += p.intTotal; t.intOrg += p.intOrg; t.intPaga += p.intPaga; t.investido += p.investido;
    if (p.temaClasseId !== 'mandato_campanha') {
      const st = garantirSubtema(p.temaRotulo, p.temaClasse, p.temaSub);
      st.posts += 1; st.vizTotal += p.vizTotal; st.intTotal += p.intTotal; st.investido += p.investido;
    }
  });

  (emendasTodas || []).forEach((e) => {
    const r = resolverTema(e.TEMA);
    if (!r) return;
    const val = parseCurrency(e.TOTAL);
    const t = garantirTema(r.classeId, r.classeCurto);
    t.emendasQtd += 1; t.emendasVal += val;
    const st = garantirSubtema(r.rotulo, r.classeCurto, r.subclasse);
    st.emendasQtd += 1; st.emendasVal += val;
  });

  const eventosPresenciais = (agenda?.eventos || []).filter((ev) => !ev.online);
  eventosPresenciais.forEach((ev) => {
    const r = resolverTema(ev.tema);
    if (!r) return;
    garantirTema(r.classeId, r.classeCurto).agendasQtd += 1;
    garantirSubtema(r.rotulo, r.classeCurto, r.subclasse).agendasQtd += 1;
  });

  (leads?.grupos || []).forEach((g) => {
    const r = resolverTema(g.tema);
    if (!r) return;
    garantirTema(r.classeId, r.classeCurto).leadsQtd += g.qtd || 0;
    garantirSubtema(r.rotulo, r.classeCurto, r.subclasse).leadsQtd += g.qtd || 0;
  });

  const porTema = [...temasMap.values()]
    .filter((t) => t.posts > 0 || t.emendasQtd > 0 || t.agendasQtd > 0 || t.leadsQtd > 0)
    .map((t) => ({
      ...t,
      taxaInt: t.vizTotal > 0 ? (t.intTotal / t.vizTotal) * 100 : 0,
      cpi: t.intPaga > 0 && t.investido > 0 ? t.investido / t.intPaga : null,
    }))
    .sort((a, b) => b.intTotal - a.intTotal || b.vizTotal - a.vizTotal);

  const porSubtema = [...subtemasMap.values()]
    .filter((s) => s.posts > 0)
    .map((s) => ({
      ...s,
      taxaInt: s.vizTotal > 0 ? (s.intTotal / s.vizTotal) * 100 : 0,
    }))
    .sort((a, b) => b.intTotal - a.intTotal || b.posts - a.posts);

  // 5) Demografia estruturada por Público (Envolvidos / Novos Públicos / Aberto) e por Faixa/Gênero
  const demoPorPublicoMap = new Map();
  const demoPorFaixaMap = new Map();
  let demoTotalMasc = 0;
  let demoTotalFem = 0;

  (trafego.demografia || []).forEach((d) => {
    let pub = demoPorPublicoMap.get(d.publico);
    if (!pub) {
      pub = {
        publico: d.publico,
        investido: d.investidoPublico,
        cpi100: d.cpi100Publico,
        totalInt: 0,
        mascInt: 0,
        femInt: 0,
        faixasMap: new Map(),
        destaques: [],
      };
      demoPorPublicoMap.set(d.publico, pub);
    }
    pub.totalInt += d.interacoes;
    const ehFem = norm(d.genero).startsWith('FEM');
    if (ehFem) { pub.femInt += d.interacoes; demoTotalFem += d.interacoes; }
    else { pub.mascInt += d.interacoes; demoTotalMasc += d.interacoes; }

    let fx = pub.faixasMap.get(d.faixa);
    if (!fx) { fx = { faixa: d.faixa, masc: 0, fem: 0, total: 0 }; pub.faixasMap.set(d.faixa, fx); }
    if (ehFem) fx.fem += d.interacoes; else fx.masc += d.interacoes;
    fx.total += d.interacoes;
    if (d.destaque) pub.destaques.push(d.destaque);

    let fxAll = demoPorFaixaMap.get(d.faixa);
    if (!fxAll) { fxAll = { faixa: d.faixa, masc: 0, fem: 0, total: 0 }; demoPorFaixaMap.set(d.faixa, fxAll); }
    if (ehFem) fxAll.fem += d.interacoes; else fxAll.masc += d.interacoes;
    fxAll.total += d.interacoes;
  });

  const ORDEM_FAIXAS = ['18-24', '25-34', '35-44', '45-54', '55-64', '65+'];
  const ordenarFaixas = (arr) => arr.sort((a, b) => ORDEM_FAIXAS.indexOf(a.faixa) - ORDEM_FAIXAS.indexOf(b.faixa));

  const demografiaResumo = {
    temDados: (trafego.demografia || []).length > 0,
    totalMasc: demoTotalMasc,
    totalFem: demoTotalFem,
    pctFem: demoTotalMasc + demoTotalFem > 0 ? (demoTotalFem / (demoTotalMasc + demoTotalFem)) * 100 : 0,
    porPublico: [...demoPorPublicoMap.values()].map((p) => ({
      ...p,
      pctFem: p.totalInt > 0 ? (p.femInt / p.totalInt) * 100 : 0,
      faixas: ordenarFaixas([...p.faixasMap.values()]),
    })),
    porFaixaGeral: ordenarFaixas([...demoPorFaixaMap.values()]),
  };

  // 6) Oportunidades Orgânicas (posts orgânicos com alta taxa de interação e R$ 0 investido)
  const oportunidadesOrganicas = trafego.posts
    .filter((p) => p.oportunidadeAds || (p.investido <= 0 && p.vizPaga <= 0 && p.taxaInt >= 7 && p.intOrg >= 800))
    .sort((a, b) => b.intOrg - a.intOrg || b.taxaInt - a.taxaInt)
    .slice(0, 20);

  // 7) Cruzamento Post × Agenda (janela de ±2 dias, batendo mesma cidade OU mesmo tema)
  const eventosComTema = eventosPresenciais
    .filter((ev) => ev.data)
    .map((ev) => ({
      ...ev,
      temaResolvido: resolverTema(ev.tema),
    }));

  const postAgendaMatches = [];
  const agendasComEcoSet = new Set();

  trafego.posts.forEach((p) => {
    if (!p.data) return;
    const proximos = eventosComTema.filter((ev) => Math.abs(diffDiasIso(p.data, ev.data)) <= 2);
    if (!proximos.length) return;

    const batidos = proximos.filter((ev) => {
      const mesmaCidade = Boolean(p.normCidade && ev.norm && p.normCidade === ev.norm);
      const mesmoTema = Boolean(p.temaClasseId !== 'mandato_campanha' && ev.temaResolvido && ev.temaResolvido.classeId === p.temaClasseId);
      return mesmaCidade || mesmoTema;
    });

    if (batidos.length > 0) {
      const principal = batidos.find((ev) => p.normCidade && ev.norm === p.normCidade) || batidos[0];
      const motivo =
        p.normCidade && principal.norm === p.normCidade && principal.temaResolvido?.classeId === p.temaClasseId
          ? 'Cidade + Tema'
          : p.normCidade && principal.norm === p.normCidade
          ? 'Mesma Cidade'
          : 'Mesmo Tema';
      agendasComEcoSet.add(`${principal.data}|${principal.titulo}`);
      postAgendaMatches.push({
        id: `${p.id}_${principal.data}`,
        post: p,
        agenda: principal,
        qtdAgendasJanela: batidos.length,
        diffDias: diffDiasIso(p.data, principal.data),
        motivo,
      });
    }
  });

  postAgendaMatches.sort((a, b) => b.post.intTotal - a.post.intTotal);

  const postsComAgenda = postAgendaMatches.length;
  const postsSemAgenda = Math.max(0, trafego.posts.length - postsComAgenda);
  const intMedianaComAgenda = mediana(postAgendaMatches.map((m) => m.post.intTotal));
  const idsPostsComAgenda = new Set(postAgendaMatches.map((m) => m.post.id));
  const intMedianaSemAgenda = mediana(trafego.posts.filter((p) => !idsPostsComAgenda.has(p.id)).map((p) => p.intTotal));

  const cruzamentoAgenda = {
    matches: postAgendaMatches,
    postsComAgenda,
    postsSemAgenda,
    agendasComEcoQtd: agendasComEcoSet.size,
    intMedianaComAgenda,
    intMedianaSemAgenda,
  };

  const porBairroFloripa = [...bairrosFlnMap.values()].sort((a, b) => b.inter - a.inter);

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
    porSubtema,
    demografiaResumo,
    oportunidadesOrganicas,
    cruzamentoAgenda,
    porBairroFloripa,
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
