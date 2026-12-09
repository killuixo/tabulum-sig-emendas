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
//   5) RESUMO DOS FILTROS: escreve em linguagem natural o que está sendo mostrado.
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

export const FILTROS_MOBILIZACAO_PADRAO = {
  busca: '',
  origem: '', // '' | 'florianopolis' | 'interior'
  dataIni: '', // AAAA-MM-DD
  dataFim: '',
  semData: 'excluir', // registros sem data quando há filtro de período: 'excluir' | 'incluir'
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

const FLORIPA = 'Florianópolis';
const FLORIPA_NORM = 'FLORIANOPOLIS';

/* ------------------------------- utilitários ------------------------------ */

const unicos = (arr) => [...new Set(arr.filter(Boolean))];
const textoLista = (v) =>
  Array.isArray(v) ? v.map((x) => String(x || '').trim()).filter(Boolean) : [];
const ptBr = (a, b) => String(a).localeCompare(String(b), 'pt-BR');

function dataBr(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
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

function padronizarAcaoFloripa(a, idx, ref, refSC) {
  const avisos = [];
  const bairrosDecl = textoLista(a.bairros);
  const distritosDecl = textoLista(a.distritos);
  const regioesDecl = textoLista(a.regioes);

  const bairros = [];
  let municipio = FLORIPA;
  let marcouForaDeFloripa = false;

  bairrosDecl.forEach((nome) => {
    const k = norm(nome);
    if (k.includes('FORADEFLORIANOPOLIS')) {
      marcouForaDeFloripa = true;
      return;
    }
    if (k.includes('PALHOCA')) {
      marcouForaDeFloripa = true;
      municipio = 'Palhoça';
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
  } else if (marcouForaDeFloripa && municipio !== 'Palhoça') {
    municipio = 'Fora de Florianópolis';
  }

  const emFloripa = municipio === FLORIPA;
  const nivel = bairrosUnicos.length ? 'bairro' : distritos.length ? 'distrito' : regioesAdm.length ? 'regiaoAdm' : 'municipio';
  if (emFloripa && nivel === 'municipio' && !bairrosDecl.length && !distritosDecl.length && !regioesDecl.length) {
    avisos.push({ tipo: 'sem_local', valor: '' });
  }

  const status = String(a.status || 'Realizado').trim();
  const cancelado = Boolean(a.cancelado);
  const mk = norm(municipio);

  return {
    id: `fln-${a.id || idx + 2}`,
    origem: 'florianopolis',
    data: String(a.data || ''),
    responsavel: String(a.equipe || '').trim(),
    tipo: String(a.acao || '').trim(),
    status,
    cancelado,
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

function padronizarAtivacaoInterior(item, idx, refSC) {
  const avisos = [];
  const locais = textoLista(item.bairros);
  const ativacoes = Math.max(0, Math.round(Number(item.ativacoes) || 0));
  const mk = norm(item.municipio);

  const regiaoSC = (refSC.regiaoSCPorMun && refSC.regiaoSCPorMun.get(mk)) || '';
  if (refSC.regiaoSCPorMun && refSC.regiaoSCPorMun.size && !regiaoSC) {
    avisos.push({ tipo: 'municipio_desconhecido', valor: item.municipio });
  }

  return {
    id: `int-${item.id || idx + 2}`,
    origem: 'interior',
    data: '', // as planilhas do interior não trazem data
    responsavel: String(item.articulador || 'Equipe').trim(),
    tipo: String(item.formaPresenca || '').trim() || (ativacoes > 0 ? 'Ativações de campanha' : 'Presença'),
    status: 'Realizado',
    cancelado: false,
    quantidade: ativacoes,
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
export function padronizarMobilizacao(payload, refSC = {}) {
  if (!payload) return null;
  const referencia = montarReferenciaFloripa(payload.bairrosOficiais);

  const registros = [];
  (Array.isArray(payload.acoes) ? payload.acoes : []).forEach((a, i) => {
    registros.push(padronizarAcaoFloripa(a, i, referencia, refSC));
  });
  (Array.isArray(payload.ativacoesMunicipios) ? payload.ativacoesMunicipios : []).forEach((it, i) => {
    if (!it || !it.municipio) return;
    registros.push(padronizarAtivacaoInterior(it, i, refSC));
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
    qualidade: {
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
  const info = { total: registros.length, mostrados: 0, ocultosCancelados: 0, ocultosSemData: 0 };

  const saida = registros.filter((r) => {
    if (f.origem && r.origem !== f.origem) return false;

    if (r.cancelado && !f.incluirCancelados) {
      info.ocultosCancelados += 1;
      return false;
    }

    if (temPeriodo) {
      if (!r.data) {
        if (f.semData !== 'incluir') {
          info.ocultosSemData += 1;
          return false;
        }
      } else {
        if (f.dataIni && r.data < f.dataIni) return false;
        if (f.dataFim && r.data > f.dataFim) return false;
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

    if (buscaNorm) {
      const texto = norm(
        [r.responsavel, r.tipo, r.municipio, r.regiaoSC, r.associacao, r.regioesAdm.join(' '), r.distritos.join(' '),
          r.bairros.join(' '), r.locaisTexto, r.observacao].join(' ')
      );
      if (!texto.includes(buscaNorm)) return false;
    }
    return true;
  });

  info.mostrados = saida.length;
  return { registros: saida, info };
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
  frase += partes.length ? `, ${partes.join(', ')}.` : ', sem nenhum filtro: toda a mobilização do mandato.';

  const notas = [];
  if (info && info.ocultosSemData > 0) {
    const n = info.ocultosSemData;
    notas.push(
      `${n} ${n === 1 ? 'registro não tem' : 'registros não têm'} data (planilhas do interior) e ${n === 1 ? 'ficou' : 'ficaram'} de fora do período.`
    );
  }
  if (info && info.ocultosCancelados > 0 && !f.incluirCancelados) {
    const n = info.ocultosCancelados;
    notas.push(`${n} ${n === 1 ? 'ação cancelada não entra' : 'ações canceladas não entram'} na conta.`);
  }

  return { frase, itens, notas };
}
