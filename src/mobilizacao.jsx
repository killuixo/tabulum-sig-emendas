import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { norm } from './eleitoral.jsx';
import { fmtInt, fmtPct, fmtDataBr } from './motorUnificado.js';

/* ==========================================================================
   TABULUM — Módulo de Mobilização (Florianópolis — Bairros REPLAN)
   Consome /api/mobilizacao (abas BASE_TABULUM e APOIO_BAIRROS).
   Cruza ações por Bairro, Distrito, Região Administrativa, Equipe e Datas
   com os Leads de Florianópolis (e fica pronto para Votos por Bairro).
   ========================================================================== */

const CACHE_KEY = 'tabulum_mobilizacao_cache_v1';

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

  const equipes = [...new Set(acoes.map((a) => a.equipe).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'pt-BR')
  );
  const regioes = [...new Set(bairrosOficiais.map((b) => b.regiao).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'pt-BR')
  );
  const distritos = [...new Set(bairrosOficiais.map((b) => b.distrito).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'pt-BR')
  );

  return {
    atualizadoEm: payload.atualizadoEm || null,
    totalAcoes: acoes.length,
    totalRealizadas: acoes.filter((a) => !a.cancelado).length,
    acoes,
    bairrosOficiais,
    oficialPorNorm,
    equipes,
    regioes,
    distritos,
  };
}

export function useMobilizacaoData() {
  const [state, setState] = useState({ status: 'loading', payload: null, erro: '' });

  const carregar = useCallback(async () => {
    setState((s) => ({ ...s, status: s.payload ? 'atualizando' : 'loading', erro: '' }));
    try {
      const r = await fetch('/api/mobilizacao');
      if (!r.ok) {
        let msg = '';
        try { msg = (await r.json()).erro || ''; } catch (e) { /* sem JSON */ }
        throw new Error(msg || `HTTP ${r.status}`);
      }
      const payload = await r.json();
      if (!payload || !Array.isArray(payload.acoes)) {
        throw new Error('Resposta inesperada da planilha de mobilização');
      }
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(payload)); } catch (e) { /* opcional */ }
      setState({ status: 'ok', payload, erro: '' });
    } catch (e) {
      setState((s) => ({
        status: s.payload ? 'ok-cache' : 'erro',
        payload: s.payload,
        erro: String((e && e.message) || e),
      }));
    }
  }, []);

  useEffect(() => {
    try {
      const c = localStorage.getItem(CACHE_KEY);
      if (c) setState({ status: 'atualizando', payload: JSON.parse(c), erro: '' });
    } catch (e) { /* ignora cache inválido */ }
    carregar();
  }, [carregar]);

  const mobilizacao = useMemo(() => prepararMobilizacao(state.payload), [state.payload]);
  return { mobilizacao, status: state.status, erro: state.erro, recarregar: carregar };
}

/* --------------------- agregação por bairro / distrito / região ----------- */
function calcularResumoMobilizacao({ mobilizacao, leads, votosBairros, filtros }) {
  if (!mobilizacao) return null;

  const buscaNorm = norm(filtros.busca);
  const fReg = filtros.regiao || '';
  const fDist = filtros.distrito || '';
  const fBairro = filtros.bairro || '';
  const fEq = filtros.equipe || '';
  const fIni = filtros.dataIni || '';
  const fFim = filtros.dataFim || '';
  const incluirCancelados = Boolean(filtros.incluirCancelados);

  const acoesFiltradas = mobilizacao.acoes.filter((a) => {
    if (!incluirCancelados && a.cancelado) return false;
    if (fIni && a.data && a.data < fIni) return false;
    if (fFim && a.data && a.data > fFim) return false;
    if (fEq && a.equipe !== fEq) return false;
    if (fReg && !a.regioes.includes(fReg)) return false;
    if (fDist && !a.distritos.includes(fDist)) return false;
    if (fBairro && !a.bairros.includes(fBairro)) return false;
    if (buscaNorm) {
      const texto = norm(`${a.equipe} ${a.acao} ${a.bairro} ${a.distrito} ${a.regiao}`);
      if (!texto.includes(buscaNorm)) return false;
    }
    return true;
  });

  // Leads de Florianópolis agrupados por bairro REPLAN (quando a base de Leads está carregada)
  const leadsPorBairro = new Map();
  if (leads && Array.isArray(leads.grupos)) {
    leads.grupos.forEach((g) => {
      if (g.norm !== 'FLORIANOPOLIS' || !g.bairro) return;
      const kb = norm(g.bairro);
      if (!kb) return;
      leadsPorBairro.set(kb, (leadsPorBairro.get(kb) || 0) + (Number(g.qtd) || 0));
    });
  }

  const votosMap = votosBairros instanceof Map ? votosBairros : null;
  const temVotosBairro = Boolean(votosMap && votosMap.size > 0);

  // Inicializa todos os 56 bairros oficiais REPLAN (para mostrar também os sem mobilização)
  const bairroMap = new Map();
  mobilizacao.bairrosOficiais.forEach((b) => {
    if (fReg && b.regiao !== fReg) return;
    if (fDist && b.distrito !== fDist) return;
    if (fBairro && b.bairro !== fBairro) return;
    const vb = votosMap ? votosMap.get(b.norm) : null;
    bairroMap.set(b.norm, {
      norm: b.norm,
      bairro: b.bairro,
      distrito: b.distrito,
      regiao: b.regiao,
      acoes: 0,
      canceladas: 0,
      diasSet: new Set(),
      equipesSet: new Set(),
      primeiraData: '',
      ultimaData: '',
      leads: leadsPorBairro.get(b.norm) || 0,
      vBase: vb ? vb.vBase || 0 : null,
      vComp: vb ? vb.vComp || 0 : null,
      delta: vb ? (vb.vComp || 0) - (vb.vBase || 0) : null,
      deltaPct: vb && vb.vBase > 0 ? (((vb.vComp || 0) - (vb.vBase || 0)) / vb.vBase) * 100 : null,
    });
  });

  let acoesSemBairro = 0;
  let acoesForaFloripa = 0;
  const equipeMap = new Map();

  acoesFiltradas.forEach((a) => {
    // Agrega por equipe
    let eq = equipeMap.get(a.equipe);
    if (!eq) {
      eq = {
        equipe: a.equipe || 'Sem equipe',
        acoes: 0,
        canceladas: 0,
        diasSet: new Set(),
        bairrosSet: new Set(),
        regioesCount: new Map(),
      };
      equipeMap.set(a.equipe, eq);
    }
    if (a.cancelado) eq.canceladas += 1;
    else eq.acoes += 1;
    if (a.data) eq.diasSet.add(a.data);

    if (!a.bairros.length) {
      acoesSemBairro += 1;
      return;
    }

    let casouOficial = false;
    a.bairros.forEach((bNome) => {
      const kb = norm(bNome);
      if (kb.includes('FORADEFLORIANOPOLIS') || kb.includes('PALHOCA')) {
        acoesForaFloripa += 1;
        return;
      }
      const row = bairroMap.get(kb);
      if (!row) return;
      casouOficial = true;
      eq.bairrosSet.add(row.bairro);
      if (row.regiao) eq.regioesCount.set(row.regiao, (eq.regioesCount.get(row.regiao) || 0) + 1);

      if (a.cancelado) {
        row.canceladas += 1;
      } else {
        row.acoes += 1;
        if (a.data) {
          row.diasSet.add(a.data);
          if (!row.primeiraData || a.data < row.primeiraData) row.primeiraData = a.data;
          if (!row.ultimaData || a.data > row.ultimaData) row.ultimaData = a.data;
        }
        if (a.equipe) row.equipesSet.add(a.equipe);
      }
    });

    if (!casouOficial && !a.bairro.toLowerCase().includes('fora de')) {
      acoesSemBairro += 1;
    }
  });

  const porBairro = [...bairroMap.values()]
    .map((b) => ({
      ...b,
      dias: b.diasSet.size,
      equipesQtd: b.equipesSet.size,
      equipesLista: [...b.equipesSet].sort((x, y) => x.localeCompare(y, 'pt-BR')).join(', '),
    }))
    .filter((b) => (!buscaNorm || norm(`${b.bairro} ${b.distrito} ${b.regiao} ${b.equipesLista}`).includes(buscaNorm)))
    .sort((a, b) => (b.acoes - a.acoes) || (b.leads - a.leads) || a.bairro.localeCompare(b.bairro, 'pt-BR'));

  // Agrega por Distrito
  const distMap = new Map();
  porBairro.forEach((b) => {
    const k = b.distrito || 'Sem distrito';
    let d = distMap.get(k);
    if (!d) {
      d = {
        distrito: k,
        regiao: b.regiao,
        bairrosTotal: 0,
        bairrosAtendidos: 0,
        acoes: 0,
        canceladas: 0,
        leads: 0,
        vBase: 0,
        vComp: 0,
      };
      distMap.set(k, d);
    }
    d.bairrosTotal += 1;
    if (b.acoes > 0) d.bairrosAtendidos += 1;
    d.acoes += b.acoes;
    d.canceladas += b.canceladas;
    d.leads += b.leads;
    if (b.vBase !== null) d.vBase += b.vBase;
    if (b.vComp !== null) d.vComp += b.vComp;
  });
  const porDistrito = [...distMap.values()]
    .map((d) => ({
      ...d,
      cobertura: d.bairrosTotal > 0 ? (d.bairrosAtendidos / d.bairrosTotal) * 100 : 0,
      delta: temVotosBairro ? d.vComp - d.vBase : null,
    }))
    .sort((a, b) => b.acoes - a.acoes);

  // Agrega por Região Administrativa
  const regMap = new Map();
  porBairro.forEach((b) => {
    const k = b.regiao || 'Sem região';
    let r = regMap.get(k);
    if (!r) {
      r = {
        regiao: k,
        bairrosTotal: 0,
        bairrosAtendidos: 0,
        acoes: 0,
        canceladas: 0,
        leads: 0,
        vBase: 0,
        vComp: 0,
      };
      regMap.set(k, r);
    }
    r.bairrosTotal += 1;
    if (b.acoes > 0) r.bairrosAtendidos += 1;
    r.acoes += b.acoes;
    r.canceladas += b.canceladas;
    r.leads += b.leads;
    if (b.vBase !== null) r.vBase += b.vBase;
    if (b.vComp !== null) r.vComp += b.vComp;
  });
  const totalPassagensBairro = porBairro.reduce((s, b) => s + b.acoes, 0);
  const porRegiao = [...regMap.values()]
    .map((r) => ({
      ...r,
      cobertura: r.bairrosTotal > 0 ? (r.bairrosAtendidos / r.bairrosTotal) * 100 : 0,
      shareAcoes: totalPassagensBairro > 0 ? (r.acoes / totalPassagensBairro) * 100 : 0,
      delta: temVotosBairro ? r.vComp - r.vBase : null,
    }))
    .sort((a, b) => b.acoes - a.acoes);

  const porEquipe = [...equipeMap.values()]
    .map((e) => {
      let topReg = '';
      let topQtd = 0;
      e.regioesCount.forEach((q, rg) => {
        if (q > topQtd) { topQtd = q; topReg = rg; }
      });
      return {
        equipe: e.equipe,
        acoes: e.acoes,
        canceladas: e.canceladas,
        dias: e.diasSet.size,
        bairrosQtd: e.bairrosSet.size,
        regiaoPrincipal: topReg || '—',
      };
    })
    .sort((a, b) => b.acoes - a.acoes);

  const diasUnicos = new Set(acoesFiltradas.filter((a) => !a.cancelado && a.data).map((a) => a.data)).size;
  const bairrosAtendidos = porBairro.filter((b) => b.acoes > 0).length;
  const bairrosSemAcao = porBairro.filter((b) => b.acoes === 0);

  return {
    acoesFiltradas,
    porBairro,
    porDistrito,
    porRegiao,
    porEquipe,
    bairrosSemAcao,
    temVotosBairro,
    resumo: {
      totalLinhas: acoesFiltradas.length,
      realizadas: acoesFiltradas.filter((a) => !a.cancelado).length,
      canceladas: acoesFiltradas.filter((a) => a.cancelado).length,
      passagensBairro: totalPassagensBairro,
      diasAtivos: diasUnicos,
      bairrosTotal: porBairro.length,
      bairrosAtendidos,
      coberturaBairros: porBairro.length > 0 ? (bairrosAtendidos / porBairro.length) * 100 : 0,
      acoesSemBairro,
      acoesForaFloripa,
    },
  };
}

/* --------------------- componentes internos de tabela --------------------- */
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
                key={r.id || r.norm || r.distrito || r.regiao || r.equipe || i}
                onClick={onRowClick ? () => onRowClick(r) : undefined}
                className={onRowClick ? 'hover:bg-pink-50/50 cursor-pointer transition-colors' : ''}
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
      <h3 className="text-sm font-bold uppercase text-pink-700 border-b border-slate-200 pb-2 mb-3">
        Mobilização de Campanha (Florianópolis — Bairros REPLAN)
      </h3>
      <p className="text-xs text-slate-700 mb-1">
        Situação:{' '}
        <strong className={ok ? 'text-sky-700' : 'text-rose-700'}>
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
          {fmtInt(mobilizacao.totalRealizadas)} ações realizadas ({fmtInt(mobilizacao.totalAcoes)} no total) •{' '}
          {fmtInt(mobilizacao.bairrosOficiais.length)} bairros REPLAN • lido em{' '}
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

/* ----------- bloco compacto dentro da Ficha de Florianópolis -------------- */
export function MobilizacaoPerfil({ type, value, mobilizacao, leads, onAbrirPainel }) {
  const resumo = useMemo(() => {
    if (type !== 'municipio' || norm(value) !== 'FLORIANOPOLIS' || !mobilizacao) return null;
    return calcularResumoMobilizacao({
      mobilizacao,
      leads,
      votosBairros: null,
      filtros: { incluirCancelados: false },
    });
  }, [type, value, mobilizacao, leads]);

  if (!resumo) return null;

  const R = resumo.resumo;
  const maxReg = Math.max(1, ...resumo.porRegiao.map((r) => r.acoes));

  return (
    <div className="p-4 border-b border-slate-200 bg-pink-50/30 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs sm:text-sm font-bold uppercase text-slate-800 tracking-wider flex items-center">
          <span className="w-2 h-4 bg-pink-600 mr-2" />
          Mobilização de Rua em Florianópolis (Bairros REPLAN)
        </h2>
        {onAbrirPainel && (
          <button
            type="button"
            onClick={onAbrirPainel}
            className="px-2.5 py-1 text-[11px] font-bold bg-pink-600 text-white hover:bg-pink-700 print:hidden"
          >
            Abrir painel completo de Mobilização →
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="bg-white border border-slate-200 p-3">
          <p className="text-[10px] font-bold uppercase text-slate-500">Ações Realizadas</p>
          <p className="text-lg font-extrabold text-pink-700">{fmtInt(R.realizadas)}</p>
          <p className="text-[11px] text-slate-500">{fmtInt(R.diasAtivos)} dias de campanha</p>
        </div>
        <div className="bg-white border border-slate-200 p-3">
          <p className="text-[10px] font-bold uppercase text-slate-500">Cobertura de Bairros</p>
          <p className="text-lg font-extrabold text-sky-800">
            {fmtInt(R.bairrosAtendidos)} / {fmtInt(R.bairrosTotal)}
          </p>
          <p className="text-[11px] text-slate-500">{fmtPct(R.coberturaBairros, 0)} dos bairros REPLAN</p>
        </div>
        <div className="bg-white border border-slate-200 p-3">
          <p className="text-[10px] font-bold uppercase text-slate-500">Equipes Ativas</p>
          <p className="text-lg font-extrabold text-slate-900">{fmtInt(resumo.porEquipe.length)}</p>
          <p className="text-[11px] text-slate-500">estandes, banquinhas e cortejos</p>
        </div>
        <div className="bg-white border border-slate-200 p-3">
          <p className="text-[10px] font-bold uppercase text-slate-500">Bairros sem ação</p>
          <p className="text-lg font-extrabold text-amber-700">{fmtInt(resumo.bairrosSemAcao.length)}</p>
          <p className="text-[11px] text-slate-500">oportunidades para próximo ciclo</p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 p-3 space-y-2">
        <p className="text-[11px] font-extrabold uppercase text-slate-700">Distribuição por Região Administrativa</p>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs">
          {resumo.porRegiao.map((rg) => (
            <div key={rg.regiao} className="border border-slate-200 p-2 bg-slate-50/50">
              <div className="flex justify-between items-baseline gap-1">
                <span className="font-bold text-slate-800">{rg.regiao}</span>
                <span className="font-extrabold text-pink-700">{fmtInt(rg.acoes)}</span>
              </div>
              <div className="h-1.5 bg-slate-200 mt-1 mb-1">
                <div className="h-1.5 bg-pink-600" style={{ width: `${(rg.acoes / maxReg) * 100}%` }} />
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

/* ==================== TELA PRINCIPAL: MOBILIZAÇÃO ========================= */
export function MobilizacaoView({ mobilizacao, status, erro, recarregar, leads, eleitoral, exportRows }) {
  const [aba, setAba] = useState('bairros');
  const [filtros, setFiltrosState] = useState({
    busca: '',
    regiao: '',
    distrito: '',
    bairro: '',
    equipe: '',
    dataIni: '',
    dataFim: '',
    incluirCancelados: false,
  });
  const setFiltros = (p) => setFiltrosState((prev) => ({ ...prev, ...p }));

  const votosBairros = useMemo(
    () => (eleitoral && eleitoral.bairrosFloripa instanceof Map ? eleitoral.bairrosFloripa : null),
    [eleitoral]
  );

  const dados = useMemo(
    () => calcularResumoMobilizacao({ mobilizacao, leads, votosBairros, filtros }),
    [mobilizacao, leads, votosBairros, filtros]
  );

  if (!mobilizacao || !dados) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="bg-white border border-slate-300 p-6">
          <h2 className="text-lg font-bold uppercase text-slate-900 mb-2">Mobilização em Florianópolis</h2>
          {status === 'loading' || status === 'atualizando' ? (
            <p className="text-sm text-slate-600">Carregando cronograma de mobilização...</p>
          ) : (
            <>
              <p className="text-sm text-slate-700 mb-2">Não foi possível carregar os dados de mobilização.</p>
              <p className="text-xs text-rose-700 font-semibold mb-3">{erro}</p>
              <button onClick={recarregar} className="bg-pink-600 text-white text-xs font-bold uppercase px-4 py-2 hover:bg-pink-700">
                Tentar novamente
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  const R = dados.resumo;
  const temFiltro = Boolean(
    filtros.busca || filtros.regiao || filtros.distrito || filtros.bairro || filtros.equipe || filtros.dataIni || filtros.dataFim || filtros.incluirCancelados
  );
  const limparFiltros = () =>
    setFiltrosState({
      busca: '', regiao: '', distrito: '', bairro: '', equipe: '', dataIni: '', dataFim: '', incluirCancelados: false,
    });

  const exportarCSV = () => {
    if (!exportRows) return;
    if (aba === 'bairros') {
      return exportRows(
        dados.porBairro.map((b) => ({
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
    if (aba === 'distritos') {
      return exportRows(
        dados.porDistrito.map((d) => ({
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
    if (aba === 'regioes') {
      return exportRows(
        dados.porRegiao.map((rg) => ({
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
    if (aba === 'equipes') {
      return exportRows(
        dados.porEquipe.map((e) => ({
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
      dados.acoesFiltradas.map((a) => ({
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

  const maxRegAcoes = Math.max(1, ...dados.porRegiao.map((r) => r.acoes));

  return (
    <div className="max-w-[98%] xl:max-w-[1600px] mx-auto px-3 sm:px-4 py-4 space-y-4">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h2 className="text-lg font-extrabold uppercase text-slate-900 tracking-tight">
            Mobilização de Campanha — Florianópolis
          </h2>
          <p className="text-xs text-slate-600">
            Estandes, banquinhas, panfletagens e cortejos mapeados nos <strong>56 bairros oficiais REPLAN</strong>,{' '}
            <strong>18 distritos</strong> e <strong>5 regiões administrativas</strong>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={exportarCSV} className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-amber-100">
            Baixar CSV
          </button>
          <button onClick={() => window.print()} className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-sky-700 hover:text-white">
            Imprimir / PDF
          </button>
          <button onClick={recarregar} className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-amber-100">
            {status === 'atualizando' ? 'Atualizando...' : 'Atualizar'}
          </button>
        </div>
      </div>

      {/* Barra de filtros própria da Mobilização */}
      <div className="bg-white border border-slate-300 p-3 space-y-2.5 print:hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 text-xs">
          <input
            type="text"
            value={filtros.busca}
            onChange={(e) => setFiltros({ busca: e.target.value })}
            placeholder="Buscar local, ação, bairro..."
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 focus:outline-none focus:border-pink-600 focus:bg-white"
          />
          <select
            value={filtros.regiao}
            onChange={(e) => setFiltros({ regiao: e.target.value, distrito: '', bairro: '' })}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
          >
            <option value="">Todas as Regiões (5)</option>
            {mobilizacao.regioes.map((rg) => (
              <option key={rg} value={rg}>{rg}</option>
            ))}
          </select>
          <select
            value={filtros.distrito}
            onChange={(e) => setFiltros({ distrito: e.target.value, bairro: '' })}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
          >
            <option value="">Todos os Distritos (18)</option>
            {mobilizacao.distritos.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <select
            value={filtros.equipe}
            onChange={(e) => setFiltros({ equipe: e.target.value })}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
          >
            <option value="">Todas as Equipes ({mobilizacao.equipes.length})</option>
            {mobilizacao.equipes.map((eq) => (
              <option key={eq} value={eq}>{eq}</option>
            ))}
          </select>
          <input
            type="date"
            value={filtros.dataIni}
            onChange={(e) => setFiltros({ dataIni: e.target.value })}
            title="Data inicial"
            className="px-2 py-1.5 bg-slate-50 border border-slate-300 text-slate-800"
          />
          <input
            type="date"
            value={filtros.dataFim}
            onChange={(e) => setFiltros({ dataFim: e.target.value })}
            title="Data final"
            className="px-2 py-1.5 bg-slate-50 border border-slate-300 text-slate-800"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <label className="flex items-center gap-1.5 text-slate-700 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={filtros.incluirCancelados}
              onChange={(e) => setFiltros({ incluirCancelados: e.target.checked })}
            />
            Incluir ações canceladas / parciais no cálculo
          </label>

          {temFiltro && (
            <button onClick={limparFiltros} className="text-rose-700 font-bold hover:underline">
              Limpar filtros da mobilização
            </button>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-300 border-t-4 border-t-pink-600 p-3.5">
          <p className="text-[11px] font-bold uppercase text-slate-500">Ações Realizadas</p>
          <p className="text-2xl font-extrabold text-pink-700">{fmtInt(R.realizadas)}</p>
          <p className="text-xs text-slate-600">{fmtInt(R.passagensBairro)} presenças em bairros</p>
        </div>
        <div className="bg-white border border-slate-300 border-t-4 border-t-sky-600 p-3.5">
          <p className="text-[11px] font-bold uppercase text-slate-500">Bairros REPLAN Alcançados</p>
          <p className="text-2xl font-extrabold text-sky-800">
            {fmtInt(R.bairrosAtendidos)} / {fmtInt(R.bairrosTotal)}
          </p>
          <p className="text-xs text-slate-600">{fmtPct(R.coberturaBairros, 0)} de cobertura</p>
        </div>
        <div className="bg-white border border-slate-300 border-t-4 border-t-amber-400 p-3.5">
          <p className="text-[11px] font-bold uppercase text-slate-500">Dias de Rua</p>
          <p className="text-2xl font-extrabold text-amber-700">{fmtInt(R.diasAtivos)}</p>
          <p className="text-xs text-slate-600">{fmtInt(dados.porEquipe.length)} equipes no recorte</p>
        </div>
        <div className="bg-white border border-slate-300 border-t-4 border-t-slate-700 p-3.5">
          <p className="text-[11px] font-bold uppercase text-slate-500">Bairros sem Ação</p>
          <p className="text-2xl font-extrabold text-slate-900">{fmtInt(dados.bairrosSemAcao.length)}</p>
          <p className="text-xs text-slate-600">vazios territoriais no recorte</p>
        </div>
        <div className="bg-white border border-slate-300 border-t-4 border-t-rose-700 p-3.5">
          <p className="text-[11px] font-bold uppercase text-slate-500">Região Mais Mobilizada</p>
          <p className="text-2xl font-extrabold text-rose-700">
            {dados.porRegiao[0] ? dados.porRegiao[0].regiao : '—'}
          </p>
          <p className="text-xs text-slate-600">
            {dados.porRegiao[0] ? `${fmtInt(dados.porRegiao[0].acoes)} ações (${fmtPct(dados.porRegiao[0].shareAcoes, 0)})` : '—'}
          </p>
        </div>
      </div>

      {/* Barras rápidas por Região Administrativa */}
      <div className="bg-white border border-slate-300 p-3.5">
        <p className="text-xs font-extrabold uppercase text-slate-900 mb-2.5">
          Presença por Região Administrativa (clique para filtrar)
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs">
          {dados.porRegiao.map((rg) => {
            const ativo = filtros.regiao === rg.regiao;
            return (
              <button
                key={rg.regiao}
                type="button"
                onClick={() => setFiltros({ regiao: ativo ? '' : rg.regiao, distrito: '', bairro: '' })}
                className={`text-left border p-2.5 transition-colors ${
                  ativo ? 'border-slate-900 ring-2 ring-pink-600 bg-pink-50/40' : 'border-slate-200 bg-slate-50/50 hover:bg-amber-50'
                }`}
              >
                <div className="flex justify-between items-baseline">
                  <span className="font-bold text-slate-900">{rg.regiao}</span>
                  <span className="font-extrabold text-pink-700">{fmtInt(rg.acoes)}</span>
                </div>
                <div className="h-2 bg-slate-200 my-1.5">
                  <div className="h-2 bg-pink-600" style={{ width: `${(rg.acoes / maxRegAcoes) * 100}%` }} />
                </div>
                <p className="text-[11px] text-slate-600">
                  {rg.bairrosAtendidos}/{rg.bairrosTotal} bairros • {fmtPct(rg.shareAcoes, 0)}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Abas internas */}
      <div className="flex flex-wrap border-b border-slate-300 print:hidden">
        {[
          ['bairros', `Por Bairro REPLAN (${dados.porBairro.length})`],
          ['distritos', `Por Distrito (${dados.porDistrito.length})`],
          ['regioes', `Por Região (${dados.porRegiao.length})`],
          ['equipes', `Por Equipe (${dados.porEquipe.length})`],
          ['cronograma', `Cronograma Completo (${dados.acoesFiltradas.length})`],
        ].map(([k, label]) => (
          <button
            key={k}
            onClick={() => setAba(k)}
            className={`px-3.5 py-2 text-xs font-bold uppercase border border-b-0 -mb-px ${
              aba === k ? 'bg-white border-slate-300 text-pink-700' : 'bg-slate-100 border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Conteúdo da aba ativa */}
      <div className="border border-slate-300 bg-white shadow-xs">
        {aba === 'bairros' && (
          <TabelaMob
            rows={dados.porBairro}
            initialSort={{ key: 'acoes', dir: 'desc' }}
            onRowClick={(b) => { setFiltros({ bairro: b.bairro }); setAba('cronograma'); }}
            pageSize={60}
            columns={[
              { key: 'bairro', label: 'Bairro REPLAN', align: 'left', render: (b) => <strong className="text-sky-800 hover:underline">{b.bairro}</strong> },
              { key: 'distrito', label: 'Distrito', align: 'left' },
              { key: 'regiao', label: 'Região Adm.', align: 'left' },
              {
                key: 'acoes', label: 'Ações Realizadas', align: 'right',
                render: (b) => (b.acoes > 0 ? <strong className="text-pink-700">{fmtInt(b.acoes)}</strong> : <span className="text-slate-300">0</span>),
              },
              { key: 'dias', label: 'Dias', align: 'center', render: (b) => b.dias || <span className="text-slate-300">—</span> },
              { key: 'equipesQtd', label: 'Equipes', align: 'center', render: (b) => b.equipesQtd || <span className="text-slate-300">—</span> },
              { key: 'ultimaData', label: 'Última Ação', align: 'center', render: (b) => (b.ultimaData ? fmtDataBr(b.ultimaData) : <span className="text-slate-300">—</span>) },
              { key: 'leads', label: 'Leads (Floripa)', align: 'right', render: (b) => (b.leads > 0 ? <strong className="text-sky-700">{fmtInt(b.leads)}</strong> : <span className="text-slate-300">0</span>) },
              { key: 'equipesLista', label: 'Equipes que atuaram', align: 'left', nowrap: false, render: (b) => b.equipesLista || <span className="text-slate-300">Sem mobilização</span> },
            ]}
          />
        )}

        {aba === 'distritos' && (
          <TabelaMob
            rows={dados.porDistrito}
            initialSort={{ key: 'acoes', dir: 'desc' }}
            onRowClick={(d) => { setFiltros({ distrito: d.distrito, bairro: '' }); setAba('bairros'); }}
            pageSize={30}
            columns={[
              { key: 'distrito', label: 'Distrito', align: 'left', render: (d) => <strong className="text-sky-800 hover:underline">{d.distrito}</strong> },
              { key: 'regiao', label: 'Região Adm.', align: 'left' },
              { key: 'bairrosAtendidos', label: 'Bairros Atendidos', align: 'center', render: (d) => `${d.bairrosAtendidos} de ${d.bairrosTotal}` },
              { key: 'cobertura', label: 'Cobertura', align: 'right', render: (d) => fmtPct(d.cobertura, 0) },
              { key: 'acoes', label: 'Ações Realizadas', align: 'right', render: (d) => <strong className="text-pink-700">{fmtInt(d.acoes)}</strong> },
              { key: 'leads', label: 'Leads (Floripa)', align: 'right', render: (d) => fmtInt(d.leads) },
            ]}
          />
        )}

        {aba === 'regioes' && (
          <TabelaMob
            rows={dados.porRegiao}
            initialSort={{ key: 'acoes', dir: 'desc' }}
            onRowClick={(rg) => { setFiltros({ regiao: rg.regiao, distrito: '', bairro: '' }); setAba('bairros'); }}
            pageSize={20}
            columns={[
              { key: 'regiao', label: 'Região Administrativa', align: 'left', render: (rg) => <strong className="text-sky-800 hover:underline">{rg.regiao}</strong> },
              { key: 'bairrosAtendidos', label: 'Bairros Atendidos', align: 'center', render: (rg) => `${rg.bairrosAtendidos} de ${rg.bairrosTotal}` },
              { key: 'cobertura', label: 'Cobertura', align: 'right', render: (rg) => fmtPct(rg.cobertura, 0) },
              { key: 'acoes', label: 'Ações Realizadas', align: 'right', render: (rg) => <strong className="text-pink-700">{fmtInt(rg.acoes)}</strong> },
              { key: 'shareAcoes', label: '% da Mobilização', align: 'right', render: (rg) => fmtPct(rg.shareAcoes, 1) },
              { key: 'leads', label: 'Leads (Floripa)', align: 'right', render: (rg) => fmtInt(rg.leads) },
            ]}
          />
        )}

        {aba === 'equipes' && (
          <TabelaMob
            rows={dados.porEquipe}
            initialSort={{ key: 'acoes', dir: 'desc' }}
            onRowClick={(e) => { setFiltros({ equipe: e.equipe }); setAba('cronograma'); }}
            pageSize={30}
            columns={[
              { key: 'equipe', label: 'Equipe', align: 'left', render: (e) => <strong className="text-rose-700 hover:underline">{e.equipe}</strong> },
              { key: 'acoes', label: 'Ações Realizadas', align: 'right', render: (e) => <strong className="text-pink-700">{fmtInt(e.acoes)}</strong> },
              { key: 'dias', label: 'Dias Ativos', align: 'center', render: (e) => fmtInt(e.dias) },
              { key: 'bairrosQtd', label: 'Bairros Alcançados', align: 'center', render: (e) => fmtInt(e.bairrosQtd) },
              { key: 'regiaoPrincipal', label: 'Região Principal', align: 'left' },
            ]}
          />
        )}

        {aba === 'cronograma' && (
          <TabelaMob
            rows={dados.acoesFiltradas}
            initialSort={{ key: 'data', dir: 'desc' }}
            pageSize={100}
            columns={[
              { key: 'data', label: 'Data', align: 'left', render: (a) => <strong>{fmtDataBr(a.data)}</strong> },
              { key: 'dia', label: 'Dia', align: 'left' },
              { key: 'equipe', label: 'Equipe', align: 'left', render: (a) => <strong className="text-rose-700">{a.equipe}</strong> },
              { key: 'acao', label: 'Ação / Local', align: 'left', nowrap: false },
              { key: 'bairro', label: 'Bairro REPLAN', align: 'left', render: (a) => a.bairro || <span className="text-slate-300">—</span> },
              { key: 'distrito', label: 'Distrito', align: 'left', render: (a) => a.distrito || <span className="text-slate-300">—</span> },
              { key: 'regiao', label: 'Região Adm.', align: 'left', render: (a) => a.regiao || <span className="text-slate-300">—</span> },
              {
                key: 'status', label: 'Status', align: 'center',
                render: (a) => (
                  <span className={`px-1.5 py-0.5 text-[10px] font-bold uppercase ${a.cancelado ? 'bg-amber-200 text-slate-900' : 'bg-sky-700 text-white'}`}>
                    {a.status}
                  </span>
                ),
              },
            ]}
          />
        )}
      </div>

      {!dados.temVotosBairro && (
        <p className="text-xs text-slate-500">
          Observação: o cruzamento de <strong>Votos × Mobilização por bairro</strong> será ativado assim que conectarmos a aba de seções/bairros de Florianópolis na fonte eleitoral.
        </p>
      )}
    </div>
  );
}
