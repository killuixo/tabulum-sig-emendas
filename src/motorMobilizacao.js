// ============================================================================
// motorMobilizacao.js — Motor ÚNICO da Mobilização do Tabulum
//
// O que este arquivo faz (em português simples):
//   1) PADRONIZA: transforma os dois tipos de planilha (cronograma de Florianópolis
//      e ativações do interior) num único modelo, o "registro de mobilização".
//   2) SOBE NA HIERARQUIA: toda ação é encaixada no menor nível que ela informa
//      e também em todos os níveis acima (bairro > distrito > região > município
//      > região de SC > associação). Nada se perde por falta de bairro.
//   3) CONTA UMA VEZ POR NÍVEL: um evento que aconteceu em 2 bairros do mesmo
//      distrito conta 2 nos bairros, mas 1 no distrito.
//   4) FILTRA do mesmo jeito para tudo (período, território, responsável, tipo...).
//      Registros SEM DATA EXATA (planilhas do interior) não são descartados: ficam no
//      período da campanha (ou no período que a própria observação informar, como
//      "Lages na Rua (09/09 a 04/10)") e são sempre marcados como "data estimada".
//   5) RESUMO DOS FILTROS: escreve em linguagem natural o que está sendo mostrado.
//   6) SEPARA O QUE NÃO É O MESMO TIPO DE COISA, sem esconder:
//        - interior de SC: aparece "à parte" (opção de somar nos totais)
//        - bastidores (reunião, costura, preparação de material): "à parte" (opção de somar)
//        - ritmo semanal ("7x/semana"): vira estimativa de total, sempre marcada como estimativa
//
// Regra de ouro: a LISTA-MÃE de bairros (aba APOIO_BAIRROS) manda nos nomes,
// distritos e regiões. O que não casar com ela vira um AVISO de qualidade, nunca
// some em silêncio.
//
// Este arquivo é só cálculo: não desenha nada e não depende de nenhuma tela.
// ============================================================================
import { norm } from './utilitarios.js';

/* ------------------------------ constantes -------------------------------- */

// Níveis do território, do mais detalhado ao mais amplo.
// Florianópolis : bairro > distrito > regiaoAdm > municipio > regiaoSC > associacao
// Interior      : local  >                        municipio > regiaoSC > associacao
export const NIVEIS_TERRITORIAIS = {
  bairro: { rotulo: 'Bairro', plural: 'Bairros' },
  local: { rotulo: 'Local', plural: 'Locais' },
  distrito: { rotulo: 'Distrito', plural: 'Distritos' },
  regiaoAdm: { rotulo: 'Região de Florianópolis', plural: 'Regiões de Florianópolis' },
  municipio: { rotulo: 'Município', plural: 'Municípios' },
  regiaoSC: { rotulo: 'Região de SC', plural: 'Regiões de SC' },
  associacao: { rotulo: 'Associação de municípios', plural: 'Associações de municípios' },
  responsavel: { rotulo: 'Responsável', plural: 'Responsáveis' },
  tipo: { rotulo: 'Tipo de ação', plural: 'Tipos de ação' },
};

// Período da campanha eleitoral. Registros sem data exata são considerados dentro dele.
// (Para outra eleição, basta trocar estas duas datas.)
export const PERIODO_CAMPANHA = { ini: '2026-08-16', fim: '2026-10-04', rotulo: 'campanha de 2026' };

export const FILTROS_MOBILIZACAO_PADRAO = {
  busca: '',
  origem: '', // '' | 'florianopolis' | 'interior'
  dataIni: '', // AAAA-MM-DD
  dataFim: '',
  // O que fazer com registros SEM data exata quando há filtro de período:
  //   'campanha' (padrão) = valem para o período presumido (toda a campanha, ou o que a observação disser)
  //   'excluir'           = só entram registros com data exata
  semData: 'campanha',
  // Interior de SC (planilhas dos articuladores) e bastidores aparecem À PARTE.
  // 'separado' = mostrados em separado (padrão) | 'incluir' = somados aos totais
  interior: 'separado',
  bastidores: 'separado',
  incluirCancelados: false,
  municipio: '',
  regiaoSC: '',
  associacao: '',
  regiaoAdm: '',
  distrito: '',
  bairro: '',
  responsavel: '',
  tipo: '',
};

// Nomes que a Prefeitura usa e a lista-mãe não (ou vice-versa).
// chave = nome normalizado de um lado; valor = nome normalizado da lista-mãe.
const APELIDOS_BAIRRO = {
  JARDIMCAPOEIRAS: 'CAPOEIRASOESTE',
};

// Atividades de "bastidores": preparação e organização, não mobilização de rua.
// Só valem como bastidores quando a ação NÃO informa bairro/distrito/região.
// (Lista editável: são pedaços de palavra, sem acento e em minúsculas.)
export const PALAVRAS_BASTIDORES = [
  'reuni', 'prepara', 'costur', 'compra de', 'retirada', 'organiza', 'restaura',
  'pintura', 'confec', 'montagem', 'planejament', 'pegou material', 'ensaio',
];

const FLORIPA = 'Florianópolis';
const FLORIPA_NORM = 'FLORIANOPOLIS';

/* ------------------------------- utilitários ------------------------------ */

const unicos = (arr) => [...new Set(arr.filter(Boolean))];
const textoLista = (v) =>
  Array.isArray(v) ? v.map((x) => String(x || '').trim()).filter(Boolean) : [];
const ptBr = (a, b) => String(a).localeCompare(String(b), 'pt-BR');

const semAcentoMinusculo = (t) =>
  String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function pareceBastidor(texto) {
  const t = semAcentoMinusculo(texto);
  return PALAVRAS_BASTIDORES.some((p) => t.includes(p));
}

function diasInclusivos(ini, fim) {
  const a = Date.parse(`${ini}T00:00:00Z`);
  const b = Date.parse(`${fim}T00:00:00Z`);
  return Number.isFinite(a) && Number.isFinite(b) && b >= a ? Math.round((b - a) / 86400000) + 1 : 0;
}

function dataBr(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/* --------------------- datas: exata, informada ou presumida ---------------- */

const doisDigitos = (n) => String(n).padStart(2, '0');
function isoValido(ano, mes, dia) {
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  if (d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return '';
  return `${ano}-${doisDigitos(mes)}-${doisDigitos(dia)}`;
}

/**
 * Procura um período escrito em texto livre, como "(09/09 a 04/10)" ou "de 9/9 até 4/10/2026".
 * Devolve { ini, fim } em AAAA-MM-DD ou null. Sem ano no texto, usa o ano da campanha.
 */
export function extrairPeriodoDoTexto(texto, anoPadrao = Number(PERIODO_CAMPANHA.ini.slice(0, 4))) {
  const m = String(texto || '').match(
    /(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\s*(?:a|à|até|ate|-|–|—)\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/i
  );
  if (!m) return null;
  const ano = (v) => (v ? (v.length === 2 ? 2000 + Number(v) : Number(v)) : anoPadrao);
  const ini = isoValido(ano(m[3]), Number(m[2]), Number(m[1]));
  const fim = isoValido(ano(m[6]), Number(m[5]), Number(m[4]));
  if (!ini || !fim || ini > fim) return null;
  return { ini, fim };
}

// "7x/semana", "3x por semana", "5x/sem"  ->  7, 3, 5   (ou 0 se não houver)
export function extrairFrequenciaSemanal(texto) {
  const m = String(texto || '').match(/(\d+)\s*x\s*(?:\/|por)?\s*sem/i);
  return m ? Number(m[1]) : 0;
}

/* --------------------- tabela de referência de Florianópolis -------------- */
// Constrói os "dicionários" a partir da lista-mãe de bairros.
export function montarReferenciaFloripa(bairrosOficiais) {
  const lista = (Array.isArray(bairrosOficiais) ? bairrosOficiais : [])
    .map((b) => ({
      bairro: String(b.bairro || '').trim(),
      regiao: String(b.regiao || '').trim(),
      distrito: String(b.distrito || '').trim(),
    }))
    .filter((b) => b.bairro);

  const porNorm = new Map(); // chave do bairro -> {bairro, regiao, distrito}
  const distritoPorNorm = new Map(); // chave do distrito -> nome oficial
  const regiaoPorNorm = new Map(); // chave da região -> nome oficial
  const regioesDoDistrito = new Map(); // chave do distrito -> Set de nomes de região

  lista.forEach((b) => {
    porNorm.set(norm(b.bairro), b);
    if (b.distrito) {
      distritoPorNorm.set(norm(b.distrito), b.distrito);
      const k = norm(b.distrito);
      if (!regioesDoDistrito.has(k)) regioesDoDistrito.set(k, new Set());
      if (b.regiao) regioesDoDistrito.get(k).add(b.regiao);
    }
    if (b.regiao) regiaoPorNorm.set(norm(b.regiao), b.regiao);
  });

  return { lista, porNorm, distritoPorNorm, regiaoPorNorm, regioesDoDistrito };
}

function acharBairro(ref, nome) {
  const k = norm(nome);
  return ref.porNorm.get(APELIDOS_BAIRRO[k] || k) || null;
}

/* --------------------------- padronização --------------------------------- */

function padronizarAcaoFloripa(a, idx, ref, refSC, periodoCampanha) {
  const avisos = [];
  const bairrosDecl = textoLista(a.bairros);
  const distritosDecl = textoLista(a.distritos);
  const regioesDecl = textoLista(a.regioes);

  const bairros = [];
  let municipio = FLORIPA;
  let marcouForaDeFloripa = false;

  bairrosDecl.forEach((nome) => {
    const k = norm(nome);
    // "Fora de Florianópolis (Palhoça)" -> o município vem entre parênteses.
    const entreParenteses = String(nome).match(/\(([^)]+)\)/);
    if (k.includes('FORADEFLORIANOPOLIS') || k.includes('PALHOCA')) {
      marcouForaDeFloripa = true;
      if (entreParenteses && entreParenteses[1].trim()) municipio = entreParenteses[1].trim();
      else if (k.includes('PALHOCA')) municipio = 'Palhoça';
      return;
    }
    const oficial = acharBairro(ref, nome);
    if (oficial) bairros.push(oficial.bairro);
    else avisos.push({ tipo: 'bairro_desconhecido', valor: nome });
  });

  const bairrosUnicos = unicos(bairros);
  let distritos = [];
  let regioesAdm = [];

  if (bairrosUnicos.length) {
    // A hierarquia vem SEMPRE da lista-mãe, a partir dos bairros reconhecidos.
    municipio = FLORIPA;
    bairrosUnicos.forEach((b) => {
      const o = ref.porNorm.get(norm(b));
      if (o.distrito) distritos.push(o.distrito);
      if (o.regiao) regioesAdm.push(o.regiao);
    });
    distritos = unicos(distritos);
    regioesAdm = unicos(regioesAdm);
    if (marcouForaDeFloripa) avisos.push({ tipo: 'bairros_e_fora_de_floripa', valor: bairrosDecl.join(' / ') });
  } else if (municipio === FLORIPA && !marcouForaDeFloripa) {
    // Sem bairro reconhecido: tenta o distrito; depois a região.
    distritosDecl.forEach((nome) => {
      const oficial = ref.distritoPorNorm.get(norm(nome));
      if (oficial) distritos.push(oficial);
      else avisos.push({ tipo: 'distrito_desconhecido', valor: nome });
    });
    distritos = unicos(distritos);

    if (distritos.length) {
      distritos.forEach((d) => {
        const regs = ref.regioesDoDistrito.get(norm(d));
        if (regs && regs.size === 1) regioesAdm.push([...regs][0]);
        else if (regs && regs.size > 1) avisos.push({ tipo: 'distrito_em_duas_regioes', valor: d });
      });
      regioesAdm = unicos(regioesAdm);
    } else {
      regioesDecl.forEach((nome) => {
        const oficial = ref.regiaoPorNorm.get(norm(nome));
        if (oficial) regioesAdm.push(oficial);
        else avisos.push({ tipo: 'regiao_desconhecida', valor: nome });
      });
      regioesAdm = unicos(regioesAdm);
    }
  } else if (marcouForaDeFloripa && municipio === FLORIPA) {
    municipio = 'Fora de Florianópolis';
  }

  const emFloripa = municipio === FLORIPA;
  const nivel = bairrosUnicos.length ? 'bairro' : distritos.length ? 'distrito' : regioesAdm.length ? 'regiaoAdm' : 'municipio';
  if (emFloripa && nivel === 'municipio' && !bairrosDecl.length && !distritosDecl.length && !regioesDecl.length && !pareceBastidor(a.acao)) {
    avisos.push({ tipo: 'sem_local', valor: '' });
  }

  const status = String(a.status || 'Realizado').trim();
  const cancelado = Boolean(a.cancelado);
  const mk = norm(municipio);
  const categoria = emFloripa && nivel === 'municipio' && pareceBastidor(a.acao) ? 'bastidores' : 'rua';

  return {
    id: `fln-${a.id || idx + 2}`,
    origem: 'florianopolis',
    data: String(a.data || ''),
    periodo: a.data
      ? { ini: String(a.data), fim: String(a.data), tipo: 'data' }
      : { ...periodoCampanha, tipo: 'presumido' },
    dataExata: Boolean(a.data),
    categoria,
    responsavel: String(a.equipe || '').trim(),
    tipo: String(a.acao || '').trim(),
    status,
    cancelado,
    quantidadeEstimada: false,
    quantidade: cancelado ? 0 : 1,
    municipio,
    municipioNorm: mk,
    regiaoSC: (refSC.regiaoSCPorMun && refSC.regiaoSCPorMun.get(mk)) || '',
    associacao: (refSC.associacaoPorMun && refSC.associacaoPorMun.get(mk)) || '',
    regioesAdm: emFloripa ? regioesAdm : [],
    distritos: emFloripa ? distritos : [],
    bairros: emFloripa ? bairrosUnicos : [],
    locais: bairrosDecl,
    locaisTexto: bairrosDecl.join(', '),
    nivel: emFloripa ? nivel : 'municipio',
    observacao: '',
    avisos,
  };
}

function padronizarAtivacaoInterior(item, idx, refSC, periodoCampanha) {
  const avisos = [];
  const locais = textoLista(item.bairros);
  const ativacoes = Math.max(0, Math.round(Number(item.ativacoes) || 0));
  const mk = norm(item.municipio);

  const regiaoSC = (refSC.regiaoSCPorMun && refSC.regiaoSCPorMun.get(mk)) || '';
  if (refSC.regiaoSCPorMun && refSC.regiaoSCPorMun.size && !regiaoSC) {
    avisos.push({ tipo: 'municipio_desconhecido', valor: item.municipio });
  }

  // Sem data exata: usa o período escrito na observação; se não houver, a campanha toda.
  const periodoTexto = extrairPeriodoDoTexto(`${item.observacao || ''} ${item.formaPresenca || ''}`);
  const periodo = periodoTexto
    ? { ...periodoTexto, tipo: 'informado' }
    : { ...periodoCampanha, tipo: 'presumido' };

  // "7x/semana" = 7 ativações POR SEMANA. O total é estimado: ritmo x semanas do período.
  const frequenciaSemanal = extrairFrequenciaSemanal(`${item.observacao || ''} ${item.formaPresenca || ''}`);
  const semanas = Math.max(1, Math.round(diasInclusivos(periodo.ini, periodo.fim) / 7));
  const quantidadeEstimada = frequenciaSemanal > 0;
  const quantidade = quantidadeEstimada ? frequenciaSemanal * semanas : ativacoes;
  if (quantidadeEstimada) {
    avisos.push({
      tipo: 'quantidade_estimada',
      valor: `${item.municipio}: ${frequenciaSemanal} por semana × ${semanas} semanas = ${quantidade} ativações`,
    });
  }

  return {
    id: `int-${item.id || idx + 2}`,
    origem: 'interior',
    data: '', // as planilhas do interior não trazem data exata
    periodo,
    dataExata: false,
    categoria: 'rua',
    frequenciaSemanal,
    quantidadeEstimada,
    quantidadeInformada: ativacoes,
    responsavel: String(item.articulador || 'Equipe').trim(),
    tipo: String(item.formaPresenca || '').trim() || (ativacoes > 0 ? 'Ativações de campanha' : 'Presença'),
    status: 'Realizado',
    cancelado: false,
    quantidade,
    municipio: String(item.municipio || '').trim(),
    municipioNorm: mk,
    regiaoSC,
    associacao: (refSC.associacaoPorMun && refSC.associacaoPorMun.get(mk)) || '',
    regioesAdm: [],
    distritos: [],
    bairros: [],
    locais,
    locaisTexto: String(item.bairrosTexto || locais.join(', ')).trim(),
    nivel: locais.length ? 'local' : 'municipio',
    observacao: String(item.observacao || '').trim(),
    avisos,
  };
}

/**
 * Converte a resposta de /api/mobilizacao no modelo padrão.
 *
 * refSC (opcional): { regiaoSCPorMun: Map(chaveMunicípio -> região),
 *                     associacaoPorMun: Map(chaveMunicípio -> associação) }
 *   — são os mesmos mapas que o módulo eleitoral já tem.
 *
 * Devolve { registros, referencia, qualidade }.
 */
export function padronizarMobilizacao(payload, refSC = {}, opcoes = {}) {
  if (!payload) return null;
  const periodoCampanha = { ...PERIODO_CAMPANHA, ...(opcoes.periodoCampanha || {}) };
  const referencia = montarReferenciaFloripa(payload.bairrosOficiais);

  const registros = [];
  (Array.isArray(payload.acoes) ? payload.acoes : []).forEach((a, i) => {
    registros.push(padronizarAcaoFloripa(a, i, referencia, refSC, periodoCampanha));
  });
  (Array.isArray(payload.ativacoesMunicipios) ? payload.ativacoesMunicipios : []).forEach((it, i) => {
    if (!it || !it.municipio) return;
    registros.push(padronizarAtivacaoInterior(it, i, refSC, periodoCampanha));
  });

  // Resumo de qualidade: o que a equipe precisa corrigir nas planilhas
  const porTipo = new Map();
  registros.forEach((r) =>
    r.avisos.forEach((av) => {
      const chave = `${av.tipo}|${av.valor}`;
      let e = porTipo.get(chave);
      if (!e) {
        e = { tipo: av.tipo, valor: av.valor, ocorrencias: 0, ids: [] };
        porTipo.set(chave, e);
      }
      e.ocorrencias += 1;
      if (e.ids.length < 20) e.ids.push(r.id);
    })
  );

  return {
    registros,
    referencia,
    periodoCampanha,
    qualidade: {
      semDataExata: registros.filter((r) => !r.dataExata).length,
      avisos: [...porTipo.values()].sort((a, b) => b.ocorrencias - a.ocorrencias),
      totalRegistros: registros.length,
      registrosComAviso: registros.filter((r) => r.avisos.length).length,
    },
  };
}

// Textos em linguagem natural para cada tipo de aviso
export const TEXTO_AVISO = {
  bairro_desconhecido: (v) => `Bairro "${v}" não consta na lista-mãe de bairros. Confira a grafia na planilha.`,
  distrito_desconhecido: (v) => `Distrito "${v}" não consta na lista-mãe. Confira a grafia na planilha.`,
  regiao_desconhecida: (v) => `Região "${v}" não consta na lista-mãe. Confira a grafia na planilha.`,
  distrito_em_duas_regioes: (v) =>
    `O distrito "${v}" tem bairros em duas regiões; a ação conta no distrito, mas não foi atribuída a uma região.`,
  bairros_e_fora_de_floripa: () => 'A ação cita bairros de Florianópolis e também locais fora dela; só a parte de Florianópolis foi contada.',
  sem_local: () => 'A ação não informa bairro, distrito nem região; foi contada apenas em Florianópolis.',
  quantidade_estimada: (v) =>
    `Estimativa: ${v}. A planilha informa o ritmo por semana; o total foi calculado multiplicando pelas semanas do período.`,
  municipio_desconhecido: (v) => `Município "${v}" não foi reconhecido na lista de municípios de SC.`,
};

/* -------------------------------- filtros --------------------------------- */

const contem = (lista, valor) => {
  const k = norm(valor);
  return lista.some((x) => norm(x) === k);
};

/**
 * Aplica os filtros universais. Devolve { registros, info }.
 * info traz o que ficou de fora e por quê, para o resumo dos filtros.
 */
export function filtrarRegistros(registros, filtros = {}) {
  const f = { ...FILTROS_MOBILIZACAO_PADRAO, ...filtros };
  const buscaNorm = norm(f.busca);
  const temPeriodo = Boolean(f.dataIni || f.dataFim);
  const separados = { interior: [], bastidores: [] };
  const info = {
    total: registros.length,
    mostrados: 0,
    interiorSeparado: { registros: 0, quantidade: 0 },
    bastidoresSeparados: { registros: 0 },
    ocultosCancelados: 0,
    ocultosSemData: 0, // só quando semData = 'excluir'
    comDataEstimada: 0, // entraram no filtro de período por estimativa (sem data exata)
  };

  const saida = registros.filter((r) => {
    if (f.origem && r.origem !== f.origem) return false;

    if (r.cancelado && !f.incluirCancelados) {
      info.ocultosCancelados += 1;
      return false;
    }

    if (temPeriodo) {
      if (r.dataExata) {
        if (f.dataIni && r.data < f.dataIni) return false;
        if (f.dataFim && r.data > f.dataFim) return false;
      } else if (f.semData === 'excluir') {
        info.ocultosSemData += 1;
        return false;
      } else {
        // Sem data exata: entra se o período dele (informado ou da campanha) tocar o filtro.
        if (f.dataIni && r.periodo.fim < f.dataIni) return false;
        if (f.dataFim && r.periodo.ini > f.dataFim) return false;
        info.comDataEstimada += 1;
      }
    }

    if (f.municipio && r.municipioNorm !== norm(f.municipio)) return false;
    if (f.regiaoSC && norm(r.regiaoSC) !== norm(f.regiaoSC)) return false;
    if (f.associacao && norm(r.associacao) !== norm(f.associacao)) return false;
    if (f.regiaoAdm && !contem(r.regioesAdm, f.regiaoAdm)) return false;
    if (f.distrito && !contem(r.distritos, f.distrito)) return false;
    if (f.bairro && !contem(r.bairros, f.bairro)) return false;
    if (f.responsavel && norm(r.responsavel) !== norm(f.responsavel)) return false;
    if (f.tipo && norm(r.tipo) !== norm(f.tipo)) return false;

    // (a busca é aplicada abaixo; a separação é feita DEPOIS de todos os filtros)
    if (buscaNorm) {
      const texto = norm(
        [r.responsavel, r.tipo, r.municipio, r.regiaoSC, r.associacao, r.regioesAdm.join(' '), r.distritos.join(' '),
          r.bairros.join(' '), r.locaisTexto, r.observacao].join(' ')
      );
      if (!texto.includes(buscaNorm)) return false;
    }
    return true;
  });

  // Separação: interior e bastidores ficam à parte, a menos que o usuário peça para somar
  // (ou que ele esteja olhando só para o interior).
  const principais = [];
  saida.forEach((r) => {
    if (r.categoria === 'bastidores' && f.bastidores !== 'incluir') {
      separados.bastidores.push(r);
      info.bastidoresSeparados.registros += 1;
    } else if (r.origem === 'interior' && f.interior !== 'incluir' && f.origem !== 'interior') {
      separados.interior.push(r);
      info.interiorSeparado.registros += 1;
      info.interiorSeparado.quantidade += r.quantidade;
    } else {
      principais.push(r);
    }
  });

  info.mostrados = principais.length;
  // Só conta como "data estimada" o que realmente entrou nos totais
  info.comDataEstimada = temPeriodo ? principais.filter((r) => !r.dataExata).length : 0;
  return { registros: principais, separados, info };
}

/* ------------------------- contagem por nível ----------------------------- */

// Quais "unidades" do nível o registro toca? Ex.: no nível 'distrito', um registro
// com 2 bairros do mesmo distrito toca 1 unidade (por isso conta 1 vez só).
function unidadesNoNivel(r, nivel) {
  switch (nivel) {
    case 'bairro':
      return r.bairros.map((n) => ({ chave: norm(n), nome: n }));
    case 'local':
      return r.locais.map((n) => ({ chave: `${r.municipioNorm}|${norm(n)}`, nome: n, municipio: r.municipio }));
    case 'distrito':
      return r.distritos.map((n) => ({ chave: norm(n), nome: n }));
    case 'regiaoAdm':
      return r.regioesAdm.map((n) => ({ chave: norm(n), nome: n }));
    case 'municipio':
      return r.municipio ? [{ chave: r.municipioNorm, nome: r.municipio }] : [];
    case 'regiaoSC':
      return r.regiaoSC ? [{ chave: norm(r.regiaoSC), nome: r.regiaoSC }] : [];
    case 'associacao':
      return r.associacao ? [{ chave: norm(r.associacao), nome: r.associacao }] : [];
    case 'responsavel':
      return [{ chave: norm(r.responsavel) || 'SEMRESPONSAVEL', nome: r.responsavel || 'Sem responsável' }];
    case 'tipo':
      return [{ chave: norm(r.tipo) || 'SEMTIPO', nome: r.tipo || 'Sem tipo' }];
    default:
      return [];
  }
}

/**
 * Agrupa os registros por nível. Cada registro conta UMA vez em cada unidade.
 *
 * Cada grupo traz:
 *   registros      quantos registros distintos tocam a unidade (cancelados ficam de fora)
 *   quantidade     soma do campo "quantidade" desses registros (ações; ativações no interior)
 *   compartilhados quantos desses registros também tocam outras unidades do mesmo nível
 *   canceladas, dias, primeiraData, ultimaData, responsaveis, tipos, municipios
 *
 * semDetalhe: registros que valem para o filtro atual mas não chegam a este nível
 * (por exemplo, ações marcadas só com a região, quando se pede o nível "bairro").
 */
export function agruparPorNivel(registros, nivel) {
  const grupos = new Map();
  const semDetalhe = { registros: 0, quantidade: 0 };

  registros.forEach((r) => {
    const unidades = unidadesNoNivel(r, nivel);

    if (r.cancelado) {
      unidades.forEach((u) => {
        const g = obterGrupo(grupos, u);
        g.canceladas += 1;
      });
      return;
    }

    if (!unidades.length) {
      semDetalhe.registros += 1;
      semDetalhe.quantidade += r.quantidade;
      return;
    }

    unidades.forEach((u) => {
      const g = obterGrupo(grupos, u);
      g.registros += 1;
      g.quantidade += r.quantidade;
      if (unidades.length > 1) g.compartilhados += 1;
      if (r.data) {
        g.diasSet.add(r.data);
        if (!g.primeiraData || r.data < g.primeiraData) g.primeiraData = r.data;
        if (!g.ultimaData || r.data > g.ultimaData) g.ultimaData = r.data;
      }
      if (r.responsavel) g.responsaveisSet.add(r.responsavel);
      if (r.tipo) g.tipos.set(r.tipo, (g.tipos.get(r.tipo) || 0) + 1);
      if (r.municipio) g.municipiosSet.add(r.municipio);
    });
  });

  const lista = [...grupos.values()]
    .map((g) => ({
      chave: g.chave,
      nome: g.nome,
      municipio: g.municipio || '',
      registros: g.registros,
      quantidade: g.quantidade,
      compartilhados: g.compartilhados,
      canceladas: g.canceladas,
      dias: g.diasSet.size,
      primeiraData: g.primeiraData,
      ultimaData: g.ultimaData,
      responsaveis: [...g.responsaveisSet].sort(ptBr),
      tipos: [...g.tipos.entries()].sort((a, b) => b[1] - a[1]).map(([nome, qtd]) => ({ nome, qtd })),
      municipios: [...g.municipiosSet].sort(ptBr),
    }))
    .sort((a, b) => b.registros - a.registros || ptBr(a.nome, b.nome));

  return { grupos: lista, porChave: new Map(lista.map((g) => [g.chave, g])), semDetalhe };
}

function obterGrupo(grupos, u) {
  let g = grupos.get(u.chave);
  if (!g) {
    g = {
      chave: u.chave,
      nome: u.nome,
      municipio: u.municipio || '',
      registros: 0,
      quantidade: 0,
      compartilhados: 0,
      canceladas: 0,
      diasSet: new Set(),
      primeiraData: '',
      ultimaData: '',
      responsaveisSet: new Set(),
      tipos: new Map(),
      municipiosSet: new Set(),
    };
    grupos.set(u.chave, g);
  }
  return g;
}

/**
 * Totais gerais dos registros (sem dupla contagem): cada registro conta uma vez.
 */
export function totaisGerais(registros) {
  const ativos = registros.filter((r) => !r.cancelado);
  const dias = new Set(ativos.map((r) => r.data).filter(Boolean));
  const fln = ativos.filter((r) => r.origem === 'florianopolis');
  const int = ativos.filter((r) => r.origem === 'interior');
  return {
    registros: ativos.length,
    quantidade: ativos.reduce((s, r) => s + r.quantidade, 0),
    canceladas: registros.length - ativos.length,
    semDataExata: ativos.filter((r) => !r.dataExata).length,
    bastidores: ativos.filter((r) => r.categoria === 'bastidores').length,
    estimadas: ativos.filter((r) => r.quantidadeEstimada).length,
    diasDeRua: dias.size,
    florianopolis: { registros: fln.length, quantidade: fln.reduce((s, r) => s + r.quantidade, 0) },
    interior: {
      registros: int.length,
      quantidade: int.reduce((s, r) => s + r.quantidade, 0),
      municipios: new Set(int.map((r) => r.municipioNorm)).size,
    },
    // Quantas "presenças" em bairros (um evento em 3 bairros = 3 presenças)
    presencasEmBairros: fln.reduce((s, r) => s + r.bairros.length, 0),
  };
}

/* --------------------- resumo dos filtros em linguagem natural ------------- */

/**
 * Descreve em português o que está sendo mostrado.
 * Devolve { frase, itens, notas } onde:
 *   frase  texto corrido para mostrar no topo da tela
 *   itens  lista de filtros ativos ({ chave, rotulo, valor }) — viram "etiquetas" com X para limpar
 *   notas  avisos sobre o que ficou de fora (cancelados, sem data)
 */
export function resumoDosFiltros(filtros = {}, info = null) {
  const f = { ...FILTROS_MOBILIZACAO_PADRAO, ...filtros };
  const itens = [];
  const add = (chave, rotulo, valor) => valor && itens.push({ chave, rotulo, valor });

  if (f.origem) add('origem', 'Onde', f.origem === 'florianopolis' ? 'Florianópolis' : 'Interior de SC');
  if (f.dataIni || f.dataFim) {
    const a = dataBr(f.dataIni);
    const b = dataBr(f.dataFim);
    add('periodo', 'Período', a && b ? `${a} a ${b}` : a ? `a partir de ${a}` : `até ${b}`);
  }
  add('associacao', 'Associação', f.associacao);
  add('regiaoSC', 'Região de SC', f.regiaoSC);
  add('municipio', 'Município', f.municipio);
  add('regiaoAdm', 'Região de Florianópolis', f.regiaoAdm);
  add('distrito', 'Distrito', f.distrito);
  add('bairro', 'Bairro', f.bairro);
  add('responsavel', 'Responsável', f.responsavel);
  add('tipo', 'Tipo de ação', f.tipo);
  add('busca', 'Busca', f.busca ? `"${f.busca}"` : '');
  if (f.incluirCancelados) add('incluirCancelados', 'Canceladas', 'incluídas');

  const partes = [];
  const onde = [];
  if (f.bairro) onde.push(`no bairro ${f.bairro}`);
  else if (f.distrito) onde.push(`no distrito ${f.distrito}`);
  else if (f.regiaoAdm) onde.push(`na região ${f.regiaoAdm} de Florianópolis`);
  if (f.municipio) onde.push(`em ${f.municipio}`);
  else if (f.regiaoSC) onde.push(`na região ${f.regiaoSC}`);
  else if (f.associacao) onde.push(`na associação ${f.associacao}`);
  if (f.origem === 'florianopolis' && !onde.length) onde.push('em Florianópolis');
  if (f.origem === 'interior' && !onde.length) onde.push('no interior de SC');

  if (f.dataIni || f.dataFim) {
    const a = dataBr(f.dataIni);
    const b = dataBr(f.dataFim);
    partes.push(a && b ? `entre ${a} e ${b}` : a ? `a partir de ${a}` : `até ${b}`);
  }
  if (onde.length) partes.push(onde.join(', '));
  if (f.responsavel) partes.push(`feitas por ${f.responsavel}`);
  if (f.tipo) partes.push(`do tipo ${f.tipo}`);
  if (f.busca) partes.push(`que mencionam "${f.busca}"`);

  const n = info ? info.mostrados : null;
  const contagem = n === null ? '' : `${n} ${n === 1 ? 'registro' : 'registros'} de `;
  const situacao = f.incluirCancelados ? ' (incluindo as canceladas)' : ' realizada';
  let frase = `Mostrando ${contagem}mobilização${situacao}`;
  frase += partes.length ? `, ${partes.join(', ')}.` : ', sem nenhum filtro de data ou de território.';

  const notas = [];
  if (info && info.interiorSeparado && info.interiorSeparado.registros > 0 && f.interior !== 'incluir') {
    const n = info.interiorSeparado.registros;
    const q = info.interiorSeparado.quantidade;
    notas.push(
      `À parte: ${n} ${n === 1 ? 'registro' : 'registros'} do interior de SC (${q} ${q === 1 ? 'ativação' : 'ativações'}), sem data exata. Marque "somar o interior" para incluí-los nos totais.`
    );
  }
  if (info && info.bastidoresSeparados && info.bastidoresSeparados.registros > 0 && f.bastidores !== 'incluir') {
    const n = info.bastidoresSeparados.registros;
    notas.push(
      `À parte: ${n} ${n === 1 ? 'atividade de bastidores' : 'atividades de bastidores'} (reunião, preparação de material etc.), que não é mobilização de rua. Marque "contar bastidores" para somá-las.`
    );
  }
  if (info && info.comDataEstimada > 0) {
    const n = info.comDataEstimada;
    notas.push(
      `${n} ${n === 1 ? 'registro não tem' : 'registros não têm'} data exata (planilhas do interior): ${n === 1 ? 'foi considerado' : 'foram considerados'} dentro do período da campanha, ou do período informado na observação.`
    );
  }
  if (info && info.ocultosSemData > 0) {
    const n = info.ocultosSemData;
    notas.push(`${n} ${n === 1 ? 'registro sem data exata ficou' : 'registros sem data exata ficaram'} de fora porque você pediu só datas exatas.`);
  }
  if (info && info.ocultosCancelados > 0 && !f.incluirCancelados) {
    const n = info.ocultosCancelados;
    notas.push(`${n} ${n === 1 ? 'ação cancelada não entra' : 'ações canceladas não entram'} na conta.`);
  }

  return { frase, itens, notas };
}
