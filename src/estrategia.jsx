import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { norm } from './eleitoral.jsx';
import {
  fmtInt, fmtBRL, fmtBRLCompact, fmtDiarias, fmtPct, fmtSigned, fmtSignedPct,
  CIRCULOS_META, STATUS_CIRCULO,
} from './motorUnificado.js';

/* ==========================================================================
   TABULUM — Módulo de Estratégia (Círculos Territoriais, Diárias e ROI)
   Consome /api/estrategia (aba ESTADO da planilha DADOS GERAIS).
   Mesmo sem a planilha responder, os cálculos ao vivo de Círculos, Diárias
   (via Agenda) e ROI (via Emendas e Votos) continuam funcionando.
   ========================================================================== */

const CACHE_KEY = 'tabulum_estrategia_cache_v1';

export function prepararEstrategia(payload) {
  if (!payload || !Array.isArray(payload.municipios)) return null;

  const porNorm = new Map();
  const lista = [];

  for (let i = 0; i < payload.municipios.length; i++) {
    const m = payload.municipios[i];
    const cidade = String(m.cidade || '').trim();
    const k = norm(cidade);
    if (!k) continue;

    const item = {
      norm: k,
      cidade,
      circulo: String(m.circulo || '').trim(),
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
        throw new Error('Resposta inesperada do servidor de estratégia');
      }
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(payload)); } catch (e) { /* cache opcional */ }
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

  const estrategia = useMemo(() => prepararEstrategia(state.payload), [state.payload]);
  return { estrategia, status: state.status, erro: state.erro, recarregar: carregar };
}

export const BadgeCirculo = ({ circulo }) => {
  const c = CIRCULOS_META[circulo];
  if (!c) return <span className="text-slate-400">—</span>;
  return (
    <span
      className={`inline-block px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap ${c.badge}`}
      title={c.desc}
    >
      {c.label}
    </span>
  );
};

export const BadgeStatusCirculo = ({ status }) => {
  const s = STATUS_CIRCULO[status];
  if (!s) return <span className="text-slate-400">—</span>;
  return (
    <span
      className={`inline-block px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap ${s.badge}`}
      title={s.desc}
    >
      {s.label}
    </span>
  );
};

/* --------------------- status na tela de Configurações -------------------- */
export function EstrategiaStatus({ estrategia, status, erro, recarregar }) {
  const ok = Boolean(estrategia);
  return (
    <div className="border border-slate-200 p-5 bg-white">
      <h3 className="text-sm font-bold uppercase text-amber-800 border-b border-slate-200 pb-2 mb-3">
        Planilha de Estratégia (Círculos Territoriais, Diárias e Ações)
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
            : 'indisponível (usando cálculo automático por votos)'}
        </strong>
      </p>
      {ok && (
        <p className="text-xs text-slate-500 mb-1">
          {fmtInt(estrategia.total)} municípios carregados • lido em{' '}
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

/* --------- bloco de Estratégia, Diárias e ROI dentro das Fichas ----------- */
export function EstrategiaPerfil({ type, value, dadosUnificados }) {
  if (!dadosUnificados || !value || !['municipio', 'regiao'].includes(type)) return null;

  const anoBase = dadosUnificados.elBase ? dadosUnificados.elBase.ano : 'antes';
  const anoComp = dadosUnificados.elComp ? dadosUnificados.elComp.ano : 'atual';

  if (type === 'municipio') {
    const k = norm(value);
    const cidade = dadosUnificados.cidadesBase.find((c) => c.norm === k);
    if (!cidade) return null;

    const cIni = CIRCULOS_META[cidade.circulo];
    const cAtu = CIRCULOS_META[cidade.circuloAtual];

    return (
      <div className="p-4 border-b border-slate-200 bg-amber-50/40 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs sm:text-sm font-bold uppercase text-slate-800 tracking-wider flex items-center">
            <span className="w-2 h-4 bg-amber-400 mr-2" />
            Estratégia Territorial, Diárias e Retorno (ROI)
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            <BadgeCirculo circulo={cidade.circulo} />
            {cidade.circuloManual && (
              <span className="px-2 py-0.5 text-[10px] font-bold uppercase bg-white border border-amber-400 text-amber-900">
                Aposta estratégica
              </span>
            )}
            <BadgeStatusCirculo status={cidade.statusCirculo} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="bg-white border border-slate-200 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-400 mb-1">Trajetória do Círculo</p>
            <p className="font-bold text-slate-900">
              {cIni ? cIni.label : '—'} → {cAtu ? cAtu.label : '—'}
            </p>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Votos: {fmtInt(cidade.vBase)} ({anoBase}) → <strong>{fmtInt(cidade.vComp)}</strong> ({anoComp})
            </p>
          </div>

          <div className="bg-white border border-slate-200 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-400 mb-1">Diárias na Cidade</p>
            <p className="font-bold text-pink-700 text-base">
              {fmtDiarias(cidade.diariasAgenda)} <span className="text-xs font-medium text-slate-500">via Agenda</span>
            </p>
            <p className="text-[11px] text-slate-600 mt-0.5">
              {fmtInt(cidade.diasVisitados)} dias no recorte • Planilha (23–25): <strong>{fmtDiarias(cidade.diariasPlanilha)}</strong>
            </p>
          </div>

          <div className="bg-white border border-slate-200 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-400 mb-1">Investimento por Voto (ROI)</p>
            <p className="font-bold text-sky-800 text-base">
              {cidade.roiComp !== null ? `${fmtBRL(cidade.roiComp)}/voto` : 'Sem emenda'}
            </p>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Sobre {anoBase}: {cidade.roiBase !== null ? fmtBRL(cidade.roiBase) : '—'} • Por voto novo: {cidade.roiGanho !== null ? fmtBRL(cidade.roiGanho) : '—'}
            </p>
          </div>

          <div className="bg-white border border-slate-200 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-400 mb-1">Ação Planejada (Planilha)</p>
            <p className="font-semibold text-slate-800">
              {cidade.estrategiaPlanejada || 'Nenhuma ação anotada'}
            </p>
            {cidade.agendaPrevista && (
              <p className="text-[11px] text-sky-800 mt-0.5">Previsto: {cidade.agendaPrevista}</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (type === 'regiao') {
    const k = norm(value);
    const cidadesReg = dadosUnificados.cidadesBase.filter((c) => norm(c.regiao) === k);
    if (!cidadesReg.length) return null;

    const sem = cidadesReg.filter((c) => c.circulo === 'semeadura').length;
    const exp = cidadesReg.filter((c) => c.circulo === 'expansao').length;
    const con = cidadesReg.filter((c) => c.circulo === 'consolidacao').length;
    const subiram = cidadesReg.filter((c) => c.subiuCirculo).length;
    const emendas = cidadesReg.reduce((s, c) => s + c.emendas, 0);
    const vBase = cidadesReg.reduce((s, c) => s + c.vBase, 0);
    const vComp = cidadesReg.reduce((s, c) => s + c.vComp, 0);
    const delta = vComp - vBase;
    const diariasAg = cidadesReg.reduce((s, c) => s + c.diariasAgenda, 0);
    const diariasPl = cidadesReg.reduce((s, c) => s + c.diariasPlanilha, 0);

    return (
      <div className="p-4 border-b border-slate-200 bg-amber-50/40 space-y-2.5">
        <h2 className="text-xs sm:text-sm font-bold uppercase text-slate-800 tracking-wider flex items-center">
          <span className="w-2 h-4 bg-amber-400 mr-2" />
          Estratégia Territorial, Diárias e ROI da Região
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="bg-white border border-slate-200 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-400 mb-1">Círculos na Região</p>
            <p className="text-slate-800">
              <strong>{con}</strong> Consolidação • <strong>{exp}</strong> Expansão • <strong>{sem}</strong> Semeadura
            </p>
            <p className="text-[11px] text-pink-700 font-semibold mt-0.5">
              {subiram} {subiram === 1 ? 'cidade subiu' : 'cidades subiram'} de círculo em {anoComp}
            </p>
          </div>

          <div className="bg-white border border-slate-200 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-400 mb-1">Diárias Acumuladas</p>
            <p className="font-bold text-pink-700 text-base">{fmtDiarias(diariasAg)} <span className="text-xs font-medium text-slate-500">via Agenda</span></p>
            <p className="text-[11px] text-slate-600 mt-0.5">Planilha (23–25): <strong>{fmtDiarias(diariasPl)}</strong></p>
          </div>

          <div className="bg-white border border-slate-200 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-400 mb-1">ROI Político da Região</p>
            <p className="font-bold text-sky-800 text-base">
              {vComp > 0 && emendas > 0 ? `${fmtBRL(emendas / vComp)}/voto (${anoComp})` : 'Sem emendas'}
            </p>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Emendas: {fmtBRLCompact(emendas)} • Ganho: {fmtSigned(delta)} ({vBase > 0 ? fmtSignedPct((delta / vBase) * 100) : '—'})
            </p>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
