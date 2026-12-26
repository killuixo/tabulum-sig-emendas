import React, { useState, useEffect, useMemo, useRef } from 'react';
import { norm, tituloMunicipio, VotosEvolucao, textoEvolucaoMunicipio, BadgeRes } from './eleitoral.jsx';
import { BadgeLeads } from './leads.jsx';
import { BadgeTrafego } from './TrafegoView.jsx';
import { DIRETORIO_POR_NORM } from './diretoriosPsol.jsx';
import { BadgeCirculo, BadgeEvolucaoCirculo } from './estrategia.jsx';
import {
  fmtInt, fmtDec, fmtBRL, fmtBRLCompact, fmtHoras, fmtPct, fmtSigned, fmtSignedPct, fmtDataBr, dinheiroCsv,
  MODOS_MAPA, METRICAS_ELEITORAIS, RESULTADOS_EMENDAS, RESULTADOS_AGENDAS, RESULTADOS_LEADS, RESULTADOS_MOBILIZACAO, RESULTADOS_TRAFEGO,
  CIRCULOS_TERRITORIAIS, EVOLUCAO_CIRCULO, QUADRANTES_4, MATRIZ_3X3,
} from './motorUnificado.js';
import { baixarSvgPng, corTextoSobre } from './utilitarios.js';

/* ==========================================================================
   TABULUM — Interface Unificada (Início, Mapa Único, Municípios e Agendas)
   Inclui Círculos Territoriais (3×3 e Balanço), Diárias, ROI ao vivo
   (SC / Interior / Florianópolis) e exportações sempre sobre o recorte ativo.
   ========================================================================== */

const obterDirCidade = (r) => {
  if (!r) return null;
  if (r.diretorioPsol) return r.diretorioPsol;
  return DIRETORIO_POR_NORM.get(r.norm) || null;
};



/* --------------------------- componentes visuais -------------------------- */
const CartaoKpi = ({ label, value, sub, destaque = 'slate' }) => {
  const cores = {
    slate: 'text-slate-900 border-t-slate-700',
    teal: 'text-teal-800 border-t-teal-700',
    tealLight: 'text-teal-700 border-t-teal-500',
    amber: 'text-amber-800 border-t-amber-500',
    amberDark: 'text-amber-900 border-t-amber-700',
    rose: 'text-rose-800 border-t-rose-700',
  };
  const cls = cores[destaque] || cores.slate;
  const [corTexto, corBorda] = cls.split(' ');
  return (
    <div className={`bg-white border border-slate-300 border-t-4 ${corBorda} p-4 shadow-xs`}>
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">{label}</p>
      <p className={`text-xl sm:text-2xl font-extrabold leading-tight ${corTexto}`}>{value}</p>
      {sub && <p className="text-xs font-medium text-slate-600 mt-1 leading-snug">{sub}</p>}
    </div>
  );
};

const Bloco = ({ title, subtitle, right, children, className = '' }) => (
  <div className={`border border-slate-300 bg-white flex flex-col shadow-xs ${className}`}>
    <div className="bg-amber-100/90 border-b border-slate-300 px-3.5 py-2 flex flex-wrap justify-between items-center gap-2">
      <div>
        <h3 className="font-bold text-xs sm:text-sm uppercase text-slate-900">{title}</h3>
        {subtitle && <p className="text-[11px] text-slate-600">{subtitle}</p>}
      </div>
      {right}
    </div>
    <div className="flex-1">{children}</div>
  </div>
);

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

const BadgeAgenda = ({ resultado }) => {
  const r = RESULTADOS_AGENDAS[resultado];
  if (!r) return <span className="text-slate-400">—</span>;
  return (
    <span
      className={`inline-block px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap ${r.badge}`}
      title={r.desc}
    >
      {r.label}
    </span>
  );
};

const BadgeMobilizacao = ({ resultado }) => {
  const r = RESULTADOS_MOBILIZACAO[resultado];
  if (!r) return <span className="text-slate-400">—</span>;
  return (
    <span
      className={`inline-block px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap ${r.badge}`}
      title={r.desc}
    >
      {r.label}
    </span>
  );
};

function TabelaSimples({ columns, rows, initialSort, onRowClick, pageSize = 80, empty = 'Nenhum registro neste filtro.' }) {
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
                key={r.norm || r.id || r.key || i}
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

function BarrasAnuais({ itens, cor = 'bg-teal-700' }) {
  if (!itens || !itens.length) return <p className="p-4 text-xs text-slate-400">Sem agendas neste período.</p>;
  const max = Math.max(1, ...itens.map((i) => i.valor || 0));
  return (
    <div className="flex items-end justify-around gap-2 px-3 pt-7 pb-3 overflow-x-auto" style={{ height: 185 }}>
      {itens.map((i) => (
        <div key={i.label} className="flex flex-col items-center flex-1 min-w-[38px]">
          <div className="flex flex-col justify-end items-center w-full max-w-[42px]" style={{ height: 125 }}>
            <span className="text-[11px] font-bold text-slate-800 mb-0.5 whitespace-nowrap">{fmtInt(i.valor)}</span>
            <div
              className={`w-full ${cor} border border-slate-700/20`}
              style={{ height: `${Math.max(((i.valor || 0) / max) * 100, i.valor ? 4 : 0)}%` }}
            />
          </div>
          <span className="text-[11px] font-bold text-slate-700 mt-1.5">{i.label}</span>
        </div>
      ))}
    </div>
  );
}

/* ----- barra de atalhos (Círculos + Emendas + Agendas + Leads) ------------ */
export function BarraAtalhosConversao({ dados, filtros, setFiltros }) {
  const [infoAberto, setInfoAberto] = useState(false);
  if (!dados || !dados.elBase || !dados.elComp) return null;

  const toggleLista = (campo, k) => {
    const atual = filtros[campo] || [];
    setFiltros({ [campo]: atual.includes(k) ? atual.filter((x) => x !== k) : [...atual, k] });
  };

  const temAtalho =
    (filtros.circulos && filtros.circulos.length > 0) ||
    (filtros.evolucaoCirculo && filtros.evolucaoCirculo.length > 0) ||
    (filtros.resEmenda && filtros.resEmenda.length > 0) ||
    (filtros.resAgenda && filtros.resAgenda.length > 0) ||
    (filtros.resLeads && filtros.resLeads.length > 0) ||
    (filtros.resMob && filtros.resMob.length > 0) ||
    (filtros.resTrafego && filtros.resTrafego.length > 0) ||
    Boolean(filtros.quadrante4);

  const limparAtalhos = () =>
    setFiltros({ circulos: [], evolucaoCirculo: [], resEmenda: [], resAgenda: [], resLeads: [], resMob: [], resTrafego: [], quadrante4: '' });

  return (
    <div className="border-t border-slate-200 bg-slate-50/95 print:hidden">
      <div className="max-w-[98%] xl:max-w-[1600px] mx-auto px-3 sm:px-4 py-2 space-y-1.5">
        {/* Linha 1: Círculos Territoriais (Semeadura / Expansão / Consolidação) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-extrabold uppercase text-amber-900 mr-1 min-w-[118px]">
              Círculos ({dados.elBase.ano}):
            </span>
            {Object.values(CIRCULOS_TERRITORIAIS).map((c) => {
              const ativo = (filtros.circulos || []).includes(c.id);
              return (
                <button
                  key={c.id}
                  onClick={() => toggleLista('circulos', c.id)}
                  title={c.desc}
                  className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold border rounded-xs transition-colors ${
                    ativo ? '' : 'bg-white border-slate-300 text-slate-800 hover:bg-amber-50'
                  }`}
                  style={ativo ? { background: c.cor, borderColor: c.cor, color: corTextoSobre(c.cor) } : undefined}
                >
                  {!ativo && <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: c.cor }} />}
                  <span>{c.label}</span>
                  <span className={`text-[11px] font-extrabold ${ativo ? 'opacity-90' : 'text-slate-500'}`}>
                    {(dados.contagemCirculos && dados.contagemCirculos[c.id]) || 0}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 relative">
            {temAtalho && (
              <button onClick={limparAtalhos} className="text-xs font-bold text-rose-700 hover:underline">
                Limpar atalhos
              </button>
            )}
            <button
              onClick={() => setInfoAberto((v) => !v)}
              className="text-xs font-semibold text-teal-800 hover:underline whitespace-nowrap"
            >
              Como funciona?
            </button>

            {infoAberto && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setInfoAberto(false)} />
                <div className="absolute right-0 top-full mt-1.5 z-50 w-[min(92vw,460px)] bg-white border-2 border-slate-800 shadow-lg p-3.5 text-xs text-slate-700 space-y-2">
                  <p className="font-bold text-slate-900 uppercase">Como ler os Círculos, Diárias e Conversão</p>
                  <p>
                    <strong>Círculos Territoriais:</strong> divide as cidades pela estratégia da pré-campanha —{' '}
                    <strong>Semeadura</strong> (menos de 100 votos), <strong>Expansão</strong> (100 a 400 votos) e{' '}
                    <strong>Consolidação</strong> (mais de 400 votos), preservando as apostas promovidas na planilha de Estratégia.
                  </p>
                  <p>
                    <strong>Conversão ({dados.elBase.ano}→{dados.elComp.ano}):</strong> no estado inteiro os votos variaram{' '}
                    <strong>{dados.crescEstado === null ? '—' : fmtSignedPct(dados.crescEstado)}</strong>. Uma cidade marca como{' '}
                    <strong>Converteu / Cresceu</strong> quando teve atuação e cresceu{' '}
                    {filtros.criterio === 'qualquer' ? 'qualquer quantidade de votos' : 'acima dessa média estadual'}.
                  </p>
                  <p>
                    <strong>Diárias (Agenda):</strong> conta dias presenciais na cidade no período filtrado (até 4h = 0,5 diária; acima de 4h ou 3+ compromissos no mesmo dia = 1 diária).
                  </p>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Linha 2: Conversão das Emendas */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-extrabold uppercase text-rose-800 mr-1 min-w-[118px]">
            Emendas ({dados.elBase.ano}→{dados.elComp.ano}):
          </span>
          {Object.entries(RESULTADOS_EMENDAS).map(([k, r]) => {
            const ativo = (filtros.resEmenda || []).includes(k);
            return (
              <button
                key={k}
                onClick={() => toggleLista('resEmenda', k)}
                title={r.desc}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold border rounded-xs transition-colors ${
                  ativo ? '' : 'bg-white border-slate-300 text-slate-800 hover:bg-amber-50'
                }`}
                style={ativo ? { background: r.cor, borderColor: r.cor, color: corTextoSobre(r.cor) } : undefined}
              >
                {!ativo && <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: r.cor }} />}
                <span>{r.label}</span>
                <span className={`text-[11px] font-extrabold ${ativo ? 'opacity-90' : 'text-slate-500'}`}>
                  {dados.contagemEmendas[k] || 0}
                </span>
              </button>
            );
          })}
        </div>

        {/* Linha 3: Conversão das Agendas + Emenda sem visita */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-extrabold uppercase text-amber-800 mr-1 min-w-[118px]">
            Agendas ({dados.elBase.ano}→{dados.elComp.ano}):
          </span>
          {Object.entries(RESULTADOS_AGENDAS).map(([k, r]) => {
            const ativo = (filtros.resAgenda || []).includes(k);
            return (
              <button
                key={k}
                onClick={() => toggleLista('resAgenda', k)}
                title={r.desc}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold border rounded-xs transition-colors ${
                  ativo ? '' : 'bg-white border-slate-300 text-slate-800 hover:bg-amber-50'
                }`}
                style={ativo ? { background: r.cor, borderColor: r.cor, color: corTextoSobre(r.cor) } : undefined}
              >
                {!ativo && <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: r.cor }} />}
                <span>{r.label}</span>
                <span className={`text-[11px] font-extrabold ${ativo ? 'opacity-90' : 'text-slate-500'}`}>
                  {dados.contagemAgendas[k] || 0}
                </span>
              </button>
            );
          })}

          <button
            onClick={() => setFiltros({ quadrante4: filtros.quadrante4 === 'Q2' ? '' : 'Q2' })}
            title="Municípios que receberam emendas, mas ainda não tiveram nenhuma visita no período"
            className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold border rounded-xs transition-colors ${
              filtros.quadrante4 === 'Q2'
                ? 'bg-amber-400 border-slate-900 text-slate-900'
                : 'bg-amber-50 border-amber-400 text-amber-950 hover:bg-amber-100'
            }`}
          >
            <span>Emenda sem visita</span>
            <span className="text-[11px] font-extrabold">{dados.contagemQuadrantes.Q2 || 0}</span>
          </button>
        </div>

        {/* Linha 4: Conversão dos Leads */}
        {dados.temBaseLeads && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-extrabold uppercase text-teal-700 mr-1 min-w-[118px]">
              Leads ({dados.elBase.ano}→{dados.elComp.ano}):
            </span>
            {Object.entries(RESULTADOS_LEADS).map(([k, r]) => {
              const ativo = (filtros.resLeads || []).includes(k);
              return (
                <button
                  key={k}
                  onClick={() => toggleLista('resLeads', k)}
                  title={r.desc}
                  className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold border rounded-xs transition-colors ${
                    ativo ? '' : 'bg-white border-slate-300 text-slate-800 hover:bg-teal-50'
                  }`}
                  style={ativo ? { background: r.cor, borderColor: r.cor, color: corTextoSobre(r.cor) } : undefined}
                >
                  {!ativo && <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: r.cor }} />}
                  <span>{r.label}</span>
                  <span className={`text-[11px] font-extrabold ${ativo ? 'opacity-90' : 'text-slate-500'}`}>
                    {(dados.contagemLeads && dados.contagemLeads[k]) || 0}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Linha 4B: Conversão da Mobilização de Rua */}
        {dados.temBaseMobilizacao && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-extrabold uppercase text-amber-800 mr-1 min-w-[118px]">
              Mobilização ({dados.elBase.ano}→{dados.elComp.ano}):
            </span>
            {Object.entries(RESULTADOS_MOBILIZACAO).map(([k, r]) => {
              const ativo = (filtros.resMob || []).includes(k);
              return (
                <button
                  key={k}
                  onClick={() => toggleLista('resMob', k)}
                  title={r.desc}
                  className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold border rounded-xs transition-colors ${
                    ativo ? '' : 'bg-white border-slate-300 text-slate-800 hover:bg-amber-50'
                  }`}
                  style={ativo ? { background: r.cor, borderColor: r.cor, color: corTextoSobre(r.cor) } : undefined}
                >
                  {!ativo && <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: r.cor }} />}
                  <span>{r.label}</span>
                  <span className={`text-[11px] font-extrabold ${ativo ? 'opacity-90' : 'text-slate-500'}`}>
                    {(dados.contagemMob && dados.contagemMob[k]) || 0}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Linha 5: Conversão do Tráfego Online (BN3 / Meta) */}
        {dados.temBaseTrafego && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-extrabold uppercase text-teal-800 mr-1 min-w-[118px]">
              Tráfego ({dados.elBase.ano}→{dados.elComp.ano}):
            </span>
            {Object.entries(RESULTADOS_TRAFEGO).map(([k, r]) => {
              const ativo = (filtros.resTrafego || []).includes(k);
              return (
                <button
                  key={k}
                  onClick={() => toggleLista('resTrafego', k)}
                  title={r.desc}
                  className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold border rounded-xs transition-colors ${
                    ativo ? '' : 'bg-white border-slate-300 text-slate-800 hover:bg-teal-50'
                  }`}
                  style={ativo ? { background: r.cor, borderColor: r.cor, color: r.texto || corTextoSobre(r.cor) } : undefined}
                >
                  {!ativo && <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: r.cor }} />}
                  <span>{r.label}</span>
                  <span className={`text-[11px] font-extrabold ${ativo ? 'opacity-90' : 'text-slate-500'}`}>
                    {(dados.contagemTrafego && dados.contagemTrafego[k]) || 0}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/* --------------------- legenda da Matriz Bivariada 3x3 -------------------- */
function Legenda3x3({ modoInfo, metaX, faixasY, faixasX, contagemCelulas, celulaAtiva, onSelectCelula }) {
  const [guiaAberto, setGuiaAberto] = useState(false);
  const ehCirculo = modoInfo.campoY === 'circuloOrdem';

  return (
    <div className="bg-white border border-slate-300 p-3.5 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-extrabold uppercase text-slate-900">Matriz 3 × 3 (Ciano, Mostarda e Carmesim)</p>
          <p className="text-xs text-slate-600">Toque em qualquer quadrado para filtrar o mapa</p>
        </div>
        <button
          onClick={() => setGuiaAberto((v) => !v)}
          className="text-xs font-bold text-teal-800 underline hover:text-rose-700 whitespace-nowrap"
        >
          {guiaAberto ? 'Fechar guia' : 'O que cada cor diz?'}
        </button>
      </div>

      <div className="flex items-center justify-center gap-3 py-1">
        <div className="flex flex-col items-end justify-between h-[146px] text-[11px] font-bold text-slate-700 select-none w-24 text-right">
          <span>{ehCirculo ? 'Consolidação' : `+ ${modoInfo.labelY}`}</span>
          <span className="text-[10px] text-slate-400 font-semibold">{ehCirculo ? 'Expansão' : '│'}</span>
          <span>{ehCirculo ? 'Semeadura' : `− ${modoInfo.labelY}`}</span>
        </div>

        <div>
          <div className="grid grid-cols-3 gap-1.5 w-[156px]">
            {[2, 1, 0].map((y) =>
              [0, 1, 2].map((x) => {
                const id = `${y}_${x}`;
                const c = MATRIZ_3X3[id];
                const qtd = contagemCelulas[id] || 0;
                const ativo = celulaAtiva === id;
                const apagado = celulaAtiva && !ativo;
                return (
                  <button
                    key={id}
                    onClick={() => onSelectCelula(ativo ? '' : id)}
                    title={`${c.titulo} (${qtd} cidades)\n${c.desc}`}
                    className={`w-[48px] h-[46px] border flex flex-col items-center justify-center transition-all ${
                      ativo ? 'border-slate-950 ring-2 ring-slate-900 scale-105 z-10' : 'border-slate-500/60 hover:scale-105'
                    }`}
                    style={{ background: c.cor, color: c.texto, opacity: apagado ? 0.35 : 1 }}
                  >
                    <span className="text-sm font-extrabold leading-none">{qtd}</span>
                  </button>
                );
              })
            )}
          </div>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 mt-1.5 select-none">
            <span>− {metaX.curto}</span>
            <span>→</span>
            <span>+ {metaX.curto}</span>
          </div>
        </div>
      </div>

      {celulaAtiva && (
        <div className="p-2 bg-slate-50 border border-slate-300 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-3.5 h-3.5 border border-slate-500 flex-shrink-0" style={{ background: MATRIZ_3X3[celulaAtiva].cor }} />
            <span className="font-bold text-slate-900 truncate">{MATRIZ_3X3[celulaAtiva].titulo}</span>
          </div>
          <button onClick={() => onSelectCelula('')} className="text-xs font-bold text-rose-700 hover:underline flex-shrink-0">
            Mostrar todas
          </button>
        </div>
      )}

      <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-600 space-y-1">
        <p>
          <strong>{modoInfo.tituloY}:</strong> {faixasY.labels[0]} • {faixasY.labels[1]} • {faixasY.labels[2]}
        </p>
        <p>
          <strong>{metaX.label}:</strong> Baixo ({faixasX.labels[0]}) • Médio ({faixasX.labels[1]}) • Alto ({faixasX.labels[2]})
        </p>
      </div>

      {guiaAberto && (
        <div className="pt-2 border-t border-slate-300 space-y-1.5 max-h-64 overflow-y-auto pr-1">
          {['2_2', '2_1', '2_0', '1_2', '1_1', '1_0', '0_2', '0_1', '0_0'].map((id) => {
            const c = MATRIZ_3X3[id];
            return (
              <button
                key={id}
                onClick={() => onSelectCelula(celulaAtiva === id ? '' : id)}
                className={`w-full text-left flex items-start gap-2 p-2 border text-xs ${
                  celulaAtiva === id ? 'border-slate-900 bg-slate-50' : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span className="w-4 h-4 border border-slate-500 flex-shrink-0 mt-0.5" style={{ background: c.cor }} />
                <div className="min-w-0">
                  <p className="font-bold text-slate-900">
                    {c.titulo} <span className="font-normal text-slate-500">({contagemCelulas[id] || 0} cidades)</span>
                  </p>
                  <p className="text-[11px] text-slate-600 leading-snug">{c.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* --------------------- mapa único de Santa Catarina ----------------------- */
function MapaUnicoSC({ dados, mapGeoJson, modoMapa, celulaAtiva, mostrarPinsPsol, onOpenMunicipio }) {
  const [hover, setHover] = useState(null);

  const geo = useMemo(() => {
    if (!mapGeoJson || !mapGeoJson.features) return null;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const eachRing = (g, fn) => {
      if (g.type === 'Polygon') g.coordinates.forEach(fn);
      else if (g.type === 'MultiPolygon') g.coordinates.forEach((p) => p.forEach(fn));
    };
    mapGeoJson.features.forEach((f) => eachRing(f.geometry, (ring) => ring.forEach((c) => {
      if (c[0] < minX) minX = c[0];
      if (c[0] > maxX) maxX = c[0];
      if (c[1] < minY) minY = c[1];
      if (c[1] > maxY) maxY = c[1];
    })));
    const w = 820, h = 580;
    const scale = Math.min(w / (maxX - minX), h / (maxY - minY)) * 0.95;
    const ox = (w - (maxX - minX) * scale) / 2;
    const oy = (h - (maxY - minY) * scale) / 2;
    const proj = (c) => [(c[0] - minX) * scale + ox, h - (c[1] - minY) * scale - oy];
    const pt = (c) => {
      const p = proj(c);
      return `${p[0]},${p[1]}`;
    };
    const ring = (rg) => 'M' + rg.map(pt).join('L') + 'Z';
    const path = (g) =>
      g.type === 'Polygon'
        ? g.coordinates.map(ring).join(' ')
        : g.type === 'MultiPolygon'
        ? g.coordinates.map((p) => p.map(ring).join(' ')).join(' ')
        : '';

    const ringCentroide = (rg) => {
      let area = 0, cx = 0, cy = 0;
      for (let i = 0, j = rg.length - 1; i < rg.length; j = i++) {
        const x0 = rg[j][0], y0 = rg[j][1];
        const x1 = rg[i][0], y1 = rg[i][1];
        const f = x0 * y1 - x1 * y0;
        area += f;
        cx += (x0 + x1) * f;
        cy += (y0 + y1) * f;
      }
      area *= 0.5;
      if (Math.abs(area) < 1e-9) {
        let sx = 0, sy = 0;
        rg.forEach((c) => { sx += c[0]; sy += c[1]; });
        return { area: 0, x: sx / (rg.length || 1), y: sy / (rg.length || 1) };
      }
      return { area: Math.abs(area), x: cx / (6 * area), y: cy / (6 * area) };
    };

    const centroideGeo = (g) => {
      if (g.type === 'Polygon' && g.coordinates[0]) {
        const c = ringCentroide(g.coordinates[0]);
        return proj([c.x, c.y]);
      }
      if (g.type === 'MultiPolygon' && g.coordinates.length) {
        let best = null;
        g.coordinates.forEach((p) => {
          if (!p[0]) return;
          const c = ringCentroide(p[0]);
          if (!best || c.area > best.area) best = c;
        });
        if (best) return proj([best.x, best.y]);
      }
      return null;
    };

    return {
      w,
      h,
      feats: mapGeoJson.features.map((f) => {
        const c = centroideGeo(f.geometry);
        return {
          nome: f.properties.name,
          n: norm(f.properties.name),
          d: path(f.geometry),
          cx: c ? c[0] : null,
          cy: c ? c[1] : null,
        };
      }),
    };
  }, [mapGeoJson]);

  const porNorm = useMemo(() => new Map(dados.cidadesFiltradas.map((r) => [r.norm, r])), [dados.cidadesFiltradas]);

  if (!geo) {
    return <div className="p-10 text-center text-sm text-slate-500">Carregando mapa de Santa Catarina...</div>;
  }

  const obterCor = (r) => {
    if (!r) return { fill: '#e2e8f0', opacity: 0.45, stroke: '#94a3b8', sw: 0.55 };

    if (modoMapa === 'conv_circulos') {
      const c = EVOLUCAO_CIRCULO[r.evolucaoCirculo];
      return { fill: c ? c.cor : '#ffffff', opacity: 1, stroke: '#334155', sw: 0.65 };
    }
    if (modoMapa === 'conv_emendas') {
      const c = RESULTADOS_EMENDAS[r.resEmenda];
      return { fill: c ? c.cor : '#ffffff', opacity: 1, stroke: '#334155', sw: 0.65 };
    }
    if (modoMapa === 'conv_agendas') {
      const c = RESULTADOS_AGENDAS[r.resAgenda];
      return { fill: c ? c.cor : '#ffffff', opacity: 1, stroke: '#334155', sw: 0.65 };
    }
    if (modoMapa === 'conv_leads') {
      const c = RESULTADOS_LEADS[r.resLeads];
      return { fill: c ? c.cor : '#ffffff', opacity: 1, stroke: '#334155', sw: 0.65 };
    }
    if (modoMapa === 'conv_mobilizacao') {
      const c = RESULTADOS_MOBILIZACAO[r.resMob];
      return { fill: c ? c.cor : '#ffffff', opacity: 1, stroke: '#334155', sw: 0.65 };
    }
    if (modoMapa === 'conv_trafego') {
      const c = RESULTADOS_TRAFEGO[r.resTrafego];
      return { fill: c ? c.cor : '#ffffff', opacity: 1, stroke: '#334155', sw: 0.65 };
    }
    if (modoMapa === 'quad_presenca') {
      const c = QUADRANTES_4[r.quad4];
      return { fill: c ? c.cor : '#ffffff', opacity: 1, stroke: '#334155', sw: 0.65 };
    }

    const cel = MATRIZ_3X3[r.celId];
    const fill = cel ? cel.cor : '#ffffff';
    if (celulaAtiva && r.celId !== celulaAtiva) {
      return { fill: '#f1f5f9', opacity: 0.38, stroke: '#cbd5e1', sw: 0.5 };
    }
    if (celulaAtiva && r.celId === celulaAtiva) {
      return { fill, opacity: 1, stroke: '#0f172a', sw: 1.2 };
    }
    return { fill, opacity: 1, stroke: '#334155', sw: 0.65 };
  };

  const dirHover = hover && hover.r ? obterDirCidade(hover.r) : null;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${geo.w} ${geo.h}`} className="w-full h-auto select-none" onClick={() => setHover(null)}>
        {geo.feats.map((f, i) => {
          const r = porNorm.get(f.n);
          const st = obterCor(r);
          return (
            <path
              key={i}
              d={f.d}
              fill={st.fill}
              fillOpacity={st.opacity}
              stroke={st.stroke}
              strokeWidth={st.sw}
              className="hover:stroke-[2.2px] hover:stroke-slate-950 cursor-pointer transition-colors"
              onMouseEnter={(e) => setHover({ r, nomeGeo: f.nome, x: e.clientX, y: e.clientY })}
              onMouseMove={(e) => setHover((h) => (h ? { ...h, x: e.clientX, y: e.clientY } : h))}
              onMouseLeave={() => setHover(null)}
              onClick={(e) => {
                e.stopPropagation();
                onOpenMunicipio(r ? r.nome : tituloMunicipio(f.nome));
              }}
            />
          );
        })}

        {/* Pins discretos dos Diretórios Municipais do PSOL */}
        {mostrarPinsPsol &&
          geo.feats.map((f, i) => {
            const r = porNorm.get(f.n);
            const dir = obterDirCidade(r);
            if (!dir || f.cx === null || f.cy === null) return null;
            const apagado = Boolean(celulaAtiva && r && r.celId !== celulaAtiva);
            return (
              <g key={`psol-${i}`} className="pointer-events-none" opacity={apagado ? 0.25 : 0.95}>
                <circle cx={f.cx} cy={f.cy} r={4.4} fill="#581c87" stroke="#ffffff" strokeWidth="1.2" />
                <circle cx={f.cx} cy={f.cy} r={1.6} fill="#fde047" />
              </g>
            );
          })}
      </svg>

      {hover && (
        <div
          className="fixed z-50 bg-white border-2 border-slate-900 shadow-lg p-3 text-xs pointer-events-none"
          style={{
            left: Math.min(hover.x + 16, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 295),
            top: Math.max(12, hover.y - 12),
            width: 280,
          }}
        >
          <p className="font-extrabold text-slate-900 uppercase text-sm leading-tight">
            {hover.r ? hover.r.nome : tituloMunicipio(hover.nomeGeo)}
          </p>
          {hover.r ? (
            <>
              {hover.r.regiao && <p className="text-[11px] text-slate-500 mb-1.5">{hover.r.regiao}</p>}
              <div className="space-y-1 border-t border-slate-200 pt-1.5 text-slate-800">
                <p>
                  <strong>Círculo:</strong> {CIRCULOS_TERRITORIAIS[hover.r.circulo]?.curto || '—'} →{' '}
                  <strong>{CIRCULOS_TERRITORIAIS[hover.r.circuloAtual]?.curto || '—'}</strong>
                </p>
                <p>
                  <strong>Votos:</strong> {fmtInt(hover.r.vComp)}{' '}
                  <span className="text-slate-500">(antes: {fmtInt(hover.r.vBase)})</span>
                </p>
                <p>
                  <strong>Variação:</strong> <DeltaVotos v={hover.r.delta} pct={hover.r.deltaPct} />
                </p>
                <p>
                  <strong>Agendas / Diárias:</strong> {fmtInt(hover.r.agendas)} ag. • <strong>{fmtDec(hover.r.diariasAgenda)}</strong> diárias
                </p>
                <p>
                  <strong>Emendas:</strong> {fmtInt(hover.r.emendasQtd)} • {fmtBRLCompact(hover.r.emendas)}
                  {hover.r.roiAtual !== null ? (
                    <span className="text-[11px] text-teal-800"> ({fmtBRL(hover.r.roiAtual)}/voto)</span>
                  ) : null}
                </p>
                {dados.temBaseLeads && (
                  <p>
                    <strong>Leads:</strong> {fmtInt(hover.r.leads)}
                    {hover.r.leadsTopTema ? (
                      <span className="text-[11px] text-slate-500"> ({hover.r.leadsTopTema.split(' - ').pop()})</span>
                    ) : null}
                  </p>
                )}
                {dados.temBaseMobilizacao && (
                  <p>
                    <strong className="text-amber-800">Mobilização:</strong> {fmtInt(hover.r.mobilizacao)}
                  </p>
                )}
                {dados.temBaseTrafego && (
                  <p>
                    <strong className="text-teal-800">Tráfego (RGI):</strong>{' '}
                    {hover.r.semLeituraTrafego ? (
                      <span className="text-slate-400">&lt; 1 mil ({hover.r.rgi || '—'})</span>
                    ) : (
                      <span>
                        <strong className="text-rose-700">{fmtPct(hover.r.coberturaTrafego, 1)}</strong>{' '}
                        <span className="text-[11px] text-slate-500">({hover.r.rgi})</span>
                      </span>
                    )}
                  </p>
                )}
                <p className="text-[11px]">
                  <strong className={dirHover ? 'text-purple-900' : 'text-slate-500'}>Diretório PSOL:</strong>{' '}
                  {dirHover ? (
                    <span className="text-purple-900 font-semibold">Sim ({dirHover.responsavel})</span>
                  ) : (
                    <span className="text-slate-400">Não</span>
                  )}
                </p>
                {hover.r.articuladores && (
                  <p className="text-[11px] text-rose-700 truncate">
                    <strong>Articulação:</strong> {hover.r.articuladores}
                  </p>
                )}
              </div>
              <div className="mt-2 pt-1.5 border-t border-slate-100 flex flex-wrap gap-1">
                {dados.modoInfo.tipo === 'matriz' ? (
                  <span
                    className="inline-block px-2 py-0.5 text-[10px] font-bold uppercase border border-slate-400"
                    style={{ background: MATRIZ_3X3[hover.r.celId].cor, color: MATRIZ_3X3[hover.r.celId].texto }}
                  >
                    {MATRIZ_3X3[hover.r.celId].titulo}
                  </span>
                ) : modoMapa === 'conv_circulos' ? (
                  <BadgeEvolucaoCirculo evolucao={hover.r.evolucaoCirculo} />
                ) : modoMapa === 'conv_emendas' ? (
                  <BadgeRes resultado={hover.r.resEmenda} />
                ) : modoMapa === 'conv_agendas' ? (
                  <BadgeAgenda resultado={hover.r.resAgenda} />
                ) : modoMapa === 'conv_leads' ? (
                  <BadgeLeads resultado={hover.r.resLeads} />
                ) : modoMapa === 'conv_mobilizacao' ? (
                  <BadgeMobilizacao resultado={hover.r.resMob} />
                ) : modoMapa === 'conv_trafego' ? (
                  <BadgeTrafego resultado={hover.r.resTrafego} />
                ) : (
                  <span className={`inline-block px-2 py-0.5 text-[10px] font-bold uppercase ${QUADRANTES_4[hover.r.quad4].badge}`}>
                    {QUADRANTES_4[hover.r.quad4].label}
                  </span>
                )}
              </div>
            </>
          ) : (
            <p className="text-slate-500 mt-1">Fora dos filtros ativos neste momento.</p>
          )}
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   TELA 1: INÍCIO UNIFICADO (RESUMO, ROI, MAPA ÚNICO, CÍRCULOS, EQUIPE)
   ========================================================================== */
export function InicioDashboard({
  dados, filtros, setFiltros,
  modoMapa, setModoMapa, metricaX, setMetricaX,
  mapGeoJson, openEntityFicha, irParaTela,
  recarregarTudo, atualizando,
}) {
  const [celulaAtiva, setCelulaAtiva] = useState('');
  const [mostrarPinsPsol, setMostrarPinsPsol] = useState(true);
  const mapaRef = useRef(null);

  useEffect(() => {
    setCelulaAtiva('');
  }, [modoMapa, metricaX]);

  if (!dados) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center">
        <div className="bg-white border border-slate-300 p-8">
          <p className="text-sm font-bold uppercase text-slate-700">Carregando dados do mandato...</p>
        </div>
      </div>
    );
  }

  const R = dados.resumoGeral;
  const I = dados.insights;
  const D = I && I.diretoriosPsol;
  const roiRec = dados.roiRecortes;
  const qtdDiretorios = R.comDiretorioPsol || 0;
  const listaVotosSemDir = (dados.destaques && dados.destaques.votosSemDiretorio) || [];
  const escopoAtual = dados.escopoFloripa || 'todos';
  const anoBase = dados.elBase ? dados.elBase.ano : '';
  const anoComp = dados.elComp ? dados.elComp.ano : '';
  const abrirMunicipio = (nome) => openEntityFicha('municipio', nome);

  const selecionarEscopo = (escopo) => {
    setFiltros({
      recorteFloripa: escopo,
      excluirFloripa: escopo === 'interior',
    });
  };

  const toggleCirculo = (cid) => {
    const atual = filtros.circulos || [];
    setFiltros({ circulos: atual.includes(cid) ? atual.filter((x) => x !== cid) : [cid] });
  };

  const badgeRelacao = (info) => {
    if (!info) return null;
    const estilos = {
      teal: 'bg-teal-700 text-white',
      tealLight: 'bg-teal-200 text-teal-950 border border-teal-500',
      amber: 'bg-amber-300 text-slate-950',
      rose: 'bg-rose-100 text-rose-900 border border-rose-300',
      slate: 'bg-slate-200 text-slate-700',
    };
    return (
      <span className={`inline-block px-2 py-0.5 text-[10px] font-bold uppercase ${estilos[info.tom] || estilos.slate}`}>
        {info.nivel}
      </span>
    );
  };

  const cidadesCelula = celulaAtiva
    ? dados.cidadesFiltradas.filter((r) => r.celId === celulaAtiva)
    : [];

  const listaAcao = (titulo, subtitulo, itens, renderDir) => (
    <Bloco title={titulo} subtitle={subtitulo}>
      {itens.length === 0 ? (
        <p className="p-4 text-xs text-slate-500">Nenhuma cidade nesta condição com os filtros atuais.</p>
      ) : (
        <table className="w-full text-xs">
          <tbody className="divide-y divide-slate-100">
            {itens.map((r) => (
              <tr
                key={r.norm}
                onClick={() => abrirMunicipio(r.nome)}
                className="hover:bg-amber-50/60 cursor-pointer transition-colors"
              >
                <td className="py-2 px-3">
                  <span className="font-bold text-teal-800 hover:underline block">{r.nome}</span>
                  {r.regiao && (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); openEntityFicha('regiao', r.regiao); }}
                      title="Abrir a ficha da região"
                      className="text-[10px] text-slate-500 uppercase hover:text-teal-800 hover:underline text-left"
                    >
                      {r.regiao}
                    </button>
                  )}
                </td>
                <td className="py-2 px-3 text-right whitespace-nowrap text-slate-800">
                  {renderDir(r)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Bloco>
  );

  // Legenda lateral do Mapa Único
  const renderLegendaLateral = () => {
    if (dados.modoInfo.tipo === 'matriz') {
      return (
        <Legenda3x3
          modoInfo={dados.modoInfo}
          metaX={dados.metaX}
          faixasY={dados.faixasY}
          faixasX={dados.faixasX}
          contagemCelulas={dados.contagemCelulas}
          celulaAtiva={celulaAtiva}
          onSelectCelula={setCelulaAtiva}
        />
      );
    }

    const itens =
      modoMapa === 'conv_circulos'
        ? Object.entries(EVOLUCAO_CIRCULO).map(([k, r]) => ({
            k, label: r.label, desc: r.desc, cor: r.cor, qtd: (dados.contagemEvolucaoCirculo && dados.contagemEvolucaoCirculo[k]) || 0,
            ativo: (filtros.evolucaoCirculo || []).includes(k),
            onClick: () => {
              const atual = filtros.evolucaoCirculo || [];
              setFiltros({ evolucaoCirculo: atual.includes(k) ? atual.filter((x) => x !== k) : [...atual, k] });
            },
          }))
        : modoMapa === 'conv_emendas'
        ? Object.entries(RESULTADOS_EMENDAS).map(([k, r]) => ({
            k, label: r.label, desc: r.desc, cor: r.cor, qtd: dados.contagemEmendas[k] || 0,
            ativo: (filtros.resEmenda || []).includes(k),
            onClick: () => {
              const atual = filtros.resEmenda || [];
              setFiltros({ resEmenda: atual.includes(k) ? atual.filter((x) => x !== k) : [...atual, k] });
            },
          }))
        : modoMapa === 'conv_agendas'
        ? Object.entries(RESULTADOS_AGENDAS).map(([k, r]) => ({
            k, label: r.label, desc: r.desc, cor: r.cor, qtd: dados.contagemAgendas[k] || 0,
            ativo: (filtros.resAgenda || []).includes(k),
            onClick: () => {
              const atual = filtros.resAgenda || [];
              setFiltros({ resAgenda: atual.includes(k) ? atual.filter((x) => x !== k) : [...atual, k] });
            },
          }))
        : modoMapa === 'conv_leads'
        ? Object.entries(RESULTADOS_LEADS).map(([k, r]) => ({
            k, label: r.label, desc: r.desc, cor: r.cor, qtd: (dados.contagemLeads && dados.contagemLeads[k]) || 0,
            ativo: (filtros.resLeads || []).includes(k),
            onClick: () => {
              const atual = filtros.resLeads || [];
              setFiltros({ resLeads: atual.includes(k) ? atual.filter((x) => x !== k) : [...atual, k] });
            },
          }))
        : modoMapa === 'conv_mobilizacao'
        ? Object.entries(RESULTADOS_MOBILIZACAO).map(([k, r]) => ({
            k, label: r.label, desc: r.desc, cor: r.cor, qtd: (dados.contagemMob && dados.contagemMob[k]) || 0,
            ativo: (filtros.resMob || []).includes(k),
            onClick: () => {
              const atual = filtros.resMob || [];
              setFiltros({ resMob: atual.includes(k) ? atual.filter((x) => x !== k) : [...atual, k] });
            },
          }))
        : modoMapa === 'conv_trafego'
        ? Object.entries(RESULTADOS_TRAFEGO).map(([k, r]) => ({
            k, label: r.label, desc: r.desc, cor: r.cor, qtd: (dados.contagemTrafego && dados.contagemTrafego[k]) || 0,
            ativo: (filtros.resTrafego || []).includes(k),
            onClick: () => {
              const atual = filtros.resTrafego || [];
              setFiltros({ resTrafego: atual.includes(k) ? atual.filter((x) => x !== k) : [...atual, k] });
            },
          }))
        : Object.entries(QUADRANTES_4).map(([k, r]) => ({
            k, label: r.label, desc: r.desc, cor: r.cor, qtd: dados.contagemQuadrantes[k] || 0,
            ativo: filtros.quadrante4 === k,
            onClick: () => setFiltros({ quadrante4: filtros.quadrante4 === k ? '' : k }),
          }));

    return (
      <div className="bg-white border border-slate-300 p-3.5 space-y-2">
        <p className="text-xs font-extrabold uppercase text-slate-900">Legenda ({dados.modoInfo.label})</p>
        <p className="text-xs text-slate-600 mb-2">Clique em qualquer item para filtrar o mapa e as tabelas</p>
        <div className="space-y-1.5">
          {itens.map((it) => (
            <button
              key={it.k}
              onClick={it.onClick}
              className={`w-full text-left flex items-start gap-2.5 p-2 border transition-colors ${
                it.ativo ? 'border-slate-900 bg-amber-50/70' : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <span className="w-4 h-4 border border-slate-500 flex-shrink-0 mt-0.5" style={{ background: it.cor }} />
              <div className="min-w-0 flex-1">
                <div className="flex justify-between items-baseline gap-2">
                  <span className="text-xs font-bold text-slate-900">{it.label}</span>
                  <span className="text-xs font-extrabold text-slate-700">{it.qtd}</span>
                </div>
                <p className="text-[11px] text-slate-600 leading-snug">{it.desc}</p>
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  };

  const labelEscopo =
    escopoAtual === 'interior'
      ? ' (somente interior de SC)'
      : escopoAtual === 'florianopolis'
      ? ' (apenas Florianópolis)'
      : ' de Santa Catarina';

  return (
    <div className="max-w-[98%] xl:max-w-[1600px] mx-auto px-3 sm:px-4 py-4 space-y-5">
      {/* Cabeçalho da Página Inicial + Seletor SC / Interior / Florianópolis */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-lg sm:text-xl font-extrabold uppercase text-slate-900 tracking-tight">
            Painel Estratégico do Mandato
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            Visão unificada de <strong>Votos</strong>, <strong>Círculos Territoriais</strong>, <strong>Emendas (ROI)</strong>,{' '}
            <strong>Diárias/Agendas</strong>{dados.temBaseLeads ? <>, <strong>Leads</strong></> : null}{dados.temBaseTrafego ? <> e <strong>Tráfego Online</strong></> : null} em{' '}
            <strong>{fmtInt(R.cidades)} {R.cidades === 1 ? 'município' : 'municípios'}</strong>{labelEscopo}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Seletor universal: SC Inteira | Só Interior | Apenas Florianópolis */}
          <div className="flex border border-slate-300 bg-white overflow-hidden">
            {[
              { id: 'todos', label: 'SC Inteira' },
              { id: 'interior', label: 'Só Interior' },
              { id: 'florianopolis', label: 'Apenas Florianópolis' },
            ].map((opt, idx) => {
              const ativo = escopoAtual === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => selecionarEscopo(opt.id)}
                  className={`px-3 py-1.5 text-xs font-bold transition-colors ${
                    idx > 0 ? 'border-l border-slate-300' : ''
                  } ${ativo ? 'bg-teal-700 text-white' : 'text-slate-700 hover:bg-teal-50'}`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            onClick={() => window.print()}
            className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-teal-700 hover:text-white"
          >
            Imprimir / PDF
          </button>
          <button
            onClick={recarregarTudo}
            className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-amber-100"
          >
            {atualizando ? 'Atualizando...' : 'Atualizar dados'}
          </button>
        </div>
      </div>

      {/* 1. Cartões de Resumo Principal */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 ${
        [dados.temBaseLeads, dados.temBaseTrafego, dados.temBaseMobilizacao].filter(Boolean).length >= 3
          ? 'lg:grid-cols-4 xl:grid-cols-7'
          : [dados.temBaseLeads, dados.temBaseTrafego, dados.temBaseMobilizacao].filter(Boolean).length === 2
          ? 'lg:grid-cols-3 xl:grid-cols-6'
          : [dados.temBaseLeads, dados.temBaseTrafego, dados.temBaseMobilizacao].filter(Boolean).length === 1
          ? 'lg:grid-cols-5'
          : 'lg:grid-cols-4'
      } gap-3.5`}>
        <CartaoKpi
          label={`Votos ${dados.elComp ? dados.elComp.label : ''}`}
          value={fmtInt(R.votosComp)}
          destaque="teal"
          sub={
            anoBase
              ? `${fmtSigned(R.deltaVotos)} (${fmtSignedPct(R.deltaPct)}) em relação a ${anoBase}`
              : 'Resultado mais recente'
          }
        />
        <CartaoKpi
          label="Emendas & ROI Político"
          value={fmtBRLCompact(R.emendasVal)}
          destaque="rose"
          sub={`${fmtInt(R.emendasQtd)} emendas em ${fmtInt(R.comEmenda)} cidades • ${R.roiAtual !== null ? `${fmtBRL(R.roiAtual)}/voto` : 'sem ROI'}`}
        />
        <CartaoKpi
          label="Presença & Diárias (Agenda)"
          value={`${fmtDec(R.diariasAgenda)} diárias`}
          destaque="amberDark"
          sub={`${fmtInt(R.agendasQtd)} agendas em ${fmtInt(R.visitados)} cidades • ${fmtHoras(R.horas)}`}
        />
        {dados.temBaseLeads && (
          <CartaoKpi
            label="Base de Leads (SC)"
            value={`${fmtInt(R.leadsTotal)} leads`}
            destaque="tealLight"
            sub={`${fmtInt(R.comLeads)} cidades • cobrem ${fmtPct(R.coberturaVotosLeads, 0)} dos votos`}
          />
        )}
        {dados.temBaseMobilizacao && (
          <CartaoKpi
            label="Mobilização de Rua"
            value={`${fmtInt(R.mobilizacaoTotal)} ações`}
            destaque="amber"
            sub={`em ${fmtInt(R.comMobilizacao)} cidades • cobrem ${fmtPct(R.coberturaVotosMobilizacao, 0)} dos votos`}
          />
        )}
        {dados.temBaseTrafego && (
          <CartaoKpi
            label="Tráfego Online (BN3)"
            value={`${fmtInt(R.comTrafegoForte)} cidades`}
            destaque="teal"
            sub={`em RGIs fortes (≥ ${fmtPct(dados.corteCoberturaTrafego, 1)}) • cobrem ${fmtPct(R.coberturaVotosTrafego, 0)} dos votos`}
          />
        )}
        <CartaoKpi
          label="Sinergia no Território"
          value={`${fmtInt(R.comAmbos)} cidades`}
          destaque="amber"
          sub={`com visita e emenda • ${fmtInt(R.emendaSemVisita)} receberam emenda mas sem visita`}
        />
      </div>

      {/* 1B. Faixa Comparativa de ROI Político: SC Inteira vs. Só Interior vs. Apenas Florianópolis */}
      {roiRec && (
        <div className="bg-white border border-slate-300 shadow-xs">
          <div className="bg-slate-800 text-white px-3.5 py-2 flex flex-wrap justify-between items-center gap-2">
            <div>
              <span className="text-xs font-bold uppercase tracking-wide">
                Retorno sobre Investimento Político (ROI = Emendas ÷ Votos)
              </span>
              <span className="text-[11px] text-slate-300 ml-2 hidden sm:inline">
                Clique em qualquer bloco para alternar o recorte do painel inteiro
              </span>
            </div>
            {dados.dataIniEfetiva || dados.dataFimEfetiva ? (
              <span className="text-[11px] bg-amber-300 text-slate-900 px-2 py-0.5 font-bold">
                Agendas filtradas: {fmtDataBr(dados.dataIniEfetiva)} até {fmtDataBr(dados.dataFimEfetiva)}
              </span>
            ) : null}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200">
            {[
              { id: 'todos', titulo: 'Santa Catarina Inteira', dadosRoi: roiRec.sc },
              { id: 'interior', titulo: 'Só Interior (sem Florianópolis)', dadosRoi: roiRec.interior },
              { id: 'florianopolis', titulo: 'Apenas Florianópolis', dadosRoi: roiRec.florianopolis },
            ].map((bl) => {
              const ativo = escopoAtual === bl.id;
              const d = bl.dadosRoi;
              return (
                <button
                  key={bl.id}
                  type="button"
                  onClick={() => selecionarEscopo(bl.id)}
                  className={`p-3.5 text-left transition-colors ${
                    ativo ? 'bg-teal-50/80 ring-2 ring-inset ring-teal-700' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className={`text-xs font-extrabold uppercase ${ativo ? 'text-teal-800' : 'text-slate-700'}`}>
                      {bl.titulo}
                    </span>
                    {ativo && (
                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 bg-teal-700 text-white">
                        Recorte ativo
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-lg font-extrabold text-teal-900">
                      {d.roiAtual !== null ? `${fmtBRL(d.roiAtual)} / voto` : '—'}
                    </span>
                    <span className="text-[11px] text-slate-500">({anoComp})</span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1">
                    Ref. {anoBase}: <strong>{d.roiBase !== null ? fmtBRL(d.roiBase) : '—'}</strong> • Por voto novo:{' '}
                    <strong>{d.roiNovo !== null ? fmtBRL(d.roiNovo) : '—'}</strong>
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {fmtBRLCompact(d.emendas)} em emendas para {fmtInt(d.vComp)} votos ({fmtSigned(d.delta)})
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. Mapa Único + Matriz 3×3 + Leitura em Linguagem Natural */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Bloco
          className="lg:col-span-8"
          title="Mapa Único de Santa Catarina"
          subtitle="Clique em qualquer cidade para abrir a Ficha Completa com estratégia, votos, diárias, emendas, leads e PSOL"
          right={
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <button
                type="button"
                onClick={() => setMostrarPinsPsol((v) => !v)}
                title="Exibir ou ocultar os marcadores dos diretórios municipais do PSOL no mapa"
                className={`px-2.5 py-1 text-xs font-bold border inline-flex items-center gap-1.5 transition-colors ${
                  mostrarPinsPsol
                    ? 'bg-purple-900 text-white border-purple-950'
                    : 'bg-white text-slate-700 border-slate-400 hover:bg-purple-50'
                }`}
              >
                <span className={`w-2.5 h-2.5 rounded-full border ${mostrarPinsPsol ? 'bg-amber-300 border-white' : 'bg-purple-900 border-amber-300'}`} />
                <span>Diretórios PSOL ({fmtInt(qtdDiretorios)})</span>
              </button>
              <button
                onClick={() => baixarSvgPng(mapaRef.current, `tabulum_mapa_${modoMapa}.png`)}
                className="px-2.5 py-1 text-xs font-bold bg-white border border-slate-400 hover:bg-amber-200"
              >
                Baixar imagem (PNG)
              </button>
            </div>
          }
        >
          {/* Botões para trocar a leitura do Mapa Único */}
          <div className="p-3 border-b border-slate-200 bg-slate-50/80 space-y-2 print:hidden">
            <div className="flex flex-wrap gap-1.5">
              {MODOS_MAPA.filter((m) => (m.key === 'matriz_trafego' || m.key === 'conv_trafego' ? dados.temBaseTrafego : true)).map((m) => (
                <button
                  key={m.key}
                  onClick={() => setModoMapa(m.key)}
                  className={`px-3 py-1.5 text-xs font-bold border transition-colors ${
                    modoMapa === m.key
                      ? 'bg-teal-700 text-white border-teal-800'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-50'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {dados.modoInfo.tipo === 'matriz' && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-700">
                <span className="font-bold uppercase text-[11px] text-slate-600">Comparar no eixo horizontal com:</span>
                {METRICAS_ELEITORAIS.map((mx) => (
                  <button
                    key={mx.key}
                    onClick={() => setMetricaX(mx.key)}
                    className={`px-2.5 py-0.5 text-xs font-semibold border ${
                      metricaX === mx.key
                        ? 'bg-amber-600 text-white border-amber-800'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {mx.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="p-3" ref={mapaRef}>
            <MapaUnicoSC
              dados={dados}
              mapGeoJson={mapGeoJson}
              modoMapa={modoMapa}
              celulaAtiva={celulaAtiva}
              mostrarPinsPsol={mostrarPinsPsol}
              onOpenMunicipio={abrirMunicipio}
            />
          </div>
        </Bloco>

        {/* Coluna direita: Legenda 3x3 + Leitura em Linguagem Natural */}
        <div className="lg:col-span-4 space-y-4">
          {renderLegendaLateral()}

          <Bloco title="O que os dados mostram" subtitle="Resumo em linguagem direta para a estratégia">
            <div className="p-3.5 space-y-3 text-xs text-slate-800">
              {/* Comparação 1: Diárias / Visitas no período */}
              <div className="p-2.5 bg-amber-50/70 border-l-4 border-amber-600 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold uppercase text-[11px] text-amber-950">Efeito das Diárias / Visitas</span>
                  {badgeRelacao(I.diarias || I.presenca)}
                </div>
                <p className="leading-snug">
                  Cidades com diárias no período tiveram ganho típico de{' '}
                  <strong>{fmtSigned(I.ganhoMedianoComDiaria)} votos ({fmtSignedPct(I.crescTipicoComDiaria)})</strong>, contra{' '}
                  <strong>{fmtSigned(I.ganhoMedianoSemDiaria)} ({fmtSignedPct(I.crescTipicoSemDiaria)})</strong> nas sem visitas.
                </p>
                {I.taxaCresceramDiaria !== null && (
                  <p className="text-[11px] text-slate-600">
                    {fmtPct(I.taxaCresceramDiaria, 0)} das cidades visitadas aumentaram a votação.
                  </p>
                )}
              </div>

              {/* Comparação 2: Emendas */}
              <div className="p-2.5 bg-rose-50/60 border-l-4 border-rose-700 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold uppercase text-[11px] text-rose-900">Efeito das Emendas</span>
                  {badgeRelacao(I.emendas)}
                </div>
                <p className="leading-snug">
                  Cidades com emendas cresceram <strong>{fmtSignedPct(I.crescTipicoComEmenda)}</strong>, contra{' '}
                  <strong>{fmtSignedPct(I.crescTipicoSemEmenda)}</strong> nas sem emendas.
                </p>
                {I.taxaCresceramEmendas !== null && (
                  <p className="text-[11px] text-slate-600">
                    {fmtPct(I.taxaCresceramEmendas, 0)} das cidades com emendas cresceram em votos.
                  </p>
                )}
              </div>

              {/* Comparação 3: Leads */}
              {dados.temBaseLeads && I.leads && (
                <div className="p-2.5 bg-teal-50/50 border-l-4 border-teal-500 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold uppercase text-[11px] text-teal-900">Efeito dos Leads</span>
                    {badgeRelacao(I.leads)}
                  </div>
                  <p className="leading-snug">
                    Cidades com leads cadastrados cresceram <strong>{fmtSignedPct(I.crescTipicoComLeads)}</strong>, contra{' '}
                    <strong>{fmtSignedPct(I.crescTipicoSemLeads)}</strong> nas sem leads.
                  </p>
                  {I.taxaCresceramLeads !== null && (
                    <p className="text-[11px] text-slate-600">
                      {fmtPct(I.taxaCresceramLeads, 0)} das cidades com leads aumentaram a votação.
                    </p>
                  )}
                </div>
              )}

              {/* Comparação 3A: Mobilização de Rua */}
              {dados.temBaseMobilizacao && I.mobilizacao && (
                <div className="p-2.5 bg-amber-50/60 border-l-4 border-amber-500 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold uppercase text-[11px] text-amber-900">Efeito da Mobilização de Rua</span>
                    {badgeRelacao(I.mobilizacao)}
                  </div>
                  <p className="leading-snug">
                    Cidades com mobilização de rua cresceram <strong>{fmtSignedPct(I.crescTipicoComMobilizacao)}</strong>, contra{' '}
                    <strong>{fmtSignedPct(I.crescTipicoSemMobilizacao)}</strong> nas sem mobilização.
                  </p>
                  {I.taxaCresceramMobilizacao !== null && (
                    <p className="text-[11px] text-slate-600">
                      {fmtPct(I.taxaCresceramMobilizacao, 0)} das {fmtInt(dados.resumoGeral.comMobilizacao)} cidades com mobilização aumentaram a votação.
                      Poucas cidades têm mobilização registrada, então vale ler com cautela.
                    </p>
                  )}
                </div>
              )}

              {/* Comparação 3B: Tráfego Online (BN3) */}
              {dados.temBaseTrafego && I.trafego && (
                <div className="p-2.5 bg-teal-50/70 border-l-4 border-teal-700 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold uppercase text-[11px] text-teal-950">Efeito do Tráfego Online (BN3)</span>
                    {badgeRelacao(I.trafego)}
                  </div>
                  <p className="leading-snug">
                    Cidades em RGIs com cobertura digital forte (≥ {fmtPct(I.corteCoberturaTrafego, 1)}) tiveram ganho típico de{' '}
                    <strong>{fmtSigned(I.ganhoMedianoComTrafego)} votos ({fmtSignedPct(I.crescTipicoComTrafego)})</strong>, contra{' '}
                    <strong>{fmtSigned(I.ganhoMedianoSemTrafego)} ({fmtSignedPct(I.crescTipicoSemTrafego)})</strong> nas demais.
                  </p>
                  {I.taxaCresceramTrafego !== null && (
                    <p className="text-[11px] text-slate-600">
                      {fmtPct(I.taxaCresceramTrafego, 0)} das cidades com tráfego forte aumentaram a votação.
                    </p>
                  )}
                </div>
              )}

              {/* Comparação 4: Diretórios do PSOL */}
              {D && D.comQtd > 0 && D.semQtd > 0 && (
                <div className="p-2.5 bg-purple-50/70 border-l-4 border-purple-800 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold uppercase text-[11px] text-purple-950">Efeito do Diretório PSOL</span>
                    <span className="inline-block px-2 py-0.5 text-[10px] font-bold uppercase bg-purple-900 text-amber-200">
                      {fmtPct(D.pctVotosCom, 0)} dos votos
                    </span>
                  </div>
                  <p className="leading-snug">
                    As <strong>{fmtInt(D.comQtd)} cidades com diretório</strong> têm voto típico de{' '}
                    <strong>{fmtInt(D.votoMedianoCom)}</strong> (contra <strong>{fmtInt(D.votoMedianoSem)}</strong> nas sem) e crescimento típico de{' '}
                    <strong>{fmtSignedPct(D.crescTipicoCom)}</strong>.
                  </p>
                </div>
              )}

              {/* Comparação 5: Combinado */}
              <div className="p-2.5 bg-amber-50/80 border-l-4 border-amber-400 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold uppercase text-[11px] text-amber-950">Visita + Emenda Juntas</span>
                  {badgeRelacao(I.combinado)}
                </div>
                <p className="leading-snug">
                  Onde houve visita e emenda juntas, o crescimento típico foi de{' '}
                  <strong>{fmtSignedPct(I.crescTipicoAmbos)}</strong> (contra{' '}
                  <strong>{fmtSignedPct(I.crescTipicoNenhum)}</strong> onde não houve nenhuma das duas).
                </p>
              </div>

              {/* Nota técnica recolhida */}
              <details className="pt-1 text-[11px] text-slate-500">
                <summary className="cursor-pointer font-semibold text-slate-600 hover:text-teal-800">
                  Ver nota técnica (cálculos detalhados)
                </summary>
                <div className="mt-2 p-2.5 bg-slate-50 border border-slate-200 space-y-1 text-[11px]">
                  <p>Base analisada: <strong>{I.notaTecnica.n} municípios</strong> (valores típicos usam mediana para não distorcer com Florianópolis).</p>
                  <p>Grau de acompanhamento (postos):</p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    <li>Diárias × Variação de votos: <strong>{I.notaTecnica.rhoDiaDelta !== null ? I.notaTecnica.rhoDiaDelta.toFixed(2).replace('.', ',') : '—'}</strong></li>
                    <li>Agendas × Variação de votos: <strong>{I.notaTecnica.rhoAgDelta !== null ? I.notaTecnica.rhoAgDelta.toFixed(2).replace('.', ',') : '—'}</strong></li>
                    <li>Emendas × Variação de votos: <strong>{I.notaTecnica.rhoEmDelta !== null ? I.notaTecnica.rhoEmDelta.toFixed(2).replace('.', ',') : '—'}</strong></li>
                    {dados.temBaseLeads && (
                      <li>Leads × Variação de votos: <strong>{I.notaTecnica.rhoLdDelta !== null ? I.notaTecnica.rhoLdDelta.toFixed(2).replace('.', ',') : '—'}</strong></li>
                    )}
                    {dados.temBaseMobilizacao && (
                      <li>Mobilização de rua × Variação de votos: <strong>{I.notaTecnica.rhoMoDelta !== null ? I.notaTecnica.rhoMoDelta.toFixed(2).replace('.', ',') : '—'}</strong></li>
                    )}
                    {dados.temBaseTrafego && (
                      <li>Tráfego Online (Cob. RGI) × Variação de votos: <strong>{I.notaTecnica.rhoTrDelta !== null ? I.notaTecnica.rhoTrDelta.toFixed(2).replace('.', ',') : '—'}</strong></li>
                    )}
                    <li>Atuação Total × Variação: <strong>{I.notaTecnica.rhoCombDelta !== null ? I.notaTecnica.rhoCombDelta.toFixed(2).replace('.', ',') : '—'}</strong></li>
                  </ul>
                </div>
              </details>
            </div>
          </Bloco>
        </div>
      </div>

      {/* Se clicou em um quadrado da Matriz 3×3, exibe imediatamente a lista dessas cidades */}
      {celulaAtiva && (
        <Bloco
          title={`Cidades selecionadas na Matriz: ${MATRIZ_3X3[celulaAtiva].titulo} (${cidadesCelula.length})`}
          subtitle={MATRIZ_3X3[celulaAtiva].desc}
          right={
            <button onClick={() => setCelulaAtiva('')} className="text-xs font-bold text-rose-700 hover:underline">
              Fechar seleção
            </button>
          }
        >
          <TabelaSimples
            rows={cidadesCelula}
            initialSort={{ key: 'vComp', dir: 'desc' }}
            onRowClick={(r) => abrirMunicipio(r.nome)}
            pageSize={40}
            columns={[
              { key: 'nome', label: 'Município', align: 'left', render: (r) => <strong className="text-teal-800">{r.nome}</strong> },
              { key: 'regiao', label: 'Região', align: 'left', render: (r) => r.regiao || '—' },
              {
                key: 'circuloOrdem', label: 'Círculo', align: 'left',
                render: (r) => <BadgeCirculo circulo={r.circulo} manual={r.circuloManual} />,
              },
              {
                key: 'psol', label: 'PSOL', align: 'center',
                sortValue: (r) => (obterDirCidade(r) ? 1 : 0),
                render: (r) => (obterDirCidade(r) ? <span className="font-bold text-purple-900">Sim</span> : <span className="text-slate-300">—</span>),
              },
              { key: 'diariasAgenda', label: 'Diárias', align: 'right', render: (r) => (r.diariasAgenda ? <strong className="text-amber-800">{fmtDec(r.diariasAgenda)}</strong> : '0') },
              { key: 'agendas', label: 'Agendas', align: 'right', render: (r) => fmtInt(r.agendas) },
              { key: 'emendas', label: 'Emendas', align: 'right', render: (r) => (r.emendas ? fmtBRLCompact(r.emendas) : '—') },
              { key: 'roiAtual', label: 'ROI (R$/voto)', align: 'right', render: (r) => (r.roiAtual !== null ? fmtBRL(r.roiAtual) : '—') },
              ...(dados.temBaseLeads
                ? [{ key: 'leads', label: 'Leads', align: 'right', render: (r) => (r.leads ? <strong className="text-teal-700">{fmtInt(r.leads)}</strong> : '0') }]
                : []),
              ...(dados.temBaseMobilizacao
                ? [{ key: 'mobilizacao', label: 'Mobilização', align: 'right', render: (r) => (r.mobilizacao ? <strong className="text-amber-800">{fmtInt(r.mobilizacao)}</strong> : '0') }]
                : []),
              ...(dados.temBaseTrafego
                ? [{ key: 'coberturaTrafego', label: 'Tráfego (RGI)', align: 'right', render: (r) => (r.semLeituraTrafego ? <span className="text-slate-400">&lt;1k</span> : <strong className="text-teal-800">{fmtPct(r.coberturaTrafego, 1)}</strong>) }]
                : []),
              { key: 'vBase', label: `Votos ${anoBase}`, align: 'right', render: (r) => fmtInt(r.vBase) },
              { key: 'vComp', label: `Votos ${anoComp}`, align: 'right', render: (r) => <strong>{fmtInt(r.vComp)}</strong> },
              { key: 'delta', label: 'Variação', align: 'right', render: (r) => <DeltaVotos v={r.delta} pct={r.deltaPct} /> },
            ]}
          />
        </Bloco>
      )}

      {/* 3. BALANÇO DA ESTRATÉGIA: SEMEADURA, EXPANSÃO E CONSOLIDAÇÃO */}
      {dados.resumoCirculos && dados.resumoCirculos.length > 0 && (
        <Bloco
          title="Nossa Estratégia Deu Certo? Balanço dos Círculos Territoriais"
          subtitle={`Onde queríamos semear, germinou? Onde queríamos expandir, as raízes cresceram? Na consolidação, o jardim floresceu? (${anoBase}→${anoComp})`}
          right={
            <div className="flex flex-wrap gap-1.5 print:hidden">
              <button
                type="button"
                onClick={() => setModoMapa('matriz_circulos')}
                className="px-2.5 py-1 text-xs font-bold bg-white border border-slate-400 hover:bg-amber-200"
              >
                Ver Círculos × Votos (3×3)
              </button>
              <button
                type="button"
                onClick={() => setModoMapa('conv_circulos')}
                className="px-2.5 py-1 text-xs font-bold bg-white border border-slate-400 hover:bg-teal-100"
              >
                Ver mapa Evolução
              </button>
            </div>
          }
        >
          <div className="p-4 space-y-4">
            {/* 3 Cartões narrativos (Semeadura / Expansão / Consolidação) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {dados.resumoCirculos.map((c) => {
                const ativo = (filtros.circulos || []).includes(c.id);
                const pergunta =
                  c.id === 'semeadura'
                    ? 'Onde queríamos semear, germinou?'
                    : c.id === 'expansao'
                    ? 'Onde queríamos expandir, espalhou raízes?'
                    : 'Na consolidação, o jardim floresceu?';

                const frase =
                  c.id === 'semeadura'
                    ? `${fmtInt(c.cresceram)} de ${fmtInt(c.cidades)} cidades cresceram (${fmtPct(c.pctCresceram, 0)}). ${fmtInt(c.subiramCirculo)} romperam 100 votos e subiram para Expansão${c.zeradasBase > 0 ? `; ${fmtInt(c.zeradasGerminaram)} de ${fmtInt(c.zeradasBase)} zeradas saíram do zero` : ''}.`
                    : c.id === 'expansao'
                    ? `${fmtInt(c.cresceram)} de ${fmtInt(c.cidades)} cidades cresceram (${fmtPct(c.pctCresceram, 0)}). ${fmtInt(c.subiramCirculo)} romperam 400 votos e já viraram Consolidação.`
                    : `${fmtInt(c.cresceram)} de ${fmtInt(c.cidades)} bases consolidadas cresceram (${fmtPct(c.pctCresceram, 0)}), somando ${fmtSigned(c.delta)} votos (${fmtSignedPct(c.deltaPct)}).`;

                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleCirculo(c.id)}
                    className={`text-left border p-3.5 transition-all ${
                      ativo ? 'border-slate-900 ring-2 ring-teal-700 bg-amber-50/50' : 'border-slate-300 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <BadgeCirculo circulo={c.id} />
                      <span className="text-xs font-extrabold text-slate-700">
                        {fmtInt(c.cidades)} → {fmtInt(c.cidadesAgora)} cidades
                      </span>
                    </div>
                    <p className="text-xs font-extrabold text-slate-900 mb-1">{pergunta}</p>
                    <p className="text-xs text-slate-700 leading-snug mb-2">{frase}</p>
                    <div className="pt-2 border-t border-slate-200 flex flex-wrap justify-between gap-2 text-[11px] text-slate-600">
                      <span>Votos: <strong className="text-slate-900">{fmtInt(c.vBase)} → {fmtInt(c.vComp)}</strong></span>
                      <span>ROI: <strong className="text-teal-800">{c.roiAtual !== null ? `${fmtBRL(c.roiAtual)}/voto` : '—'}</strong></span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Tabela completa dos 3 Círculos (ordenável) */}
            <TabelaSimples
              rows={dados.resumoCirculos}
              initialSort={{ key: 'ordem', dir: 'asc' }}
              onRowClick={(c) => toggleCirculo(c.id)}
              pageSize={10}
              columns={[
                { key: 'ordem', label: 'Círculo', align: 'left', render: (c) => <BadgeCirculo circulo={c.id} /> },
                { key: 'cidades', label: `Cidades (${anoBase})`, align: 'center', render: (c) => fmtInt(c.cidades) },
                { key: 'cidadesAgora', label: `Cidades (${anoComp})`, align: 'center', render: (c) => <strong>{fmtInt(c.cidadesAgora)}</strong> },
                { key: 'vBase', label: `Votos ${anoBase}`, align: 'right', render: (c) => fmtInt(c.vBase) },
                { key: 'vComp', label: `Votos ${anoComp}`, align: 'right', render: (c) => <strong>{fmtInt(c.vComp)}</strong> },
                { key: 'delta', label: 'Variação', align: 'right', render: (c) => <DeltaVotos v={c.delta} pct={c.deltaPct} /> },
                { key: 'pctCresceram', label: '% Cresceram', align: 'center', render: (c) => fmtPct(c.pctCresceram, 0) },
                { key: 'diariasAgenda', label: 'Diárias (Ag.)', align: 'right', render: (c) => <strong className="text-amber-800">{fmtDec(c.diariasAgenda)}</strong> },
                { key: 'emendas', label: 'Emendas', align: 'right', render: (c) => fmtBRLCompact(c.emendas) },
                { key: 'roiAtual', label: `ROI (${anoComp})`, align: 'right', render: (c) => <strong className="text-teal-800">{c.roiAtual !== null ? fmtBRL(c.roiAtual) : '—'}</strong> },
                ...(dados.temBaseLeads
                  ? [{ key: 'leads', label: 'Leads', align: 'right', render: (c) => fmtInt(c.leads) }]
                  : []),
                { key: 'comDiretorio', label: 'PSOL', align: 'center', render: (c) => fmtInt(c.comDiretorio) },
              ]}
            />
          </div>
        </Bloco>
      )}

      {/* 4. Listas de ação prática */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {dados.destaques.germinaram && dados.destaques.germinaram.length > 0 &&
          listaAcao(
            'Germinou: Semeadura que rompeu 100 votos',
            'Cidades que partiram abaixo de 100 votos e subiram para Expansão',
            dados.destaques.germinaram,
            (r) => (
              <div>
                <strong className="text-teal-800">{fmtInt(r.vBase)} → {fmtInt(r.vComp)} votos</strong>
                <span className="block text-[11px] text-slate-600">
                  {fmtDec(r.diariasAgenda)} diárias • {r.emendas ? fmtBRLCompact(r.emendas) : 'sem emenda'}
                </span>
              </div>
            )
          )}

        {dados.destaques.viraramConsolidacao && dados.destaques.viraramConsolidacao.length > 0 &&
          listaAcao(
            'Floresceu: Expansão que virou Consolidação (>400)',
            'Cidades de Expansão que cruzaram 400 votos e viraram polos consolidados',
            dados.destaques.viraramConsolidacao,
            (r) => (
              <div>
                <strong className="text-amber-800">{fmtInt(r.vBase)} → {fmtInt(r.vComp)} votos</strong>
                <span className="block text-[11px]"><DeltaVotos v={r.delta} pct={r.deltaPct} /></span>
              </div>
            )
          )}

        {listaAcao(
          'Prioridade de visita: recebeu emenda, mas 0 agendas',
          'Cidades com recurso destinado onde vale agendar presença do mandato',
          dados.destaques.emendaSemVisita,
          (r) => (
            <div>
              <strong className="text-rose-700">{fmtBRLCompact(r.emendas)}</strong>
              <span className="block text-[11px] text-slate-600">{fmtInt(r.vComp)} votos</span>
            </div>
          )
        )}

        {listaAcao(
          'Base espontânea: muitos votos sem visita no período',
          'Cidades com boa votação onde o mandato ainda não esteve no recorte',
          dados.destaques.baseOrganica,
          (r) => (
            <div>
              <strong className="text-teal-800">{fmtInt(r.vComp)} votos</strong>
              <span className="block text-[11px]"><DeltaVotos v={r.delta} pct={r.deltaPct} /></span>
            </div>
          )
        )}

        {listaVotosSemDir.length > 0 &&
          listaAcao(
            'Organização partidária: maior votação sem diretório PSOL',
            'Cidades com base eleitoral relevante onde ainda não há diretório municipal no PSOL SC',
            listaVotosSemDir,
            (r) => (
              <div>
                <strong className="text-purple-900">{fmtInt(r.vComp)} votos</strong>
                <span className="block text-[11px]">
                  <DeltaVotos v={r.delta} pct={r.deltaPct} />
                  {dados.temBaseLeads && r.leads ? ` • ${fmtInt(r.leads)} leads` : ''}
                </span>
              </div>
            )
          )}

        {dados.temBaseLeads &&
          listaAcao(
            'Oportunidade de captação: votos sem nenhum lead cadastrado',
            'Cidades onde o mandato já tem voto, mas ainda não captou contatos na base',
            dados.destaques.votosSemLeads || [],
            (r) => (
              <div>
                <strong className="text-teal-800">{fmtInt(r.vComp)} votos</strong>
                <span className="block text-[11px]"><DeltaVotos v={r.delta} pct={r.deltaPct} /></span>
              </div>
            )
          )}

        {dados.temBaseLeads &&
          listaAcao(
            'Leads a ativar: têm contatos cadastrados, mas votos não subiram',
            'Cidades com base de leads onde vale acionar comunicação e mobilização local',
            dados.destaques.leadsSemCrescimento || [],
            (r) => (
              <div>
                <strong className="text-amber-800">{fmtInt(r.leads)} leads</strong>
                <span className="block text-[11px]"><DeltaVotos v={r.delta} pct={r.deltaPct} /></span>
              </div>
            )
          )}

        {listaAcao(
          'Pontos de atenção: teve atuação, mas votos não subiram',
          'Cidades com emenda ou visita onde os votos ficaram estáveis ou caíram',
          dados.destaques.atencaoQueda,
          (r) => (
            <div>
              <DeltaVotos v={r.delta} pct={r.deltaPct} />
              <span className="block text-[11px] text-slate-600">
                {fmtDec(r.diariasAgenda)} diárias • {r.emendas ? fmtBRLCompact(r.emendas) : 'sem emenda'}
              </span>
            </div>
          )
        )}
      </div>

      {/* 5. Presença da Equipe (Articuladores) */}
      <Bloco
        title={`Atuação da Equipe de Articuladores (${dados.resumoArticuladores.length})`}
        subtitle="Soma as agendas acompanhadas e as emendas articuladas com o desempenho eleitoral nas cidades de cada articulador. Clique no nome para abrir a Ficha."
      >
        <TabelaSimples
          rows={dados.resumoArticuladores}
          initialSort={{ key: 'agendas', dir: 'desc' }}
          onRowClick={(a) => openEntityFicha('articulador', a.nome)}
          pageSize={25}
          columns={[
            { key: 'nome', label: 'Articulador', align: 'left', render: (a) => <strong className="text-rose-700 hover:underline">{a.nome}</strong> },
            { key: 'municipios', label: 'Cidades', align: 'center', render: (a) => fmtInt(a.municipios) },
            { key: 'agendas', label: 'Agendas', align: 'right', render: (a) => <strong className="text-amber-800">{fmtInt(a.agendas)}</strong> },
            { key: 'horas', label: 'Horas', align: 'right', render: (a) => fmtHoras(a.horas) },
            { key: 'emendasQtd', label: 'Emendas', align: 'center', render: (a) => a.emendasQtd || '—' },
            { key: 'emendas', label: 'Valor Destinado', align: 'right', render: (a) => (a.emendas ? fmtBRLCompact(a.emendas) : '—') },
            ...(dados.temBaseLeads
              ? [{ key: 'leads', label: 'Leads nas cidades', align: 'right', render: (a) => (a.leads ? <strong className="text-teal-700">{fmtInt(a.leads)}</strong> : '—') }]
              : []),
            { key: 'vComp', label: `Votos ${anoComp} nas cidades`, align: 'right', render: (a) => <strong>{fmtInt(a.vComp)}</strong> },
            { key: 'delta', label: 'Variação nas cidades', align: 'right', render: (a) => <DeltaVotos v={a.delta} pct={a.deltaPct} /> },
            { key: 'cresceram', label: 'Cidades que cresceram', align: 'center', render: (a) => `${a.cresceram} de ${a.municipios}` },
          ]}
        />
      </Bloco>

      {/* 6. Resumo por Região + Evolução Anual das Agendas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Bloco
          className="lg:col-span-8"
          title="Resumo por Região de Santa Catarina"
          subtitle="Clique em uma região para abrir sua Ficha Completa"
          right={
            <button
              onClick={() => irParaTela('municipios')}
              className="px-2.5 py-1 text-xs font-bold bg-white border border-slate-400 hover:bg-amber-200"
            >
              Ver tabela de todos os municípios →
            </button>
          }
        >
          <TabelaSimples
            rows={dados.resumoRegioes}
            initialSort={{ key: 'vComp', dir: 'desc' }}
            onRowClick={(g) => g.definida && openEntityFicha('regiao', g.nome)}
            pageSize={30}
            columns={[
              { key: 'nome', label: 'Região', align: 'left', render: (g) => <strong className={g.definida ? 'text-teal-800 hover:underline' : 'text-slate-400 italic'}>{g.nome}</strong> },
              { key: 'munis', label: 'Cidades', align: 'center' },
              {
                key: 'comDiretorio', label: 'PSOL', align: 'center', title: 'Diretórios municipais do PSOL na região',
                render: (g) => (g.comDiretorio ? <strong className="text-purple-900">{g.comDiretorio}</strong> : <span className="text-slate-300">0</span>),
              },
              { key: 'diariasAgenda', label: 'Diárias', align: 'right', render: (g) => (g.diariasAgenda ? <strong className="text-amber-800">{fmtDec(g.diariasAgenda)}</strong> : <span className="text-slate-300">0</span>) },
              { key: 'agendas', label: 'Agendas', align: 'right', render: (g) => fmtInt(g.agendas) },
              { key: 'emendas', label: 'Emendas', align: 'right', render: (g) => (g.emendas ? fmtBRLCompact(g.emendas) : '—') },
              { key: 'roiAtual', label: 'ROI (R$/voto)', align: 'right', render: (g) => (g.roiAtual !== null ? fmtBRL(g.roiAtual) : '—') },
              ...(dados.temBaseLeads
                ? [{ key: 'leads', label: 'Leads', align: 'right', render: (g) => (g.leads ? <strong className="text-teal-700">{fmtInt(g.leads)}</strong> : '—') }]
                : []),
              ...(dados.temBaseMobilizacao
                ? [{ key: 'mobilizacao', label: 'Mobilização', align: 'right', render: (g) => (g.mobilizacao ? <strong className="text-amber-800">{fmtInt(g.mobilizacao)}</strong> : '—') }]
                : []),
              { key: 'vComp', label: `Votos ${anoComp}`, align: 'right', render: (g) => <strong>{fmtInt(g.vComp)}</strong> },
              { key: 'delta', label: 'Variação', align: 'right', render: (g) => <DeltaVotos v={g.delta} pct={g.deltaPct} /> },
            ]}
          />
        </Bloco>

        <Bloco className="lg:col-span-4" title="Evolução das Agendas por Ano" subtitle="Total de agendas políticas no recorte">
          <BarrasAnuais itens={dados.evolucaoAgendas} cor="bg-teal-700" />
          <div className="px-3.5 py-2.5 border-t border-slate-200 bg-slate-50 flex flex-wrap justify-between gap-2 text-xs">
            <button onClick={() => irParaTela('emendas')} className="font-bold text-rose-700 hover:underline">
              Emendas ({fmtInt(dados.emendasFiltradas.length)}) →
            </button>
            <button onClick={() => irParaTela('agendas')} className="font-bold text-amber-800 hover:underline">
              Agendas ({fmtInt(dados.agendasFiltradas.length)}) →
            </button>
            {dados.temBaseLeads && (
              <button onClick={() => irParaTela('leads')} className="font-bold text-teal-700 hover:underline">
                Leads ({fmtInt(R.leadsTotal)}) →
              </button>
            )}
            {dados.temBaseTrafego && (
              <button onClick={() => irParaTela('trafego')} className="font-bold text-teal-800 hover:underline">
                Tráfego Online →
              </button>
            )}
          </div>
        </Bloco>
      </div>
    </div>
  );
}

/* ==========================================================================
   TELA 2: MUNICÍPIOS (VOTOS + CÍRCULOS + DIÁRIAS + ROI + EMENDAS + LEADS + PSOL)
   ========================================================================== */
export function MunicipiosUnificadosView({ dados, eleitoral, openEntityFicha, exportRows }) {
  const [mostrarTodasEleicoes, setMostrarTodasEleicoes] = useState(false);

  if (!dados || !eleitoral) {
    return <div className="p-8 text-center text-sm text-slate-500">Carregando municípios...</div>;
  }

  const anoBase = dados.elBase ? dados.elBase.ano : '';
  const anoComp = dados.elComp ? dados.elComp.ano : '';
  const temAssoc = dados.cidadesFiltradas.some((r) => r.associacao);

  const colunas = [
    { key: 'nome', label: 'Município', align: 'left', render: (r) => <strong className="text-teal-800 hover:underline">{r.nome}</strong> },
    { key: 'regiao', label: 'Região', align: 'left', render: (r) => r.regiao || <span className="text-slate-300">—</span> },
    {
      key: 'circuloOrdem', label: `Círculo (${anoBase})`, align: 'left',
      render: (r) => <BadgeCirculo circulo={r.circulo} manual={r.circuloManual} />,
    },
    {
      key: 'evolucaoCirculo', label: 'Evolução Estratégia', align: 'left',
      sortValue: (r) => (EVOLUCAO_CIRCULO[r.evolucaoCirculo] ? EVOLUCAO_CIRCULO[r.evolucaoCirculo].label : ''),
      render: (r) => <BadgeEvolucaoCirculo evolucao={r.evolucaoCirculo} />,
    },
    {
      key: 'psol', label: 'PSOL', align: 'center', title: 'Diretório Municipal do PSOL',
      sortValue: (r) => (obterDirCidade(r) ? 1 : 0),
      render: (r) => {
        const dir = obterDirCidade(r);
        return dir ? (
          <span
            className="inline-flex items-center px-1.5 py-0.5 bg-purple-100 text-purple-900 border border-purple-300 text-[10px] font-bold uppercase"
            title={`Diretório PSOL — ${dir.responsavel} (${dir.contato})`}
          >
            Sim
          </span>
        ) : (
          <span className="text-slate-300">—</span>
        );
      },
    },
  ];
  if (temAssoc) {
    colunas.push({
      key: 'associacao', label: 'Associação', align: 'left',
      render: (r) => (r.associacao ? r.associacao.split(' - ')[0] : <span className="text-slate-300">—</span>),
    });
  }

  if (mostrarTodasEleicoes) {
    eleitoral.eleicoes.forEach((el) => {
      colunas.push({
        key: `v_${el.key}`,
        label: `Votos ${el.ano}`,
        align: 'right',
        sortValue: (r) => (r.v[el.key] ? r.v[el.key].votos : null),
        render: (r) => (r.v[el.key] ? fmtInt(r.v[el.key].votos) : <span className="text-slate-300">—</span>),
      });
    });
  } else {
    colunas.push(
      { key: 'vBase', label: `Votos ${anoBase}`, align: 'right', render: (r) => fmtInt(r.vBase) },
      { key: 'vComp', label: `Votos ${anoComp}`, align: 'right', render: (r) => <strong>{fmtInt(r.vComp)}</strong> },
      { key: 'delta', label: 'Variação', align: 'right', render: (r) => <DeltaVotos v={r.delta} pct={r.deltaPct} /> },
      {
        key: 'evol', label: 'Evolução', align: 'left',
        sortValue: (r) => r.delta,
        render: (r) => <VotosEvolucao eleitoral={eleitoral} municipio={r.nome} />,
      }
    );
  }

  colunas.push(
    { key: 'diariasAgenda', label: 'Diárias (Ag.)', align: 'right', title: 'Diárias calculadas pela Agenda no período filtrado', render: (r) => (r.diariasAgenda ? <strong className="text-amber-800">{fmtDec(r.diariasAgenda)}</strong> : <span className="text-slate-300">0</span>) },
    { key: 'diariasPlanilha', label: 'Diárias (Plan.)', align: 'right', title: 'Diárias registradas na planilha DADOS GERAIS', render: (r) => (r.diariasPlanilha ? fmtDec(r.diariasPlanilha) : <span className="text-slate-300">—</span>) },
    { key: 'agendas', label: 'Agendas', align: 'right', render: (r) => (r.agendas ? fmtInt(r.agendas) : <span className="text-slate-300">0</span>) },
    { key: 'ultimaVisita', label: 'Última visita', align: 'center', render: (r) => (r.ultimaVisita ? fmtDataBr(r.ultimaVisita) : <span className="text-slate-300">—</span>) },
    ...(dados.temBaseLeads
      ? [{ key: 'leads', label: 'Leads', align: 'right', render: (r) => (r.leads ? <strong className="text-teal-700">{fmtInt(r.leads)}</strong> : <span className="text-slate-300">0</span>) }]
      : []),
    { key: 'emendasQtd', label: 'Emendas', align: 'center', render: (r) => r.emendasQtd || <span className="text-slate-300">—</span> },
    { key: 'emendas', label: 'Destinado', align: 'right', render: (r) => (r.emendas ? fmtBRL(r.emendas) : <span className="text-slate-300">—</span>) },
    { key: 'pago', label: 'Pago', align: 'right', render: (r) => (r.pago ? fmtBRL(r.pago) : <span className="text-slate-300">—</span>) },
    { key: 'roiAtual', label: `ROI (${anoComp})`, align: 'right', title: `Investimento em emendas dividido pelos votos de ${anoComp}`, render: (r) => (r.roiAtual !== null ? <strong className="text-teal-800">{fmtBRL(r.roiAtual)}</strong> : <span className="text-slate-300">—</span>) },
    { key: 'roiBase', label: `ROI (${anoBase})`, align: 'right', title: `Fórmula da planilha: emendas divididas pelos votos de ${anoBase}`, render: (r) => (r.roiBase !== null ? fmtBRL(r.roiBase) : <span className="text-slate-300">—</span>) },
    { key: 'resEmenda', label: 'Emendas × Votos', align: 'left', render: (r) => <BadgeRes resultado={r.resEmenda} /> },
    { key: 'resAgenda', label: 'Agendas × Votos', align: 'left', render: (r) => <BadgeAgenda resultado={r.resAgenda} /> },
    ...(dados.temBaseLeads
      ? [{ key: 'resLeads', label: 'Leads × Votos', align: 'left', render: (r) => <BadgeLeads resultado={r.resLeads} /> }]
      : []),
    ...(dados.temBaseMobilizacao
      ? [
          { key: 'mobilizacao', label: 'Mobilização', align: 'right', render: (r) => (r.mobilizacao ? <strong className="text-amber-800">{fmtInt(r.mobilizacao)}</strong> : <span className="text-slate-300">0</span>) },
          { key: 'resMob', label: 'Mobilização × Votos', align: 'left', render: (r) => <BadgeMobilizacao resultado={r.resMob} /> },
        ]
      : []),
    ...(dados.temBaseTrafego
      ? [
          { key: 'coberturaTrafego', label: 'Tráfego (Cob. RGI)', align: 'right', render: (r) => (r.semLeituraTrafego ? <span className="text-slate-300">&lt;1k</span> : <strong className="text-teal-800">{fmtPct(r.coberturaTrafego, 1)}</strong>) },
          { key: 'resTrafego', label: 'Tráfego × Votos', align: 'left', render: (r) => <BadgeTrafego resultado={r.resTrafego} /> },
        ]
      : []),
    {
      key: 'celId', label: 'Matriz 3×3', align: 'left',
      sortValue: (r) => r.fy * 10 + r.fx,
      render: (r) => (
        <span
          className="inline-block px-2 py-0.5 text-[10px] font-bold uppercase border border-slate-400/50"
          style={{ background: MATRIZ_3X3[r.celId].cor, color: MATRIZ_3X3[r.celId].texto }}
        >
          {MATRIZ_3X3[r.celId].curto}
        </span>
      ),
    }
  );

  const exportarCSV = () => {
    if (!exportRows) return;
    exportRows(
      dados.cidadesFiltradas.map((r) => {
        const dir = obterDirCidade(r);
        return {
          Município: r.nome,
          Região: r.regiao,
          [`Círculo Territorial (${anoBase})`]: CIRCULOS_TERRITORIAIS[r.circulo]?.label || '',
          [`Círculo Atual (${anoComp})`]: CIRCULOS_TERRITORIAIS[r.circuloAtual]?.label || '',
          'Evolução da Estratégia': EVOLUCAO_CIRCULO[r.evolucaoCirculo]?.label || '',
          'Estratégia Planilha': r.estrategiaPlanilha || '',
          'Diretório PSOL': dir ? 'Sim' : 'Não',
          'Responsável PSOL': dir ? dir.responsavel : '',
          'Contato PSOL': dir ? dir.contato : '',
          ...(temAssoc ? { Associação: r.associacao } : {}),
          [`Votos ${anoBase}`]: r.vBase,
          [`Votos ${anoComp}`]: r.vComp,
          'Variação de votos': r.delta,
          'Variação %': r.deltaPct === null ? '' : r.deltaPct.toFixed(1).replace('.', ','),
          'Evolução completa': textoEvolucaoMunicipio(eleitoral, r.nome),
          'Diárias (Agenda filtrada)': r.diariasAgenda.toFixed(1).replace('.', ','),
          'Dias visitados (Agenda)': r.diasVisitados,
          'Diárias (Planilha histórica)': r.diariasPlanilha.toFixed(1).replace('.', ','),
          Agendas: r.agendas,
          Horas: r.horas.toFixed(1).replace('.', ','),
          'Última visita': fmtDataBr(r.ultimaVisita),
          ...(dados.temBaseLeads ? { Leads: r.leads, 'Principal tema (Leads)': r.leadsTopTema } : {}),
          ...(dados.temBaseMobilizacao ? { 'Mobilização (ações/ativações)': r.mobilizacao, 'Mobilização × Votos': (RESULTADOS_MOBILIZACAO[r.resMob] || {}).label || '' } : {}),
          'Emendas (qtd)': r.emendasQtd,
          'Valor destinado': dinheiroCsv(r.emendas),
          'Valor pago': dinheiroCsv(r.pago),
          [`ROI R$/voto (${anoComp})`]: dinheiroCsv(r.roiAtual),
          [`ROI R$/voto (${anoBase})`]: dinheiroCsv(r.roiBase),
          'ROI R$/voto novo': dinheiroCsv(r.roiNovo),
          'Resultado Emendas': RESULTADOS_EMENDAS[r.resEmenda] ? RESULTADOS_EMENDAS[r.resEmenda].label : '',
          'Resultado Agendas': RESULTADOS_AGENDAS[r.resAgenda] ? RESULTADOS_AGENDAS[r.resAgenda].label : '',
          ...(dados.temBaseLeads ? { 'Resultado Leads': RESULTADOS_LEADS[r.resLeads] ? RESULTADOS_LEADS[r.resLeads].label : '' } : {}),
          ...(dados.temBaseTrafego ? {
            'RGI (BN3)': r.rgi || '',
            'Cobertura Digital RGI (%)': r.semLeituraTrafego ? '' : r.coberturaTrafego.toFixed(1).replace('.', ','),
            'Resultado Tráfego': RESULTADOS_TRAFEGO[r.resTrafego] ? RESULTADOS_TRAFEGO[r.resTrafego].label : '',
          } : {}),
          'Matriz 3x3': MATRIZ_3X3[r.celId].titulo,
          Articuladores: r.articuladores,
        };
      }),
      'tabulum_municipios_filtrados.csv'
    );
  };

  return (
    <div className="max-w-[98%] xl:max-w-[1600px] mx-auto px-3 sm:px-4 py-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold uppercase text-slate-900">
            Todos os Municípios ({fmtInt(dados.cidadesFiltradas.length)})
          </h2>
          <p className="text-xs text-slate-600">
            Círculos territoriais, votos, diárias, ROI político, PSOL, leads e emendas lado a lado. Exportações refletem os filtros ativos.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setMostrarTodasEleicoes((v) => !v)}
            className={`px-3 py-1.5 text-xs font-bold border ${
              mostrarTodasEleicoes ? 'bg-amber-600 text-white border-amber-800' : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-50'
            }`}
          >
            {mostrarTodasEleicoes ? 'Voltar à visão resumida' : 'Mostrar todas as eleições'}
          </button>
          <button onClick={exportarCSV} className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-amber-100">
            Baixar CSV ({fmtInt(dados.cidadesFiltradas.length)})
          </button>
          <button onClick={() => window.print()} className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-teal-700 hover:text-white">
            PDF
          </button>
        </div>
      </div>

      <Bloco title={`Quadro Municipal Completo (${fmtInt(dados.cidadesFiltradas.length)} cidades)`}>
        <TabelaSimples
          columns={colunas}
          rows={dados.cidadesFiltradas}
          initialSort={{ key: 'vComp', dir: 'desc' }}
          onRowClick={(r) => openEntityFicha('municipio', r.nome)}
          pageSize={150}
        />
      </Bloco>

      {dados.semMunEmendas.qtd > 0 && (
        <p className="text-xs text-slate-500">
          Observação: existem <strong>{fmtInt(dados.semMunEmendas.qtd)} emendas estaduais</strong> ({fmtBRL(dados.semMunEmendas.total)}) que não pertencem a um único município e por isso aparecem apenas na aba <strong>Emendas</strong>.
        </p>
      )}
    </div>
  );
}

/* ==========================================================================
   TELA 4: AGENDAS (BASE COMPLETA DAS AGENDAS FILTRADAS + DIÁRIAS)
   ========================================================================== */
export function AgendasListaView({ dados, openEntityFicha, exportRows }) {
  const [buscaInterna, setBuscaInterna] = useState('');

  const lista = useMemo(() => {
    const base = dados ? dados.agendasFiltradas : [];
    if (!buscaInterna.trim()) return base;
    const b = norm(buscaInterna);
    return base.filter(
      (e) => norm(e.titulo).includes(b) || e.norm.includes(b) || norm(e.classe).includes(b) || norm(e.articulador).includes(b)
    );
  }, [dados, buscaInterna]);

  if (!dados) return null;

  const totalHoras = lista.reduce((s, e) => s + e.horas, 0);
  const munisUnicos = new Set(lista.map((e) => e.norm).filter(Boolean)).size;
  const presenciais = lista.filter((e) => !e.online).length;

  const exportarCSV = () => {
    if (!exportRows) return;
    exportRows(
      lista.map((e) => ({
        Data: fmtDataBr(e.data),
        Classe: e.classe,
        Compromisso: e.titulo,
        Município: e.municipio,
        Articulador: e.articulador,
        'Duração (min)': e.duracao,
        Modalidade: e.online ? 'Online' : 'Presencial',
        Status: e.status,
      })),
      'tabulum_agendas_filtradas.csv'
    );
  };

  return (
    <div className="max-w-[98%] xl:max-w-[1600px] mx-auto px-3 sm:px-4 py-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold uppercase text-slate-900">
            Base Completa de Agendas ({fmtInt(lista.length)})
          </h2>
          <p className="text-xs text-slate-600">
            {fmtInt(presenciais)} presenciais • <strong>{fmtDec(dados.resumoGeral.diariasAgenda)} diárias</strong> •{' '}
            {fmtHoras(totalHoras)} acumuladas • {fmtInt(munisUnicos)} municípios
            {dados.dataIniEfetiva || dados.dataFimEfetiva
              ? ` • Período: ${fmtDataBr(dados.dataIniEfetiva)} a ${fmtDataBr(dados.dataFimEfetiva)}`
              : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={buscaInterna}
            onChange={(e) => setBuscaInterna(e.target.value)}
            placeholder="Filtrar compromisso, cidade ou pessoa..."
            className="px-3 py-1.5 text-xs bg-white border border-slate-300 w-64 focus:outline-none focus:border-teal-700"
          />
          <button onClick={exportarCSV} className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-amber-100">
            Baixar CSV ({fmtInt(lista.length)})
          </button>
          <button onClick={() => window.print()} className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-teal-700 hover:text-white">
            PDF
          </button>
        </div>
      </div>

      <Bloco title={`Compromissos no recorte (${fmtInt(lista.length)})`}>
        <TabelaSimples
          rows={lista}
          initialSort={{ key: 'data', dir: 'desc' }}
          pageSize={100}
          columns={[
            { key: 'data', label: 'Data', align: 'left', render: (e) => <strong className="text-slate-800">{fmtDataBr(e.data)}</strong> },
            { key: 'classe', label: 'Tipo de agenda', align: 'left', render: (e) => <span className="text-[11px] font-bold uppercase text-slate-600">{e.classe}</span> },
            {
              key: 'titulo', label: 'Compromisso', align: 'left', nowrap: false,
              render: (e) => (
                <span>
                  {e.titulo}
                  {e.online && (
                    <span className="ml-1.5 px-1.5 py-0.5 bg-amber-100 border border-amber-300 text-[10px] font-bold uppercase text-amber-900">
                      Online
                    </span>
                  )}
                </span>
              ),
            },
            {
              key: 'municipio', label: 'Município', align: 'left',
              render: (e) =>
                e.municipio ? (
                  <button
                    onClick={(ev) => { ev.stopPropagation(); openEntityFicha('municipio', e.municipio); }}
                    className="font-bold text-teal-800 hover:underline"
                  >
                    {e.municipio}
                  </button>
                ) : (
                  <span className="text-slate-300">—</span>
                ),
            },
            {
              key: 'articulador', label: 'Articulador', align: 'left',
              render: (e) =>
                e.articulador ? (
                  <button
                    onClick={(ev) => { ev.stopPropagation(); openEntityFicha('articulador', e.articulador); }}
                    className="font-bold text-rose-700 hover:underline"
                  >
                    {e.articulador}
                  </button>
                ) : (
                  <span className="text-slate-300">—</span>
                ),
            },
            { key: 'duracao', label: 'Duração', align: 'right', render: (e) => (e.duracao ? `${e.duracao} min` : '—') },
            { key: 'status', label: 'Situação', align: 'center' },
          ]}
        />
      </Bloco>
    </div>
  );
}
