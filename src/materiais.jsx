import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { norm, chavesPadrao } from './eleitoral.jsx';
import {
  fmtInt, fmtDec, fmtPct, fmtDataBr, fmtBRLCompact, fmtSigned, fmtSignedPct, dinheiroCsv,
} from './motorUnificado.js';
import { useFonteDados } from './useFonteDados.js';

/* ==========================================================================
   TABULUM — Módulo de Materiais de Campanha 2026
   Consome /api/materiais (abas Pedido e Estoque).
   Cruza distribuição de materiais (Coluna M = data de envio, Coluna B =
   articulador, Coluna K = destino/município, Coluna N = STATUS) com
   Mobilização, Votos (TSE), Leads e Emendas.
   ========================================================================== */

const CACHE_KEY = 'tabulum_materiais_cache_v1';

const MUN_ALIAS = {
  DONAEMA: 'DONAEMMA',
  LEBONREGIS: 'LEBONREGIS',
  SFS: 'SAOFRANCISCODOSUL',
  SAOFRANCISCO: 'SAOFRANCISCODOSUL',
  FLORIPA: 'FLORIANOPOLIS',
  BC: 'BALNEARIOCAMBORIU',
};

const DESTINOS_REGIONAIS = new Set([
  'SULDOESTADO',
  'SULDOESTADOSULI',
  'PLANALTONORTE',
  'GRANDEFLORIANOPOLIS',
]);

// Bairros, regiões e pontos de Florianópolis que aparecem na Coluna K
const FLORIPA_LOCAIS = {
  VILAAPARECIDA: 'Coqueiros',
  UFSC: 'Trindade',
  UDESC: 'Itacorubi',
  NORTEDAILHA: '',
  SULDAILHA: '',
  SULELESTE: '',
  CONTINENTE: '',
  CENTROLESTE: 'Centro',
  CENTRO: 'Centro',
  MONTECRISTO: 'Monte Cristo',
  TAPERA: 'Tapera da Base',
  CAPOEIRAS: 'Capoeiras',
  ARMACAO: 'Armação do Pântano do Sul',
  SACODOSLIMOES: 'Saco dos Limões',
  SAMBAQUIESANTOANTONIODELISBOA: 'Santo Antônio de Lisboa',
  RIOVERMELHO: 'São João do Rio Vermelho',
  CAMPECHE: 'Campeche',
  PANTANODOSUL: 'Pântano do Sul',
  MONTESERRAT: 'Centro',
  ALTODORIBEIRAO: 'Alto Ribeirão',
  JURERE: 'Jurerê',
  PANTANAL: 'Pantanal',
  CANASVIEIRAS: 'Canasvieiras',
  CORREGOGRANDE: 'Córrego Grande',
  COMITEDOAFRANIO: 'Centro',
  SINDICATODOSAGRONOMOS: 'Itacorubi',
  CASADOLULA: 'Centro',
};

export const RESULTADOS_MATERIAIS = {
  converteu: {
    label: 'Converteu',
    cor: '#0F766E',
    badge: 'bg-teal-700 text-white',
    desc: 'Recebeu material e cresceu acima da média estadual',
  },
  cresceu: {
    label: 'Cresceu (abaixo média)',
    cor: '#CA8A04',
    badge: 'bg-amber-400 text-slate-950',
    desc: 'Recebeu material e aumentou votos, mas abaixo da média estadual',
  },
  nao_converteu: {
    label: 'Não converteu',
    cor: '#9F1239',
    badge: 'bg-rose-800 text-white',
    desc: 'Recebeu material, mas votos ficaram estáveis ou caíram',
  },
  sem_material: {
    label: 'Sem material',
    cor: '#FECDD3',
    badge: 'bg-rose-200 text-rose-950 border border-rose-300',
    desc: 'Sem envio de material atribuído ao município',
  },
};

export function categorizarMaterial(nome) {
  const n = String(nome || '').trim().toUpperCase();
  if (n.includes('DOBRA')) return 'Dobra';
  if (n.includes('PRAGUINHA')) return 'Adesivo Praguinha';
  if (n.includes('SANTINHO')) return 'Santinho';
  if (n.includes('SANTÃO') || n.includes('SANTAO') || n.includes('PANFLETO')) return 'Santão / Panfleto';
  if (n.includes('FURADINHO') || n.includes('BOLA') || n.includes('ADESIVO') || n.includes('RETANGULAR')) {
    return 'Adesivo / Furadinho';
  }
  if (n.includes('BANDEIRA') || n.includes('BANNER') || n.includes('FAIXA') || n.includes('ESTANDARTE')) {
    return 'Bandeira / Faixa / Banner';
  }
  return 'Outros';
}

function ehEstoqueSimbolico(totalAdquirido) {
  const n = Number(totalAdquirido) || 0;
  return n >= 9999 && n % 9999 === 0;
}

function parseLinhasInt(txt) {
  const s = String(txt || '').trim();
  if (!s) return [];
  return s
    .split('\n')
    .map((p) => p.trim())
    .filter((p) => p !== '')
    .map((p) => {
      const limpo = p.replace(/\./g, '').replace(',', '.').replace(/[^\d.-]/g, '');
      const num = parseFloat(limpo);
      return Number.isFinite(num) ? Math.max(0, Math.round(num)) : 0;
    });
}

function normTxtEspaco(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function mediana(nums) {
  const validos = nums.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (!validos.length) return null;
  const meio = Math.floor(validos.length / 2);
  return validos.length % 2 ? validos[meio] : (validos[meio - 1] + validos[meio]) / 2;
}

function calcularPostos(arr) {
  const idx = arr.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const ranks = new Array(arr.length);
  let i = 0;
  while (i < idx.length) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1].v === idx[i].v) j++;
    const postoMedio = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) ranks[idx[k].i] = postoMedio;
    i = j + 1;
  }
  return ranks;
}

function spearmanRank(xs, ys) {
  const n = Math.min(xs.length, ys.length);
  if (n < 5) return null;
  const rx = calcularPostos(xs.slice(0, n));
  const ry = calcularPostos(ys.slice(0, n));
  const mx = rx.reduce((s, v) => s + v, 0) / n;
  const my = ry.reduce((s, v) => s + v, 0) / n;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) {
    const a = rx[i] - mx;
    const b = ry[i] - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  if (dx === 0 || dy === 0) return null;
  return num / Math.sqrt(dx * dy);
}

function resolverDestinoPedido(rawDestino, eleitoral, listaMunTxt) {
  const s = String(rawDestino || '').trim();
  if (!s) return { munNorm: '', munNome: '', bairroFloripa: '', tipoDestino: 'vazio' };

  const head = s.split(' - ')[0].trim();
  const khRaw = norm(head);
  const kh = MUN_ALIAS[khRaw] || khRaw;
  const ksRaw = norm(s);
  const ks = MUN_ALIAS[ksRaw] || ksRaw;

  const porNorm = eleitoral && eleitoral.porNorm ? eleitoral.porNorm : null;

  if (porNorm && porNorm.has(kh)) {
    return { munNorm: kh, munNome: porNorm.get(kh).nome, bairroFloripa: '', tipoDestino: 'municipio' };
  }
  if (porNorm && porNorm.has(ks)) {
    return { munNorm: ks, munNome: porNorm.get(ks).nome, bairroFloripa: '', tipoDestino: 'municipio' };
  }
  if (kh === 'FLORIANOPOLIS' || ks === 'FLORIANOPOLIS') {
    return { munNorm: 'FLORIANOPOLIS', munNome: 'Florianópolis', bairroFloripa: '', tipoDestino: 'municipio' };
  }
  if (Object.prototype.hasOwnProperty.call(FLORIPA_LOCAIS, kh)) {
    return {
      munNorm: 'FLORIANOPOLIS',
      munNome: 'Florianópolis',
      bairroFloripa: FLORIPA_LOCAIS[kh],
      tipoDestino: 'florianopolis_local',
    };
  }
  if (DESTINOS_REGIONAIS.has(kh) || DESTINOS_REGIONAIS.has(ks)) {
    return { munNorm: '', munNome: '', bairroFloripa: '', tipoDestino: 'regional' };
  }

  // Busca nome de município de SC dentro de texto livre
  if (listaMunTxt && listaMunTxt.length > 0) {
    const nt = normTxtEspaco(s);
    for (let i = 0; i < listaMunTxt.length; i++) {
      const m = listaMunTxt[i];
      if (m.txt.length >= 5 && nt.includes(m.txt)) {
        return { munNorm: m.norm, munNome: m.nome, bairroFloripa: '', tipoDestino: 'municipio' };
      }
    }
  }

  return { munNorm: '', munNome: '', bairroFloripa: '', tipoDestino: 'sem_municipio' };
}

function casarNomeEstoque(nomePedido, estoqueNormList) {
  const kp = norm(nomePedido);
  if (!kp) return '';
  for (let i = 0; i < estoqueNormList.length; i++) {
    if (estoqueNormList[i].norm === kp) return estoqueNormList[i].nome;
  }
  // Casamentos conhecidos entre nomes antigos em Pedido e nomes atuais em Estoque
  if (kp === 'PANFLETOSSANTINHOS') {
    const hit = estoqueNormList.find((e) => e.norm === 'SANTINHOS');
    if (hit) return hit.nome;
  }
  for (let i = 0; i < estoqueNormList.length; i++) {
    const e = estoqueNormList[i];
    if (kp.length >= 10 && (e.norm.startsWith(kp) || kp.startsWith(e.norm))) {
      return e.nome;
    }
  }
  return '';
}

/* ----------------------- carga e preparação da API ------------------------ */
export function prepararMateriais(payload, statusOverrides = {}) {
  if (!payload || !Array.isArray(payload.pedidos) || !Array.isArray(payload.estoque)) return null;

  const levasHeaders = Array.isArray(payload.levasHeaders)
    ? payload.levasHeaders.map((h) => String(h || '').trim()).filter(Boolean)
    : [];

  const estoque = payload.estoque
    .map((item, idx) => {
      const nome = String(item.nome || '').trim();
      const totalAdquirido = Math.max(0, Number(item.totalAdquirido) || 0);
      const disponivel = Math.max(0, Number(item.disponivel) || 0);
      const simbolico = ehEstoqueSimbolico(totalAdquirido);
      const escoadoFisico = simbolico ? 0 : Math.max(0, totalAdquirido - disponivel);
      return {
        id: String(item.id || `item_${idx + 1}`),
        nome,
        norm: norm(nome),
        categoria: categorizarMaterial(nome),
        totalAdquirido,
        disponivel,
        simbolico,
        escoadoFisico,
        levas: item.levas && typeof item.levas === 'object' ? item.levas : {},
      };
    })
    .filter((i) => i.nome);

  const pedidos = payload.pedidos.map((p, idx) => {
    const row = Number(p.row) || idx + 2;
    const statusBase = String(p.status || 'PENDENTE').trim().toUpperCase() === 'ENVIADO' ? 'ENVIADO' : 'PENDENTE';
    const status = statusOverrides[row] ? statusOverrides[row] : statusBase;
    const mats = String(p.materiais || '')
      .split('\n')
      .map((m) => m.trim())
      .filter(Boolean);
    const qSol = parseLinhasInt(p.quantidades);
    const qEnvColP = parseLinhasInt(p.quantidadesEnviadas);
    const temColP = qEnvColP.length > 0;

    const itens = mats.map((nomeMat, i) => {
      const solicitado = qSol[i] !== undefined ? qSol[i] : 0;
      const enviadoColP = temColP ? (qEnvColP[i] !== undefined ? qEnvColP[i] : 0) : null;
      const enviadoEfetivo = status === 'ENVIADO' ? (enviadoColP !== null ? enviadoColP : solicitado) : 0;
      return {
        nome: nomeMat,
        categoria: categorizarMaterial(nomeMat),
        solicitado,
        enviado: enviadoEfetivo,
      };
    });

    const qtdSolicitada = itens.reduce((s, it) => s + it.solicitado, 0);
    const qtdEnviada = itens.reduce((s, it) => s + it.enviado, 0);
    const dataAgendada = String(p.dataAgendada || '').trim();
    const dataPedido = String(p.dataPedido || '').trim();

    return {
      row,
      dataPedido,
      dataAgendada,
      dataRef: dataAgendada || dataPedido,
      articulador: String(p.articulador || '').trim(),
      articuladorNorm: norm(p.articulador),
      lideranca: String(p.lideranca || '').trim(),
      liderancaNorm: norm(p.lideranca),
      modoRecebimento: String(p.modoRecebimento || '').trim(),
      destino: String(p.destino || '').trim(),
      horarioRetirada: String(p.horarioRetirada || '').trim(),
      status,
      observacoes: String(p.observacoes || '').trim(),
      temColP,
      itens,
      qtdSolicitada,
      qtdEnviada,
      resumoMateriais: itens.map((it) => `${it.nome} (${fmtInt(status === 'ENVIADO' ? it.enviado : it.solicitado)})`).join(' • '),
    };
  });

  const articuladores = [...new Set(pedidos.map((p) => p.articulador).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'pt-BR')
  );
  const categorias = [...new Set([...estoque.map((e) => e.categoria), ...pedidos.flatMap((p) => p.itens.map((i) => i.categoria))])].sort(
    (a, b) => a.localeCompare(b, 'pt-BR')
  );
  const modos = [...new Set(pedidos.map((p) => p.modoRecebimento).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'pt-BR')
  );

  const totalEnviados = pedidos.filter((p) => p.status === 'ENVIADO').length;
  const totalPendentes = pedidos.length - totalEnviados;

  return {
    atualizadoEm: payload.atualizadoEm || null,
    totalPedidos: pedidos.length,
    totalEnviados,
    totalPendentes,
    levasHeaders,
    estoque,
    pedidos,
    articuladores,
    categorias,
    modos,
  };
}

export function useMateriaisData() {
  const { payload, status, erro, recarregar: recarregarBase } = useFonteDados({
    url: '/api/materiais',
    chaveCache: CACHE_KEY,
    validar: (p) => Array.isArray(p.pedidos) && Array.isArray(p.estoque),
    msgInvalida: 'Resposta inesperada da planilha de materiais',
  });

  const [statusOverrides, setStatusOverrides] = useState({});

  const recarregar = useCallback(() => {
    setStatusOverrides({});
    recarregarBase();
  }, [recarregarBase]);

  const atualizarStatusLocal = useCallback((row, novoStatus) => {
    const st = String(novoStatus || '').toUpperCase() === 'ENVIADO' ? 'ENVIADO' : 'PENDENTE';
    setStatusOverrides((prev) => ({ ...prev, [row]: st }));
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.pedidos)) {
          parsed.pedidos = parsed.pedidos.map((p) => (Number(p.row) === Number(row) ? { ...p, status: st } : p));
          localStorage.setItem(CACHE_KEY, JSON.stringify(parsed));
        }
      }
    } catch (e) {}
  }, []);

  const materiais = useMemo(() => prepararMateriais(payload, statusOverrides), [payload, statusOverrides]);

  return { materiais, status, erro, recarregar, atualizarStatusLocal };
}

/* --------------------- motor de análise e cruzamento ---------------------- */
export function calcularAnaliseMateriais({
  materiais,
  mobilizacao = null,
  eleitoral = null,
  leads = null,
  emendasTodas = [],
  filtros = {},
}) {
  if (!materiais) return null;

  const chaves = eleitoral && eleitoral.eleicoes && eleitoral.eleicoes.length
    ? chavesPadrao(eleitoral)
    : { baseKey: '', compKey: '' };
  const elBase = eleitoral ? eleitoral.eleicoes.find((e) => e.key === chaves.baseKey) || null : null;
  const elComp = eleitoral ? eleitoral.eleicoes.find((e) => e.key === chaves.compKey) || null : null;
  const anoBase = elBase ? elBase.ano : '2022';
  const anoComp = elComp ? elComp.ano : '2026';

  const listaMunTxt = eleitoral && Array.isArray(eleitoral.munis)
    ? eleitoral.munis
        .map((m) => ({ txt: normTxtEspaco(m.nome), norm: m.norm, nome: m.nome }))
        .sort((a, b) => b.txt.length - a.txt.length)
    : [];

  const escopo = filtros.escopo || 'todos'; // 'todos' | 'interior' | 'florianopolis'
  const fStatus = filtros.status || 'ENVIADO'; // 'ENVIADO' | 'PENDENTE' | 'TODOS'
  const fArt = filtros.articulador || '';
  const fCat = filtros.categoria || '';
  const fModo = filtros.modo || '';
  const fReg = filtros.regiao || '';
  const fDataIni = filtros.dataIni || '';
  const fDataFim = filtros.dataFim || '';
  const buscaNorm = norm(filtros.busca || '');
  const campoData = filtros.campoData === 'dataPedido' ? 'dataPedido' : 'dataAgendada';

  const regPorMun = new Map();
  if (eleitoral && eleitoral.regiaoPorChave) {
    eleitoral.regiaoPorChave.forEach((rg, k) => regPorMun.set(k, rg));
  }

  // Enriquecer cada pedido com município/bairro resolvido
  const pedidosResolvidos = materiais.pedidos.map((p) => {
    const dest = resolverDestinoPedido(p.destino, eleitoral, listaMunTxt);
    const regiao = dest.munNorm ? (regPorMun.get(dest.munNorm) || '') : '';
    return {
      ...p,
      munNorm: dest.munNorm,
      munNome: dest.munNome,
      bairroFloripa: dest.bairroFloripa,
      tipoDestino: dest.tipoDestino,
      regiao,
    };
  });

  // Filtra pedidos conforme filtros ativos
  const pedidosFiltrados = pedidosResolvidos
    .map((p) => {
      if (!fCat) return p;
      const itensCat = p.itens.filter((it) => it.categoria === fCat);
      if (!itensCat.length) return null;
      return {
        ...p,
        itens: itensCat,
        qtdSolicitada: itensCat.reduce((s, it) => s + it.solicitado, 0),
        qtdEnviada: itensCat.reduce((s, it) => s + it.enviado, 0),
      };
    })
    .filter((p) => {
      if (!p) return false;
      if (fStatus !== 'TODOS' && p.status !== fStatus) return false;
      if (fArt && norm(p.articulador) !== norm(fArt)) return false;
      if (fModo && p.modoRecebimento !== fModo) return false;
      if (fReg && p.regiao !== fReg) return false;
      const dt = p[campoData] || p.dataRef;
      if (fDataIni && dt && dt < fDataIni) return false;
      if (fDataFim && dt && dt > fDataFim) return false;
      if (escopo === 'florianopolis' && p.munNorm !== 'FLORIANOPOLIS') return false;
      if (escopo === 'interior' && p.munNorm === 'FLORIANOPOLIS') return false;
      if (buscaNorm) {
        const txt = norm(`${p.articulador} ${p.lideranca} ${p.destino} ${p.munNome} ${p.bairroFloripa} ${p.resumoMateriais} ${p.observacoes} ${p.row}`);
        if (!txt.includes(buscaNorm)) return false;
      }
      return true;
    });

  // Quantidade considerada conforme o filtro de status:
  // Quando olhamos 'ENVIADO', usamos qtdEnviada; quando olhamos 'PENDENTE' ou 'TODOS', usamos qtdEnviada (se enviado) ou qtdSolicitada (se pendente)
  const qtdConsiderada = (p) => (p.status === 'ENVIADO' ? p.qtdEnviada : p.qtdSolicitada);

  // Mobilização por município (Floripa + Interior Arthur/Liandra)
  const mobPorMun = new Map();
  if (mobilizacao) {
    if (mobilizacao.totalRealizadas > 0) {
      mobPorMun.set('FLORIANOPOLIS', mobilizacao.totalRealizadas);
    }
    (mobilizacao.ativacoesMunicipios || []).forEach((a) => {
      if (!a.norm) return;
      mobPorMun.set(a.norm, (mobPorMun.get(a.norm) || 0) + Math.max(1, a.ativacoes || 0));
    });
  }

  // Leads por município
  const leadsPorMun = new Map();
  if (leads && Array.isArray(leads.grupos)) {
    leads.grupos.forEach((g) => {
      if (!g.norm) return;
      leadsPorMun.set(g.norm, (leadsPorMun.get(g.norm) || 0) + (Number(g.qtd) || 0));
    });
  }

  // Emendas por município
  const emendasPorMun = new Map();
  (emendasTodas || []).forEach((e) => {
    const k = norm(e['MUNICÍPIO']);
    if (!k) return;
    const rawVal = typeof e.TOTAL === 'number'
      ? e.TOTAL
      : parseFloat(String(e.TOTAL || '0').replace(/[R$\s.]/g, '').replace(',', '.')) || 0;
    const cur = emendasPorMun.get(k) || { qtd: 0, total: 0 };
    cur.qtd += 1;
    cur.total += rawVal;
    emendasPorMun.set(k, cur);
  });

  // Agrega pedidos filtrados por município
  const matPorMun = new Map();
  let pedidosSemMunicipio = 0;
  let unidSemMunicipio = 0;
  const porCategoriaMap = new Map();
  const timelineMap = new Map();
  const porBairroFloripaMap = new Map();

  pedidosFiltrados.forEach((p) => {
    const q = qtdConsiderada(p);

    // Timeline (Coluna M por padrão)
    const dt = p[campoData] || p.dataRef;
    if (dt) {
      const rec = timelineMap.get(dt) || { data: dt, pedidos: 0, unidades: 0, enviados: 0, pendentes: 0 };
      rec.pedidos += 1;
      rec.unidades += q;
      if (p.status === 'ENVIADO') rec.enviados += p.qtdEnviada;
      else rec.pendentes += p.qtdSolicitada;
      timelineMap.set(dt, rec);
    }

    // Categorias
    p.itens.forEach((it) => {
      const qi = p.status === 'ENVIADO' ? it.enviado : it.solicitado;
      const cur = porCategoriaMap.get(it.categoria) || { categoria: it.categoria, unidades: 0, solicitado: 0, enviado: 0, pedidosSet: new Set() };
      cur.unidades += qi;
      cur.solicitado += it.solicitado;
      cur.enviado += it.enviado;
      cur.pedidosSet.add(p.row);
      porCategoriaMap.set(it.categoria, cur);
    });

    // Bairros de Florianópolis
    if (p.munNorm === 'FLORIANOPOLIS' && p.bairroFloripa) {
      const kb = norm(p.bairroFloripa);
      const curB = porBairroFloripaMap.get(kb) || { bairro: p.bairroFloripa, pedidos: 0, unidades: 0 };
      curB.pedidos += 1;
      curB.unidades += q;
      porBairroFloripaMap.set(kb, curB);
    }

    if (!p.munNorm) {
      pedidosSemMunicipio += 1;
      unidSemMunicipio += q;
      return;
    }

    let m = matPorMun.get(p.munNorm);
    if (!m) {
      m = {
        norm: p.munNorm,
        nome: p.munNome,
        pedidos: 0,
        pedidosEnviados: 0,
        pedidosPendentes: 0,
        unidSolicitadas: 0,
        unidEnviadas: 0,
        unidades: 0,
        articuladoresSet: new Set(),
        primeiraData: '',
        ultimaData: '',
      };
      matPorMun.set(p.munNorm, m);
    }
    m.pedidos += 1;
    if (p.status === 'ENVIADO') m.pedidosEnviados += 1;
    else m.pedidosPendentes += 1;
    m.unidSolicitadas += p.qtdSolicitada;
    m.unidEnviadas += p.qtdEnviada;
    m.unidades += q;
    if (p.articulador) m.articuladoresSet.add(p.articulador);
    if (dt) {
      if (!m.primeiraData || dt < m.primeiraData) m.primeiraData = dt;
      if (!m.ultimaData || dt > m.ultimaData) m.ultimaData = dt;
    }
  });

  // Base estadual de municípios no escopo (para comparar COM vs SEM material + sinergia Mobilização)
  const munisEscopo = [];
  if (eleitoral && Array.isArray(eleitoral.munis)) {
    eleitoral.munis.forEach((em) => {
      if (escopo === 'florianopolis' && em.norm !== 'FLORIANOPOLIS') return;
      if (escopo === 'interior' && em.norm === 'FLORIANOPOLIS') return;
      const reg = regPorMun.get(em.norm) || '';
      if (fReg && reg !== fReg) return;
      const vBase = chaves.baseKey && em.v[chaves.baseKey] ? em.v[chaves.baseKey].votos || 0 : 0;
      const vComp = chaves.compKey && em.v[chaves.compKey] ? em.v[chaves.compKey].votos || 0 : 0;
      munisEscopo.push({
        norm: em.norm,
        nome: em.nome,
        regiao: reg,
        vBase,
        vComp,
        delta: vComp - vBase,
        deltaPct: vBase > 0 ? ((vComp - vBase) / vBase) * 100 : null,
      });
    });
  } else {
    matPorMun.forEach((m) => {
      munisEscopo.push({ norm: m.norm, nome: m.nome, regiao: regPorMun.get(m.norm) || '', vBase: 0, vComp: 0, delta: 0, deltaPct: null });
    });
  }

  const totVBaseEscopo = munisEscopo.reduce((s, m) => s + m.vBase, 0);
  const totVCompEscopo = munisEscopo.reduce((s, m) => s + m.vComp, 0);
  const crescMedioEscopo = totVBaseEscopo > 0 ? ((totVCompEscopo - totVBaseEscopo) / totVBaseEscopo) * 100 : 0;

  const cidadesCompletas = munisEscopo.map((mc) => {
    const mt = matPorMun.get(mc.norm);
    const unidades = mt ? mt.unidades : 0;
    const unidEnviadas = mt ? mt.unidEnviadas : 0;
    const mobAcoes = mobPorMun.get(mc.norm) || 0;
    const leadsQtd = leadsPorMun.get(mc.norm) || 0;
    const emObj = emendasPorMun.get(mc.norm) || { qtd: 0, total: 0 };

    const temMaterial = unidades > 0;
    const temMobilizacao = mobAcoes > 0;

    let resultado = 'sem_material';
    if (temMaterial) {
      if (mc.delta > 0 && ((mc.deltaPct !== null && mc.deltaPct >= crescMedioEscopo) || (mc.vBase === 0 && mc.vComp > 0))) {
        resultado = 'converteu';
      } else if (mc.delta > 0) {
        resultado = 'cresceu';
      } else {
        resultado = 'nao_converteu';
      }
    }

    const unidPorVoto = temMaterial && mc.vComp > 0 ? unidades / mc.vComp : null;
    const unidPorVotoNovo = temMaterial && mc.delta > 0 ? unidades / mc.delta : null;

    return {
      ...mc,
      pedidos: mt ? mt.pedidos : 0,
      pedidosEnviados: mt ? mt.pedidosEnviados : 0,
      pedidosPendentes: mt ? mt.pedidosPendentes : 0,
      unidSolicitadas: mt ? mt.unidSolicitadas : 0,
      unidEnviadas,
      unidades,
      articuladores: mt ? [...mt.articuladoresSet].sort((a, b) => a.localeCompare(b, 'pt-BR')).join(', ') : '',
      primeiraData: mt ? mt.primeiraData : '',
      ultimaData: mt ? mt.ultimaData : '',
      mobAcoes,
      leads: leadsQtd,
      emendasQtd: emObj.qtd,
      emendasVal: emObj.total,
      temMaterial,
      temMobilizacao,
      resultado,
      unidPorVoto,
      unidPorVotoNovo,
    };
  });

  const porMunicipio = cidadesCompletas
    .filter((c) => c.temMaterial)
    .sort((a, b) => (b.unidades - a.unidades) || (b.vComp - a.vComp));

  // Comparativo COM vs SEM material + Sinergia 4 grupos
  const comMat = cidadesCompletas.filter((c) => c.temMaterial);
  const semMat = cidadesCompletas.filter((c) => !c.temMaterial);

  const resumirGrupo = (lista, titulo, desc) => {
    const vB = lista.reduce((s, c) => s + c.vBase, 0);
    const vC = lista.reduce((s, c) => s + c.vComp, 0);
    const d = vC - vB;
    const un = lista.reduce((s, c) => s + c.unidades, 0);
    const cresceram = lista.filter((c) => c.delta > 0).length;
    return {
      titulo,
      desc,
      cidades: lista.length,
      unidades: un,
      vBase: vB,
      vComp: vC,
      delta: d,
      deltaPct: vB > 0 ? (d / vB) * 100 : null,
      medianaDelta: mediana(lista.map((c) => c.delta)),
      medianaPct: mediana(lista.map((c) => c.deltaPct).filter((v) => v !== null)),
      pctCresceram: lista.length > 0 ? (cresceram / lista.length) * 100 : null,
      unidPorVoto: un > 0 && vC > 0 ? un / vC : null,
    };
  };

  const sinergia4 = [
    resumirGrupo(
      cidadesCompletas.filter((c) => c.temMaterial && c.temMobilizacao),
      'Material + Mobilização',
      'Cidades que receberam material e tiveram ações de rua / equipe local'
    ),
    resumirGrupo(
      cidadesCompletas.filter((c) => c.temMaterial && !c.temMobilizacao),
      'Só Material',
      'Cidades que receberam material sem registro de mobilização de rua'
    ),
    resumirGrupo(
      cidadesCompletas.filter((c) => !c.temMaterial && c.temMobilizacao),
      'Só Mobilização',
      'Cidades com mobilização de rua sem envio nominal de material'
    ),
    resumirGrupo(
      cidadesCompletas.filter((c) => !c.temMaterial && !c.temMobilizacao),
      'Sem Material e Sem Mobilização',
      'Cidades sem nenhum dos dois registros no recorte'
    ),
  ];

  const rhoVotos = spearmanRank(cidadesCompletas.map((c) => c.unidades), cidadesCompletas.map((c) => c.vComp));
  const rhoDelta = spearmanRank(cidadesCompletas.map((c) => c.unidades), cidadesCompletas.map((c) => c.delta));

  const contagemRes = { converteu: 0, cresceu: 0, nao_converteu: 0 };
  comMat.forEach((c) => {
    if (contagemRes[c.resultado] !== undefined) contagemRes[c.resultado] += 1;
  });

  // Ranking por Articulador (Coluna B)
  const artMap = new Map();
  const cidPorNorm = new Map(cidadesCompletas.map((c) => [c.norm, c]));
  pedidosFiltrados.forEach((p) => {
    const nome = p.articulador || 'Não informado';
    const ka = norm(nome) || 'NAOINFORMADO';
    let a = artMap.get(ka);
    if (!a) {
      a = {
        norm: ka,
        articulador: nome,
        pedidos: 0,
        enviados: 0,
        pendentes: 0,
        unidSolicitadas: 0,
        unidEnviadas: 0,
        unidades: 0,
        munsSet: new Set(),
        liderancasSet: new Set(),
      };
      artMap.set(ka, a);
    }
    a.pedidos += 1;
    if (p.status === 'ENVIADO') a.enviados += 1;
    else a.pendentes += 1;
    a.unidSolicitadas += p.qtdSolicitada;
    a.unidEnviadas += p.qtdEnviada;
    a.unidades += qtdConsiderada(p);
    if (p.munNorm) a.munsSet.add(p.munNorm);
    if (p.lideranca) a.liderancasSet.add(p.lideranca);
  });

  const porArticulador = [...artMap.values()]
    .map((a) => {
      let vBase = 0, vComp = 0;
      a.munsSet.forEach((km) => {
        const c = cidPorNorm.get(km);
        if (!c) return;
        vBase += c.vBase;
        vComp += c.vComp;
      });
      const delta = vComp - vBase;
      return {
        ...a,
        municipiosQtd: a.munsSet.size,
        liderancasQtd: a.liderancasSet.size,
        vBase,
        vComp,
        delta,
        deltaPct: vBase > 0 ? (delta / vBase) * 100 : null,
        unidPorVoto: a.unidades > 0 && vComp > 0 ? a.unidades / vComp : null,
      };
    })
    .sort((a, b) => (b.unidades - a.unidades) || (b.pedidos - a.pedidos));

  // Cruzamento de Demanda dos Pedidos com Estoque (Real vs Simbólico 9999)
  const estoqueNormList = materiais.estoque.map((e) => ({ nome: e.nome, norm: e.norm }));
  const demandaPorItem = new Map();
  const enviadoPorItem = new Map();
  const demandaGlobalPorItem = new Map();

  pedidosFiltrados.forEach((p) => {
    p.itens.forEach((it) => {
      const nomeEst = casarNomeEstoque(it.nome, estoqueNormList) || it.nome;
      demandaPorItem.set(nomeEst, (demandaPorItem.get(nomeEst) || 0) + it.solicitado);
      enviadoPorItem.set(nomeEst, (enviadoPorItem.get(nomeEst) || 0) + it.enviado);
    });
  });

  materiais.pedidos.forEach((p) => {
    p.itens.forEach((it) => {
      const nomeEst = casarNomeEstoque(it.nome, estoqueNormList) || it.nome;
      demandaGlobalPorItem.set(nomeEst, (demandaGlobalPorItem.get(nomeEst) || 0) + (p.status === 'ENVIADO' ? it.enviado : it.solicitado));
    });
  });

  const itensEstoqueEnriquecidos = materiais.estoque.map((e) => {
    const solicitadoFiltro = demandaPorItem.get(e.nome) || 0;
    const enviadoFiltro = enviadoPorItem.get(e.nome) || 0;
    const registradoGlobal = demandaGlobalPorItem.get(e.nome) || 0;
    const pctAproveitamento = !e.simbolico && e.totalAdquirido > 0 ? (e.escoadoFisico / e.totalAdquirido) * 100 : null;
    const saidaNaturalItem = !e.simbolico ? Math.max(0, e.escoadoFisico - registradoGlobal) : 0;
    return {
      ...e,
      solicitadoFiltro,
      enviadoFiltro,
      registradoGlobal,
      pctAproveitamento,
      saidaNaturalItem,
    };
  });

  const estoqueReal = itensEstoqueEnriquecidos.filter((e) => !e.simbolico);
  const estoqueSimbolico = itensEstoqueEnriquecidos.filter((e) => e.simbolico);

  const totalAdquiridoReal = estoqueReal.reduce((s, e) => s + e.totalAdquirido, 0);
  const totalDisponivelReal = estoqueReal.reduce((s, e) => s + e.disponivel, 0);
  const totalEscoadoReal = Math.max(0, totalAdquiridoReal - totalDisponivelReal);
  const totalRegistradoReal = estoqueReal.reduce((s, e) => s + e.registradoGlobal, 0);
  const saidaNaturalGlobal = Math.max(0, totalEscoadoReal - totalRegistradoReal);

  const porCategoria = [...porCategoriaMap.values()]
    .map((c) => ({
      categoria: c.categoria,
      unidades: c.unidades,
      solicitado: c.solicitado,
      enviado: c.enviado,
      pedidos: c.pedidosSet.size,
    }))
    .sort((a, b) => b.unidades - a.unidades);

  const timeline = [...timelineMap.values()].sort((a, b) => a.data.localeCompare(b.data));
  let acum = 0;
  timeline.forEach((t) => {
    acum += t.unidades;
    t.acumulado = acum;
  });

  const diasPeriodo = timeline.length >= 2
    ? Math.max(1, Math.round((new Date(timeline[timeline.length - 1].data) - new Date(timeline[0].data)) / 86400000) + 1)
    : Math.max(1, timeline.length);

  const totalUnidadesFiltro = pedidosFiltrados.reduce((s, p) => s + qtdConsiderada(p), 0);
  const totalSolicitadoFiltro = pedidosFiltrados.reduce((s, p) => s + p.qtdSolicitada, 0);
  const totalEnviadoFiltro = pedidosFiltrados.reduce((s, p) => s + p.qtdEnviada, 0);

  const vBaseComMat = comMat.reduce((s, c) => s + c.vBase, 0);
  const vCompComMat = comMat.reduce((s, c) => s + c.vComp, 0);
  const deltaComMat = vCompComMat - vBaseComMat;
  const unidComMat = comMat.reduce((s, c) => s + c.unidades, 0);

  const regioesOpcoes = [...new Set(pedidosResolvidos.map((p) => p.regiao).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'pt-BR')
  );

  return {
    anoBase,
    anoComp,
    crescMedioEscopo,
    pedidosFiltrados,
    porMunicipio,
    porArticulador,
    porCategoria,
    porBairroFloripa: [...porBairroFloripaMap.values()].sort((a, b) => b.unidades - a.unidades),
    timeline,
    estoqueReal,
    estoqueSimbolico,
    sinergia4,
    contagemRes,
    regioesOpcoes,
    comparativo: {
      com: resumirGrupo(comMat, 'Com material', ''),
      sem: resumirGrupo(semMat, 'Sem material', ''),
      rhoVotos,
      rhoDelta,
    },
    resumo: {
      pedidos: pedidosFiltrados.length,
      pedidosEnviados: pedidosFiltrados.filter((p) => p.status === 'ENVIADO').length,
      pedidosPendentes: pedidosFiltrados.filter((p) => p.status !== 'ENVIADO').length,
      unidadesFiltro: totalUnidadesFiltro,
      solicitadoFiltro: totalSolicitadoFiltro,
      enviadoFiltro: totalEnviadoFiltro,
      mediaDiaria: totalUnidadesFiltro / diasPeriodo,
      diasPeriodo,
      municipiosComMaterial: comMat.length,
      pedidosSemMunicipio,
      unidSemMunicipio,
      vBaseComMat,
      vCompComMat,
      deltaComMat,
      deltaPctComMat: vBaseComMat > 0 ? (deltaComMat / vBaseComMat) * 100 : null,
      unidPorVotoComMat: unidComMat > 0 && vCompComMat > 0 ? unidComMat / vCompComMat : null,
      unidPorVotoNovoComMat: unidComMat > 0 && deltaComMat > 0 ? unidComMat / deltaComMat : null,
      totalAdquiridoReal,
      totalDisponivelReal,
      totalEscoadoReal,
      pctAproveitamentoReal: totalAdquiridoReal > 0 ? (totalEscoadoReal / totalAdquiridoReal) * 100 : 0,
      saidaNaturalGlobal,
      pctSaidaNatural: totalAdquiridoReal > 0 ? (saidaNaturalGlobal / totalAdquiridoReal) * 100 : 0,
    },
  };
}

/* --------------------- componentes internos auxiliares -------------------- */
const DeltaVotosMat = ({ v, pct }) => {
  if (v === null || v === undefined) return <span className="text-slate-400">—</span>;
  const cor = v > 0 ? 'text-teal-700' : v < 0 ? 'text-rose-700' : 'text-slate-500';
  return (
    <span className={`font-bold ${cor}`}>
      {fmtSigned(v)}
      {pct !== undefined && pct !== null && Number.isFinite(pct) ? (
        <span className="font-medium text-[11px]"> ({fmtSignedPct(pct)})</span>
      ) : null}
    </span>
  );
};

const BadgeResultadoMat = ({ resultado }) => {
  const r = RESULTADOS_MATERIAIS[resultado];
  if (!r) return <span className="text-slate-300">—</span>;
  return (
    <span className={`inline-block px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap ${r.badge}`} title={r.desc}>
      {r.label}
    </span>
  );
};

function TabelaMat({ columns, rows, initialSort, onRowClick, pageSize = 80, empty = 'Nenhum registro neste filtro.' }) {
  const [sort, setSort] = useState(initialSort || { key: columns[0].key, dir: 'desc' });
  const [limit, setLimit] = useState(pageSize);
  useEffect(() => { setLimit(pageSize); }, [rows, pageSize]);

  const sorted = useMemo(() => {
    const col = columns.find((c) => c.key === sort.key) || columns[0];
    const get = col.sortValue || ((r) => r[col.key]);
    const arr = [...rows];
    arr.sort((a, b) => {
      const va = get(a), vb = get(b);
      const na = va === null || va === undefined || va === '' || (typeof va === 'number' && Number.isNaN(va));
      const nb = vb === null || vb === undefined || vb === '' || (typeof vb === 'number' && Number.isNaN(vb));
      if (na && nb) return 0;
      if (na) return 1;
      if (nb) return -1;
      const cmp =
        typeof va === 'number' && typeof vb === 'number'
          ? va - vb
          : String(va).localeCompare(String(vb), 'pt-BR', { sensitivity: 'base', numeric: true });
      return sort.dir === 'asc' ? cmp : -cmp;
    });
    return arr;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort]);

  const toggle = (key) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' }));
  const al = (a) => (a === 'right' ? 'text-right' : a === 'center' ? 'text-center' : 'text-left');

  if (!rows.length) return <p className="p-5 text-xs text-slate-500 text-center uppercase">{empty}</p>;
  const visiveis = sorted.slice(0, limit);

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead className="bg-slate-50 sticky top-0 z-10">
            <tr>
              {columns.map((c) => (
                <th
                  key={c.key}
                  onClick={() => toggle(c.key)}
                  title={c.title || ''}
                  className={`py-2 px-2.5 text-[11px] font-bold uppercase text-slate-700 cursor-pointer hover:bg-amber-200/70 select-none border-b border-slate-300 whitespace-nowrap ${al(c.align)}`}
                >
                  {c.label}
                  {sort.key === c.key ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visiveis.map((r, i) => (
              <tr
                key={r.row || r.norm || r.id || r.categoria || r.articulador || i}
                onClick={onRowClick ? () => onRowClick(r) : undefined}
                className={onRowClick ? 'hover:bg-amber-50/60 cursor-pointer transition-colors' : ''}
              >
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={`py-2 px-2.5 text-xs text-slate-800 ${al(c.align)} ${c.nowrap === false ? '' : 'whitespace-nowrap'}`}
                  >
                    {c.render ? c.render(r) : r[c.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sorted.length > limit && (
        <div className="p-2.5 text-center border-t border-slate-200 print:hidden">
          <button
            onClick={() => setLimit((l) => l + pageSize)}
            className="px-4 py-1.5 text-xs font-bold border border-slate-300 bg-white hover:bg-amber-100"
          >
            Ver mais ({sorted.length - limit} restantes)
          </button>
        </div>
      )}
    </div>
  );
}

function GraficoTimelineSVG({ timeline, modo = 'diario' }) {
  if (!timeline || !timeline.length) {
    return <p className="p-6 text-center text-xs text-slate-400">Sem datas válidas no recorte atual.</p>;
  }
  const w = 880, h = 220, padL = 58, padR = 20, padT = 18, padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const valores = timeline.map((t) => (modo === 'acumulado' ? t.acumulado : t.unidades));
  const maxVal = Math.max(10, ...valores);
  const stepX = timeline.length > 1 ? plotW / (timeline.length - 1) : plotW;

  const pontos = timeline.map((t, i) => {
    const val = modo === 'acumulado' ? t.acumulado : t.unidades;
    const x = timeline.length === 1 ? padL + plotW / 2 : padL + i * stepX;
    const y = padT + plotH - (val / maxVal) * plotH;
    return { ...t, val, x, y };
  });

  const polylinePts = pontos.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPts = `${pontos[0].x.toFixed(1)},${padT + plotH} ${polylinePts} ${pontos[pontos.length - 1].x.toFixed(1)},${padT + plotH}`;
  const passoLabel = Math.max(1, Math.ceil(pontos.length / 9));

  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full min-w-[540px] h-auto select-none">
        {[0, 0.25, 0.5, 0.75, 1].map((r) => {
          const y = padT + plotH * (1 - r);
          return (
            <g key={r}>
              <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
              <text x={padL - 8} y={y + 3} fontSize="10" fill="#64748b" textAnchor="end" fontWeight="700">
                {fmtInt(Math.round(maxVal * r))}
              </text>
            </g>
          );
        })}
        <line x1={padL} y1={padT + plotH} x2={w - padR} y2={padT + plotH} stroke="#64748b" strokeWidth="1.5" />

        {pontos.length > 1 && <polygon points={areaPts} fill="#0F766E" fillOpacity="0.12" />}
        {pontos.length > 1 && <polyline points={polylinePts} fill="none" stroke="#0F766E" strokeWidth="2.4" />}

        {pontos.map((p, i) => (
          <g key={p.data}>
            <circle cx={p.x} cy={p.y} r="3.6" fill="#CA8A04" stroke="#ffffff" strokeWidth="1.2">
              <title>{`${fmtDataBr(p.data)}\n${modo === 'acumulado' ? 'Acumulado' : 'No dia'}: ${fmtInt(p.val)} un.\nPedidos: ${p.pedidos}`}</title>
            </circle>
            {(i % passoLabel === 0 || i === pontos.length - 1) && (
              <text x={p.x} y={padT + plotH + 18} fontSize="10" fill="#475569" textAnchor="middle" fontWeight="700">
                {fmtDataBr(p.data).slice(0, 5)}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

/* --------------------- status na tela de Configurações -------------------- */
export function MateriaisStatus({ materiais, status, erro, recarregar }) {
  const ok = Boolean(materiais);
  return (
    <div className="border border-slate-200 p-5 bg-white">
      <h3 className="text-sm font-bold uppercase text-amber-800 border-b border-slate-200 pb-2 mb-3">
        Materiais de Campanha 2026 (Pedidos e Estoque)
      </h3>
      <p className="text-xs text-slate-700 mb-1">
        Situação:{' '}
        <strong className={ok ? 'text-teal-700' : 'text-rose-700'}>
          {status === 'loading'
            ? 'carregando...'
            : ok
            ? status === 'ok-cache'
              ? 'usando cópia local (servidor indisponível)'
              : 'conectado'
            : 'indisponível'}
        </strong>
      </p>
      {ok && (
        <p className="text-xs text-slate-500 mb-1">
          {fmtInt(materiais.totalPedidos)} pedidos ({fmtInt(materiais.totalEnviados)} ENVIADO · {fmtInt(materiais.totalPendentes)} PENDENTE) •{' '}
          {fmtInt(materiais.estoque.length)} itens de estoque • lido em{' '}
          {materiais.atualizadoEm ? new Date(materiais.atualizadoEm).toLocaleString('pt-BR') : '—'}
        </p>
      )}
      {erro && <p className="text-xs text-rose-700 mb-1">{erro}</p>}
      <button onClick={recarregar} className="mt-2 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 hover:bg-amber-100">
        Recarregar Materiais
      </button>
    </div>
  );
}

/* ------- bloco compacto nas Fichas (Município e Articulador) -------------- */
export function MateriaisPerfil({
  type,
  value,
  materiais,
  eleitoral = null,
  openEntityFicha = null,
  onAbrirPainel = null,
}) {
  const dados = useMemo(() => {
    if (!materiais || !value || (type !== 'municipio' && type !== 'articulador')) return null;
    const base = calcularAnaliseMateriais({
      materiais,
      eleitoral,
      filtros: { status: 'TODOS', escopo: 'todos' },
    });
    if (!base) return null;

    const kVal = norm(value);
    if (type === 'municipio') {
      const pedidosMun = base.pedidosFiltrados.filter((p) => p.munNorm === kVal);
      if (!pedidosMun.length) return null;
      const enviados = pedidosMun.filter((p) => p.status === 'ENVIADO');
      const unidEnv = enviados.reduce((s, p) => s + p.qtdEnviada, 0);
      const unidSol = pedidosMun.reduce((s, p) => s + p.qtdSolicitada, 0);
      const cidInfo = base.porMunicipio.find((c) => c.norm === kVal) || null;
      return {
        modo: 'municipio',
        pedidos: pedidosMun,
        enviadosQtd: enviados.length,
        pendentesQtd: pedidosMun.length - enviados.length,
        unidEnv,
        unidSol,
        vComp: cidInfo ? cidInfo.vComp : 0,
        delta: cidInfo ? cidInfo.delta : 0,
        deltaPct: cidInfo ? cidInfo.deltaPct : null,
        unidPorVoto: cidInfo && cidInfo.vComp > 0 && unidEnv > 0 ? unidEnv / cidInfo.vComp : null,
        resultado: cidInfo ? cidInfo.resultado : 'sem_material',
        anoComp: base.anoComp,
      };
    }

    // Ficha de Articulador: pedidos na Coluna B (+ menções como Liderança/Retirante na Coluna E)
    const pedidosArt = base.pedidosFiltrados.filter((p) => p.articuladorNorm === kVal);
    const pedidosRetirante = base.pedidosFiltrados.filter((p) => p.articuladorNorm !== kVal && p.liderancaNorm === kVal);
    if (!pedidosArt.length && !pedidosRetirante.length) return null;

    const todos = [...pedidosArt, ...pedidosRetirante];
    const enviados = todos.filter((p) => p.status === 'ENVIADO');
    const unidEnv = enviados.reduce((s, p) => s + p.qtdEnviada, 0);
    const unidSol = todos.reduce((s, p) => s + p.qtdSolicitada, 0);
    const munisSet = new Set(todos.map((p) => p.munNorm).filter(Boolean));
    return {
      modo: 'articulador',
      pedidos: todos,
      qtdColB: pedidosArt.length,
      qtdColE: pedidosRetirante.length,
      enviadosQtd: enviados.length,
      pendentesQtd: todos.length - enviados.length,
      unidEnv,
      unidSol,
      munisQtd: munisSet.size,
      anoComp: base.anoComp,
    };
  }, [type, value, materiais, eleitoral]);

  if (!dados) return null;

  return (
    <div className="p-4 border-b border-slate-200 bg-amber-50/35 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xs sm:text-sm font-bold uppercase text-slate-800 tracking-wider flex items-center">
            <span className="w-2 h-4 bg-amber-400 mr-2" />
            Materiais de Campanha — {value}
          </h2>
          {dados.modo === 'municipio' && <BadgeResultadoMat resultado={dados.resultado} />}
        </div>
        {onAbrirPainel && (
          <button
            type="button"
            onClick={onAbrirPainel}
            className="px-2.5 py-1 text-[11px] font-bold bg-amber-400 text-slate-900 hover:bg-amber-300 border border-slate-800 print:hidden"
          >
            Abrir análise completa de Materiais →
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="bg-white border border-slate-200 p-3">
          <p className="text-[10px] font-bold uppercase text-slate-500">Material Enviado</p>
          <p className="text-lg font-extrabold text-amber-800">{fmtInt(dados.unidEnv)} un.</p>
          <p className="text-[11px] text-slate-500">solicitado total: {fmtInt(dados.unidSol)} un.</p>
        </div>
        <div className="bg-white border border-slate-200 p-3">
          <p className="text-[10px] font-bold uppercase text-slate-500">Pedidos Registrados</p>
          <p className="text-lg font-extrabold text-slate-900">{fmtInt(dados.pedidos.length)}</p>
          <p className="text-[11px] text-slate-500">
            {fmtInt(dados.enviadosQtd)} enviados • {fmtInt(dados.pendentesQtd)} pendentes
          </p>
        </div>
        {dados.modo === 'municipio' ? (
          <>
            <div className="bg-white border border-slate-200 p-3">
              <p className="text-[10px] font-bold uppercase text-slate-500">Aproveitamento ({dados.anoComp})</p>
              <p className="text-lg font-extrabold text-teal-800">
                {dados.unidPorVoto !== null ? `${fmtDec(dados.unidPorVoto)} un./voto` : '—'}
              </p>
              <p className="text-[11px] text-slate-500">{fmtInt(dados.vComp)} votos em {dados.anoComp}</p>
            </div>
            <div className="bg-white border border-slate-200 p-3">
              <p className="text-[10px] font-bold uppercase text-slate-500">Variação Eleitoral</p>
              <p className="text-lg font-extrabold text-slate-900">
                <DeltaVotosMat v={dados.delta} pct={dados.deltaPct} />
              </p>
              <p className="text-[11px] text-slate-500">no município</p>
            </div>
          </>
        ) : (
          <>
            <div className="bg-white border border-slate-200 p-3">
              <p className="text-[10px] font-bold uppercase text-slate-500">Municípios Alcançados</p>
              <p className="text-lg font-extrabold text-teal-800">{fmtInt(dados.munisQtd)}</p>
              <p className="text-[11px] text-slate-500">com destino identificado</p>
            </div>
            <div className="bg-white border border-slate-200 p-3">
              <p className="text-[10px] font-bold uppercase text-slate-500">Vínculo nos Pedidos</p>
              <p className="text-lg font-extrabold text-slate-900">{fmtInt(dados.qtdColB)} art. · {fmtInt(dados.qtdColE)} ret.</p>
              <p className="text-[11px] text-slate-500">articulador (col B) / retirante (col E)</p>
            </div>
          </>
        )}
      </div>

      <div className="bg-white border border-slate-300">
        <div className="bg-slate-100 px-3 py-1.5 text-[11px] font-bold uppercase text-slate-800 border-b border-slate-300">
          Pedidos de Material ({dados.pedidos.length}) — Data Agendada (Coluna M)
        </div>
        <TabelaMat
          rows={dados.pedidos}
          initialSort={{ key: 'dataRef', dir: 'desc' }}
          pageSize={15}
          columns={[
            { key: 'dataRef', label: 'Data Agendada', align: 'left', render: (p) => <strong>{fmtDataBr(p.dataRef) || '—'}</strong> },
            {
              key: 'status', label: 'Status', align: 'center',
              render: (p) => (
                <span className={`px-2 py-0.5 text-[10px] font-bold uppercase ${p.status === 'ENVIADO' ? 'bg-teal-700 text-white' : 'bg-amber-300 text-slate-900'}`}>
                  {p.status}
                </span>
              ),
            },
            {
              key: 'destino', label: 'Destino / Local', align: 'left',
              render: (p) => (
                <span>
                  {p.munNome && openEntityFicha ? (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); openEntityFicha('municipio', p.munNome); }}
                      className="font-bold text-teal-800 hover:underline text-left"
                    >
                      {p.destino || p.munNome}
                    </button>
                  ) : (p.destino || <span className="text-slate-400 italic">Retirada (s/ destino)</span>)}
                  {p.munNorm === 'FLORIANOPOLIS' && p.bairroFloripa && openEntityFicha && (
                    <span className="block text-[10px] text-slate-500">
                      Bairro:{' '}
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); openEntityFicha('bairro', p.bairroFloripa); }}
                        title="Abrir a ficha do bairro"
                        className="font-semibold text-teal-800 hover:underline"
                      >
                        {p.bairroFloripa}
                      </button>
                    </span>
                  )}
                </span>
              ),
            },
            { key: 'articulador', label: 'Articulador', align: 'left', render: (p) => (p.articulador && openEntityFicha ? (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); openEntityFicha('articulador', p.articulador); }}
                title="Abrir a ficha do articulador"
                className="font-bold text-rose-700 hover:underline text-left"
              >
                {p.articulador}
              </button>
            ) : <strong className="text-rose-700">{p.articulador || '—'}</strong>) },
            { key: 'lideranca', label: 'Liderança / Retirante', align: 'left', render: (p) => p.lideranca || '—' },
            { key: 'qtdEnviada', label: 'Enviado', align: 'right', render: (p) => (p.status === 'ENVIADO' ? <strong className="text-amber-800">{fmtInt(p.qtdEnviada)}</strong> : <span className="text-slate-300">0</span>) },
            { key: 'qtdSolicitada', label: 'Solicitado', align: 'right', render: (p) => fmtInt(p.qtdSolicitada) },
            { key: 'resumoMateriais', label: 'Itens', align: 'left', nowrap: false, render: (p) => <span className="text-[11px] text-slate-600">{p.resumoMateriais}</span> },
          ]}
        />
      </div>
    </div>
  );
}

/* ==================== VISÃO COMPLETA: MATERIAIS DE CAMPANHA =============== */
export function MateriaisView({
  materiais,
  status,
  erro,
  recarregar,
  atualizarStatusLocal,
  mobilizacao = null,
  eleitoral = null,
  leads = null,
  emendasTodas = [],
  openEntityFicha = null,
  exportRows,
}) {
  const [aba, setAba] = useState('municipios');
  const [modoTimeline, setModoTimeline] = useState('diario');
  const [mostrarSimbolico, setMostrarSimbolico] = useState(false);

  const [filtros, setFiltrosState] = useState({
    escopo: 'todos',      // 'todos' | 'interior' | 'florianopolis'
    status: 'ENVIADO',    // 'ENVIADO' | 'PENDENTE' | 'TODOS'
    articulador: '',
    categoria: '',
    modo: '',
    regiao: '',
    dataIni: '',
    dataFim: '',
    busca: '',
    campoData: 'dataAgendada',
  });
  const setFiltros = (p) => setFiltrosState((prev) => ({ ...prev, ...p }));

  // Controle de senha em memória (mesma LEADS_ADMIN_PASSWORD) para alterar STATUS
  const [senhaEdicao, setSenhaEdicao] = useState('');
  const [modalStatus, setModalStatus] = useState({ show: false, pedido: null, novoStatus: '', senhaInput: '', erro: '', salvando: false });
  const [modalDesbloquear, setModalDesbloquear] = useState({ show: false, senhaInput: '', erro: '', validando: false });

  const dados = useMemo(
    () =>
      calcularAnaliseMateriais({
        materiais,
        mobilizacao,
        eleitoral,
        leads,
        emendasTodas,
        filtros,
      }),
    [materiais, mobilizacao, eleitoral, leads, emendasTodas, filtros]
  );

  const validarSenhaSessao = async () => {
    if (!modalDesbloquear.senhaInput) return;
    setModalDesbloquear((prev) => ({ ...prev, validando: true, erro: '' }));
    try {
      const resp = await fetch('/api/materiais', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'login', password: modalDesbloquear.senhaInput }),
      });
      const json = await resp.json().catch(() => ({}));
      if (resp.ok && json.ok) {
        setSenhaEdicao(modalDesbloquear.senhaInput);
        setModalDesbloquear({ show: false, senhaInput: '', erro: '', validando: false });
      } else {
        setModalDesbloquear((prev) => ({ ...prev, validando: false, erro: json.erro || 'Senha incorreta.' }));
      }
    } catch (err) {
      setModalDesbloquear((prev) => ({ ...prev, validando: false, erro: 'Sem conexão com o servidor.' }));
    }
  };

  const abrirModalTrocaStatus = (pedido, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    const novoStatus = pedido.status === 'ENVIADO' ? 'PENDENTE' : 'ENVIADO';
    setModalStatus({
      show: true,
      pedido,
      novoStatus,
      senhaInput: senhaEdicao || '',
      erro: '',
      salvando: false,
    });
  };

  const confirmarTrocaStatus = async () => {
    const senhaUsar = senhaEdicao || modalStatus.senhaInput;
    if (!senhaUsar) {
      setModalStatus((prev) => ({ ...prev, erro: 'Digite a senha dos dados sensíveis para alterar o status.' }));
      return;
    }
    setModalStatus((prev) => ({ ...prev, salvando: true, erro: '' }));
    try {
      const resp = await fetch('/api/materiais', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_status',
          password: senhaUsar,
          row: modalStatus.pedido.row,
          status: modalStatus.novoStatus,
        }),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok || !json.ok) {
        if (resp.status === 401) setSenhaEdicao('');
        setModalStatus((prev) => ({ ...prev, salvando: false, erro: json.erro || 'Não foi possível alterar o status.' }));
        return;
      }
      if (!senhaEdicao) setSenhaEdicao(senhaUsar);
      if (atualizarStatusLocal) atualizarStatusLocal(modalStatus.pedido.row, json.status || modalStatus.novoStatus);
      setModalStatus({ show: false, pedido: null, novoStatus: '', senhaInput: '', erro: '', salvando: false });
    } catch (err) {
      setModalStatus((prev) => ({ ...prev, salvando: false, erro: 'Erro de conexão com o servidor.' }));
    }
  };

  if (!materiais || !dados) {
    return (
      <div className="bg-white border border-slate-300 p-6">
        <h3 className="text-base font-bold uppercase text-slate-900 mb-2">Materiais de Campanha 2026</h3>
        {status === 'loading' || status === 'atualizando' ? (
          <p className="text-sm text-slate-600">Carregando pedidos e estoque da planilha...</p>
        ) : (
          <>
            <p className="text-sm text-slate-700 mb-2">Não foi possível carregar os dados de materiais.</p>
            <p className="text-xs text-rose-700 font-semibold mb-3">{erro}</p>
            <button onClick={recarregar} className="bg-teal-700 text-white text-xs font-bold uppercase px-4 py-2 hover:bg-teal-800">
              Tentar novamente
            </button>
          </>
        )}
      </div>
    );
  }

  const R = dados.resumo;
  const C = dados.comparativo;
  const temFiltro = Boolean(
    filtros.escopo !== 'todos' ||
    filtros.status !== 'ENVIADO' ||
    filtros.articulador ||
    filtros.categoria ||
    filtros.modo ||
    filtros.regiao ||
    filtros.dataIni ||
    filtros.dataFim ||
    filtros.busca
  );
  const limparFiltros = () =>
    setFiltrosState({
      escopo: 'todos', status: 'ENVIADO', articulador: '', categoria: '', modo: '', regiao: '', dataIni: '', dataFim: '', busca: '', campoData: 'dataAgendada',
    });

  const exportarCSV = () => {
    if (!exportRows) return;
    if (aba === 'municipios') {
      return exportRows(
        dados.porMunicipio.map((m) => ({
          Município: m.nome,
          Região: m.regiao,
          Pedidos: m.pedidos,
          'Pedidos ENVIADO': m.pedidosEnviados,
          'Unidades (filtro)': m.unidades,
          'Unidades Enviadas': m.unidEnviadas,
          'Unidades Solicitadas': m.unidSolicitadas,
          'Ações Mobilização': m.mobAcoes,
          [`Votos ${dados.anoBase}`]: m.vBase,
          [`Votos ${dados.anoComp}`]: m.vComp,
          Variação: m.delta,
          'Variação %': m.deltaPct !== null ? m.deltaPct.toFixed(1).replace('.', ',') : '',
          [`Unid./Voto ${dados.anoComp}`]: m.unidPorVoto !== null ? m.unidPorVoto.toFixed(1).replace('.', ',') : '',
          'Unid./Voto Novo': m.unidPorVotoNovo !== null ? m.unidPorVotoNovo.toFixed(1).replace('.', ',') : '',
          Conversão: RESULTADOS_MATERIAIS[m.resultado]?.label || '',
          Leads: m.leads,
          'Emendas (R$)': dinheiroCsv(m.emendasVal),
          Articuladores: m.articuladores,
          'Último Envio (Col M)': fmtDataBr(m.ultimaData),
        })),
        'tabulum_materiais_municipios_votos.csv'
      );
    }
    if (aba === 'articuladores') {
      return exportRows(
        dados.porArticulador.map((a) => ({
          Articulador: a.articulador,
          Pedidos: a.pedidos,
          Enviados: a.enviados,
          Pendentes: a.pendentes,
          'Unidades (filtro)': a.unidades,
          'Unidades Enviadas': a.unidEnviadas,
          Municípios: a.municipiosQtd,
          [`Votos ${dados.anoBase}`]: a.vBase,
          [`Votos ${dados.anoComp}`]: a.vComp,
          Variação: a.delta,
          [`Unid./Voto ${dados.anoComp}`]: a.unidPorVoto !== null ? a.unidPorVoto.toFixed(1).replace('.', ',') : '',
        })),
        'tabulum_materiais_articuladores.csv'
      );
    }
    if (aba === 'estoque') {
      const baseEst = mostrarSimbolico ? [...dados.estoqueReal, ...dados.estoqueSimbolico] : dados.estoqueReal;
      return exportRows(
        baseEst.map((e) => ({
          Material: e.nome,
          Categoria: e.categoria,
          Controle: e.simbolico ? 'Simbólico (9999)' : 'Estoque Real',
          'Total Adquirido': e.totalAdquirido,
          'Em Estoque': e.disponivel,
          'Escoado Físico': e.escoadoFisico,
          'Enviado nos Pedidos (filtro)': e.enviadoFiltro,
          'Solicitado nos Pedidos (filtro)': e.solicitadoFiltro,
          '% Aproveitamento': e.pctAproveitamento !== null ? e.pctAproveitamento.toFixed(1).replace('.', ',') : '',
          'Saída Natural': e.saidaNaturalItem,
        })),
        'tabulum_materiais_estoque.csv'
      );
    }
    return exportRows(
      dados.pedidosFiltrados.map((p) => ({
        Linha: p.row,
        'Data Agendada (Col M)': fmtDataBr(p.dataAgendada),
        'Data Pedido (Col A)': fmtDataBr(p.dataPedido),
        Status: p.status,
        Articulador: p.articulador,
        'Liderança / Retirante': p.lideranca,
        Modo: p.modoRecebimento,
        Destino: p.destino,
        'Município Resolvido': p.munNome,
        'Bairro (Floripa)': p.bairroFloripa,
        'Qtd Enviada': p.qtdEnviada,
        'Qtd Solicitada': p.qtdSolicitada,
        Materiais: p.resumoMateriais,
        Observações: p.observacoes,
      })),
      'tabulum_materiais_pedidos_filtrados.csv'
    );
  };

  const maxCatUnid = Math.max(1, ...dados.porCategoria.map((c) => c.unidades));

  return (
    <div className="space-y-4">
      {/* Barra superior de recorte + ações + botão de edição protegida */}
      <div className="bg-white border border-slate-300 p-3 space-y-2.5 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-extrabold uppercase text-slate-600">Recorte:</span>
            <div className="flex border border-slate-300 bg-white overflow-hidden">
              {[
                { id: 'todos', label: 'SC Inteira' },
                { id: 'interior', label: 'Só Interior' },
                { id: 'florianopolis', label: 'Apenas Florianópolis' },
              ].map((opt, idx) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFiltros({ escopo: opt.id })}
                  className={`px-2.5 py-1 text-xs font-bold transition-colors ${
                    idx > 0 ? 'border-l border-slate-300' : ''
                  } ${filtros.escopo === opt.id ? 'bg-teal-700 text-white' : 'text-slate-700 hover:bg-teal-50'}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex border border-slate-300 bg-white overflow-hidden">
              {[
                { id: 'ENVIADO', label: `Enviados (${materiais.totalEnviados})` },
                { id: 'PENDENTE', label: `Pendentes (${materiais.totalPendentes})` },
                { id: 'TODOS', label: `Todos (${materiais.totalPedidos})` },
              ].map((opt, idx) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFiltros({ status: opt.id })}
                  className={`px-2.5 py-1 text-xs font-bold transition-colors ${
                    idx > 0 ? 'border-l border-slate-300' : ''
                  } ${filtros.status === opt.id ? 'bg-amber-600 text-white' : 'text-slate-700 hover:bg-amber-50'}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {senhaEdicao ? (
              <button
                type="button"
                onClick={() => setSenhaEdicao('')}
                className="px-2.5 py-1 text-xs font-bold bg-teal-700 text-white border border-teal-900 hover:bg-teal-800"
                title="Clique para bloquear novamente a edição de status"
              >
                Edição de status liberada (bloquear)
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setModalDesbloquear({ show: true, senhaInput: '', erro: '', validando: false })}
                className="px-2.5 py-1 text-xs font-bold bg-amber-200 text-slate-900 border border-slate-400 hover:bg-amber-300"
                title="Usa a mesma senha dos dados sensíveis de Leads"
              >
                Liberar edição de status (senha)
              </button>
            )}
            <button onClick={exportarCSV} className="px-2.5 py-1 text-xs font-bold bg-white border border-slate-300 hover:bg-amber-100">
              Baixar CSV
            </button>
            <button onClick={recarregar} className="px-2.5 py-1 text-xs font-bold bg-white border border-slate-300 hover:bg-amber-100">
              {status === 'atualizando' ? 'Atualizando...' : 'Atualizar'}
            </button>
          </div>
        </div>

        {/* Filtros detalhados */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 text-xs">
          <input
            type="text"
            value={filtros.busca}
            onChange={(e) => setFiltros({ busca: e.target.value })}
            placeholder="Buscar cidade, articulador, liderança, item..."
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 focus:outline-none focus:border-teal-700 focus:bg-white"
          />
          <select
            value={filtros.articulador}
            onChange={(e) => setFiltros({ articulador: e.target.value })}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
          >
            <option value="">Todos os Articuladores ({materiais.articuladores.length})</option>
            {materiais.articuladores.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
          <select
            value={filtros.categoria}
            onChange={(e) => setFiltros({ categoria: e.target.value })}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
          >
            <option value="">Todas as Categorias ({materiais.categorias.length})</option>
            {materiais.categorias.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select
            value={filtros.regiao}
            onChange={(e) => setFiltros({ regiao: e.target.value })}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
          >
            <option value="">Todas as Regiões ({dados.regioesOpcoes.length})</option>
            {dados.regioesOpcoes.map((rg) => <option key={rg} value={rg}>{rg}</option>)}
          </select>
          <input
            type="date"
            value={filtros.dataIni}
            onChange={(e) => setFiltros({ dataIni: e.target.value })}
            title="Data agendada inicial (Coluna M)"
            className="px-2 py-1.5 bg-slate-50 border border-slate-300 text-slate-800"
          />
          <input
            type="date"
            value={filtros.dataFim}
            onChange={(e) => setFiltros({ dataFim: e.target.value })}
            title="Data agendada final (Coluna M)"
            className="px-2 py-1.5 bg-slate-50 border border-slate-300 text-slate-800"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-slate-600">
            <label className="flex items-center gap-1.5">
              <span className="font-bold text-slate-700">Modo:</span>
              <select
                value={filtros.modo}
                onChange={(e) => setFiltros({ modo: e.target.value })}
                className="px-2 py-0.5 bg-slate-50 border border-slate-300 text-xs font-semibold text-slate-800"
              >
                <option value="">Todos</option>
                {materiais.modos.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
            <span className="text-[11px]">
              Data de referência: <strong>{filtros.campoData === 'dataAgendada' ? 'Data Agendada (Coluna M)' : 'Data de Inclusão (Coluna A)'}</strong>
            </span>
          </div>
          {temFiltro && (
            <button onClick={limparFiltros} className="text-rose-700 font-bold hover:underline">
              Restaurar filtros padrão (SC + Enviados)
            </button>
          )}
        </div>
      </div>

      {/* 5 KPIs Principais */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-300 border-t-4 border-t-amber-600 p-3.5">
          <p className="text-[11px] font-bold uppercase text-slate-500">Material no Recorte</p>
          <p className="text-2xl font-extrabold text-amber-800">{fmtInt(R.unidadesFiltro)} un.</p>
          <p className="text-xs text-slate-600">
            {fmtInt(R.pedidos)} pedidos • {fmtDec(R.mediaDiaria)} un./dia
          </p>
        </div>
        <div className="bg-white border border-slate-300 border-t-4 border-t-teal-700 p-3.5">
          <p className="text-[11px] font-bold uppercase text-slate-500">Cidades Alcançadas</p>
          <p className="text-2xl font-extrabold text-teal-800">{fmtInt(R.municipiosComMaterial)} mun.</p>
          <p className="text-xs text-slate-600">
            {fmtInt(dados.contagemRes.converteu)} converteram acima da média
          </p>
        </div>
        <div className="bg-white border border-slate-300 border-t-4 border-t-teal-500 p-3.5">
          <p className="text-[11px] font-bold uppercase text-slate-500">Aproveitamento ({dados.anoComp})</p>
          <p className="text-2xl font-extrabold text-slate-900">
            {R.unidPorVotoComMat !== null ? `${fmtDec(R.unidPorVotoComMat)} un./voto` : '—'}
          </p>
          <p className="text-xs text-slate-600">
            por voto novo: <strong>{R.unidPorVotoNovoComMat !== null ? `${fmtDec(R.unidPorVotoNovoComMat)} un.` : '—'}</strong>
          </p>
        </div>
        <div className="bg-white border border-slate-300 border-t-4 border-t-amber-400 p-3.5">
          <p className="text-[11px] font-bold uppercase text-slate-500">Estoque Real (19 itens)</p>
          <p className="text-2xl font-extrabold text-amber-800">{fmtPct(R.pctAproveitamentoReal, 1)} escoado</p>
          <p className="text-xs text-slate-600">
            {fmtInt(R.totalEscoadoReal)} de {fmtInt(R.totalAdquiridoReal)} (sobra {fmtInt(R.totalDisponivelReal)})
          </p>
        </div>
        <div className="bg-white border border-slate-300 border-t-4 border-t-teal-900 p-3.5">
          <p className="text-[11px] font-bold uppercase text-slate-500">Votos nas Cidades c/ Mat.</p>
          <p className="text-2xl font-extrabold text-teal-900">{fmtInt(R.vCompComMat)}</p>
          <p className="text-xs"><DeltaVotosMat v={R.deltaComMat} pct={R.deltaPctComMat} /></p>
        </div>
      </div>

      {/* Diagnóstico Estratégico: Adiantou produzir e distribuir material? + Sinergia 4 cenários */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 bg-white border border-slate-300 shadow-xs flex flex-col">
          <div className="bg-amber-100/90 border-b border-slate-300 px-3.5 py-2">
            <h3 className="text-xs font-extrabold uppercase text-slate-900">
              Adiantou produzir e distribuir material? ({dados.anoBase}→{dados.anoComp})
            </h3>
            <p className="text-[11px] text-slate-600">
              Comparação direta no recorte ativo (usa mediana para evitar distorção de cidades muito grandes)
            </p>
          </div>
          <div className="p-3.5 space-y-2.5 text-xs text-slate-800 flex-1">
            <div className="p-2.5 bg-teal-50/70 border-l-4 border-teal-700 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold uppercase text-[11px] text-teal-900">Cidades COM vs. SEM Material</span>
                <span className="px-2 py-0.5 text-[10px] font-bold uppercase bg-teal-700 text-white">
                  ρ = {C.rhoDelta !== null ? C.rhoDelta.toFixed(2).replace('.', ',') : '—'}
                </span>
              </div>
              <p className="leading-snug">
                As <strong>{fmtInt(C.com.cidades)} cidades com material</strong> tiveram ganho típico de{' '}
                <strong>{fmtSigned(Math.round(C.com.medianaDelta || 0))} votos ({fmtSignedPct(C.com.medianaPct)})</strong>, contra{' '}
                <strong>{fmtSigned(Math.round(C.sem.medianaDelta || 0))} votos ({fmtSignedPct(C.sem.medianaPct)})</strong> nas{' '}
                <strong>{fmtInt(C.sem.cidades)} cidades sem material</strong>.
              </p>
              <p className="text-[11px] text-slate-600">
                Taxa de crescimento: <strong>{C.com.pctCresceram !== null ? fmtPct(C.com.pctCresceram, 0) : '—'}</strong> das cidades com material aumentaram a votação.
              </p>
            </div>

            <div className="p-2.5 bg-teal-50/40 border-l-4 border-teal-500 space-y-1">
              <span className="font-bold uppercase text-[11px] text-teal-950 block">
                Conversão das Cidades que Receberam Material ({fmtInt(R.municipiosComMaterial)})
              </span>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                <span className="px-2 py-0.5 text-[11px] font-bold bg-teal-700 text-white">
                  Converteu (acima da média): {fmtInt(dados.contagemRes.converteu)}
                </span>
                <span className="px-2 py-0.5 text-[11px] font-bold bg-amber-400 text-slate-950">
                  Cresceu (abaixo média): {fmtInt(dados.contagemRes.cresceu)}
                </span>
                <span className="px-2 py-0.5 text-[11px] font-bold bg-rose-800 text-white">
                  Não converteu: {fmtInt(dados.contagemRes.nao_converteu)}
                </span>
              </div>
            </div>

            <div className="p-2.5 bg-amber-50/70 border-l-4 border-amber-400 space-y-1">
              <span className="font-bold uppercase text-[11px] text-amber-950 block">
                Saída Natural & Retiradas sem Município
              </span>
              <p className="leading-snug">
                No estoque físico real ({fmtInt(dados.estoqueReal.length)} itens, ignorando marcadores simbólicos 9999),{' '}
                <strong>{fmtInt(R.saidaNaturalGlobal)} un. ({fmtPct(R.pctSaidaNatural, 1)})</strong> saíram fora dos pedidos registrados.
              </p>
              {R.pedidosSemMunicipio > 0 && (
                <p className="text-[11px] text-slate-600">
                  No recorte atual há <strong>{fmtInt(R.pedidosSemMunicipio)} pedidos ({fmtInt(R.unidSemMunicipio)} un.)</strong> regionais ou de balcão sem cidade atribuída.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Sinergia 4 Cenários: Material × Mobilização × Votos */}
        <div className="lg:col-span-7 bg-white border border-slate-300 shadow-xs flex flex-col">
          <div className="bg-amber-100/90 border-b border-slate-300 px-3.5 py-2">
            <h3 className="text-xs font-extrabold uppercase text-slate-900">
              Sinergia: Material × Mobilização de Rua × Votos ({dados.anoBase}→{dados.anoComp})
            </h3>
            <p className="text-[11px] text-slate-600">
              Cruza cidades com envio de material contra cidades com mobilização (Florianópolis + Arthur + Liandra)
            </p>
          </div>
          <div className="flex-1">
            <TabelaMat
              rows={dados.sinergia4}
              initialSort={{ key: 'medianaDelta', dir: 'desc' }}
              pageSize={10}
              columns={[
                {
                  key: 'titulo', label: 'Combinação no Território', align: 'left', nowrap: false,
                  render: (g) => (
                    <div>
                      <strong className="text-slate-900 block">{g.titulo}</strong>
                      <span className="text-[10px] text-slate-500">{g.desc}</span>
                    </div>
                  ),
                },
                { key: 'cidades', label: 'Cidades', align: 'center', render: (g) => <strong>{fmtInt(g.cidades)}</strong> },
                { key: 'unidades', label: 'Material', align: 'right', render: (g) => (g.unidades ? <strong className="text-amber-800">{fmtInt(g.unidades)}</strong> : <span className="text-slate-300">—</span>) },
                { key: 'vComp', label: `Votos ${dados.anoComp}`, align: 'right', render: (g) => <strong>{fmtInt(g.vComp)}</strong> },
                { key: 'medianaDelta', label: 'Ganho Típico', align: 'right', render: (g) => <DeltaVotosMat v={g.medianaDelta !== null ? Math.round(g.medianaDelta) : null} pct={g.medianaPct} /> },
                { key: 'pctCresceram', label: '% Cresceram', align: 'center', render: (g) => (g.pctCresceram !== null ? fmtPct(g.pctCresceram, 0) : '—') },
                { key: 'unidPorVoto', label: 'Unid./Voto', align: 'right', render: (g) => (g.unidPorVoto !== null ? fmtDec(g.unidPorVoto) : '—') },
              ]}
            />
          </div>
        </div>
      </div>

      {/* Linha do Tempo (Coluna M) + Categorias de Material */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-white border border-slate-300 shadow-xs">
          <div className="bg-amber-100/90 border-b border-slate-300 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-extrabold uppercase text-slate-900">
                Linha do Tempo de Saída de Material ({filtros.campoData === 'dataAgendada' ? 'Data Agendada — Coluna M' : 'Data do Pedido — Coluna A'})
              </h3>
              <p className="text-[11px] text-slate-600">
                Média no período ({fmtInt(R.diasPeriodo)} dias): <strong>{fmtDec(R.mediaDiaria)} un./dia</strong>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 print:hidden">
              <div className="flex border border-slate-300 bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => setModoTimeline('diario')}
                  className={`px-2 py-0.5 text-[11px] font-bold ${modoTimeline === 'diario' ? 'bg-teal-700 text-white' : 'text-slate-700'}`}
                >
                  Por dia
                </button>
                <button
                  type="button"
                  onClick={() => setModoTimeline('acumulado')}
                  className={`px-2 py-0.5 text-[11px] font-bold border-l border-slate-300 ${modoTimeline === 'acumulado' ? 'bg-teal-700 text-white' : 'text-slate-700'}`}
                >
                  Acumulado
                </button>
              </div>
              <div className="flex border border-slate-300 bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => setFiltros({ campoData: 'dataAgendada' })}
                  className={`px-2 py-0.5 text-[11px] font-bold ${filtros.campoData === 'dataAgendada' ? 'bg-amber-600 text-white' : 'text-slate-700'}`}
                >
                  Data Agendada
                </button>
                <button
                  type="button"
                  onClick={() => setFiltros({ campoData: 'dataPedido' })}
                  className={`px-2 py-0.5 text-[11px] font-bold border-l border-slate-300 ${filtros.campoData === 'dataPedido' ? 'bg-amber-600 text-white' : 'text-slate-700'}`}
                >
                  Data Pedido
                </button>
              </div>
            </div>
          </div>
          <div className="p-3">
            <GraficoTimelineSVG timeline={dados.timeline} modo={modoTimeline} />
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-300 shadow-xs">
          <div className="bg-amber-100/90 border-b border-slate-300 px-3.5 py-2">
            <h3 className="text-xs font-extrabold uppercase text-slate-900">Por Categoria de Material</h3>
            <p className="text-[11px] text-slate-600">Clique em uma categoria para filtrar o painel</p>
          </div>
          <div className="p-3 space-y-2 text-xs">
            {dados.porCategoria.map((c) => {
              const ativo = filtros.categoria === c.categoria;
              const share = R.unidadesFiltro > 0 ? (c.unidades / R.unidadesFiltro) * 100 : 0;
              return (
                <button
                  key={c.categoria}
                  type="button"
                  onClick={() => setFiltros({ categoria: ativo ? '' : c.categoria })}
                  className={`w-full text-left p-2 border transition-colors ${
                    ativo ? 'border-slate-900 bg-teal-50/50 ring-1 ring-teal-700' : 'border-slate-200 hover:bg-amber-50/60'
                  }`}
                >
                  <div className="flex justify-between items-baseline gap-2">
                    <span className="font-bold text-slate-900">{c.categoria}</span>
                    <span className="font-extrabold text-amber-800">
                      {fmtInt(c.unidades)} <span className="font-medium text-[10px] text-slate-500">({fmtPct(share, 0)})</span>
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-200 mt-1">
                    <div className="h-1.5 bg-teal-700" style={{ width: `${(c.unidades / maxCatUnid) * 100}%` }} />
                  </div>
                </button>
              );
            })}
            {dados.porCategoria.length === 0 && (
              <p className="text-xs text-slate-400 text-center py-6">Nenhum material no filtro atual.</p>
            )}
          </div>
        </div>
      </div>

      {/* 4 Abas de Detalhamento */}
      <div className="flex flex-wrap border-b border-slate-300 print:hidden">
        {[
          ['municipios', `Municípios × Votos (${dados.porMunicipio.length})`],
          ['articuladores', `Por Articulador (${dados.porArticulador.length})`],
          ['estoque', `Estoque & Aproveitamento (${dados.estoqueReal.length} reais)`],
          ['pedidos', `Pedidos & Status (${dados.pedidosFiltrados.length})`],
        ].map(([k, label]) => (
          <button
            key={k}
            onClick={() => setAba(k)}
            className={`px-3.5 py-2 text-xs font-bold uppercase border border-b-0 -mb-px ${
              aba === k ? 'bg-white border-slate-300 text-teal-800' : 'bg-slate-100 border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="border border-slate-300 bg-white shadow-xs">
        {/* ABA 1: MUNICÍPIOS × VOTOS */}
        {aba === 'municipios' && (
          <TabelaMat
            rows={dados.porMunicipio}
            initialSort={{ key: 'unidades', dir: 'desc' }}
            onRowClick={openEntityFicha ? (m) => openEntityFicha('municipio', m.nome) : undefined}
            pageSize={80}
            columns={[
              { key: 'nome', label: 'Município', align: 'left', render: (m) => <strong className="text-teal-800 hover:underline">{m.nome}</strong> },
              { key: 'regiao', label: 'Região', align: 'left', render: (m) => m.regiao || '—' },
              { key: 'pedidos', label: 'Ped.', align: 'center', render: (m) => fmtInt(m.pedidos) },
              { key: 'unidades', label: 'Material (un.)', align: 'right', render: (m) => <strong className="text-amber-800">{fmtInt(m.unidades)}</strong> },
              { key: 'mobAcoes', label: 'Mobilização', align: 'center', title: 'Ações/ativações de rua registradas', render: (m) => (m.mobAcoes ? <strong className="text-teal-800">{fmtInt(m.mobAcoes)}</strong> : <span className="text-slate-300">0</span>) },
              { key: 'vBase', label: `Votos ${dados.anoBase}`, align: 'right', render: (m) => fmtInt(m.vBase) },
              { key: 'vComp', label: `Votos ${dados.anoComp}`, align: 'right', render: (m) => <strong>{fmtInt(m.vComp)}</strong> },
              { key: 'delta', label: 'Variação', align: 'right', render: (m) => <DeltaVotosMat v={m.delta} pct={m.deltaPct} /> },
              { key: 'unidPorVoto', label: `Unid./Voto ${dados.anoComp}`, align: 'right', title: 'Menor = maior eficiência de material por voto', render: (m) => (m.unidPorVoto !== null ? <strong>{fmtDec(m.unidPorVoto)}</strong> : '—') },
              { key: 'unidPorVotoNovo', label: 'Unid./Voto Novo', align: 'right', render: (m) => (m.unidPorVotoNovo !== null ? fmtDec(m.unidPorVotoNovo) : '—') },
              { key: 'resultado', label: 'Conversão', align: 'left', render: (m) => <BadgeResultadoMat resultado={m.resultado} /> },
              { key: 'ultimaData', label: 'Último Envio', align: 'center', render: (m) => (m.ultimaData ? fmtDataBr(m.ultimaData) : '—') },
            ]}
          />
        )}

        {/* ABA 2: POR ARTICULADOR (Coluna B) */}
        {aba === 'articuladores' && (
          <TabelaMat
            rows={dados.porArticulador}
            initialSort={{ key: 'unidades', dir: 'desc' }}
            onRowClick={openEntityFicha ? (a) => openEntityFicha('articulador', a.articulador) : undefined}
            pageSize={40}
            columns={[
              { key: 'articulador', label: 'Articulador (Col B)', align: 'left', render: (a) => <strong className="text-rose-700 hover:underline">{a.articulador}</strong> },
              { key: 'pedidos', label: 'Pedidos', align: 'center', render: (a) => fmtInt(a.pedidos) },
              { key: 'enviados', label: 'Enviados / Pend.', align: 'center', render: (a) => `${a.enviados} / ${a.pendentes}` },
              { key: 'unidades', label: 'Material (un.)', align: 'right', render: (a) => <strong className="text-amber-800">{fmtInt(a.unidades)}</strong> },
              { key: 'municipiosQtd', label: 'Municípios', align: 'center', render: (a) => fmtInt(a.municipiosQtd) },
              { key: 'liderancasQtd', label: 'Lideranças', align: 'center', render: (a) => fmtInt(a.liderancasQtd) },
              { key: 'vBase', label: `Votos ${dados.anoBase} (cid.)`, align: 'right', render: (a) => fmtInt(a.vBase) },
              { key: 'vComp', label: `Votos ${dados.anoComp} (cid.)`, align: 'right', render: (a) => <strong>{fmtInt(a.vComp)}</strong> },
              { key: 'delta', label: 'Variação (cid.)', align: 'right', render: (a) => <DeltaVotosMat v={a.delta} pct={a.deltaPct} /> },
              { key: 'unidPorVoto', label: 'Unid./Voto', align: 'right', render: (a) => (a.unidPorVoto !== null ? fmtDec(a.unidPorVoto) : '—') },
            ]}
          />
        )}

        {/* ABA 3: ESTOQUE & APROVEITAMENTO */}
        {aba === 'estoque' && (
          <div>
            <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-700">
                Exibindo <strong>{dados.estoqueReal.length} itens com estoque físico real</strong> (total adquirido {fmtInt(R.totalAdquiridoReal)}, sobra {fmtInt(R.totalDisponivelReal)}).
              </span>
              <label className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer print:hidden">
                <input
                  type="checkbox"
                  checked={mostrarSimbolico}
                  onChange={(e) => setMostrarSimbolico(e.target.checked)}
                />
                Mostrar também os {dados.estoqueSimbolico.length} itens com controle simbólico (9999)
              </label>
            </div>
            <TabelaMat
              rows={mostrarSimbolico ? [...dados.estoqueReal, ...dados.estoqueSimbolico] : dados.estoqueReal}
              initialSort={{ key: 'totalAdquirido', dir: 'desc' }}
              pageSize={60}
              columns={[
                { key: 'nome', label: 'Material', align: 'left', nowrap: false, render: (e) => <strong className="text-slate-900">{e.nome}</strong> },
                { key: 'categoria', label: 'Categoria', align: 'left' },
                {
                  key: 'totalAdquirido', label: 'Adquirido', align: 'right',
                  render: (e) => (e.simbolico ? <span className="text-slate-400 italic">Simbólico ({fmtInt(e.totalAdquirido)})</span> : <strong>{fmtInt(e.totalAdquirido)}</strong>),
                },
                {
                  key: 'disponivel', label: 'Em Estoque', align: 'right',
                  render: (e) => (e.simbolico ? <span className="text-slate-300">—</span> : <strong className="text-teal-800">{fmtInt(e.disponivel)}</strong>),
                },
                {
                  key: 'escoadoFisico', label: 'Escoado Físico', align: 'right',
                  render: (e) => (e.simbolico ? <span className="text-slate-300">—</span> : <strong className="text-amber-800">{fmtInt(e.escoadoFisico)}</strong>),
                },
                {
                  key: 'pctAproveitamento', label: '% Aproveit.', align: 'right',
                  render: (e) => (e.pctAproveitamento !== null ? <strong>{fmtPct(e.pctAproveitamento, 1)}</strong> : <span className="text-slate-300">—</span>),
                },
                { key: 'enviadoFiltro', label: 'Enviado (filtro)', align: 'right', render: (e) => (e.enviadoFiltro ? fmtInt(e.enviadoFiltro) : <span className="text-slate-300">0</span>) },
                { key: 'solicitadoFiltro', label: 'Solicitado (filtro)', align: 'right', render: (e) => (e.solicitadoFiltro ? fmtInt(e.solicitadoFiltro) : <span className="text-slate-300">0</span>) },
                {
                  key: 'saidaNaturalItem', label: 'Saída Natural', align: 'right', title: 'Escoado físico que não passou pelos pedidos registrados',
                  render: (e) => (e.simbolico ? <span className="text-slate-300">—</span> : (e.saidaNaturalItem > 0 ? <span className="text-rose-700 font-semibold">{fmtInt(e.saidaNaturalItem)}</span> : '0')),
                },
              ]}
            />
          </div>
        )}

        {/* ABA 4: PEDIDOS & STATUS (COM EDIÇÃO PROTEGIDA POR SENHA) */}
        {aba === 'pedidos' && (
          <div>
            <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 print:hidden">
              <span>
                Clique na etiqueta de <strong>STATUS</strong> de qualquer pedido para alternar entre <strong>ENVIADO</strong> e <strong>PENDENTE</strong> na planilha (protegido pela senha dos Leads).
              </span>
              {senhaEdicao && (
                <span className="font-bold text-teal-800">Modo de edição ativo nesta aba</span>
              )}
            </div>
            <TabelaMat
              rows={dados.pedidosFiltrados}
              initialSort={{ key: 'dataRef', dir: 'desc' }}
              pageSize={100}
              columns={[
                { key: 'row', label: 'L-', align: 'center', render: (p) => <span className="text-slate-400 font-bold">{p.row}</span> },
                { key: 'dataRef', label: 'Data Agendada', align: 'left', render: (p) => <strong>{fmtDataBr(p.dataAgendada || p.dataPedido) || '—'}</strong> },
                {
                  key: 'status', label: 'Status (editar)', align: 'center',
                  render: (p) => (
                    <button
                      type="button"
                      onClick={(e) => abrirModalTrocaStatus(p, e)}
                      title="Clique para alterar o status na planilha (exige senha)"
                      className={`px-2 py-0.5 text-[10px] font-extrabold uppercase border transition-transform hover:scale-105 ${
                        p.status === 'ENVIADO'
                          ? 'bg-teal-700 text-white border-teal-900 hover:bg-teal-800'
                          : 'bg-amber-300 text-slate-900 border-slate-700 hover:bg-amber-400'
                      }`}
                    >
                      {p.status} ✎
                    </button>
                  ),
                },
                {
                  key: 'articulador', label: 'Articulador', align: 'left',
                  render: (p) => p.articulador && openEntityFicha ? (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); openEntityFicha('articulador', p.articulador); }}
                      className="font-bold text-rose-700 hover:underline"
                    >
                      {p.articulador}
                    </button>
                  ) : (p.articulador || '—'),
                },
                { key: 'lideranca', label: 'Liderança / Retirante', align: 'left', render: (p) => p.lideranca || '—' },
                {
                  key: 'destino', label: 'Destino / Município', align: 'left',
                  render: (p) => (
                    <div>
                      {p.munNome && openEntityFicha ? (
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); openEntityFicha('municipio', p.munNome); }}
                          className="font-bold text-teal-800 hover:underline text-left block"
                        >
                          {p.munNome}
                        </button>
                      ) : (
                        <span className="font-semibold text-slate-700 block">{p.destino || 'Sem destino'}</span>
                      )}
                      {p.destino && norm(p.destino) !== p.munNorm && (
                        <span className="text-[10px] text-slate-500">{p.destino}</span>
                      )}
                    </div>
                  ),
                },
                { key: 'modoRecebimento', label: 'Modo', align: 'left', render: (p) => p.modoRecebimento || '—' },
                { key: 'qtdEnviada', label: 'Enviado', align: 'right', render: (p) => (p.status === 'ENVIADO' ? <strong className="text-amber-800">{fmtInt(p.qtdEnviada)}</strong> : <span className="text-slate-300">0</span>) },
                { key: 'qtdSolicitada', label: 'Solicitado', align: 'right', render: (p) => fmtInt(p.qtdSolicitada) },
                { key: 'resumoMateriais', label: 'Materiais', align: 'left', nowrap: false, render: (p) => <span className="text-[11px] text-slate-600">{p.resumoMateriais}</span> },
              ]}
            />
          </div>
        )}
      </div>

      {/* Modal 1: Liberar sessão de edição de status */}
      {modalDesbloquear.show && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4 print:hidden">
          <div className="bg-white border-2 border-slate-900 shadow-xl w-full max-w-sm p-5 space-y-4">
            <h3 className="text-sm font-extrabold uppercase text-slate-900">
              Liberar Edição de Status (Materiais)
            </h3>
            <p className="text-xs text-slate-600">
              Digite a mesma senha usada para acessar os dados sensíveis dos <strong>Leads</strong>. A senha fica apenas na memória desta aba.
            </p>
            {modalDesbloquear.erro && (
              <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-300 p-2">{modalDesbloquear.erro}</p>
            )}
            <input
              type="password"
              value={modalDesbloquear.senhaInput}
              onChange={(e) => setModalDesbloquear((prev) => ({ ...prev, senhaInput: e.target.value }))}
              onKeyDown={(e) => e.key === 'Enter' && validarSenhaSessao()}
              placeholder="Senha dos Leads"
              className="w-full px-3 py-2 text-sm border border-slate-300 focus:outline-none focus:border-teal-700"
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={modalDesbloquear.validando}
                onClick={() => setModalDesbloquear({ show: false, senhaInput: '', erro: '', validando: false })}
                className="px-3 py-1.5 text-xs font-bold border border-slate-300 bg-white hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={modalDesbloquear.validando}
                onClick={validarSenhaSessao}
                className="px-4 py-1.5 text-xs font-bold bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {modalDesbloquear.validando ? 'Validando...' : 'Liberar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Confirmar troca de STATUS na planilha */}
      {modalStatus.show && modalStatus.pedido && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4 print:hidden">
          <div className="bg-white border-2 border-slate-900 shadow-xl w-full max-w-md p-5 space-y-4">
            <h3 className="text-sm font-extrabold uppercase text-slate-900 border-b border-slate-200 pb-2">
              Alterar Status do Pedido (Linha {modalStatus.pedido.row})
            </h3>
            <div className="bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
              <p><strong>Articulador:</strong> {modalStatus.pedido.articulador || '—'} • <strong>Liderança:</strong> {modalStatus.pedido.lideranca || '—'}</p>
              <p><strong>Destino:</strong> {modalStatus.pedido.destino || modalStatus.pedido.munNome || 'Sem destino'}</p>
              <p><strong>Data Agendada:</strong> {fmtDataBr(modalStatus.pedido.dataAgendada || modalStatus.pedido.dataPedido) || '—'}</p>
              <p className="pt-1">
                <strong>Mudança:</strong>{' '}
                <span className="line-through text-slate-400">{modalStatus.pedido.status}</span> →{' '}
                <strong className={modalStatus.novoStatus === 'ENVIADO' ? 'text-teal-700' : 'text-amber-700'}>
                  {modalStatus.novoStatus}
                </strong>
              </p>
            </div>

            {!senhaEdicao && (
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                  Senha de autorização (mesma dos Leads)
                </label>
                <input
                  type="password"
                  value={modalStatus.senhaInput}
                  onChange={(e) => setModalStatus((prev) => ({ ...prev, senhaInput: e.target.value }))}
                  onKeyDown={(e) => e.key === 'Enter' && confirmarTrocaStatus()}
                  placeholder="Digite a senha"
                  className="w-full px-3 py-2 text-sm border border-slate-300 focus:outline-none focus:border-teal-700"
                  autoFocus
                />
              </div>
            )}

            {modalStatus.erro && (
              <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-300 p-2">{modalStatus.erro}</p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={modalStatus.salvando}
                onClick={() => setModalStatus({ show: false, pedido: null, novoStatus: '', senhaInput: '', erro: '', salvando: false })}
                className="px-3 py-1.5 text-xs font-bold border border-slate-300 bg-white hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={modalStatus.salvando}
                onClick={confirmarTrocaStatus}
                className="px-4 py-1.5 text-xs font-bold bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {modalStatus.salvando ? 'Gravando na planilha...' : `Salvar como ${modalStatus.novoStatus}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
