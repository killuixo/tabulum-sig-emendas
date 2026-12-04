import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { norm } from './eleitoral.jsx';

/* ==========================================================================
   TABULUM — Módulo de Estratégia (Círculos Territoriais, Diárias e ROI)
   Consome /api/estrategia (aba ESTADO da planilha DADOS GERAIS).
   Sem dependências circulares: importa apenas `norm` de ./eleitoral.jsx.
   ========================================================================== */

const CACHE_KEY = 'tabulum_estrategia_cache_v1';

const nf0 = new Intl.NumberFormat('pt-BR');
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

const fmtIntLocal = (n) =>
  n === null || n === undefined || Number.isNaN(n) ? '—' : nf0.format(Math.round(n));

const fmtDecLocal = (n) =>
  n === null || n === undefined || !Number.isFinite(n)
    ? '—'
    : n.toLocaleString('pt-BR', { minimumFractionDigits: n % 1 ? 1 : 0, maximumFractionDigits: 1 });

const fmtBRLLocal = (n) =>
  n === null || n === undefined || !Number.isFinite(n) ? '—' : brl.format(n);

/* ---------------- definição dos 3 Círculos Territoriais ------------------- */
export const CIRCULOS_TERRITORIAIS = {
  semeadura: {
    id: 'semeadura',
    label: 'Semeadura (<100)',
    curto: 'Semeadura',
    ordem: 1,
    cor: '#38bdf8',
    texto: '#082f49',
    badge: 'bg-sky-100 text-sky-900 border border-sky-400',
    desc: 'Cidades com menos de 100 votos na partida — território para semear a candidatura.',
  },
  expansao: {
    id: 'expansao',
    label: 'Expansão (100–400)',
    curto: 'Expansão',
    ordem: 2,
    cor: '#f59e0b',
    texto: '#0f172a',
    badge: 'bg-amber-300 text-slate-900 border border-amber-500',
    desc: 'Cidades entre 100 e 400 votos (ou aposta estratégica) — território para expandir raízes.',
  },
  consolidacao: {
    id: 'consolidacao',
    label: 'Consolidação (>400)',
    curto: 'Consolidação',
    ordem: 3,
    cor: '#db2777',
    texto: '#ffffff',
    badge: 'bg-pink-600 text-white border border-pink-700',
    desc: 'Cidades com mais de 400 votos — base consolidada para fidelizar e colher frutos.',
  },
};

/* ---------- evolução estratégica (semeou / expandiu / floresceu) ---------- */
export const EVOLUCAO_CIRCULO = {
  floresceu: {
    id: 'floresceu',
    label: 'Consolidação floresceu',
    curto: 'Floresceu',
    cor: '#db2777',
    texto: '#ffffff',
    badge: 'bg-pink-600 text-white',
    desc: 'Base de Consolidação (>400 votos) que cresceu nas urnas e se manteve firme.',
  },
  subiu_consolidacao: {
    id: 'subiu_consolidacao',
    label: 'Virou Consolidação (>400)',
    curto: 'Virou Consolidação',
    cor: '#be123c',
    texto: '#ffffff',
    badge: 'bg-rose-700 text-white',
    desc: 'Estava em Expansão (ou Semeadura) e rompeu a barreira dos 400 votos.',
  },
  subiu_expansao: {
    id: 'subiu_expansao',
    label: 'Germinou e virou Expansão (100+)',
    curto: 'Virou Expansão',
    cor: '#0284c7',
    texto: '#ffffff',
    badge: 'bg-sky-600 text-white',
    desc: 'Estava em Semeadura (<100 votos) e passou dos 100 votos, subindo de círculo.',
  },
  expandiu_raizes: {
    id: 'expandiu_raizes',
    label: 'Cresceu no círculo',
    curto: 'Cresceu no círculo',
    cor: '#f59e0b',
    texto: '#0f172a',
    badge: 'bg-amber-300 text-slate-900',
    desc: 'Ganhou votos (ou saiu do zero), avançando dentro do mesmo círculo.',
  },
  atencao_estagnou: {
    id: 'atencao_estagnou',
    label: 'Estável ou recuou',
    curto: 'Estável / Recuou',
    cor: '#cbd5e1',
    texto: '#334155',
    badge: 'bg-slate-200 text-slate-700',
    desc: 'Ficou estável ou caiu em votos entre as eleições comparadas.',
  },
};

export function normalizarCirculoPlanilha(raw) {
  const s = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (!s) return '';
  if (s.includes('consolid')) return 'consolidacao';
  if (s.includes('expans')) return 'expansao';
  if (s.includes('semead')) return 'semeadura';
  return '';
}

export function classificarCirculoPorVotos(votos) {
  const v = Number(votos) || 0;
  if (v > 400) return 'consolidacao';
  if (v >= 100) return 'expansao';
  return 'semeadura';
}

export function calcularEvolucaoCirculo(circuloAntes, vBase, vComp) {
  const depois = classificarCirculoPorVotos(vComp);
  const cresceu = (Number(vComp) || 0) > (Number(vBase) || 0);
  if (!cresceu) return 'atencao_estagnou';
  if (circuloAntes === 'consolidacao') return 'floresceu';
  if (depois === 'consolidacao') return 'subiu_consolidacao';
  if (circuloAntes === 'semeadura' && depois === 'expansao') return 'subiu_expansao';
  return 'expandiu_raizes';
}

/* --------------------- leitura e preparação da API ------------------------ */
export function prepararEstrategia(payload) {
  if (!payload || !Array.isArray(payload.municipios)) return null;

  const porNorm = new Map();
  const lista = [];

  for (let i = 0; i < payload.municipios.length; i++) {
    const m = payload.municipios[i];
    if (!m || !m.cidade) continue;
    const k = norm(m.cidade);
    if (!k) continue;

    const item = {
      norm: k,
      cidade: String(m.cidade || '').trim(),
      circuloId: normalizarCirculoPlanilha(m.circulo),
      circuloRaw: String(m.circulo || '').trim(),
      circuloLead: String(m.circuloLead || '').trim(),
      diariasPlanilha: Number(m.diariasPlanilha) || 0,
      estrategia: String(m.estrategia || '').trim(),
      agendaPrevista: String(m.agendaPrevista || '').trim(),
    };

    porNorm.set(k, item);
    lista.push(item);
  }

  return {
    atualizadoEm: payload.atualizadoEm || null,
    total: lista.length,
    lista,
    porNorm,
  };
}

export function useEstrategiaData() {
  const [state, setState] = useState({ status: 'loading', payload: null, erro: '' });

  const carregar = useCallback(async () => {
    setState((s) => ({ ...s, status: s.payload ? 'atualizando' : 'loading', erro: '' }));
    try {
      const r = await fetch('/api/estrategia');
      if (!r.ok) {
        let msg = '';
        try { msg = (await r.json()).erro || ''; } catch (e) { /* sem JSON */ }
        throw new Error(msg || `HTTP ${r.status}`);
      }
      const payload = await r.json();
      if (!payload || !Array.isArray(payload.municipios)) {
        throw new Error('Resposta inesperada da planilha de estratégia');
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
    } catch (e) { /* ignora cache corrompido */ }
    carregar();
  }, [carregar]);

  const estrategia = useMemo(() => prepararEstrategia(state.payload), [state.payload]);
  return { estrategia, status: state.status, erro: state.erro, recarregar: carregar };
}

/* -------------------------- componentes visuais --------------------------- */
export const BadgeCirculo = ({ circulo, manual = false }) => {
  const c = CIRCULOS_TERRITORIAIS[circulo];
  if (!c) return <span className="text-slate-400">—</span>;
  return (
    <span
      className={`inline-block px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap ${c.badge}`}
      title={manual ? `${c.desc} (promovido manualmente na estratégia)` : c.desc}
    >
      {c.curto}{manual ? ' ★' : ''}
    </span>
  );
};

export const BadgeEvolucaoCirculo = ({ evolucao }) => {
  const e = EVOLUCAO_CIRCULO[evolucao];
  if (!e) return <span className="text-slate-400">—</span>;
  return (
    <span
      className={`inline-block px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap ${e.badge}`}
      title={e.desc}
    >
      {e.curto}
    </span>
  );
};

/* ---------------- status na tela de Configurações ------------------------- */
export function EstrategiaStatus({ estrategia, status, erro, recarregar }) {
  const ok = Boolean(estrategia);
  return (
    <div className="border border-slate-200 p-5 bg-white">
      <h3 className="text-sm font-bold uppercase text-amber-900 border-b border-slate-200 pb-2 mb-3">
        Planilha de Estratégia (Círculos Territoriais e Diárias)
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
          {fmtIntLocal(estrategia.total)} municípios carregados • lido em{' '}
          {estrategia.atualizadoEm ? new Date(estrategia.atualizadoEm).toLocaleString('pt-BR') : '—'}
        </p>
      )}
      {erro && <p className="text-xs text-rose-700 mb-1">{erro}</p>}
      <button onClick={recarregar} className="mt-2 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 hover:bg-amber-100">
        Recarregar Estratégia
      </button>
    </div>
  );
}

/* --------------- faixa estratégica dentro da Ficha da Cidade -------------- */
export function EstrategiaPerfil({ type, value, cidadeDados, anoBase = '2022', anoComp = '2026' }) {
  if (type !== 'municipio' || !value || !cidadeDados) return null;

  const r = cidadeDados;
  return (
    <div className="p-4 border-b border-slate-200 bg-amber-50/40 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs sm:text-sm font-bold uppercase text-slate-800 tracking-wider flex items-center">
          <span className="w-2 h-4 bg-amber-500 mr-2" />
          Estratégia Territorial, Diárias e Retorno (ROI)
        </h2>
        <div className="flex flex-wrap items-center gap-1.5">
          <BadgeCirculo circulo={r.circulo} manual={r.circuloManual} />
          <span className="text-xs text-slate-400 font-bold">→</span>
          <BadgeCirculo circulo={r.circuloAtual} />
          <BadgeEvolucaoCirculo evolucao={r.evolucaoCirculo} />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="bg-white border border-slate-200 p-3">
          <p className="text-[10px] font-bold uppercase text-slate-500 mb-1">Círculo Territorial</p>
          <p className="font-extrabold text-slate-900">
            {CIRCULOS_TERRITORIAIS[r.circulo]?.curto || '—'} → {CIRCULOS_TERRITORIAIS[r.circuloAtual]?.curto || '—'}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {r.circuloManual ? 'Promovido manualmente pela equipe na pré-campanha' : `Classificado pelos votos de ${anoBase} e ${anoComp}`}
          </p>
        </div>

        <div className="bg-white border border-slate-200 p-3">
          <p className="text-[10px] font-bold uppercase text-slate-500 mb-1">Diárias na Cidade</p>
          <p className="font-extrabold text-pink-700 text-sm">
            {fmtDecLocal(r.diariasAgenda)} diárias <span className="text-[11px] font-medium text-slate-500">(Agenda)</span>
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {fmtIntLocal(r.diasVisitados)} dias distintos no período • Planilha histórica: <strong>{fmtDecLocal(r.diariasPlanilha)}</strong>
          </p>
        </div>

        <div className="bg-white border border-slate-200 p-3">
          <p className="text-[10px] font-bold uppercase text-slate-500 mb-1">ROI Político (Emendas ÷ Votos)</p>
          <p className="font-extrabold text-sky-800 text-sm">
            {r.roiAtual !== null ? `${fmtBRLLocal(r.roiAtual)} / voto (${anoComp})` : 'Sem emendas'}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Ref. {anoBase}: <strong>{r.roiBase !== null ? fmtBRLLocal(r.roiBase) : '—'}</strong> • Por voto novo:{' '}
            <strong>{r.roiNovo !== null ? fmtBRLLocal(r.roiNovo) : '—'}</strong>
          </p>
        </div>

        <div className="bg-white border border-slate-200 p-3">
          <p className="text-[10px] font-bold uppercase text-slate-500 mb-1">Ação Prevista na Planilha</p>
          <p className="font-bold text-slate-900">{r.estrategiaPlanilha || 'Sem ação cadastrada'}</p>
          {r.agendaPrevista ? (
            <p className="text-[11px] text-slate-600 mt-0.5">{r.agendaPrevista}</p>
          ) : (
            <p className="text-[11px] text-slate-400 mt-0.5">Sem agenda prevista anotada</p>
          )}
        </div>
      </div>
    </div>
  );
}
