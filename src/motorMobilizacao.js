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

/**
 * Quantidade de ativações de um registro do interior.
 *  - Sem ritmo semanal: vale o número informado.
 *  - Com ritmo ("7x/semana"): total ESTIMADO = ritmo × semanas do período (informado na
 *    observação, ou a campanha toda). O número original é preservado em "informada".
 */
export function estimarQuantidadeInterior(item, periodoCampanha = PERIODO_CAMPANHA) {
  const informada = Math.max(0, Math.round(Number(item.ativacoes) || 0));
  const texto = `${item.observacao || ''} ${item.formaPresenca || ''}`;
  const periodoTexto = extrairPeriodoDoTexto(texto);
  const periodo = periodoTexto ? { ...periodoTexto, tipo: 'informado' } : { ...periodoCampanha, tipo: 'presumido' };
  const ritmo = extrairFrequenciaSemanal(texto);
  const semanas = Math.max(1, Math.round(diasInclusivos(periodo.ini, periodo.fim) / 7));
  const estimada = ritmo > 0;
  return { quantidade: estimada ? ritmo * semanas : informada, informada, estimada, ritmo, semanas, periodo };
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

  // Sem data exata: período da observação ou campanha toda; ritmo semanal vira estimativa.
  const est = estimarQuantidadeInterior(item, periodoCampanha);
  const periodo = est.periodo;
  const frequenciaSemanal = est.ritmo;
  const quantidadeEstimada = est.estimada;
  const quantidade = est.quantidade;
  if (quantidadeEstimada) {
    avisos.push({
      tipo: 'quantidade_estimada',
      valor: `${item.municipio}: ${frequenciaSemanal} por semana × ${est.semanas} semanas = ${quantidade} ativações`,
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

  return { frase, itens, notas, partes };
}

/* ===========================================================================
   ADAPTADORES PARA AS TELAS DE FLORIANÓPOLIS
   As telas antigas esperam resultados num formato específico. Estas funções
   calculam tudo com o motor novo e devolvem NESSE MESMO formato, para que
   painel, aba Mobilização e fichas mostrem sempre os mesmos números.
   =========================================================================== */

// Padroniza uma vez só por pacote de dados (evita recalcular a cada clique).
const CACHE_PADRONIZADO = new WeakMap();
export function padronizarComCache(payload, refSC = {}, opcoes = {}) {
  if (!payload || typeof payload !== 'object') return null;
  const fallback = Array.isArray(opcoes.bairrosFallback) ? opcoes.bairrosFallback : [];
  // Se antes o pacote foi padronizado SEM as regiões de SC e agora elas chegaram, refaz.
  const temRef = Boolean(refSC && refSC.regiaoSCPorMun && refSC.regiaoSCPorMun.size);
  let c = CACHE_PADRONIZADO.get(payload);
  if (!c || (temRef && !c.comRef)) {
    const base =
      Array.isArray(payload.bairrosOficiais) && payload.bairrosOficiais.length
        ? payload
        : { ...payload, bairrosOficiais: fallback };
    c = { P: padronizarMobilizacao(base, refSC || {}, opcoes), originais: null, comRef: temRef };
    CACHE_PADRONIZADO.set(payload, c);
  }
  if (!c.originais) {
    c.originais = new Map((Array.isArray(payload.acoes) ? payload.acoes : []).map((a, i) => [`fln-${a.id || i + 2}`, a]));
  }
  return c;
}

const maisFrequente = (contagem) => {
  let melhor = '';
  let qtd = 0;
  contagem.forEach((q, nome) => {
    if (q > qtd) {
      qtd = q;
      melhor = nome;
    }
  });
  return melhor;
};

/**
 * Resumo de Florianópolis para a aba Mobilização e para as fichas.
 * Mesmos nomes de campos do cálculo antigo (porBairro, porDistrito, porRegiao, porEquipe,
 * bairrosSemAcao, resumo, acoesFiltradas), com números calculados pelo motor novo.
 *
 * filtros (nomes antigos): busca, regiao, distrito, bairro, equipe, dataIni, dataFim,
 *   incluirCancelados, e NOVO: bastidores (true = contar bastidores junto).
 */
export function calcularResumoFloripa({ mobilizacao, leads, votosBairros, filtros = {}, bairrosFallback = [] }) {
  if (!mobilizacao) return null;
  const cache = padronizarComCache(mobilizacao, {}, { bairrosFallback });
  if (!cache) return null;
  const { P, originais } = cache;

  const fEngine = {
    origem: 'florianopolis',
    busca: filtros.busca || '',
    regiaoAdm: filtros.regiao || '',
    distrito: filtros.distrito || '',
    bairro: filtros.bairro || '',
    responsavel: filtros.equipe || '',
    dataIni: filtros.dataIni || '',
    dataFim: filtros.dataFim || '',
    incluirCancelados: Boolean(filtros.incluirCancelados),
    bastidores: filtros.bastidores ? 'incluir' : 'separado',
    interior: 'incluir',
  };
  const r = filtrarRegistros(P.registros, fEngine);
  const principais = r.registros;
  const bastidoresAparte = r.separados.bastidores;
  const resumoFiltros = resumoDosFiltros(fEngine, r.info);

  const ativos = principais.filter((x) => !x.cancelado);
  const buscaNorm = norm(filtros.busca);

  // Lista para o "Cronograma completo": tudo o que casa com os filtros, inclusive bastidores
  const ordem = new Map([...originais.keys()].map((k, i) => [k, i]));
  const acoesFiltradas = [...principais, ...bastidoresAparte]
    .sort((a, b) => (ordem.get(a.id) ?? 0) - (ordem.get(b.id) ?? 0))
    .map((x) => ({ ...(originais.get(x.id) || {}), categoria: x.categoria, nivel: x.nivel }));

  // Leads e votos por bairro (igual ao cálculo antigo)
  const leadsPorBairro = new Map();
  if (leads && Array.isArray(leads.grupos)) {
    leads.grupos.forEach((g) => {
      if (g.norm !== 'FLORIANOPOLIS' || !g.bairro) return;
      const kb = norm(g.bairro);
      if (kb) leadsPorBairro.set(kb, (leadsPorBairro.get(kb) || 0) + (Number(g.qtd) || 0));
    });
  }
  const votosMap = votosBairros instanceof Map ? votosBairros : null;
  const temVotosBairro = Boolean(votosMap && votosMap.size > 0);

  const gBairro = agruparPorNivel(principais, 'bairro').porChave;
  const gDistrito = agruparPorNivel(principais, 'distrito').porChave;
  const gRegiao = agruparPorNivel(principais, 'regiaoAdm').porChave;
  const gEquipe = agruparPorNivel(principais, 'responsavel').grupos;

  // Lista de bairros: sempre a lista-mãe (aba APOIO_BAIRROS)
  const oficiais = P.referencia.lista.map((b) => ({ ...b, norm: norm(b.bairro) }));
  const porBairroTodos = oficiais
    .filter((b) => {
      if (filtros.regiao && b.regiao !== filtros.regiao) return false;
      if (filtros.distrito && b.distrito !== filtros.distrito) return false;
      if (filtros.bairro && b.bairro !== filtros.bairro) return false;
      return true;
    })
    .map((b) => {
      const g = gBairro.get(b.norm);
      const vb = votosMap ? votosMap.get(b.norm) : null;
      return {
        norm: b.norm,
        bairro: b.bairro,
        distrito: b.distrito,
        regiao: b.regiao,
        acoes: g ? g.registros : 0,
        canceladas: g ? g.canceladas : 0,
        dias: g ? g.dias : 0,
        equipesQtd: g ? g.responsaveis.length : 0,
        equipesLista: g ? g.responsaveis.join(', ') : '',
        primeiraData: g ? g.primeiraData : '',
        ultimaData: g ? g.ultimaData : '',
        leads: leadsPorBairro.get(b.norm) || 0,
        vBase: vb ? vb.vBase || 0 : null,
        vComp: vb ? vb.vComp || 0 : null,
        delta: vb ? (vb.vComp || 0) - (vb.vBase || 0) : null,
        deltaPct: vb && vb.vBase > 0 ? (((vb.vComp || 0) - (vb.vBase || 0)) / vb.vBase) * 100 : null,
      };
    });

  const porBairro = porBairroTodos
    .filter((b) => !buscaNorm || norm(`${b.bairro} ${b.distrito} ${b.regiao} ${b.equipesLista}`).includes(buscaNorm))
    .sort((a, b) => b.acoes - a.acoes || b.leads - a.leads || ptBr(a.bairro, b.bairro));

  // Distritos e regiões: o número de AÇÕES vem do motor (cada evento 1x; inclui ações
  // registradas só até o distrito/região). Cobertura, leads e votos vêm dos bairros.
  const montarGrupo = (campo, mapaMotor, extra) => {
    const m = new Map();
    porBairro.forEach((b) => {
      const k = b[campo] || (campo === 'distrito' ? 'Sem distrito' : 'Sem região');
      let g = m.get(k);
      if (!g) {
        const gm = mapaMotor.get(norm(k));
        g = {
          [campo]: k,
          ...(campo === 'distrito' ? { regiao: b.regiao } : {}),
          bairrosTotal: 0,
          bairrosAtendidos: 0,
          acoes: gm ? gm.registros : 0,
          canceladas: gm ? gm.canceladas : 0,
          leads: 0,
          vBase: 0,
          vComp: 0,
        };
        m.set(k, g);
      }
      g.bairrosTotal += 1;
      if (b.acoes > 0) g.bairrosAtendidos += 1;
      g.leads += b.leads;
      if (b.vBase !== null) g.vBase += b.vBase;
      if (b.vComp !== null) g.vComp += b.vComp;
    });
    return [...m.values()]
      .map((g) => ({
        ...g,
        cobertura: g.bairrosTotal > 0 ? (g.bairrosAtendidos / g.bairrosTotal) * 100 : 0,
        delta: temVotosBairro ? g.vComp - g.vBase : null,
        ...extra(g),
      }))
      .sort((a, b) => b.acoes - a.acoes);
  };

  const porDistrito = montarGrupo('distrito', gDistrito, () => ({}));
  const totalEventos = ativos.length;
  const porRegiao = montarGrupo('regiao', gRegiao, (g) => ({
    shareAcoes: totalEventos > 0 ? (g.acoes / totalEventos) * 100 : 0,
  }));

  // Equipes
  const porEquipe = gEquipe
    .map((g) => {
      const doTime = principais.filter((x) => (x.responsavel || 'Sem responsável') === g.nome);
      const bairros = new Set();
      const regs = new Map();
      doTime.forEach((x) => {
        if (x.cancelado) return;
        x.bairros.forEach((b) => bairros.add(b));
        x.regioesAdm.forEach((rg) => regs.set(rg, (regs.get(rg) || 0) + 1));
      });
      return {
        equipe: g.nome,
        acoes: g.registros,
        canceladas: g.canceladas,
        dias: g.dias,
        bairrosQtd: bairros.size,
        regiaoPrincipal: maisFrequente(regs) || '—',
      };
    })
    .sort((a, b) => b.acoes - a.acoes);

  const bairrosAtendidos = porBairro.filter((b) => b.acoes > 0).length;
  const passagensBairro = porBairro.reduce((s, b) => s + b.acoes, 0);
  const semBairroNoMunicipio = ativos.filter((x) => x.municipio === FLORIPA && x.nivel !== 'bairro').length;

  return {
    acoesFiltradas,
    porBairro,
    porDistrito,
    porRegiao,
    porEquipe,
    bairrosSemAcao: porBairro.filter((b) => b.acoes === 0),
    temVotosBairro,
    resumoFiltros,
    qualidade: P.qualidade,
    resumo: {
      totalLinhas: acoesFiltradas.length,
      realizadas: ativos.length,
      canceladas: principais.length - ativos.length + bastidoresAparte.filter((x) => x.cancelado).length,
      passagensBairro,
      diasAtivos: new Set(ativos.map((x) => x.data).filter(Boolean)).size,
      bairrosTotal: porBairro.length,
      bairrosAtendidos,
      coberturaBairros: porBairro.length > 0 ? (bairrosAtendidos / porBairro.length) * 100 : 0,
      acoesSemBairro: semBairroNoMunicipio,
      acoesForaFloripa: ativos.filter((x) => x.municipio !== FLORIPA).length,
      bastidoresAparte: bastidoresAparte.filter((x) => !x.cancelado).length,
      bastidoresContados: Boolean(filtros.bastidores),
    },
  };
}

/**
 * Mobilização para o PAINEL de Florianópolis (mapa e fichas de bairro).
 * Devolve, por bairro, o mesmo formato que o painel já usava ({ qtd, diasSet, equipesSet,
 * ultimaData, lista }) e, de quebra, os totais corretos por distrito e por região.
 */
export function mobilizacaoParaPainel(mobilizacao, { dataIni = '', dataFim = '', incluirCancelados = false, equipes = null, bairrosFallback = [] } = {}) {
  const vazio = { porBairro: new Map(), porRegiao: new Map(), porDistrito: new Map(), eventosDistintos: 0, presencas: 0, acoesFiltradas: [] };
  if (!mobilizacao) return vazio;
  const cache = padronizarComCache(mobilizacao, {}, { bairrosFallback });
  if (!cache) return vazio;
  const { P, originais } = cache;

  const r = filtrarRegistros(P.registros, {
    origem: 'florianopolis', dataIni, dataFim, incluirCancelados, bastidores: 'separado', interior: 'incluir',
  });
  const eqSet = equipes && equipes.size ? equipes : null;
  const principais = r.registros.filter((x) => !eqSet || eqSet.has(x.responsavel));

  const porBairro = new Map();
  const porRegiao = new Map();
  const porDistrito = new Map();
  let presencas = 0;

  principais.forEach((x) => {
    const original = originais.get(x.id) || null;
    x.bairros.forEach((nome) => {
      const kb = norm(nome);
      let g = porBairro.get(kb);
      if (!g) {
        g = { qtd: 0, diasSet: new Set(), equipesSet: new Set(), ultimaData: '', lista: [] };
        porBairro.set(kb, g);
      }
      g.qtd += 1;
      presencas += 1;
      if (x.data) {
        g.diasSet.add(x.data);
        if (!g.ultimaData || x.data > g.ultimaData) g.ultimaData = x.data;
      }
      if (x.responsavel) g.equipesSet.add(x.responsavel);
      if (original) g.lista.push(original);
    });
    x.distritos.forEach((d) => porDistrito.set(norm(d), (porDistrito.get(norm(d)) || 0) + 1));
    x.regioesAdm.forEach((rg) => porRegiao.set(norm(rg), (porRegiao.get(norm(rg)) || 0) + 1));
  });

  return {
    porBairro,
    porRegiao,
    porDistrito,
    eventosDistintos: principais.length,
    presencas,
    acoesFiltradas: principais.map((x) => originais.get(x.id)).filter(Boolean),
  };
}

/* ===========================================================================
   ADAPTADORES PARA A ABA INTERIOR E PARA A FAIXA DE TOTAIS
   =========================================================================== */

const fmtNum = (n) => Number(n || 0).toLocaleString('pt-BR');
const listaComE = (arr) => (arr.length <= 1 ? arr.join('') : `${arr.slice(0, -1).join(', ')} e ${arr[arr.length - 1]}`);

function refDoEleitoral(eleitoral) {
  return {
    regiaoSCPorMun: eleitoral && eleitoral.regiaoPorChave instanceof Map ? eleitoral.regiaoPorChave : new Map(),
    associacaoPorMun: eleitoral && eleitoral.associacaoPorChave instanceof Map ? eleitoral.associacaoPorChave : new Map(),
  };
}

/**
 * Resumo em português para a aba Interior: o que está sendo mostrado, as etiquetas
 * de filtro e as notas sobre estimativas e datas.
 * filtros (nomes da tela): busca, regiao, associacao, articulador, municipio, formaPresenca.
 */
export function resumoInteriorTela({ mobilizacao, eleitoral = null, filtros = {} }) {
  const ref = refDoEleitoral(eleitoral);
  const c = padronizarComCache(mobilizacao, ref);
  if (!c) return null;
  const fEngine = {
    origem: 'interior',
    busca: filtros.busca || '',
    regiaoSC: filtros.regiao || '',
    associacao: filtros.associacao || '',
    municipio: filtros.municipio || '',
    responsavel: filtros.articulador || '',
    tipo: filtros.formaPresenca || '',
    interior: 'incluir',
  };
  const r = filtrarRegistros(c.P.registros, fEngine);
  const regs = r.registros;
  const ativacoes = regs.reduce((s, x) => s + x.quantidade, 0);
  const municipios = new Set(regs.map((x) => x.municipioNorm)).size;
  const base = resumoDosFiltros(fEngine, r.info);

  const frase =
    `Mostrando ${fmtNum(ativacoes)} ${ativacoes === 1 ? 'ativação' : 'ativações'} em ${fmtNum(municipios)} ` +
    `${municipios === 1 ? 'município' : 'municípios'} (${fmtNum(regs.length)} ${regs.length === 1 ? 'registro' : 'registros'} dos articuladores)` +
    (base.partes.length ? `, ${base.partes.join(', ')}.` : ', sem nenhum filtro.');

  const notas = [];
  const estimadas = regs.filter((x) => x.quantidadeEstimada);
  if (estimadas.length) {
    const detalhe = estimadas.map((x) => `${x.municipio} (${x.frequenciaSemanal} por semana → ${fmtNum(x.quantidade)})`);
    notas.push(
      `Total estimado pelo ritmo semanal informado na planilha: ${listaComE(detalhe)}. A conta é ritmo × semanas do período. O número original fica guardado em cada registro.`
    );
  }
  const informados = regs.filter((x) => x.periodo.tipo === 'informado');
  const semDataExata = regs.filter((x) => !x.dataExata).length;
  if (semDataExata) {
    const pc = c.P.periodoCampanha;
    const inf = informados.length
      ? `, exceto ${listaComE(informados.map((x) => `${x.municipio} (${dataBr(x.periodo.ini).slice(0, 5)} a ${dataBr(x.periodo.fim).slice(0, 5)})`))}, que ${informados.length === 1 ? 'tem' : 'têm'} período na observação`
      : '';
    notas.push(
      `As planilhas do interior não têm data exata: os registros foram considerados dentro da ${pc.rotulo} (${dataBr(pc.ini)} a ${dataBr(pc.fim)})${inf}.`
    );
  }

  return {
    frase,
    itens: base.itens.filter((it) => it.chave !== 'origem'),
    notas,
    ativacoes,
    ativacoesInformadas: regs.reduce((s, x) => s + (x.quantidadeInformada ?? x.quantidade), 0),
    municipiosComEstimativa: estimadas.length,
  };
}

/**
 * Faixa de totais do módulo (sem filtros): Florianópolis, interior e bastidores,
 * cada um no seu lugar, mais o total em três versões.
 */
export function faixaDeTotais(mobilizacao, eleitoral = null) {
  const c = padronizarComCache(mobilizacao, refDoEleitoral(eleitoral));
  if (!c) return null;
  const todos = c.P.registros.filter((r) => !r.cancelado);
  const fln = todos.filter((r) => r.origem === 'florianopolis');
  const rua = fln.filter((r) => r.categoria !== 'bastidores');
  const bastidores = fln.filter((r) => r.categoria === 'bastidores');
  const int = todos.filter((r) => r.origem === 'interior');
  const estimadas = int.filter((r) => r.quantidadeEstimada);
  const ativacoes = int.reduce((s, r) => s + r.quantidade, 0);
  return {
    florianopolis: {
      acoes: rua.length,
      presencas: rua.reduce((s, r) => s + r.bairros.length, 0),
      bairros: new Set(rua.flatMap((r) => r.bairros)).size,
    },
    bastidores: bastidores.length,
    interior: {
      ativacoes,
      registros: int.length,
      municipios: new Set(int.map((r) => r.municipioNorm)).size,
      municipiosComEstimativa: estimadas.length,
      ativacoesPorEstimativa: estimadas.reduce((s, r) => s + r.quantidade, 0),
    },
    totais: {
      ruaFloripa: rua.length,
      comInterior: rua.length + ativacoes,
      comTudo: rua.length + ativacoes + bastidores.length,
    },
  };
}

/* ===========================================================================
   LEITURA DO TEXTO DAS AÇÕES DE FLORIANÓPOLIS
   O texto da coluna "ação" é livre: costuma trazer o LOCAL e o HORÁRIO, como
   "Esquina Democrática (10h às 16h)" ou "Feira do Pântano do Sul 07h30 - 12h30".
   =========================================================================== */

const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const HORA = '(\\d{1,2})(?:\\s*h\\s*(\\d{2})?|:(\\d{2}))?';
// "10h as 16h", "07h30 - 12h30", "8~12h", "14 - 18hs"
const RE_HORARIO = new RegExp(`(?:^|[^\\d:])${HORA}\\s*(?:as|a|-|–|~|ate)\\s*${HORA}\\s*(?:hs|horas|h)?(?![\\d:])`, 'g');
// "14h18h" (sem separador)
const RE_HORARIO_COLADO = /(?:^|[^\d:])(\d{1,2})h(\d{1,2})h(?!\d)/g;

/**
 * Horas de uma ação, lidas do texto. Devolve número de horas ou null se não houver
 * um horário reconhecível (entre 30 min e 14 h). Nunca inventa: sem horário, null.
 */
export function lerHorasDoTexto(texto) {
  const t = semAcento(texto);
  const valido = (minIni, minFim) => {
    const d = minFim - minIni;
    return d >= 30 && d <= 14 * 60 ? d / 60 : null;
  };
  for (const m of t.matchAll(RE_HORARIO)) {
    // Exige uma marca de hora ("h", "hs" ou ":") no trecho: "12 a 15 metros" não é horário.
    if (!/h|:/.test(m[0])) continue;
    const h1 = Number(m[1]);
    const m1 = Number(m[2] || m[3] || 0);
    const h2 = Number(m[4]);
    const m2 = Number(m[5] || m[6] || 0);
    if (h1 > 23 || h2 > 24 || m1 > 59 || m2 > 59) continue;
    const r = valido(h1 * 60 + m1, h2 * 60 + m2);
    if (r !== null) return r;
  }
  for (const m of t.matchAll(RE_HORARIO_COLADO)) {
    const r = valido(Number(m[1]) * 60, Number(m[2]) * 60);
    if (r !== null) return r;
  }
  return null;
}

/**
 * "Ponto" de uma ação: o texto sem horários, para agrupar o que se repete.
 * Ex.: "Esquina Democrática (10h as 16h)" e "Esquina democrática 13h15-14h30"
 * viram o mesmo ponto. A junção é só por texto (grafias diferentes ficam separadas).
 */
export function pontoDoTexto(texto) {
  let t = semAcento(texto);
  t = t.replace(/\([^)]*\d+\s*h[^)]*\)/g, ' ');
  t = t.replace(RE_HORARIO, ' ').replace(RE_HORARIO_COLADO, ' ');
  t = t.replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  return t;
}

/**
 * O texto da ação sem o horário, mantendo a escrita original (maiúsculas e acentos).
 * Ex.: "TICAN (10h as 16h)" -> "TICAN".  Serve para mostrar o ponto de forma legível.
 */
export function pontoLegivel(texto) {
  const original = String(texto || '');
  const base = Array.from(original)
    .map((ch) => (ch.length === 1 ? ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').charAt(0) || ch : ch))
    .join('')
    .toLowerCase();
  if (base.length !== original.length) return original.replace(/\s+/g, ' ').trim();
  const apagar = new Array(original.length).fill(false);
  const marcar = (re) => {
    for (const m of base.matchAll(re)) for (let i = m.index; i < m.index + m[0].length; i += 1) apagar[i] = true;
  };
  marcar(/\([^)]*\d+\s*h[^)]*\)/g);
  marcar(RE_HORARIO);
  marcar(RE_HORARIO_COLADO);
  return original
    .split('')
    .map((ch, i) => (apagar[i] ? ' ' : ch))
    .join('')
    .replace(/\(\s*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–,;:]+|[\s\-–,;:]+$/g, '')
    .trim();
}
