import React, { useState, useEffect, useMemo } from 'react';
import { norm, chavesPadrao } from './eleitoral.jsx';
import {
  fmtInt, fmtPct, fmtDataBr, fmtBRLCompact, fmtSigned, fmtSignedPct, fmtHoras, parseCurrency, dinheiroCsv,
} from './motorUnificado.js';
import { useFonteDados } from './useFonteDados.js';
import { calcularResumoFloripa, TEXTO_AVISO, estimarQuantidadeInterior, resumoInteriorTela, faixaDeTotais } from './motorMobilizacao.js';
import { MateriaisView } from './materiais.jsx';

/* ==========================================================================
   TABULUM — Módulo de Mobilização (Florianópolis REPLAN + Interior + Materiais)
   Consome /api/mobilizacao e integra Materiais de Campanha (/api/materiais):
     - Florianópolis : abas BASE_TABULUM e APOIO_BAIRROS (56 bairros REPLAN)
     - Interior      : abas "Ativações Campanha ..." (Arthur, Liandra e futuros)
     - Materiais     : distribuição de materiais x mobilização x votos (Coluna M)
   Cruza com Votos (TSE), Leads (por bairro e por cidade), Emendas, Agendas
   e Associações de Municípios.
   ========================================================================== */

const CACHE_KEY = 'tabulum_mobilizacao_cache_v3';

function limparTextoBusca(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\bcentro\s+(comunitario|de\s+eventos|cultural|de\s+saude|de\s+educacao|municipal|esportivo|integrado|de\s+convivencia|de\s+referencia|pop)\b/g, 'instituicao')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegex(s) {
  return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function siglaAssociacao(assoc) {
  const s = String(assoc || '').trim();
  if (!s) return '—';
  return s.split(' - ')[0].trim();
}

function chavesEquivalentesBairro(munNorm, bairroNorm) {
  const set = new Set([bairroNorm]);
  if (munNorm === 'CANOINHAS' && (bairroNorm === 'CAMPODAGUAVERDE' || bairroNorm === 'CAMPODAAGUAVERDE')) {
    set.add('CAMPODAGUAVERDE');
    set.add('CAMPODAAGUAVERDE');
    set.add('AGUAVERDE');
  }
  if (munNorm === 'INDAIAL' && (bairroNorm === 'ENCANTO' || bairroNorm === 'ENCANO')) {
    set.add('ENCANTO');
    set.add('ENCANO');
  }
  return set;
}

/* ----------------------- carga e preparação da API ------------------------ */
export function prepararMobilizacao(payload) {
  if (!payload || !Array.isArray(payload.acoes)) return null;

  const bairrosOficiais = (Array.isArray(payload.bairrosOficiais) ? payload.bairrosOficiais : [])
    .map((b) => ({
      bairro: String(b.bairro || '').trim(),
      norm: norm(b.bairro),
      regiao: String(b.regiao || '').trim(),
      distrito: String(b.distrito || '').trim(),
    }))
    .filter((b) => b.bairro && b.norm);

  const oficialPorNorm = new Map(bairrosOficiais.map((b) => [b.norm, b]));

  const acoes = payload.acoes.map((a, idx) => {
    const bairros = Array.isArray(a.bairros)
      ? a.bairros.map((x) => String(x || '').trim()).filter(Boolean)
      : [];
    const distritos = Array.isArray(a.distritos)
      ? a.distritos.map((x) => String(x || '').trim()).filter(Boolean)
      : [];
    const regioes = Array.isArray(a.regioes)
      ? a.regioes.map((x) => String(x || '').trim()).filter(Boolean)
      : [];

    return {
      id: a.id || idx + 2,
      data: String(a.data || ''),
      dia: String(a.dia || ''),
      equipe: String(a.equipe || '').trim(),
      acao: String(a.acao || '').trim(),
      status: String(a.status || 'Realizado').trim(),
      cancelado: Boolean(a.cancelado),
      bairro: String(a.bairro || '').trim(),
      bairros,
      bairrosNorm: bairros.map(norm),
      distrito: String(a.distrito || '').trim(),
      distritos,
      regiao: String(a.regiao || '').trim(),
      regioes,
    };
  });

  const ativacoesMunicipios = (Array.isArray(payload.ativacoesMunicipios) ? payload.ativacoesMunicipios : [])
    .map((item, idx) => {
      const municipio = String(item.municipio || '').trim();
      const articulador = String(item.articulador || 'Equipe').trim();
      const bairros = Array.isArray(item.bairros)
        ? item.bairros.map((x) => String(x || '').trim()).filter(Boolean)
        : [];
      const ativacoes = Math.max(0, Math.round(Number(item.ativacoes) || 0));
      const formaPresenca = String(item.formaPresenca || '').trim() || (ativacoes > 0 ? 'Ativações de campanha' : '');
      const observacao = String(item.observacao || '').trim();
      // "7x/semana" = 7 por semana: o total é estimado (ritmo × semanas). O valor original fica guardado.
      const est = estimarQuantidadeInterior({ ativacoes, observacao, formaPresenca });

      return {
        id: String(item.id || `ativ-${idx + 2}`),
        aba: String(item.aba || '').trim(),
        articulador,
        articuladorNorm: norm(articulador),
        municipio,
        norm: norm(municipio),
        ativacoes: est.quantidade,
        ativacoesInformadas: ativacoes,
        ativacoesEstimadas: est.estimada,
        ritmoSemanal: est.ritmo,
        bairros,
        bairrosNorm: bairros.map(norm),
        bairrosTexto: String(item.bairrosTexto || bairros.join(', ')).trim(),
        formaPresenca,
        observacao,
      };
    })
    .filter(
      (item) =>
        item.municipio &&
        item.norm &&
        (item.ativacoes > 0 || item.bairros.length > 0 || item.formaPresenca || item.observacao)
    );

  const equipes = [...new Set(acoes.map((a) => a.equipe).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'pt-BR')
  );
  const regioes = [...new Set(bairrosOficiais.map((b) => b.regiao).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'pt-BR')
  );
  const distritos = [...new Set(bairrosOficiais.map((b) => b.distrito).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'pt-BR')
  );

  const articuladoresInterior = [...new Set(ativacoesMunicipios.map((a) => a.articulador).filter(Boolean))].sort(
    (a, b) => a.localeCompare(b, 'pt-BR')
  );
  const municipiosInterior = [...new Set(ativacoesMunicipios.map((a) => a.municipio).filter(Boolean))].sort(
    (a, b) => a.localeCompare(b, 'pt-BR')
  );
  const formasPresencaInterior = [...new Set(ativacoesMunicipios.map((a) => a.formaPresenca).filter(Boolean))].sort(
    (a, b) => a.localeCompare(b, 'pt-BR')
  );

  const totalAtivacoesInterior = ativacoesMunicipios.reduce((s, a) => s + a.ativacoes, 0);
  const bairrosUnicosInterior = new Set();
  ativacoesMunicipios.forEach((a) => {
    a.bairrosNorm.forEach((kb) => {
      if (kb) bairrosUnicosInterior.add(`${a.norm}|${kb}`);
    });
  });

  const preparado = {
    atualizadoEm: payload.atualizadoEm || null,
    totalAcoes: acoes.length,
    totalRealizadas: acoes.filter((a) => !a.cancelado).length,
    acoes,
    bairrosOficiais,
    oficialPorNorm,
    equipes,
    regioes,
    distritos,
    ativacoesMunicipios,
    articuladoresInterior,
    municipiosInterior,
    formasPresencaInterior,
    totalAtivacoesInterior,
    totalMunicipiosInterior: municipiosInterior.length,
    totalBairrosInterior: bairrosUnicosInterior.size,
  };
  // Ações de rua em Florianópolis (sem bastidores): o mesmo número em todas as telas.
  const faixaInicial = faixaDeTotais(preparado);
  preparado.totalAcoesRua = faixaInicial ? faixaInicial.florianopolis.acoes : preparado.totalRealizadas;
  return preparado;
}

// Nome que abre a ficha completa (o resto da linha continua filtrando).
// comoSpan: usar DENTRO de um botão/cartão clicável (não se aninha botão em botão).
function NomeFicha({ tipo, nome, onOpen, className = 'font-bold text-teal-800 hover:underline text-left', comoSpan = false, children }) {
  if (!onOpen || !nome) return comoSpan ? <span className={className.replace(/hover:\S+/g, '')}>{children || nome}</span> : <strong className="text-teal-800">{children || nome}</strong>;
  const abrir = (e) => { e.stopPropagation(); onOpen(tipo, nome); };
  if (comoSpan) {
    return (
      <span
        role="link"
        tabIndex={0}
        onClick={abrir}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(e); } }}
        title="Abrir a ficha. Clique no resto do cartão para filtrar."
        className={`${className} cursor-pointer`}
      >
        {children || nome}
      </span>
    );
  }
  return (
    <button type="button" onClick={abrir} title="Abrir a ficha. Clique no resto da linha para filtrar." className={className}>
      {children || nome}
    </button>
  );
}

export function useMobilizacaoData() {
  const { payload, status, erro, recarregar } = useFonteDados({
    url: '/api/mobilizacao',
    chaveCache: CACHE_KEY,
    validar: (p) => Array.isArray(p.acoes),
    msgInvalida: 'Resposta inesperada da planilha de mobilização',
  });
  const mobilizacao = useMemo(() => prepararMobilizacao(payload), [payload]);
  return { mobilizacao, status, erro, recarregar };
}

/* --------------------- agregação: FLORIANÓPOLIS (REPLAN) ------------------ */
// O cálculo vive em motorMobilizacao.js (motor único), o mesmo usado pelo painel de
// Florianópolis. Assim aba, mapa e fichas mostram sempre os mesmos números.
function calcularResumoMobilizacao(args) {
  return calcularResumoFloripa(args);
}

// Avisos de qualidade que dizem respeito às planilhas de Florianópolis
const AVISOS_FLORIPA = new Set([
  'bairro_desconhecido', 'distrito_desconhecido', 'regiao_desconhecida',
  'distrito_em_duas_regioes', 'bairros_e_fora_de_floripa', 'sem_local',
]);

const NIVEL_CONTADO_EM = {
  bairro: 'Bairro',
  distrito: 'Distrito',
  regiaoAdm: 'Região',
  municipio: 'Florianópolis (sem local)',
};

/* ---------------- agregação: INTERIOR / ARTICULADORES --------------------- */
export function calcularResumoInterior({
  mobilizacao,
  leads = null,
  eleitoral = null,
  emendasTodas = [],
  agenda = null,
  filtros = {},
}) {
  if (!mobilizacao || !Array.isArray(mobilizacao.ativacoesMunicipios)) return null;

  const chaves = eleitoral && eleitoral.eleicoes && eleitoral.eleicoes.length
    ? chavesPadrao(eleitoral)
    : { baseKey: '', compKey: '' };
  const elBase = eleitoral ? eleitoral.eleicoes.find((e) => e.key === chaves.baseKey) || null : null;
  const elComp = eleitoral ? eleitoral.eleicoes.find((e) => e.key === chaves.compKey) || null : null;
  const anoBase = elBase ? elBase.ano : '2022';
  const anoComp = elComp ? elComp.ano : '2026';

  const buscaNorm = norm(filtros.busca || '');
  const fReg = filtros.regiao || '';
  const fAssoc = filtros.associacao || '';
  const fArt = filtros.articulador || '';
  const fMun = filtros.municipio || '';
  const fForma = filtros.formaPresenca || '';

  // Região e Associação oficiais de cada município (nunca alteradas pela articulação)
  const regPorMun = new Map();
  const assocPorMun = new Map();
  if (eleitoral && eleitoral.regiaoPorChave) {
    eleitoral.regiaoPorChave.forEach((rg, k) => regPorMun.set(k, rg));
  }
  if (eleitoral && eleitoral.associacaoPorChave) {
    eleitoral.associacaoPorChave.forEach((as, k) => assocPorMun.set(k, as));
  }
  (emendasTodas || []).forEach((e) => {
    const k = norm(e['MUNICÍPIO']);
    const rg = String(e.REGIÃO || '').trim();
    if (k && rg && norm(rg) !== 'ESTADUAL' && !regPorMun.has(k)) regPorMun.set(k, rg);
  });

  // Filtra registros de ativações
  const registrosFiltrados = mobilizacao.ativacoesMunicipios.filter((item) => {
    const reg = regPorMun.get(item.norm) || '';
    const assoc = assocPorMun.get(item.norm) || '';
    if (fReg && reg !== fReg) return false;
    if (fAssoc && assoc !== fAssoc) return false;
    if (fArt && norm(item.articulador) !== norm(fArt)) return false;
    if (fMun && item.norm !== norm(fMun)) return false;
    if (fForma && item.formaPresenca !== fForma) return false;
    if (buscaNorm) {
      const txt = norm(`${item.municipio} ${reg} ${assoc} ${item.articulador} ${item.bairrosTexto} ${item.formaPresenca} ${item.observacao}`);
      if (!txt.includes(buscaNorm)) return false;
    }
    return true;
  });

  const munsAtivosSet = new Set(registrosFiltrados.map((r) => r.norm));

  // Leads por município e por (município, bairro)
  const leadsMunMap = new Map();
  const leadsBairroMap = new Map();
  if (leads && Array.isArray(leads.grupos)) {
    leads.grupos.forEach((g) => {
      if (!g.norm || !munsAtivosSet.has(g.norm)) return;
      const q = Number(g.qtd) || 0;
      if (!q) return;
      leadsMunMap.set(g.norm, (leadsMunMap.get(g.norm) || 0) + q);

      const kb = norm(g.bairro);
      if (!kb) return;
      const key = `${g.norm}|${kb}`;
      let rec = leadsBairroMap.get(key);
      if (!rec) {
        rec = { qtd: 0, temas: new Map() };
        leadsBairroMap.set(key, rec);
      }
      rec.qtd += q;
      if (g.tema) rec.temas.set(g.tema, (rec.temas.get(g.tema) || 0) + q);
    });
  }

  // Emendas por município (e textos limpos para casar bairros)
  const emendasMunMap = new Map();
  const emendasListaPorMun = new Map();
  (emendasTodas || []).forEach((e) => {
    const k = norm(e['MUNICÍPIO']);
    if (!k || !munsAtivosSet.has(k)) return;
    const total = parseCurrency(e.TOTAL);
    const pago = parseCurrency(e.PAGO);
    let g = emendasMunMap.get(k);
    if (!g) {
      g = { qtd: 0, total: 0, pago: 0 };
      emendasMunMap.set(k, g);
    }
    g.qtd += 1;
    g.total += total;
    g.pago += pago;

    if (!emendasListaPorMun.has(k)) emendasListaPorMun.set(k, []);
    emendasListaPorMun.get(k).push({
      total,
      pago,
      textoLimpo: limparTextoBusca(`${e.OBJETO || ''} ${e['RAZÃO SOCIAL'] || ''} ${e['Observação'] || ''}`),
    });
  });

  // Agendas presenciais por município (e textos limpos para casar bairros)
  const agendasMunMap = new Map();
  const agendasListaPorMun = new Map();
  if (agenda && Array.isArray(agenda.eventos)) {
    agenda.eventos.forEach((ev) => {
      if (!ev.norm || !munsAtivosSet.has(ev.norm) || ev.online) return;
      let g = agendasMunMap.get(ev.norm);
      if (!g) {
        g = { qtd: 0, horas: 0 };
        agendasMunMap.set(ev.norm, g);
      }
      g.qtd += 1;
      g.horas += Number(ev.horas) || 0;

      if (!agendasListaPorMun.has(ev.norm)) agendasListaPorMun.set(ev.norm, []);
      agendasListaPorMun.get(ev.norm).push(limparTextoBusca(ev.titulo || ''));
    });
  }

  // Agrega por Município (juntando se mais de um articulador atuou na mesma cidade)
  const munAgg = new Map();
  registrosFiltrados.forEach((item) => {
    let m = munAgg.get(item.norm);
    if (!m) {
      m = {
        norm: item.norm,
        municipio: item.municipio,
        regiao: regPorMun.get(item.norm) || '',
        associacao: assocPorMun.get(item.norm) || '',
        ativacoes: 0,
        ativacoesInformadas: 0,
        estimada: false,
        articuladoresSet: new Set(),
        formasSet: new Set(),
        observacoesSet: new Set(),
        bairrosMap: new Map(),
      };
      munAgg.set(item.norm, m);
    }
    m.ativacoes += item.ativacoes;
    m.ativacoesInformadas += item.ativacoesInformadas ?? item.ativacoes;
    if (item.ativacoesEstimadas) m.estimada = true;
    if (item.articulador) m.articuladoresSet.add(item.articulador);
    if (item.formaPresenca) m.formasSet.add(item.formaPresenca);
    if (item.observacao) m.observacoesSet.add(item.observacao);

    item.bairros.forEach((bNome) => {
      const kb = norm(bNome);
      if (!kb) return;
      let bObj = m.bairrosMap.get(kb);
      if (!bObj) {
        bObj = { bairro: bNome, norm: kb, articuladoresSet: new Set(), formasSet: new Set() };
        m.bairrosMap.set(kb, bObj);
      }
      if (item.articulador) bObj.articuladoresSet.add(item.articulador);
      if (item.formaPresenca) bObj.formasSet.add(item.formaPresenca);
    });
  });

  const porMunicipio = [];
  const porBairro = [];

  munAgg.forEach((m) => {
    const el = eleitoral && eleitoral.porNorm ? eleitoral.porNorm.get(m.norm) : null;
    const vBase = el && chaves.baseKey && el.v[chaves.baseKey] ? el.v[chaves.baseKey].votos || 0 : 0;
    const vComp = el && chaves.compKey && el.v[chaves.compKey] ? el.v[chaves.compKey].votos || 0 : 0;
    const delta = vComp - vBase;
    const deltaPct = vBase > 0 ? (delta / vBase) * 100 : null;

    const emMun = emendasMunMap.get(m.norm) || { qtd: 0, total: 0, pago: 0 };
    const agMun = agendasMunMap.get(m.norm) || { qtd: 0, horas: 0 };
    const leadsMun = leadsMunMap.get(m.norm) || 0;
    const listaEm = emendasListaPorMun.get(m.norm) || [];
    const listaAg = agendasListaPorMun.get(m.norm) || [];

    const bairrosDetalhes = [];
    let leadsNosBairrosMun = 0;
    let bairrosComLeadMun = 0;

    m.bairrosMap.forEach((bObj) => {
      const equiv = chavesEquivalentesBairro(m.norm, bObj.norm);
      let leadsBairro = 0;
      const temasCount = new Map();
      equiv.forEach((kbEq) => {
        const rec = leadsBairroMap.get(`${m.norm}|${kbEq}`);
        if (!rec) return;
        leadsBairro += rec.qtd;
        rec.temas.forEach((q, t) => temasCount.set(t, (temasCount.get(t) || 0) + q));
      });
      if (leadsBairro > 0) {
        leadsNosBairrosMun += leadsBairro;
        bairrosComLeadMun += 1;
      }

      let leadsTopTema = '';
      let topQ = 0;
      temasCount.forEach((q, t) => {
        if (q > topQ) { topQ = q; leadsTopTema = t; }
      });

      const bLimpo = limparTextoBusca(bObj.bairro);
      const reBairro = bLimpo.length >= 4 ? new RegExp(`\\b${escapeRegex(bLimpo)}\\b`) : null;
      let emendasBairroQtd = 0;
      let emendasBairroVal = 0;
      if (reBairro) {
        listaEm.forEach((em) => {
          if (reBairro.test(em.textoLimpo)) {
            emendasBairroQtd += 1;
            emendasBairroVal += em.total;
          }
        });
      }
      let agendasBairroQtd = 0;
      if (reBairro) {
        listaAg.forEach((txt) => {
          if (reBairro.test(txt)) agendasBairroQtd += 1;
        });
      }

      const bRow = {
        id: `${m.norm}|${bObj.norm}`,
        munNorm: m.norm,
        municipio: m.municipio,
        regiao: m.regiao,
        associacao: m.associacao,
        associacaoSigla: siglaAssociacao(m.associacao),
        bairro: bObj.bairro,
        bairroNorm: bObj.norm,
        articuladores: [...bObj.articuladoresSet].sort((a, b) => a.localeCompare(b, 'pt-BR')).join(', '),
        formaPresenca: [...bObj.formasSet].join(' • '),
        ativacoesMun: m.ativacoes,
        bairrosNoMun: m.bairrosMap.size,
        leadsBairro,
        leadsMun,
        leadsTopTema,
        emendasBairroQtd,
        emendasBairroVal,
        emendasMunQtd: emMun.qtd,
        emendasMunVal: emMun.total,
        agendasBairroQtd,
        agendasMunQtd: agMun.qtd,
        vBaseMun: vBase,
        vCompMun: vComp,
        deltaMun: delta,
        deltaPctMun: deltaPct,
      };
      bairrosDetalhes.push(bRow);
      porBairro.push(bRow);
    });

    bairrosDetalhes.sort((a, b) => (b.leadsBairro - a.leadsBairro) || a.bairro.localeCompare(b.bairro, 'pt-BR'));

    const formasLista = [...m.formasSet];
    const observacoes = [...m.observacoesSet].join(' | ');
    const bairrosTexto = bairrosDetalhes.map((b) => b.bairro).join(', ');

    porMunicipio.push({
      norm: m.norm,
      municipio: m.municipio,
      regiao: m.regiao,
      associacao: m.associacao,
      associacaoSigla: siglaAssociacao(m.associacao),
      ativacoes: m.ativacoes,
      ativacoesInformadas: m.ativacoesInformadas,
      estimada: m.estimada,
      articuladores: [...m.articuladoresSet].sort((a, b) => a.localeCompare(b, 'pt-BR')).join(', '),
      formasLista,
      formaPresenca: formasLista.join(' • '),
      observacoes,
      detalheTerritorial: bairrosTexto || observacoes || '—',
      bairrosQtd: bairrosDetalhes.length,
      bairrosComLead: bairrosComLeadMun,
      bairrosTexto,
      bairrosDetalhes,
      leadsMun,
      leadsNosBairros: leadsNosBairrosMun,
      emendasQtd: emMun.qtd,
      emendasVal: emMun.total,
      emendasPago: emMun.pago,
      agendasQtd: agMun.qtd,
      agendasHoras: agMun.horas,
      vBase,
      vComp,
      delta,
      deltaPct,
      votosPorAtivacao: m.ativacoes > 0 ? delta / m.ativacoes : null,
    });
  });

  porMunicipio.sort((a, b) => (b.ativacoes - a.ativacoes) || (b.vComp - a.vComp));
  porBairro.sort((a, b) => (b.leadsBairro - a.leadsBairro) || (b.ativacoesMun - a.ativacoesMun) || a.bairro.localeCompare(b.bairro, 'pt-BR'));

  // Agrega por Região de SC
  const regMap = new Map();
  porMunicipio.forEach((m) => {
    const k = m.regiao || 'Sem região definida';
    let r = regMap.get(k);
    if (!r) {
      r = {
        regiao: k,
        definida: Boolean(m.regiao),
        municipiosQtd: 0,
        bairrosQtd: 0,
        ativacoes: 0,
        vBase: 0,
        vComp: 0,
        leadsMun: 0,
        leadsNosBairros: 0,
        emendasQtd: 0,
        emendasVal: 0,
        agendasQtd: 0,
        artsSet: new Set(),
      };
      regMap.set(k, r);
    }
    r.municipiosQtd += 1;
    r.bairrosQtd += m.bairrosQtd;
    r.ativacoes += m.ativacoes;
    r.vBase += m.vBase;
    r.vComp += m.vComp;
    r.leadsMun += m.leadsMun;
    r.leadsNosBairros += m.leadsNosBairros;
    r.emendasQtd += m.emendasQtd;
    r.emendasVal += m.emendasVal;
    r.agendasQtd += m.agendasQtd;
    m.articuladores.split(',').forEach((x) => {
      const n = x.trim();
      if (n) r.artsSet.add(n);
    });
  });
  const totalAtiv = porMunicipio.reduce((s, m) => s + m.ativacoes, 0);
  const porRegiao = [...regMap.values()]
    .map((r) => ({
      ...r,
      articuladores: [...r.artsSet].sort((a, b) => a.localeCompare(b, 'pt-BR')).join(', '),
      delta: r.vComp - r.vBase,
      deltaPct: r.vBase > 0 ? ((r.vComp - r.vBase) / r.vBase) * 100 : null,
      shareAtivacoes: totalAtiv > 0 ? (r.ativacoes / totalAtiv) * 100 : 0,
    }))
    .sort((a, b) => (b.ativacoes - a.ativacoes) || (b.vComp - a.vComp));

  // Agrega por Associação de Municípios (AMURES, AMURC, AMMOC, AMUNESC, AMFRI, etc.)
  const assocMap = new Map();
  porMunicipio.forEach((m) => {
    const k = m.associacao || 'Sem associação definida';
    let as = assocMap.get(k);
    if (!as) {
      as = {
        associacao: k,
        sigla: m.associacao ? siglaAssociacao(m.associacao) : '—',
        definida: Boolean(m.associacao),
        municipiosQtd: 0,
        bairrosQtd: 0,
        ativacoes: 0,
        vBase: 0,
        vComp: 0,
        leadsMun: 0,
        leadsNosBairros: 0,
        emendasQtd: 0,
        emendasVal: 0,
        agendasQtd: 0,
        artsSet: new Set(),
      };
      assocMap.set(k, as);
    }
    as.municipiosQtd += 1;
    as.bairrosQtd += m.bairrosQtd;
    as.ativacoes += m.ativacoes;
    as.vBase += m.vBase;
    as.vComp += m.vComp;
    as.leadsMun += m.leadsMun;
    as.leadsNosBairros += m.leadsNosBairros;
    as.emendasQtd += m.emendasQtd;
    as.emendasVal += m.emendasVal;
    as.agendasQtd += m.agendasQtd;
    m.articuladores.split(',').forEach((x) => {
      const n = x.trim();
      if (n) as.artsSet.add(n);
    });
  });
  const porAssociacao = [...assocMap.values()]
    .map((as) => ({
      ...as,
      articuladores: [...as.artsSet].sort((a, b) => a.localeCompare(b, 'pt-BR')).join(', '),
      delta: as.vComp - as.vBase,
      deltaPct: as.vBase > 0 ? ((as.vComp - as.vBase) / as.vBase) * 100 : null,
      shareAtivacoes: totalAtiv > 0 ? (as.ativacoes / totalAtiv) * 100 : 0,
    }))
    .sort((a, b) => (b.ativacoes - a.ativacoes) || (b.vComp - a.vComp));

  // Agrega por Articulador
  const artMap = new Map();
  registrosFiltrados.forEach((item) => {
    const ka = norm(item.articulador);
    let a = artMap.get(ka);
    if (!a) {
      a = {
        norm: ka,
        articulador: item.articulador,
        ativacoes: 0,
        munsSet: new Set(),
        bairrosSet: new Set(),
        formasSet: new Set(),
        assocsSet: new Set(),
      };
      artMap.set(ka, a);
    }
    a.ativacoes += item.ativacoes;
    a.munsSet.add(item.norm);
    item.bairrosNorm.forEach((kb) => a.bairrosSet.add(`${item.norm}|${kb}`));
    if (item.formaPresenca) a.formasSet.add(item.formaPresenca);
    const asNome = assocPorMun.get(item.norm);
    if (asNome) a.assocsSet.add(siglaAssociacao(asNome));
  });
  const munPorNorm = new Map(porMunicipio.map((m) => [m.norm, m]));
  const porArticulador = [...artMap.values()]
    .map((a) => {
      let vBase = 0, vComp = 0, leadsMun = 0, leadsNosBairros = 0, emendasQtd = 0, emendasVal = 0, agendasQtd = 0;
      a.munsSet.forEach((km) => {
        const m = munPorNorm.get(km);
        if (!m) return;
        vBase += m.vBase;
        vComp += m.vComp;
        leadsMun += m.leadsMun;
        leadsNosBairros += m.leadsNosBairros;
        emendasQtd += m.emendasQtd;
        emendasVal += m.emendasVal;
        agendasQtd += m.agendasQtd;
      });
      const delta = vComp - vBase;
      return {
        norm: a.norm,
        articulador: a.articulador,
        municipiosQtd: a.munsSet.size,
        bairrosQtd: a.bairrosSet.size,
        associacoesTexto: [...a.assocsSet].sort((x, y) => x.localeCompare(y, 'pt-BR')).join(', '),
        formasLista: [...a.formasSet],
        formaPresenca: [...a.formasSet].join(' • '),
        ativacoes: a.ativacoes,
        vBase,
        vComp,
        delta,
        deltaPct: vBase > 0 ? (delta / vBase) * 100 : null,
        leadsMun,
        leadsNosBairros,
        emendasQtd,
        emendasVal,
        agendasQtd,
      };
    })
    .sort((a, b) => (b.ativacoes - a.ativacoes) || (b.vComp - a.vComp));

  const vBaseTot = porMunicipio.reduce((s, m) => s + m.vBase, 0);
  const vCompTot = porMunicipio.reduce((s, m) => s + m.vComp, 0);
  const deltaTot = vCompTot - vBaseTot;

  return {
    anoBase,
    anoComp,
    porMunicipio,
    porBairro,
    porRegiao,
    porAssociacao,
    porArticulador,
    regioesOpcoes: [...new Set(mobilizacao.ativacoesMunicipios.map((r) => regPorMun.get(r.norm)).filter(Boolean))].sort(
      (a, b) => a.localeCompare(b, 'pt-BR')
    ),
    associacoesOpcoes: [...new Set(mobilizacao.ativacoesMunicipios.map((r) => assocPorMun.get(r.norm)).filter(Boolean))].sort(
      (a, b) => a.localeCompare(b, 'pt-BR')
    ),
    formasOpcoes: mobilizacao.formasPresencaInterior || [],
    resumo: {
      ativacoes: totalAtiv,
      ativacoesInformadas: porMunicipio.reduce((s2, m) => s2 + m.ativacoesInformadas, 0),
      municipiosComEstimativa: porMunicipio.filter((m) => m.estimada).length,
      municipios: porMunicipio.length,
      bairros: porBairro.length,
      bairrosComLead: porBairro.filter((b) => b.leadsBairro > 0).length,
      associacoes: porAssociacao.filter((a) => a.definida).length,
      articuladores: porArticulador.length,
      vBase: vBaseTot,
      vComp: vCompTot,
      delta: deltaTot,
      deltaPct: vBaseTot > 0 ? (deltaTot / vBaseTot) * 100 : null,
      leadsMun: porMunicipio.reduce((s, m) => s + m.leadsMun, 0),
      leadsNosBairros: porMunicipio.reduce((s, m) => s + m.leadsNosBairros, 0),
      emendasQtd: porMunicipio.reduce((s, m) => s + m.emendasQtd, 0),
      emendasVal: porMunicipio.reduce((s, m) => s + m.emendasVal, 0),
      agendasQtd: porMunicipio.reduce((s, m) => s + m.agendasQtd, 0),
    },
  };
}

/* --------------------- componentes internos visuais ----------------------- */
const DeltaVotos = ({ v, pct }) => {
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

const BadgeFormaPresenca = ({ forma }) => {
  const s = String(forma || '').trim();
  if (!s) return <span className="text-slate-300">—</span>;
  const k = norm(s);
  let cls = 'bg-slate-100 text-slate-800 border-slate-300';
  if (k.includes('PESSOASTRABALHANDO') || k.includes('PRESENCA')) {
    cls = 'bg-teal-100 text-teal-950 border-teal-600/60';
  } else if (k.includes('COBERTURA') || k.includes('REGIONAL')) {
    cls = 'bg-amber-100 text-amber-950 border-amber-500';
  } else if (k.includes('ATIVAC') || k.includes('BANQUINHA') || k.includes('RUA')) {
    cls = 'bg-teal-700 text-white border-teal-900';
  }
  return (
    <span className={`inline-block px-2 py-0.5 text-[10px] font-bold uppercase border whitespace-nowrap ${cls}`}>
      {s}
    </span>
  );
};

function TabelaMob({ columns, rows, initialSort, onRowClick, pageSize = 80, empty = 'Nenhum registro neste filtro.' }) {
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
                key={r.id || r.norm || r.distrito || r.regiao || r.associacao || r.equipe || r.articulador || i}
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

/* --------------------- status na tela de Configurações -------------------- */
export function MobilizacaoStatus({ mobilizacao, status, erro, recarregar }) {
  const ok = Boolean(mobilizacao);
  return (
    <div className="border border-slate-200 p-5 bg-white">
      <h3 className="text-sm font-bold uppercase text-teal-800 border-b border-slate-200 pb-2 mb-3">
        Mobilização de Campanha (Florianópolis + Interior/Articuladores)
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
          Florianópolis: {fmtInt(mobilizacao.totalAcoesRua)} ações de rua ({fmtInt(mobilizacao.bairrosOficiais.length)} bairros REPLAN) •{' '}
          Interior: {fmtInt(mobilizacao.totalAtivacoesInterior)} ativações em {fmtInt(mobilizacao.totalMunicipiosInterior)} municípios ({fmtInt(mobilizacao.articuladoresInterior.length)} articuladores · {fmtInt(mobilizacao.totalBairrosInterior)} bairros) • lido em{' '}
          {mobilizacao.atualizadoEm ? new Date(mobilizacao.atualizadoEm).toLocaleString('pt-BR') : '—'}
        </p>
      )}
      {erro && <p className="text-xs text-rose-700 mb-1">{erro}</p>}
      <button onClick={recarregar} className="mt-2 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 hover:bg-amber-100">
        Recarregar Mobilização
      </button>
    </div>
  );
}

/* ------ bloco compacto nas Fichas (Floripa, Municípios e Articulador) ----- */
export function MobilizacaoPerfil({
  type,
  value,
  mobilizacao,
  leads = null,
  eleitoral = null,
  emendasTodas = [],
  agenda = null,
  openEntityFicha = null,
  onAbrirPainel = null,
}) {
  const ehFloripa = type === 'municipio' && norm(value) === 'FLORIANOPOLIS';
  const ehMunInterior = type === 'municipio' && Boolean(value) && !ehFloripa;
  const ehArticulador = type === 'articulador' && Boolean(value);

  const resumoFloripa = useMemo(() => {
    if (!ehFloripa || !mobilizacao) return null;
    return calcularResumoMobilizacao({
      mobilizacao,
      leads,
      votosBairros: null,
      filtros: { incluirCancelados: false },
    });
  }, [ehFloripa, mobilizacao, leads]);

  const resumoInterior = useMemo(() => {
    if ((!ehMunInterior && !ehArticulador) || !mobilizacao || !mobilizacao.ativacoesMunicipios.length) return null;
    return calcularResumoInterior({
      mobilizacao,
      leads,
      eleitoral,
      emendasTodas,
      agenda,
      filtros: ehMunInterior ? { municipio: value } : { articulador: value },
    });
  }, [ehMunInterior, ehArticulador, value, mobilizacao, leads, eleitoral, emendasTodas, agenda]);

  // 1) Ficha de Florianópolis
  if (ehFloripa && resumoFloripa) {
    const R = resumoFloripa.resumo;
    const maxReg = Math.max(1, ...resumoFloripa.porRegiao.map((r) => r.acoes));
    return (
      <div className="p-4 border-b border-slate-200 bg-teal-50/35 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs sm:text-sm font-bold uppercase text-slate-800 tracking-wider flex items-center">
            <span className="w-2 h-4 bg-teal-700 mr-2" />
            Mobilização de Rua em Florianópolis (Bairros REPLAN)
          </h2>
          {onAbrirPainel && (
            <button
              type="button"
              onClick={() => onAbrirPainel('floripa')}
              className="px-2.5 py-1 text-[11px] font-bold bg-teal-700 text-white hover:bg-teal-800 print:hidden"
            >
              Abrir painel completo de Mobilização →
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="bg-white border border-slate-200 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Ações Realizadas</p>
            <p className="text-lg font-extrabold text-amber-800">{fmtInt(R.realizadas)}</p>
            <p className="text-[11px] text-slate-500">{fmtInt(R.diasAtivos)} dias de campanha</p>
          </div>
          <div className="bg-white border border-slate-200 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Cobertura de Bairros</p>
            <p className="text-lg font-extrabold text-teal-800">
              {fmtInt(R.bairrosAtendidos)} / {fmtInt(R.bairrosTotal)}
            </p>
            <p className="text-[11px] text-slate-500">{fmtPct(R.coberturaBairros, 0)} dos bairros REPLAN</p>
          </div>
          <div className="bg-white border border-slate-200 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Equipes Ativas</p>
            <p className="text-lg font-extrabold text-slate-900">{fmtInt(resumoFloripa.porEquipe.length)}</p>
            <p className="text-[11px] text-slate-500">estandes, banquinhas e cortejos</p>
          </div>
          <div className="bg-white border border-slate-200 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Bairros sem ação</p>
            <p className="text-lg font-extrabold text-rose-700">{fmtInt(resumoFloripa.bairrosSemAcao.length)}</p>
            <p className="text-[11px] text-slate-500">oportunidades para próximo ciclo</p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 p-3 space-y-2">
          <p className="text-[11px] font-extrabold uppercase text-slate-700">Distribuição por Região Administrativa</p>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs">
            {resumoFloripa.porRegiao.map((rg) => (
              <div key={rg.regiao} className="border border-slate-200 p-2 bg-slate-50/50">
                <div className="flex justify-between items-baseline gap-1">
                  <NomeFicha tipo="regiaoAdm" nome={rg.regiao} onOpen={openEntityFicha} className="font-bold text-slate-800 hover:text-teal-800 hover:underline text-left" />
                  <span className="font-extrabold text-amber-800">{fmtInt(rg.acoes)}</span>
                </div>
                <div className="h-1.5 bg-slate-200 mt-1 mb-1">
                  <div className="h-1.5 bg-teal-700" style={{ width: `${(rg.acoes / maxReg) * 100}%` }} />
                </div>
                <span className="text-[10px] text-slate-500">
                  {rg.bairrosAtendidos}/{rg.bairrosTotal} bairros ({fmtPct(rg.shareAcoes, 0)})
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 2) Ficha de Município do Interior mobilizado (Arthur, Liandra e futuros)
  if (ehMunInterior && resumoInterior && resumoInterior.porMunicipio.length > 0) {
    const m = resumoInterior.porMunicipio[0];
    return (
      <div className="p-4 border-b border-slate-200 bg-teal-50/35 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xs sm:text-sm font-bold uppercase text-slate-800 tracking-wider flex items-center">
              <span className="w-2 h-4 bg-teal-700 mr-2" />
              Mobilização de Campanha em {m.municipio}
            </h2>
            {m.formasLista.map((fp) => (
              <BadgeFormaPresenca key={fp} forma={fp} />
            ))}
          </div>
          {onAbrirPainel && (
            <button
              type="button"
              onClick={() => onAbrirPainel('interior')}
              className="px-2.5 py-1 text-[11px] font-bold bg-teal-700 text-white hover:bg-teal-800 print:hidden"
            >
              Abrir painel de Mobilização →
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="bg-white border border-slate-200 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Ativações Registradas</p>
            <p className="text-lg font-extrabold text-amber-800">{fmtInt(m.ativacoes)}</p>
            <p className="text-[11px] text-slate-500">
              Articulação:{' '}
              {openEntityFicha && m.articuladores ? (
                <button
                  type="button"
                  onClick={() => openEntityFicha('articulador', m.articuladores.split(',')[0].trim())}
                  className="font-bold text-rose-700 hover:underline"
                >
                  {m.articuladores}
                </button>
              ) : (
                <strong>{m.articuladores}</strong>
              )}
            </p>
          </div>
          <div className="bg-white border border-slate-200 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">
              {m.bairrosQtd > 0 ? 'Bairros Atendidos' : 'Associação Oficial'}
            </p>
            <p className="text-lg font-extrabold text-teal-800">
              {m.bairrosQtd > 0 ? fmtInt(m.bairrosQtd) : m.associacaoSigla}
            </p>
            <p className="text-[11px] text-slate-500">
              {m.bairrosQtd > 0 ? `${fmtInt(m.bairrosComLead)} com leads diretos` : m.regiao || 'Santa Catarina'}
            </p>
          </div>
          <div className="bg-white border border-slate-200 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">
              {m.bairrosQtd > 0 ? 'Leads nos Bairros Ativados' : 'Leads no Município'}
            </p>
            <p className="text-lg font-extrabold text-teal-700">
              {fmtInt(m.bairrosQtd > 0 ? m.leadsNosBairros : m.leadsMun)}
            </p>
            <p className="text-[11px] text-slate-500">
              {m.bairrosQtd > 0 ? `de ${fmtInt(m.leadsMun)} leads na cidade` : `${fmtInt(m.agendasQtd)} agendas • ${fmtInt(m.emendasQtd)} emendas`}
            </p>
          </div>
          <div className="bg-white border border-slate-200 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Votos ({resumoInterior.anoBase}→{resumoInterior.anoComp})</p>
            <p className="text-lg font-extrabold text-slate-900">{fmtInt(m.vComp)}</p>
            <p className="text-[11px]"><DeltaVotos v={m.delta} pct={m.deltaPct} /></p>
          </div>
        </div>

        {m.observacoes && (
          <div className="bg-white border-l-4 border-amber-400 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-800">
            <span className="font-extrabold uppercase text-[10px] text-amber-800 block mb-0.5">
              Equipes / Observações da Mobilização
            </span>
            <p>{m.observacoes}</p>
          </div>
        )}

        {m.bairrosDetalhes.length > 0 && (
          <div className="bg-white border border-slate-300">
            <div className="bg-slate-100 px-3 py-1.5 text-[11px] font-bold uppercase text-slate-800 border-b border-slate-300">
              Bairros Atendidos em {m.municipio} ({m.bairrosDetalhes.length}) — Cruzamento com Leads, Emendas e Agendas
            </div>
            <TabelaMob
              rows={m.bairrosDetalhes}
              initialSort={{ key: 'leadsBairro', dir: 'desc' }}
              pageSize={30}
              columns={[
                { key: 'bairro', label: 'Bairro Atendido', align: 'left', render: (b) => <strong className="text-slate-900">{b.bairro}</strong> },
                { key: 'articuladores', label: 'Articulador', align: 'left', render: (b) => <span className="font-semibold text-rose-700">{b.articuladores}</span> },
                { key: 'leadsBairro', label: 'Leads no Bairro', align: 'right', render: (b) => (b.leadsBairro ? <strong className="text-teal-700">{fmtInt(b.leadsBairro)}</strong> : <span className="text-slate-300">0</span>) },
                { key: 'leadsTopTema', label: 'Principal Tema (Leads)', align: 'left', nowrap: false, render: (b) => b.leadsTopTema || <span className="text-slate-300">—</span> },
                { key: 'emendasBairroVal', label: 'Emendas (menção bairro)', align: 'right', render: (b) => (b.emendasBairroQtd ? <strong>{fmtInt(b.emendasBairroQtd)} ({fmtBRLCompact(b.emendasBairroVal)})</strong> : <span className="text-slate-300">—</span>) },
                { key: 'agendasBairroQtd', label: 'Agendas (menção bairro)', align: 'center', render: (b) => (b.agendasBairroQtd ? fmtInt(b.agendasBairroQtd) : <span className="text-slate-300">—</span>) },
              ]}
            />
          </div>
        )}
      </div>
    );
  }

  // 3) Ficha do Articulador (Arthur, Liandra e futuros)
  if (ehArticulador && resumoInterior && resumoInterior.porMunicipio.length > 0) {
    const R = resumoInterior.resumo;
    const temBairros = R.bairros > 0;
    return (
      <div className="p-4 border-b border-slate-200 bg-teal-50/35 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs sm:text-sm font-bold uppercase text-slate-800 tracking-wider flex items-center">
            <span className="w-2 h-4 bg-teal-700 mr-2" />
            Mobilização de Campanha — Atuação Territorial de {value}
          </h2>
          {onAbrirPainel && (
            <button
              type="button"
              onClick={() => onAbrirPainel('interior')}
              className="px-2.5 py-1 text-[11px] font-bold bg-teal-700 text-white hover:bg-teal-800 print:hidden"
            >
              Abrir painel completo de Mobilização →
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          <div className="bg-white border border-slate-200 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Ativações Registradas</p>
            <p className="text-lg font-extrabold text-amber-800">{fmtInt(R.ativacoes)}</p>
            <p className="text-[11px] text-slate-500">campanha 2026</p>
          </div>
          <div className="bg-white border border-slate-200 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Municípios Atuados</p>
            <p className="text-lg font-extrabold text-teal-800">{fmtInt(R.municipios)}</p>
            <p className="text-[11px] text-slate-500">
              {fmtInt(resumoInterior.porAssociacao.filter((a) => a.definida).length)} associações • {fmtInt(resumoInterior.porRegiao.length)} regiões
            </p>
          </div>
          <div className="bg-white border border-slate-200 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">
              {temBairros ? 'Bairros Atendidos' : 'Emendas & Agendas'}
            </p>
            <p className="text-lg font-extrabold text-slate-900">
              {temBairros ? fmtInt(R.bairros) : `${fmtInt(R.emendasQtd)} em. · ${fmtInt(R.agendasQtd)} ag.`}
            </p>
            <p className="text-[11px] text-slate-500">
              {temBairros ? `${fmtInt(R.bairrosComLead)} com leads diretos` : (R.emendasVal ? fmtBRLCompact(R.emendasVal) : 'nas cidades atuadas')}
            </p>
          </div>
          <div className="bg-white border border-slate-200 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">
              {temBairros ? 'Leads nos Bairros' : 'Leads nas Cidades'}
            </p>
            <p className="text-lg font-extrabold text-teal-700">
              {fmtInt(temBairros ? R.leadsNosBairros : R.leadsMun)}
            </p>
            <p className="text-[11px] text-slate-500">
              {temBairros ? `de ${fmtInt(R.leadsMun)} nas cidades` : 'contatos cadastrados'}
            </p>
          </div>
          <div className="bg-white border border-slate-200 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Votos nas Cidades ({resumoInterior.anoComp})</p>
            <p className="text-lg font-extrabold text-teal-800">{fmtInt(R.vComp)}</p>
            <p className="text-[11px]"><DeltaVotos v={R.delta} pct={R.deltaPct} /></p>
          </div>
        </div>

        <div className="bg-white border border-slate-300">
          <div className="bg-slate-100 px-3 py-1.5 text-[11px] font-bold uppercase text-slate-800 border-b border-slate-300">
            Municípios Mobilizados por {value} ({resumoInterior.porMunicipio.length} cidades)
          </div>
          <TabelaMob
            rows={resumoInterior.porMunicipio}
            initialSort={{ key: 'ativacoes', dir: 'desc' }}
            onRowClick={openEntityFicha ? (m) => openEntityFicha('municipio', m.municipio) : undefined}
            pageSize={30}
            columns={[
              { key: 'municipio', label: 'Município', align: 'left', render: (m) => <strong className="text-teal-800 hover:underline">{m.municipio}</strong> },
              { key: 'associacaoSigla', label: 'Associação', align: 'left', render: (m) => <span className="font-semibold text-slate-700">{m.associacaoSigla}</span> },
              { key: 'formaPresenca', label: 'Forma de Presença', align: 'left', render: (m) => <BadgeFormaPresenca forma={m.formasLista[0] || m.formaPresenca} /> },
              { key: 'ativacoes', label: 'Ativações', align: 'right', render: (m) => (
                    <strong
                      className="text-amber-800"
                      title={m.estimada ? `Estimativa: ritmo semanal × semanas do período (planilha informa ${fmtInt(m.ativacoesInformadas)} por semana)` : undefined}
                    >
                      {m.estimada ? '≈ ' : ''}
                      {fmtInt(m.ativacoes)}
                    </strong>
                  ) },
              {
                key: 'detalheTerritorial', label: temBairros ? 'Bairros / Observações' : 'Equipes / Observações', align: 'left', nowrap: false,
                render: (m) => (
                  <div className="text-[11px] text-slate-700 space-y-0.5">
                    {m.bairrosTexto && <div>{m.bairrosTexto}</div>}
                    {m.observacoes && <div className="text-slate-600">{m.observacoes}</div>}
                    {!m.bairrosTexto && !m.observacoes && <span className="text-slate-300">—</span>}
                  </div>
                ),
              },
              { key: 'leadsMun', label: 'Leads', align: 'right', render: (m) => (m.leadsMun ? <strong className="text-teal-700">{fmtInt(m.leadsMun)}</strong> : <span className="text-slate-300">0</span>) },
              { key: 'emendasVal', label: 'Emendas', align: 'right', render: (m) => (m.emendasVal ? fmtBRLCompact(m.emendasVal) : <span className="text-slate-300">—</span>) },
              { key: 'vComp', label: `Votos ${resumoInterior.anoComp}`, align: 'right', render: (m) => <strong>{fmtInt(m.vComp)}</strong> },
              { key: 'delta', label: 'Variação', align: 'right', render: (m) => <DeltaVotos v={m.delta} pct={m.deltaPct} /> },
            ]}
          />
        </div>
      </div>
    );
  }

  return null;
}

/* ==================== TELA PRINCIPAL: MOBILIZAÇÃO ========================= */
export function MobilizacaoView({
  mobilizacao,
  status,
  erro,
  recarregar,
  leads = null,
  eleitoral = null,
  emendasTodas = [],
  agenda = null,
  materiais = null,
  materiaisStatus = 'idle',
  materiaisErro = '',
  recarregarMateriais = null,
  atualizarStatusMaterialLocal = null,
  abaInicial = 'floripa',
  openEntityFicha = null,
  exportRows,
}) {
  const [escopo, setEscopo] = useState(abaInicial || 'floripa'); // 'floripa' | 'interior' | 'materiais'
  const [abaFloripa, setAbaFloripa] = useState('bairros');
  const [abaInterior, setAbaInterior] = useState('municipios');

  useEffect(() => {
    if (abaInicial) setEscopo(abaInicial);
  }, [abaInicial]);

  const [filtrosFloripa, setFiltrosFloripaState] = useState({
    busca: '',
    regiao: '',
    distrito: '',
    bairro: '',
    equipe: '',
    dataIni: '',
    dataFim: '',
    incluirCancelados: false,
    bastidores: false, // true = contar reuniões/preparação junto com as ações de rua
  });
  const setFiltrosFloripa = (p) => setFiltrosFloripaState((prev) => ({ ...prev, ...p }));

  const [filtrosInterior, setFiltrosInteriorState] = useState({
    busca: '',
    regiao: '',
    associacao: '',
    articulador: '',
    municipio: '',
    formaPresenca: '',
  });
  const setFiltrosInterior = (p) => setFiltrosInteriorState((prev) => ({ ...prev, ...p }));

  const votosBairros = useMemo(
    () => (eleitoral && eleitoral.bairrosFloripa instanceof Map ? eleitoral.bairrosFloripa : null),
    [eleitoral]
  );

  const dadosFloripa = useMemo(
    () => calcularResumoMobilizacao({ mobilizacao, leads, votosBairros, filtros: filtrosFloripa }),
    [mobilizacao, leads, votosBairros, filtrosFloripa]
  );

  const dadosInterior = useMemo(
    () =>
      calcularResumoInterior({
        mobilizacao,
        leads,
        eleitoral,
        emendasTodas,
        agenda,
        filtros: filtrosInterior,
      }),
    [mobilizacao, leads, eleitoral, emendasTodas, agenda, filtrosInterior]
  );

  // Resumo em português do que está sendo mostrado no Interior e totais gerais do módulo
  const resumoInterior = useMemo(
    () => resumoInteriorTela({ mobilizacao, eleitoral, filtros: filtrosInterior }),
    [mobilizacao, eleitoral, filtrosInterior]
  );
  const faixa = useMemo(() => faixaDeTotais(mobilizacao, eleitoral), [mobilizacao, eleitoral]);
  const [somarNoTotal, setSomarNoTotal] = useState({ interior: false, bastidores: false });

  const temInterior = Boolean(mobilizacao && mobilizacao.ativacoesMunicipios && mobilizacao.ativacoesMunicipios.length > 0);
  const RF = dadosFloripa ? dadosFloripa.resumo : null;
  const RI = dadosInterior ? dadosInterior.resumo : null;

  const temFiltroFloripa = Boolean(
    filtrosFloripa.busca || filtrosFloripa.regiao || filtrosFloripa.distrito || filtrosFloripa.bairro ||
    filtrosFloripa.equipe || filtrosFloripa.dataIni || filtrosFloripa.dataFim || filtrosFloripa.incluirCancelados || filtrosFloripa.bastidores
  );
  const limparFiltrosFloripa = () =>
    setFiltrosFloripaState({
      busca: '', regiao: '', distrito: '', bairro: '', equipe: '', dataIni: '', dataFim: '', incluirCancelados: false, bastidores: false,
    });

  const temFiltroInterior = Boolean(
    filtrosInterior.busca ||
    filtrosInterior.regiao ||
    filtrosInterior.associacao ||
    filtrosInterior.articulador ||
    filtrosInterior.municipio ||
    filtrosInterior.formaPresenca
  );
  const limparFiltrosInterior = () =>
    setFiltrosInteriorState({
      busca: '', regiao: '', associacao: '', articulador: '', municipio: '', formaPresenca: '',
    });

  const exportarCSV = () => {
    if (!exportRows) return;

    if (escopo === 'interior' && dadosInterior) {
      if (abaInterior === 'municipios') {
        return exportRows(
          dadosInterior.porMunicipio.map((m) => ({
            Município: m.municipio,
            Região: m.regiao,
            Associação: m.associacao,
            Articulador: m.articuladores,
            'Forma de Presença': m.formaPresenca,
            Ativações: m.ativacoes,
            'Ativações informadas na planilha': m.ativacoesInformadas,
            'Total estimado pelo ritmo semanal?': m.estimada ? 'Sim' : 'Não',
            'Bairros Atendidos (qtd)': m.bairrosQtd,
            'Bairros Atendidos': m.bairrosTexto,
            'Observação / Equipes': m.observacoes,
            [`Votos ${dadosInterior.anoBase}`]: m.vBase,
            [`Votos ${dadosInterior.anoComp}`]: m.vComp,
            Variação: m.delta,
            'Variação %': m.deltaPct !== null ? m.deltaPct.toFixed(1).replace('.', ',') : '',
            'Leads nos Bairros Ativados': m.leadsNosBairros,
            'Leads na Cidade': m.leadsMun,
            'Emendas (qtd)': m.emendasQtd,
            'Emendas (R$)': dinheiroCsv(m.emendasVal),
            'Agendas presenciais': m.agendasQtd,
          })),
          'tabulum_mobilizacao_interior_municipios.csv'
        );
      }
      if (abaInterior === 'bairros') {
        return exportRows(
          dadosInterior.porBairro.map((b) => ({
            Município: b.municipio,
            Região: b.regiao,
            Associação: b.associacao,
            'Bairro Atendido': b.bairro,
            Articulador: b.articuladores,
            'Forma de Presença': b.formaPresenca,
            'Ativações no Município': b.ativacoesMun,
            'Leads no Bairro': b.leadsBairro,
            'Principal Tema (Leads)': b.leadsTopTema,
            'Emendas (menção bairro)': b.emendasBairroQtd,
            'Emendas no Município (R$)': dinheiroCsv(b.emendasMunVal),
            'Agendas (menção bairro)': b.agendasBairroQtd,
            [`Votos Município ${dadosInterior.anoBase}`]: b.vBaseMun,
            [`Votos Município ${dadosInterior.anoComp}`]: b.vCompMun,
            'Variação Município': b.deltaMun,
          })),
          'tabulum_mobilizacao_interior_bairros.csv'
        );
      }
      if (abaInterior === 'associacoes') {
        return exportRows(
          dadosInterior.porAssociacao.map((as) => ({
            Associação: as.associacao,
            Sigla: as.sigla,
            Municípios: as.municipiosQtd,
            'Bairros Atendidos': as.bairrosQtd,
            Articuladores: as.articuladores,
            Ativações: as.ativacoes,
            '% das Ativações': as.shareAtivacoes.toFixed(1).replace('.', ','),
            [`Votos ${dadosInterior.anoBase}`]: as.vBase,
            [`Votos ${dadosInterior.anoComp}`]: as.vComp,
            Variação: as.delta,
            'Leads nas Cidades': as.leadsMun,
            'Emendas (R$)': dinheiroCsv(as.emendasVal),
            Agendas: as.agendasQtd,
          })),
          'tabulum_mobilizacao_interior_associacoes.csv'
        );
      }
      if (abaInterior === 'regioes') {
        return exportRows(
          dadosInterior.porRegiao.map((rg) => ({
            Região: rg.regiao,
            Municípios: rg.municipiosQtd,
            'Bairros Atendidos': rg.bairrosQtd,
            Articuladores: rg.articuladores,
            Ativações: rg.ativacoes,
            '% das Ativações': rg.shareAtivacoes.toFixed(1).replace('.', ','),
            [`Votos ${dadosInterior.anoBase}`]: rg.vBase,
            [`Votos ${dadosInterior.anoComp}`]: rg.vComp,
            Variação: rg.delta,
            'Leads nos Bairros': rg.leadsNosBairros,
            'Emendas (R$)': dinheiroCsv(rg.emendasVal),
          })),
          'tabulum_mobilizacao_interior_regioes.csv'
        );
      }
      return exportRows(
        dadosInterior.porArticulador.map((a) => ({
          Articulador: a.articulador,
          Municípios: a.municipiosQtd,
          Associações: a.associacoesTexto,
          'Formas de Presença': a.formaPresenca,
          'Bairros Atendidos': a.bairrosQtd,
          Ativações: a.ativacoes,
          [`Votos ${dadosInterior.anoBase}`]: a.vBase,
          [`Votos ${dadosInterior.anoComp}`]: a.vComp,
          Variação: a.delta,
          'Leads nas Cidades': a.leadsMun,
          'Leads nos Bairros': a.leadsNosBairros,
          'Emendas (R$)': dinheiroCsv(a.emendasVal),
        })),
        'tabulum_mobilizacao_interior_articuladores.csv'
      );
    }

    if (!dadosFloripa) return;

    // Exportações de Florianópolis
    if (abaFloripa === 'bairros') {
      return exportRows(
        dadosFloripa.porBairro.map((b) => ({
          'Bairro REPLAN': b.bairro,
          Distrito: b.distrito,
          'Região Administrativa': b.regiao,
          'Ações Realizadas': b.acoes,
          'Dias com Ação': b.dias,
          'Equipes Atuantes': b.equipesQtd,
          Equipes: b.equipesLista,
          'Primeira Ação': fmtDataBr(b.primeiraData),
          'Última Ação': fmtDataBr(b.ultimaData),
          'Leads (Floripa)': b.leads,
        })),
        'tabulum_mobilizacao_bairros_floripa.csv'
      );
    }
    if (abaFloripa === 'distritos') {
      return exportRows(
        dadosFloripa.porDistrito.map((d) => ({
          Distrito: d.distrito,
          'Região Administrativa': d.regiao,
          'Bairros no Distrito': d.bairrosTotal,
          'Bairros Atendidos': d.bairrosAtendidos,
          'Cobertura %': d.cobertura.toFixed(1).replace('.', ','),
          'Ações Realizadas': d.acoes,
          'Leads (Floripa)': d.leads,
        })),
        'tabulum_mobilizacao_distritos_floripa.csv'
      );
    }
    if (abaFloripa === 'regioes') {
      return exportRows(
        dadosFloripa.porRegiao.map((rg) => ({
          'Região Administrativa': rg.regiao,
          'Bairros na Região': rg.bairrosTotal,
          'Bairros Atendidos': rg.bairrosAtendidos,
          'Cobertura %': rg.cobertura.toFixed(1).replace('.', ','),
          'Ações Realizadas': rg.acoes,
          '% das Ações': rg.shareAcoes.toFixed(1).replace('.', ','),
          'Leads (Floripa)': rg.leads,
        })),
        'tabulum_mobilizacao_regioes_floripa.csv'
      );
    }
    if (abaFloripa === 'equipes') {
      return exportRows(
        dadosFloripa.porEquipe.map((e) => ({
          Equipe: e.equipe,
          'Ações Realizadas': e.acoes,
          'Dias Ativos': e.dias,
          'Bairros Alcançados': e.bairrosQtd,
          'Região Principal': e.regiaoPrincipal,
        })),
        'tabulum_mobilizacao_equipes.csv'
      );
    }
    return exportRows(
      dadosFloripa.acoesFiltradas.map((a) => ({
        Data: fmtDataBr(a.data),
        Dia: a.dia,
        Equipe: a.equipe,
        'Ação / Local': a.acao,
        Status: a.status,
        'Bairro REPLAN': a.bairro,
        Distrito: a.distrito,
        'Região Administrativa': a.regiao,
      })),
      'tabulum_mobilizacao_cronograma_filtrado.csv'
    );
  };

  const maxRegFloripa = dadosFloripa ? Math.max(1, ...dadosFloripa.porRegiao.map((r) => r.acoes)) : 1;
  const maxRegInterior = dadosInterior ? Math.max(1, ...dadosInterior.porRegiao.map((r) => r.ativacoes)) : 1;

  return (
    <div className="max-w-[98%] xl:max-w-[1600px] mx-auto px-3 sm:px-4 py-4 space-y-4">
      {/* Cabeçalho + Alternador Florianópolis | Interior & Articuladores | Materiais */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h2 className="text-lg font-extrabold uppercase text-slate-900 tracking-tight">
            {escopo === 'floripa'
              ? 'Mobilização de Campanha — Florianópolis'
              : escopo === 'interior'
              ? 'Mobilização de Campanha — Interior & Articuladores'
              : 'Mobilização de Campanha — Materiais & Distribuição'}
          </h2>
          <p className="text-xs text-slate-600">
            {escopo === 'floripa' ? (
              <>
                Estandes, banquinhas, panfletagens e cortejos nos <strong>56 bairros oficiais REPLAN</strong>,{' '}
                <strong>18 distritos</strong> e <strong>5 regiões administrativas</strong>.
              </>
            ) : escopo === 'interior' ? (
              <>
                Ativações municipais, presença de equipes e cobertura regional ({mobilizacao ? fmtInt(mobilizacao.totalAtivacoesInterior) : '0'} ativações em{' '}
                <strong>{mobilizacao ? fmtInt(mobilizacao.totalMunicipiosInterior) : '0'} municípios</strong> e <strong>{mobilizacao ? fmtInt(mobilizacao.articuladoresInterior.length) : '0'} articuladores</strong>), cruzadas com Votos, Leads, Emendas, Agendas e Associações.
              </>
            ) : (
              <>
                Distribuição de materiais de campanha (Coluna M = data de envio, Coluna B = articulador, Coluna K = destino) cruzada com{' '}
                <strong>Mobilização de Rua</strong>, <strong>Estoque Real</strong> e <strong>Votos (TSE)</strong>.
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap border-2 border-slate-900 bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setEscopo('floripa')}
              className={`px-3 py-1.5 text-xs font-extrabold transition-colors ${
                escopo === 'floripa' ? 'bg-teal-700 text-white' : 'text-slate-700 hover:bg-amber-100'
              }`}
            >
              Florianópolis{mobilizacao ? ` (${fmtInt(mobilizacao.totalAcoesRua)} ações)` : ''}
            </button>
            <button
              type="button"
              onClick={() => setEscopo('interior')}
              className={`px-3 py-1.5 text-xs font-extrabold border-l border-slate-900 transition-colors ${
                escopo === 'interior' ? 'bg-teal-700 text-white' : 'text-slate-700 hover:bg-amber-100'
              }`}
            >
              Interior / Articuladores{mobilizacao ? ` (${fmtInt(mobilizacao.totalAtivacoesInterior)} ativ. · ${fmtInt(mobilizacao.totalMunicipiosInterior)} cid.)` : ''}
            </button>
            <button
              type="button"
              onClick={() => setEscopo('materiais')}
              className={`px-3 py-1.5 text-xs font-extrabold border-l border-slate-900 transition-colors ${
                escopo === 'materiais' ? 'bg-amber-400 text-slate-950' : 'text-slate-700 hover:bg-amber-100'
              }`}
            >
              Materiais{materiais ? ` (${fmtInt(materiais.totalEnviados)}/${fmtInt(materiais.totalPedidos)} ped.)` : ''}
            </button>
          </div>

          {escopo !== 'materiais' && (
            <>
              <button onClick={exportarCSV} className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-amber-100">
                Baixar CSV
              </button>
              <button onClick={recarregar} className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-amber-100">
                {status === 'atualizando' ? 'Atualizando...' : 'Atualizar'}
              </button>
            </>
          )}
          <button onClick={() => window.print()} className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-teal-700 hover:text-white">
            Imprimir / PDF
          </button>
        </div>
      </div>

      {/* ===================== TOTAIS GERAIS DO MÓDULO ===================== */}
      {escopo !== 'materiais' && faixa && (
        <div className="bg-white border border-slate-300 border-l-4 border-l-teal-700 p-3.5 space-y-2 print:break-inside-avoid">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-[11px] font-bold uppercase text-slate-500">Mobilização do mandato — totais gerais</p>
              <p className="text-sm text-slate-900">
                <strong className="text-amber-800">{fmtInt(faixa.florianopolis.acoes)}</strong> ações de rua das equipes de Florianópolis ({fmtInt(faixa.florianopolis.bairros)} bairros)
                {' • '}
                <strong className="text-teal-800">{fmtInt(faixa.interior.ativacoes)}</strong> ativações em {fmtInt(faixa.interior.municipios)} municípios do interior
                {faixa.interior.municipiosComEstimativa > 0 ? ' (inclui estimativa pelo ritmo semanal)' : ''}
                {' • '}
                <strong className="text-slate-700">{fmtInt(faixa.bastidores)}</strong> atividades de bastidores
              </p>
            </div>
            <div className="flex flex-col gap-1 text-xs print:hidden">
              <label className="flex items-center gap-1.5 text-slate-700 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={somarNoTotal.interior}
                  onChange={(e) => setSomarNoTotal((v) => ({ ...v, interior: e.target.checked }))}
                />
                Somar o interior no total
              </label>
              <label className="flex items-center gap-1.5 text-slate-700 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={somarNoTotal.bastidores}
                  onChange={(e) => setSomarNoTotal((v) => ({ ...v, bastidores: e.target.checked }))}
                />
                Somar os bastidores no total
              </label>
            </div>
          </div>
          <p className="text-sm text-slate-900">
            <strong>Total: {fmtInt(faixa.florianopolis.acoes + (somarNoTotal.interior ? faixa.interior.ativacoes : 0) + (somarNoTotal.bastidores ? faixa.bastidores : 0))}</strong>{' '}
            <span className="text-slate-600">
              ({['ações de rua das equipes de Florianópolis', somarNoTotal.interior ? 'ativações do interior' : '', somarNoTotal.bastidores ? 'bastidores' : '']
                .filter(Boolean)
                .join(' + ')}
              ).{' '}
              {!somarNoTotal.interior ? 'O interior fica à parte porque suas planilhas não têm data exata.' : 'O interior não tem data exata: foi considerado dentro da campanha.'}
            </span>
          </p>
        </div>
      )}

      {/* ===================== MODO 3: MATERIAIS DE CAMPANHA ===================== */}
      {escopo === 'materiais' && (
        <MateriaisView
          materiais={materiais}
          status={materiaisStatus}
          erro={materiaisErro}
          recarregar={recarregarMateriais}
          atualizarStatusLocal={atualizarStatusMaterialLocal}
          mobilizacao={mobilizacao}
          eleitoral={eleitoral}
          leads={leads}
          emendasTodas={emendasTodas}
          openEntityFicha={openEntityFicha}
          exportRows={exportRows}
        />
      )}

      {/* Aviso de carregamento/erro para os modos Floripa e Interior */}
      {escopo !== 'materiais' && (!mobilizacao || !dadosFloripa) && (
        <div className="bg-white border border-slate-300 p-6 max-w-2xl">
          <h3 className="text-base font-bold uppercase text-slate-900 mb-2">Mobilização de Campanha</h3>
          {status === 'loading' || status === 'atualizando' ? (
            <p className="text-sm text-slate-600">Carregando cronograma de mobilização...</p>
          ) : (
            <>
              <p className="text-sm text-slate-700 mb-2">Não foi possível carregar os dados de mobilização.</p>
              <p className="text-xs text-rose-700 font-semibold mb-3">{erro}</p>
              <button onClick={recarregar} className="bg-teal-700 text-white text-xs font-bold uppercase px-4 py-2 hover:bg-teal-800">
                Tentar novamente
              </button>
            </>
          )}
        </div>
      )}

      {/* ===================== MODO 1: FLORIANÓPOLIS ===================== */}
      {escopo === 'floripa' && mobilizacao && dadosFloripa && RF && (
        <>
          <div className="bg-white border border-slate-300 p-3 space-y-2.5 print:hidden">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 text-xs">
              <input
                type="text"
                value={filtrosFloripa.busca}
                onChange={(e) => setFiltrosFloripa({ busca: e.target.value })}
                placeholder="Buscar local, ação, bairro..."
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 focus:outline-none focus:border-teal-700 focus:bg-white"
              />
              <select
                value={filtrosFloripa.regiao}
                onChange={(e) => setFiltrosFloripa({ regiao: e.target.value, distrito: '', bairro: '' })}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
              >
                <option value="">Todas as Regiões (5)</option>
                {mobilizacao.regioes.map((rg) => (
                  <option key={rg} value={rg}>{rg}</option>
                ))}
              </select>
              <select
                value={filtrosFloripa.distrito}
                onChange={(e) => setFiltrosFloripa({ distrito: e.target.value, bairro: '' })}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
              >
                <option value="">Todos os Distritos (18)</option>
                {mobilizacao.distritos.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
              <select
                value={filtrosFloripa.equipe}
                onChange={(e) => setFiltrosFloripa({ equipe: e.target.value })}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
              >
                <option value="">Todas as Equipes ({mobilizacao.equipes.length})</option>
                {mobilizacao.equipes.map((eq) => (
                  <option key={eq} value={eq}>{eq}</option>
                ))}
              </select>
              <input
                type="date"
                value={filtrosFloripa.dataIni}
                onChange={(e) => setFiltrosFloripa({ dataIni: e.target.value })}
                title="Data inicial"
                className="px-2 py-1.5 bg-slate-50 border border-slate-300 text-slate-800"
              />
              <input
                type="date"
                value={filtrosFloripa.dataFim}
                onChange={(e) => setFiltrosFloripa({ dataFim: e.target.value })}
                title="Data final"
                className="px-2 py-1.5 bg-slate-50 border border-slate-300 text-slate-800"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                <label className="flex items-center gap-1.5 text-slate-700 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filtrosFloripa.incluirCancelados}
                    onChange={(e) => setFiltrosFloripa({ incluirCancelados: e.target.checked })}
                  />
                  Incluir ações canceladas / parciais no cálculo
                </label>
                <label
                  className="flex items-center gap-1.5 text-slate-700 font-semibold cursor-pointer"
                  title="Reuniões, preparação e compra de material, costura e retirada de material não são mobilização de rua. Ficam à parte, a menos que você marque aqui."
                >
                  <input
                    type="checkbox"
                    checked={filtrosFloripa.bastidores}
                    onChange={(e) => setFiltrosFloripa({ bastidores: e.target.checked })}
                  />
                  Contar também os bastidores (reunião, preparação, costura)
                </label>
              </div>

              {temFiltroFloripa && (
                <button onClick={limparFiltrosFloripa} className="text-rose-700 font-bold hover:underline">
                  Limpar filtros de Florianópolis
                </button>
              )}
            </div>
          </div>

          {dadosFloripa.resumoFiltros && (
            <div className="bg-white border border-slate-300 border-l-4 border-l-amber-400 p-3.5 space-y-2">
              <p className="text-sm font-semibold text-slate-900">{dadosFloripa.resumoFiltros.frase}</p>
              {dadosFloripa.resumoFiltros.itens.filter((it) => it.chave !== 'origem').length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {dadosFloripa.resumoFiltros.itens
                    .filter((it) => it.chave !== 'origem')
                    .map((it) => (
                      <button
                        key={it.chave}
                        type="button"
                        onClick={() => {
                          const limpar = {
                            periodo: { dataIni: '', dataFim: '' },
                            regiaoAdm: { regiao: '', distrito: '', bairro: '' },
                            distrito: { distrito: '', bairro: '' },
                            bairro: { bairro: '' },
                            responsavel: { equipe: '' },
                            busca: { busca: '' },
                            incluirCancelados: { incluirCancelados: false },
                          }[it.chave];
                          if (limpar) setFiltrosFloripa(limpar);
                        }}
                        title="Clique para remover este filtro"
                        className="px-2 py-1 text-[11px] font-semibold bg-slate-100 border border-slate-300 text-slate-800 hover:bg-amber-100"
                      >
                        {it.rotulo}: <strong>{it.valor}</strong> ✕
                      </button>
                    ))}
                </div>
              )}
              {dadosFloripa.resumoFiltros.notas.length > 0 && (
                <ul className="text-xs text-slate-600 space-y-0.5 list-disc pl-4">
                  {dadosFloripa.resumoFiltros.notas.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-white border border-slate-300 border-t-4 border-t-teal-700 p-3.5">
              <p className="text-[11px] font-bold uppercase text-slate-500">Ações Realizadas</p>
              <p className="text-2xl font-extrabold text-teal-800">{fmtInt(RF.realizadas)}</p>
              <p className="text-xs text-slate-600">
                {fmtInt(RF.passagensBairro)} presenças em bairros
                {RF.bastidoresAparte > 0 && !RF.bastidoresContados ? ` • ${fmtInt(RF.bastidoresAparte)} de bastidores à parte` : ''}
              </p>
            </div>
            <div className="bg-white border border-slate-300 border-t-4 border-t-teal-500 p-3.5">
              <p className="text-[11px] font-bold uppercase text-slate-500">Bairros REPLAN Alcançados</p>
              <p className="text-2xl font-extrabold text-teal-700">
                {fmtInt(RF.bairrosAtendidos)} / {fmtInt(RF.bairrosTotal)}
              </p>
              <p className="text-xs text-slate-600">{fmtPct(RF.coberturaBairros, 0)} de cobertura</p>
            </div>
            <div className="bg-white border border-slate-300 border-t-4 border-t-amber-500 p-3.5">
              <p className="text-[11px] font-bold uppercase text-slate-500">Dias de Rua</p>
              <p className="text-2xl font-extrabold text-amber-800">{fmtInt(RF.diasAtivos)}</p>
              <p className="text-xs text-slate-600">{fmtInt(dadosFloripa.porEquipe.length)} equipes no recorte</p>
            </div>
            <div className="bg-white border border-slate-300 border-t-4 border-t-rose-700 p-3.5">
              <p className="text-[11px] font-bold uppercase text-slate-500">Bairros sem Ação</p>
              <p className="text-2xl font-extrabold text-rose-800">{fmtInt(dadosFloripa.bairrosSemAcao.length)}</p>
              <p className="text-xs text-slate-600">vazios territoriais no recorte</p>
            </div>
            <div className="bg-white border border-slate-300 border-t-4 border-t-teal-900 p-3.5">
              <p className="text-[11px] font-bold uppercase text-slate-500">Região Mais Mobilizada</p>
              <p className="text-2xl font-extrabold text-teal-900">
                {dadosFloripa.porRegiao[0] ? dadosFloripa.porRegiao[0].regiao : '—'}
              </p>
              <p className="text-xs text-slate-600">
                {dadosFloripa.porRegiao[0] ? `${fmtInt(dadosFloripa.porRegiao[0].acoes)} ações (${fmtPct(dadosFloripa.porRegiao[0].shareAcoes, 0)})` : '—'}
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-300 p-3.5">
            <p className="text-xs font-extrabold uppercase text-slate-900 mb-2.5">
              Presença por Região Administrativa (clique para filtrar)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs">
              {dadosFloripa.porRegiao.map((rg) => {
                const ativo = filtrosFloripa.regiao === rg.regiao;
                return (
                  <button
                    key={rg.regiao}
                    type="button"
                    onClick={() => setFiltrosFloripa({ regiao: ativo ? '' : rg.regiao, distrito: '', bairro: '' })}
                    className={`text-left border p-2.5 transition-colors ${
                      ativo ? 'border-slate-900 ring-2 ring-teal-700 bg-teal-50/50' : 'border-slate-200 bg-slate-50/50 hover:bg-amber-50'
                    }`}
                  >
                    <div className="flex justify-between items-baseline">
                      <NomeFicha tipo="regiaoAdm" nome={rg.regiao} onOpen={openEntityFicha} comoSpan className="font-bold text-slate-900 hover:text-teal-800 hover:underline" />
                      <span className="font-extrabold text-amber-800">{fmtInt(rg.acoes)}</span>
                    </div>
                    <div className="h-2 bg-slate-200 my-1.5">
                      <div className="h-2 bg-teal-700" style={{ width: `${(rg.acoes / maxRegFloripa) * 100}%` }} />
                    </div>
                    <p className="text-[11px] text-slate-600">
                      {rg.bairrosAtendidos}/{rg.bairrosTotal} bairros • {fmtPct(rg.shareAcoes, 0)}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {(() => {
            const avisos = (dadosFloripa.qualidade ? dadosFloripa.qualidade.avisos : []).filter((a) => AVISOS_FLORIPA.has(a.tipo));
            if (!avisos.length) return null;
            return (
              <details className="bg-white border border-slate-300 border-l-4 border-l-rose-700 p-3.5 text-xs print:hidden">
                <summary className="cursor-pointer font-extrabold uppercase text-slate-900">
                  Qualidade dos dados: {avisos.length} {avisos.length === 1 ? 'ponto' : 'pontos'} para corrigir na planilha
                </summary>
                <ul className="mt-2 space-y-1 text-slate-700">
                  {avisos.map((a) => (
                    <li key={`${a.tipo}|${a.valor}`}>
                      <strong>{a.ocorrencias}×</strong> {(TEXTO_AVISO[a.tipo] || (() => a.tipo))(a.valor)}
                    </li>
                  ))}
                </ul>
              </details>
            );
          })()}

          <div className="flex flex-wrap border-b border-slate-300 print:hidden">
            {[
              ['bairros', `Por Bairro REPLAN (${dadosFloripa.porBairro.length})`],
              ['distritos', `Por Distrito (${dadosFloripa.porDistrito.length})`],
              ['regioes', `Por Região (${dadosFloripa.porRegiao.length})`],
              ['equipes', `Por Equipe (${dadosFloripa.porEquipe.length})`],
              ['cronograma', `Cronograma Completo (${dadosFloripa.acoesFiltradas.length})`],
            ].map(([k, label]) => (
              <button
                key={k}
                onClick={() => setAbaFloripa(k)}
                className={`px-3.5 py-2 text-xs font-bold uppercase border border-b-0 -mb-px ${
                  abaFloripa === k ? 'bg-white border-slate-300 text-teal-800' : 'bg-slate-100 border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="border border-slate-300 bg-white shadow-xs">
            {abaFloripa === 'bairros' && (
              <TabelaMob
                rows={dadosFloripa.porBairro}
                initialSort={{ key: 'acoes', dir: 'desc' }}
                onRowClick={(b) => { setFiltrosFloripa({ bairro: b.bairro }); setAbaFloripa('cronograma'); }}
                pageSize={60}
                columns={[
                  { key: 'bairro', label: 'Bairro REPLAN', align: 'left', render: (b) => <NomeFicha tipo="bairro" nome={b.bairro} onOpen={openEntityFicha} /> },
                  { key: 'distrito', label: 'Distrito', align: 'left', render: (b) => <NomeFicha tipo="distrito" nome={b.distrito} onOpen={openEntityFicha} className="font-semibold text-slate-800 hover:text-teal-800 hover:underline text-left" /> },
                  { key: 'regiao', label: 'Região Adm.', align: 'left', render: (b) => <NomeFicha tipo="regiaoAdm" nome={b.regiao} onOpen={openEntityFicha} className="font-semibold text-slate-800 hover:text-teal-800 hover:underline text-left" /> },
                  { key: 'acoes', label: 'Ações Realizadas', align: 'right', render: (b) => (b.acoes > 0 ? <strong className="text-amber-800">{fmtInt(b.acoes)}</strong> : <span className="text-slate-300">0</span>) },
                  { key: 'dias', label: 'Dias', align: 'center', render: (b) => b.dias || <span className="text-slate-300">—</span> },
                  { key: 'equipesQtd', label: 'Equipes', align: 'center', render: (b) => b.equipesQtd || <span className="text-slate-300">—</span> },
                  { key: 'ultimaData', label: 'Última Ação', align: 'center', render: (b) => (b.ultimaData ? fmtDataBr(b.ultimaData) : <span className="text-slate-300">—</span>) },
                  { key: 'leads', label: 'Leads (Floripa)', align: 'right', render: (b) => (b.leads > 0 ? <strong className="text-teal-700">{fmtInt(b.leads)}</strong> : <span className="text-slate-300">0</span>) },
                  { key: 'equipesLista', label: 'Equipes que atuaram', align: 'left', nowrap: false, render: (b) => b.equipesLista || <span className="text-slate-300">Sem mobilização</span> },
                ]}
              />
            )}

            {abaFloripa === 'distritos' && (
              <TabelaMob
                rows={dadosFloripa.porDistrito}
                initialSort={{ key: 'acoes', dir: 'desc' }}
                onRowClick={(d) => { setFiltrosFloripa({ distrito: d.distrito, bairro: '' }); setAbaFloripa('bairros'); }}
                pageSize={30}
                columns={[
                  { key: 'distrito', label: 'Distrito', align: 'left', render: (d) => <NomeFicha tipo="distrito" nome={d.distrito} onOpen={openEntityFicha} /> },
                  { key: 'regiao', label: 'Região Adm.', align: 'left', render: (d) => <NomeFicha tipo="regiaoAdm" nome={d.regiao} onOpen={openEntityFicha} className="font-semibold text-slate-800 hover:text-teal-800 hover:underline text-left" /> },
                  { key: 'bairrosAtendidos', label: 'Bairros Atendidos', align: 'center', render: (d) => `${d.bairrosAtendidos} de ${d.bairrosTotal}` },
                  { key: 'cobertura', label: 'Cobertura', align: 'right', render: (d) => fmtPct(d.cobertura, 0) },
                  { key: 'acoes', label: 'Ações Realizadas', align: 'right', render: (d) => <strong className="text-amber-800">{fmtInt(d.acoes)}</strong> },
                  { key: 'leads', label: 'Leads (Floripa)', align: 'right', render: (d) => fmtInt(d.leads) },
                ]}
              />
            )}

            {abaFloripa === 'regioes' && (
              <TabelaMob
                rows={dadosFloripa.porRegiao}
                initialSort={{ key: 'acoes', dir: 'desc' }}
                onRowClick={(rg) => { setFiltrosFloripa({ regiao: rg.regiao, distrito: '', bairro: '' }); setAbaFloripa('bairros'); }}
                pageSize={20}
                columns={[
                  { key: 'regiao', label: 'Região Administrativa', align: 'left', render: (rg) => <NomeFicha tipo="regiaoAdm" nome={rg.regiao} onOpen={openEntityFicha} /> },
                  { key: 'bairrosAtendidos', label: 'Bairros Atendidos', align: 'center', render: (rg) => `${rg.bairrosAtendidos} de ${rg.bairrosTotal}` },
                  { key: 'cobertura', label: 'Cobertura', align: 'right', render: (rg) => fmtPct(rg.cobertura, 0) },
                  { key: 'acoes', label: 'Ações Realizadas', align: 'right', render: (rg) => <strong className="text-amber-800">{fmtInt(rg.acoes)}</strong> },
                  { key: 'shareAcoes', label: '% da Mobilização', align: 'right', render: (rg) => fmtPct(rg.shareAcoes, 1) },
                  { key: 'leads', label: 'Leads (Floripa)', align: 'right', render: (rg) => fmtInt(rg.leads) },
                ]}
              />
            )}

            {abaFloripa === 'equipes' && (
              <TabelaMob
                rows={dadosFloripa.porEquipe}
                initialSort={{ key: 'acoes', dir: 'desc' }}
                onRowClick={(e) => { setFiltrosFloripa({ equipe: e.equipe }); setAbaFloripa('cronograma'); }}
                pageSize={30}
                columns={[
                  { key: 'equipe', label: 'Equipe', align: 'left', render: (e) => <NomeFicha tipo="equipe" nome={e.equipe} onOpen={openEntityFicha} className="font-bold text-rose-700 hover:underline text-left" /> },
                  { key: 'acoes', label: 'Ações Realizadas', align: 'right', render: (e) => <strong className="text-amber-800">{fmtInt(e.acoes)}</strong> },
                  { key: 'dias', label: 'Dias Ativos', align: 'center', render: (e) => fmtInt(e.dias) },
                  { key: 'bairrosQtd', label: 'Bairros Alcançados', align: 'center', render: (e) => fmtInt(e.bairrosQtd) },
                  { key: 'regiaoPrincipal', label: 'Região Principal', align: 'left' },
                ]}
              />
            )}

            {abaFloripa === 'cronograma' && (
              <TabelaMob
                rows={dadosFloripa.acoesFiltradas}
                initialSort={{ key: 'data', dir: 'desc' }}
                pageSize={100}
                columns={[
                  { key: 'data', label: 'Data', align: 'left', render: (a) => <strong>{fmtDataBr(a.data)}</strong> },
                  { key: 'dia', label: 'Dia', align: 'left' },
                  { key: 'equipe', label: 'Equipe', align: 'left', render: (a) => <NomeFicha tipo="equipe" nome={a.equipe} onOpen={openEntityFicha} className="font-bold text-rose-700 hover:underline text-left" /> },
                  {
                    key: 'acao', label: 'Ação / Local', align: 'left', nowrap: false,
                    render: (a) => (
                      <span>
                        {a.acao}
                        {a.categoria === 'bastidores' && (
                          <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-bold uppercase bg-slate-200 text-slate-700 align-middle">bastidores</span>
                        )}
                      </span>
                    ),
                  },
                  { key: 'bairro', label: 'Bairro REPLAN', align: 'left', render: (a) => a.bairro || <span className="text-slate-300">—</span> },
                  { key: 'distrito', label: 'Distrito', align: 'left', render: (a) => a.distrito || <span className="text-slate-300">—</span> },
                  { key: 'regiao', label: 'Região Adm.', align: 'left', render: (a) => a.regiao || <span className="text-slate-300">—</span> },
                  {
                    key: 'nivel', label: 'Contado em', align: 'left',
                    render: (a) => <span className="text-slate-600">{NIVEL_CONTADO_EM[a.nivel] || '—'}</span>,
                  },
                  {
                    key: 'status', label: 'Status', align: 'center',
                    render: (a) => (
                      <span className={`px-1.5 py-0.5 text-[10px] font-bold uppercase ${a.cancelado ? 'bg-rose-200 text-rose-950 border border-rose-300' : 'bg-teal-700 text-white'}`}>
                        {a.status}
                      </span>
                    ),
                  },
                ]}
              />
            )}
          </div>
        </>
      )}

      {/* ===================== MODO 2: INTERIOR / ARTICULADORES ===================== */}
      {escopo === 'interior' && mobilizacao && (
        !temInterior || !dadosInterior || !RI ? (
          <div className="bg-white border border-slate-300 p-6 text-sm text-slate-600">
            Nenhuma aba de ativações de articuladores no interior foi encontrada ainda na planilha de mobilização.
          </div>
        ) : (
          <>
            {/* Barra de filtros do Interior */}
            <div className="bg-white border border-slate-300 p-3 space-y-2 print:hidden">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 text-xs">
                <input
                  type="text"
                  value={filtrosInterior.busca}
                  onChange={(e) => setFiltrosInterior({ busca: e.target.value })}
                  placeholder="Buscar cidade, bairro, dupla, articulador..."
                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 focus:outline-none focus:border-teal-700 focus:bg-white"
                />
                <select
                  value={filtrosInterior.articulador}
                  onChange={(e) => setFiltrosInterior({ articulador: e.target.value })}
                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
                >
                  <option value="">Todos os Articuladores ({mobilizacao.articuladoresInterior.length})</option>
                  {mobilizacao.articuladoresInterior.map((art) => (
                    <option key={art} value={art}>{art}</option>
                  ))}
                </select>
                <select
                  value={filtrosInterior.formaPresenca}
                  onChange={(e) => setFiltrosInterior({ formaPresenca: e.target.value })}
                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
                >
                  <option value="">Todas as Formas de Presença ({dadosInterior.formasOpcoes.length})</option>
                  {dadosInterior.formasOpcoes.map((fp) => (
                    <option key={fp} value={fp}>{fp}</option>
                  ))}
                </select>
                <select
                  value={filtrosInterior.associacao}
                  onChange={(e) => setFiltrosInterior({ associacao: e.target.value, municipio: '' })}
                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
                >
                  <option value="">Todas as Associações ({dadosInterior.associacoesOpcoes.length})</option>
                  {dadosInterior.associacoesOpcoes.map((as) => (
                    <option key={as} value={as}>{as}</option>
                  ))}
                </select>
                <select
                  value={filtrosInterior.regiao}
                  onChange={(e) => setFiltrosInterior({ regiao: e.target.value, municipio: '' })}
                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
                >
                  <option value="">Todas as Regiões ({dadosInterior.regioesOpcoes.length})</option>
                  {dadosInterior.regioesOpcoes.map((rg) => (
                    <option key={rg} value={rg}>{rg}</option>
                  ))}
                </select>
                <select
                  value={filtrosInterior.municipio}
                  onChange={(e) => setFiltrosInterior({ municipio: e.target.value })}
                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
                >
                  <option value="">Todos os Municípios ({mobilizacao.municipiosInterior.length})</option>
                  {mobilizacao.municipiosInterior.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              {temFiltroInterior && (
                <div className="flex justify-end text-xs">
                  <button onClick={limparFiltrosInterior} className="text-rose-700 font-bold hover:underline">
                    Limpar filtros do interior
                  </button>
                </div>
              )}
            </div>

            {/* Resumo dos filtros do Interior, em português */}
            {resumoInterior && (
              <div className="bg-white border border-slate-300 border-l-4 border-l-amber-400 p-3.5 space-y-2">
                <p className="text-sm font-semibold text-slate-900">{resumoInterior.frase}</p>
                {resumoInterior.itens.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {resumoInterior.itens.map((it) => (
                      <button
                        key={it.chave}
                        type="button"
                        onClick={() => {
                          const limpar = {
                            regiaoSC: { regiao: '' },
                            associacao: { associacao: '' },
                            municipio: { municipio: '' },
                            responsavel: { articulador: '' },
                            tipo: { formaPresenca: '' },
                            busca: { busca: '' },
                          }[it.chave];
                          if (limpar) setFiltrosInterior(limpar);
                        }}
                        title="Clique para remover este filtro"
                        className="px-2 py-1 text-[11px] font-semibold bg-slate-100 border border-slate-300 text-slate-800 hover:bg-amber-100"
                      >
                        {it.rotulo}: <strong>{it.valor}</strong> ✕
                      </button>
                    ))}
                  </div>
                )}
                {resumoInterior.notas.length > 0 && (
                  <ul className="text-xs text-slate-600 space-y-0.5 list-disc pl-4">
                    {resumoInterior.notas.map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* KPIs do Interior */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="bg-white border border-slate-300 border-t-4 border-t-teal-700 p-3.5">
                <p className="text-[11px] font-bold uppercase text-slate-500">Ativações Registradas</p>
                <p className="text-2xl font-extrabold text-teal-800">{fmtInt(RI.ativacoes)}</p>
                <p className="text-xs text-slate-600">
                  {fmtInt(RI.articuladores)} articulador(es) no recorte
                  {RI.municipiosComEstimativa > 0
                    ? ` • ${fmtInt(RI.municipiosComEstimativa)} município(s) com total estimado (≈)`
                    : ''}
                </p>
              </div>
              <div className="bg-white border border-slate-300 border-t-4 border-t-teal-500 p-3.5">
                <p className="text-[11px] font-bold uppercase text-slate-500">Municípios &amp; Território</p>
                <p className="text-2xl font-extrabold text-teal-700">
                  {fmtInt(RI.municipios)} cid. · {fmtInt(RI.associacoes)} assoc.
                </p>
                <p className="text-xs text-slate-600">
                  {fmtInt(RI.bairros)} bairros listados ({fmtInt(RI.bairrosComLead)} c/ leads)
                </p>
              </div>
              <div className="bg-white border border-slate-300 border-t-4 border-t-teal-900 p-3.5">
                <p className="text-[11px] font-bold uppercase text-slate-500">Votos ({dadosInterior.anoBase}→{dadosInterior.anoComp})</p>
                <p className="text-2xl font-extrabold text-slate-900">{fmtInt(RI.vComp)}</p>
                <p className="text-xs"><DeltaVotos v={RI.delta} pct={RI.deltaPct} /></p>
              </div>
              <div className="bg-white border border-slate-300 border-t-4 border-t-amber-500 p-3.5">
                <p className="text-[11px] font-bold uppercase text-slate-500">Leads nas Cidades</p>
                <p className="text-2xl font-extrabold text-amber-800">{fmtInt(RI.leadsMun)}</p>
                <p className="text-xs text-slate-600">{fmtInt(RI.leadsNosBairros)} nos bairros listados</p>
              </div>
              <div className="bg-white border border-slate-300 border-t-4 border-t-amber-700 p-3.5">
                <p className="text-[11px] font-bold uppercase text-slate-500">Emendas &amp; Agendas</p>
                <p className="text-2xl font-extrabold text-amber-900">
                  {RI.emendasVal ? fmtBRLCompact(RI.emendasVal) : '—'}
                </p>
                <p className="text-xs text-slate-600">{fmtInt(RI.emendasQtd)} emendas • {fmtInt(RI.agendasQtd)} agendas</p>
              </div>
            </div>

            {/* Barras rápidas por Região de SC */}
            {dadosInterior.porRegiao.length > 0 && (
              <div className="bg-white border border-slate-300 p-3.5">
                <p className="text-xs font-extrabold uppercase text-slate-900 mb-2.5">
                  Presença por Região de Santa Catarina (clique para filtrar)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                  {dadosInterior.porRegiao.map((rg) => {
                    const ativo = filtrosInterior.regiao === rg.regiao;
                    return (
                      <button
                        key={rg.regiao}
                        type="button"
                        onClick={() => setFiltrosInterior({ regiao: ativo ? '' : rg.regiao, municipio: '' })}
                        className={`text-left border p-2.5 transition-colors ${
                          ativo ? 'border-slate-900 ring-2 ring-teal-700 bg-teal-50/50' : 'border-slate-200 bg-slate-50/50 hover:bg-amber-50'
                        }`}
                      >
                        <div className="flex justify-between items-baseline gap-1">
                          <NomeFicha tipo="regiao" nome={rg.regiao} onOpen={openEntityFicha} comoSpan className="font-bold text-slate-900 truncate hover:text-teal-800 hover:underline" />
                          <span className="font-extrabold text-amber-800">{fmtInt(rg.ativacoes)}</span>
                        </div>
                        <div className="h-2 bg-slate-200 my-1.5">
                          <div className="h-2 bg-teal-700" style={{ width: `${(rg.ativacoes / maxRegInterior) * 100}%` }} />
                        </div>
                        <p className="text-[11px] text-slate-600">
                          {rg.municipiosQtd} cid. · {rg.articuladores} • <DeltaVotos v={rg.delta} pct={rg.deltaPct} />
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Abas do Interior */}
            <div className="flex flex-wrap border-b border-slate-300 print:hidden">
              {[
                ['municipios', `Por Município (${dadosInterior.porMunicipio.length})`],
                ['associacoes', `Por Associação (${dadosInterior.porAssociacao.length})`],
                ['bairros', `Por Bairro Atendido (${dadosInterior.porBairro.length})`],
                ['regioes', `Por Região (${dadosInterior.porRegiao.length})`],
                ['articuladores', `Por Articulador (${dadosInterior.porArticulador.length})`],
              ].map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setAbaInterior(k)}
                  className={`px-3.5 py-2 text-xs font-bold uppercase border border-b-0 -mb-px ${
                    abaInterior === k ? 'bg-white border-slate-300 text-teal-800' : 'bg-slate-100 border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="border border-slate-300 bg-white shadow-xs">
              {abaInterior === 'municipios' && (
                <TabelaMob
                  rows={dadosInterior.porMunicipio}
                  initialSort={{ key: 'ativacoes', dir: 'desc' }}
                  onRowClick={openEntityFicha ? (m) => openEntityFicha('municipio', m.municipio) : undefined}
                  pageSize={60}
                  columns={[
                    { key: 'municipio', label: 'Município', align: 'left', render: (m) => <strong className="text-teal-800 hover:underline">{m.municipio}</strong> },
                    { key: 'associacaoSigla', label: 'Associação', align: 'left', title: 'Associação oficial de municípios', render: (m) => <span className="font-semibold text-slate-700">{m.associacaoSigla}</span> },
                    {
                      key: 'articuladores', label: 'Articulador', align: 'left',
                      render: (m) => openEntityFicha ? (
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); openEntityFicha('articulador', m.articuladores.split(',')[0].trim()); }}
                          className="font-bold text-rose-700 hover:underline"
                        >
                          {m.articuladores}
                        </button>
                      ) : <strong className="text-rose-700">{m.articuladores}</strong>,
                    },
                    { key: 'formaPresenca', label: 'Forma de Presença', align: 'left', render: (m) => <BadgeFormaPresenca forma={m.formasLista[0] || m.formaPresenca} /> },
                    { key: 'ativacoes', label: 'Ativações', align: 'right', render: (m) => (
                    <strong
                      className="text-amber-800"
                      title={m.estimada ? `Estimativa: ritmo semanal × semanas do período (planilha informa ${fmtInt(m.ativacoesInformadas)} por semana)` : undefined}
                    >
                      {m.estimada ? '≈ ' : ''}
                      {fmtInt(m.ativacoes)}
                    </strong>
                  ) },
                    { key: 'vBase', label: `Votos ${dadosInterior.anoBase}`, align: 'right', render: (m) => fmtInt(m.vBase) },
                    { key: 'vComp', label: `Votos ${dadosInterior.anoComp}`, align: 'right', render: (m) => <strong>{fmtInt(m.vComp)}</strong> },
                    { key: 'delta', label: 'Variação', align: 'right', render: (m) => <DeltaVotos v={m.delta} pct={m.deltaPct} /> },
                    {
                      key: 'leadsMun', label: 'Leads (bairros / cid.)', align: 'right',
                      render: (m) => (
                        <span>
                          <strong className="text-teal-700">{fmtInt(m.bairrosQtd > 0 ? m.leadsNosBairros : m.leadsMun)}</strong>
                          {m.bairrosQtd > 0 && <span className="text-slate-400"> / {fmtInt(m.leadsMun)}</span>}
                        </span>
                      ),
                    },
                    { key: 'emendasVal', label: 'Emendas', align: 'right', render: (m) => (m.emendasVal ? fmtBRLCompact(m.emendasVal) : <span className="text-slate-300">—</span>) },
                    { key: 'agendasQtd', label: 'Agendas', align: 'center', render: (m) => (m.agendasQtd ? fmtInt(m.agendasQtd) : <span className="text-slate-300">0</span>) },
                    {
                      key: 'detalheTerritorial', label: 'Bairros / Observações', align: 'left', nowrap: false,
                      render: (m) => (
                        <div className="text-[11px] text-slate-600 space-y-0.5 max-w-xs">
                          {m.bairrosTexto && <div>{m.bairrosTexto}</div>}
                          {m.observacoes && <div className="text-slate-700">{m.observacoes}</div>}
                          {!m.bairrosTexto && !m.observacoes && <span className="text-slate-300">—</span>}
                        </div>
                      ),
                    },
                  ]}
                />
              )}

              {abaInterior === 'associacoes' && (
                <TabelaMob
                  rows={dadosInterior.porAssociacao}
                  initialSort={{ key: 'ativacoes', dir: 'desc' }}
                  onRowClick={(as) => as.definida && setFiltrosInterior({ associacao: filtrosInterior.associacao === as.associacao ? '' : as.associacao, municipio: '' })}
                  pageSize={30}
                  columns={[
                    { key: 'associacao', label: 'Associação de Municípios', align: 'left', render: (as) => <strong className={as.definida ? 'text-teal-800 hover:underline' : 'italic text-slate-400'}>{as.associacao}</strong> },
                    { key: 'municipiosQtd', label: 'Municípios', align: 'center' },
                    { key: 'bairrosQtd', label: 'Bairros', align: 'center', render: (as) => as.bairrosQtd || <span className="text-slate-300">—</span> },
                    { key: 'articuladores', label: 'Articuladores', align: 'left', render: (as) => <strong className="text-rose-700">{as.articuladores}</strong> },
                    { key: 'ativacoes', label: 'Ativações', align: 'right', render: (as) => <strong className="text-amber-800">{fmtInt(as.ativacoes)}</strong> },
                    { key: 'shareAtivacoes', label: '% Ativ.', align: 'right', render: (as) => fmtPct(as.shareAtivacoes, 1) },
                    { key: 'vBase', label: `Votos ${dadosInterior.anoBase}`, align: 'right', render: (as) => fmtInt(as.vBase) },
                    { key: 'vComp', label: `Votos ${dadosInterior.anoComp}`, align: 'right', render: (as) => <strong>{fmtInt(as.vComp)}</strong> },
                    { key: 'delta', label: 'Variação', align: 'right', render: (as) => <DeltaVotos v={as.delta} pct={as.deltaPct} /> },
                    { key: 'leadsMun', label: 'Leads', align: 'right', render: (as) => <strong className="text-teal-700">{fmtInt(as.leadsMun)}</strong> },
                    { key: 'emendasVal', label: 'Emendas', align: 'right', render: (as) => (as.emendasVal ? fmtBRLCompact(as.emendasVal) : '—') },
                    { key: 'agendasQtd', label: 'Agendas', align: 'center', render: (as) => fmtInt(as.agendasQtd) },
                  ]}
                />
              )}

              {abaInterior === 'bairros' && (
                <TabelaMob
                  rows={dadosInterior.porBairro}
                  initialSort={{ key: 'leadsBairro', dir: 'desc' }}
                  onRowClick={openEntityFicha ? (b) => openEntityFicha('municipio', b.municipio) : undefined}
                  pageSize={100}
                  columns={[
                    { key: 'bairro', label: 'Bairro Atendido', align: 'left', render: (b) => <strong className="text-slate-900">{b.bairro}</strong> },
                    { key: 'municipio', label: 'Município', align: 'left', render: (b) => <strong className="text-teal-800 hover:underline">{b.municipio}</strong> },
                    { key: 'associacaoSigla', label: 'Associação', align: 'left', render: (b) => b.associacaoSigla },
                    { key: 'articuladores', label: 'Articulador', align: 'left', render: (b) => <span className="font-semibold text-rose-700">{b.articuladores}</span> },
                    { key: 'ativacoesMun', label: 'Ativ. (mun.)', align: 'right', title: 'Total de ativações registradas no município', render: (b) => <strong className="text-amber-800">{fmtInt(b.ativacoesMun)}</strong> },
                    { key: 'leadsBairro', label: 'Leads no Bairro', align: 'right', render: (b) => (b.leadsBairro ? <strong className="text-teal-700">{fmtInt(b.leadsBairro)}</strong> : <span className="text-slate-300">0</span>) },
                    { key: 'leadsTopTema', label: 'Principal Tema (Leads)', align: 'left', nowrap: false, render: (b) => b.leadsTopTema || <span className="text-slate-300">—</span> },
                    { key: 'emendasBairroVal', label: 'Emendas (bairro)', align: 'right', render: (b) => (b.emendasBairroQtd ? <strong>{fmtInt(b.emendasBairroQtd)} ({fmtBRLCompact(b.emendasBairroVal)})</strong> : <span className="text-slate-300">—</span>) },
                    { key: 'agendasBairroQtd', label: 'Agendas (bairro)', align: 'center', render: (b) => (b.agendasBairroQtd ? fmtInt(b.agendasBairroQtd) : <span className="text-slate-300">—</span>) },
                    { key: 'deltaMun', label: `Variação Mun. (${dadosInterior.anoComp})`, align: 'right', render: (b) => <DeltaVotos v={b.deltaMun} pct={b.deltaPctMun} /> },
                  ]}
                />
              )}

              {abaInterior === 'regioes' && (
                <TabelaMob
                  rows={dadosInterior.porRegiao}
                  initialSort={{ key: 'ativacoes', dir: 'desc' }}
                  onRowClick={(rg) => setFiltrosInterior({ regiao: filtrosInterior.regiao === rg.regiao ? '' : rg.regiao })}
                  pageSize={20}
                  columns={[
                    { key: 'regiao', label: 'Região de SC', align: 'left', render: (rg) => <NomeFicha tipo="regiao" nome={rg.regiao} onOpen={openEntityFicha} /> },
                    { key: 'municipiosQtd', label: 'Municípios', align: 'center' },
                    { key: 'bairrosQtd', label: 'Bairros', align: 'center', render: (rg) => rg.bairrosQtd || <span className="text-slate-300">—</span> },
                    { key: 'articuladores', label: 'Articuladores', align: 'left', render: (rg) => <strong className="text-rose-700">{rg.articuladores}</strong> },
                    { key: 'ativacoes', label: 'Ativações', align: 'right', render: (rg) => <strong className="text-amber-800">{fmtInt(rg.ativacoes)}</strong> },
                    { key: 'shareAtivacoes', label: '% Ativações', align: 'right', render: (rg) => fmtPct(rg.shareAtivacoes, 1) },
                    { key: 'vBase', label: `Votos ${dadosInterior.anoBase}`, align: 'right', render: (rg) => fmtInt(rg.vBase) },
                    { key: 'vComp', label: `Votos ${dadosInterior.anoComp}`, align: 'right', render: (rg) => <strong>{fmtInt(rg.vComp)}</strong> },
                    { key: 'delta', label: 'Variação', align: 'right', render: (rg) => <DeltaVotos v={rg.delta} pct={rg.deltaPct} /> },
                    { key: 'leadsMun', label: 'Leads', align: 'right', render: (rg) => <strong className="text-teal-700">{fmtInt(rg.leadsMun)}</strong> },
                    { key: 'emendasVal', label: 'Emendas', align: 'right', render: (rg) => (rg.emendasVal ? fmtBRLCompact(rg.emendasVal) : '—') },
                  ]}
                />
              )}

              {abaInterior === 'articuladores' && (
                <TabelaMob
                  rows={dadosInterior.porArticulador}
                  initialSort={{ key: 'ativacoes', dir: 'desc' }}
                  onRowClick={openEntityFicha ? (a) => openEntityFicha('articulador', a.articulador) : undefined}
                  pageSize={30}
                  columns={[
                    { key: 'articulador', label: 'Articulador', align: 'left', render: (a) => <strong className="text-rose-700 hover:underline">{a.articulador}</strong> },
                    { key: 'municipiosQtd', label: 'Municípios', align: 'center' },
                    { key: 'associacoesTexto', label: 'Associações', align: 'left', nowrap: false, render: (a) => a.associacoesTexto || '—' },
                    { key: 'formaPresenca', label: 'Formas de Presença', align: 'left', nowrap: false, render: (a) => <div className="flex flex-wrap gap-1">{a.formasLista.map((fp) => <BadgeFormaPresenca key={fp} forma={fp} />)}</div> },
                    { key: 'bairrosQtd', label: 'Bairros', align: 'center', render: (a) => a.bairrosQtd || <span className="text-slate-300">—</span> },
                    { key: 'ativacoes', label: 'Ativações', align: 'right', render: (a) => <strong className="text-amber-800">{fmtInt(a.ativacoes)}</strong> },
                    { key: 'vBase', label: `Votos ${dadosInterior.anoBase}`, align: 'right', render: (a) => fmtInt(a.vBase) },
                    { key: 'vComp', label: `Votos ${dadosInterior.anoComp}`, align: 'right', render: (a) => <strong>{fmtInt(a.vComp)}</strong> },
                    { key: 'delta', label: 'Variação', align: 'right', render: (a) => <DeltaVotos v={a.delta} pct={a.deltaPct} /> },
                    { key: 'leadsMun', label: 'Leads', align: 'right', render: (a) => <strong className="text-teal-700">{fmtInt(a.leadsMun)}</strong> },
                    { key: 'emendasVal', label: 'Emendas', align: 'right', render: (a) => (a.emendasVal ? fmtBRLCompact(a.emendasVal) : '—') },
                  ]}
                />
              )}
            </div>

            <p className="text-xs text-slate-500">
              Nota metodológica: a classificação de presença territorial informada pela equipe não altera a região nem a associação oficial dos municípios. Os votos acima refletem o total consolidado de cada município ({dadosInterior.anoBase}→{dadosInterior.anoComp}).
            </p>
          </>
        )
      )}
    </div>
  );
}
