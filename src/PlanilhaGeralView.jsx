import React, { useState, useEffect, useMemo, useRef } from 'react';
import { norm } from './eleitoral.jsx';
import { DIRETORIO_POR_NORM } from './diretoriosPsol.jsx';
import {
  fmtInt, fmtDec, fmtBRL, fmtBRLCompact, fmtHoras, fmtPct, fmtSigned, fmtSignedPct, fmtDataBr, dinheiroCsv,
  RESULTADOS_EMENDAS, RESULTADOS_AGENDAS, RESULTADOS_LEADS,
  CIRCULOS_TERRITORIAIS, EVOLUCAO_CIRCULO, MATRIZ_3X3,
} from './motorUnificado.js';
import {
  calcularPainelFloripa, FILTROS_FLORIPA_PADRAO, RESULTADOS_MOBILIZACAO,
} from './motorFloripa.js';
import { calcularResumoInterior } from './mobilizacao.jsx';
import { calcularAnaliseMateriais, RESULTADOS_MATERIAIS } from './materiais.jsx';
import { resolverTema } from './motorTemas.js';

/* ==========================================================================
   TABULUM — Visão Geral (Painel Espelho Estilo Power BI / qBittorrent)
   Paleta oficial: Azul Esverdeado (teal), Carmesim (rose), Amarelo (amber)
   e neutros (slate). Roxo (purple) usado EXCLUSIVAMENTE para o PSOL.
   Recursos: Modo Resumo vs. Completo, Ver em Tela Cheia (Esc), arrastar
   colunas para reordenar, arrastar bordas para redimensionar, ordenação e CSV.
   ========================================================================== */

const STORAGE_LAYOUT_KEY = 'tabulum_visao_geral_layout_v1';

const GRUPOS_SC = [
  { id: 'territorio', label: 'Território & PSOL', corBg: 'bg-slate-800 text-white' },
  { id: 'estrategia', label: 'Estratégia', corBg: 'bg-amber-400 text-slate-950' },
  { id: 'eleicoes', label: 'Eleições (TSE)', corBg: 'bg-teal-800 text-white' },
  { id: 'emendas', label: 'Emendas & ROI', corBg: 'bg-rose-800 text-white' },
  { id: 'agendas', label: 'Agendas & Diárias', corBg: 'bg-amber-600 text-white' },
  { id: 'leads', label: 'Leads', corBg: 'bg-teal-700 text-white' },
  { id: 'mobilizacao', label: 'Mobilização', corBg: 'bg-rose-700 text-white' },
  { id: 'materiais', label: 'Materiais', corBg: 'bg-amber-300 text-slate-950' },
  { id: 'temas', label: 'Temas', corBg: 'bg-teal-900 text-amber-200' },
];

const GRUPOS_FLN = [
  { id: 'territorio', label: 'Território & Urnas', corBg: 'bg-slate-800 text-white' },
  { id: 'eleicoes', label: 'Eleições (TSE)', corBg: 'bg-teal-800 text-white' },
  { id: 'mobilizacao', label: 'Mobilização de Rua', corBg: 'bg-amber-600 text-white' },
  { id: 'materiais', label: 'Materiais', corBg: 'bg-amber-300 text-slate-950' },
  { id: 'agendas', label: 'Agendas', corBg: 'bg-slate-700 text-amber-200' },
  { id: 'leads', label: 'Leads', corBg: 'bg-teal-700 text-white' },
  { id: 'emendas', label: 'Emendas', corBg: 'bg-rose-800 text-white' },
];

const TODOS_GRUPOS_SC = GRUPOS_SC.map((g) => g.id);
const TODOS_GRUPOS_FLN = GRUPOS_FLN.map((g) => g.id);

const numCsv = (v, casas = 1) =>
  v === null || v === undefined || !Number.isFinite(Number(v)) ? '' : Number(v).toFixed(casas).replace('.', ',');

function lerLayoutSalvo() {
  try {
    const raw = localStorage.getItem(STORAGE_LAYOUT_KEY);
    return raw ? JSON.parse(raw) : { orders: {}, widths: {} };
  } catch (e) {
    return { orders: {}, widths: {} };
  }
}

function ordenarLista(lista, colunas, sort) {
  const col = colunas.find((c) => c.key === sort.key) || colunas[0];
  if (!col) return lista;
  const get = col.sortValue || ((r) => r[col.key]);
  return [...lista].sort((a, b) => {
    const va = get(a), vb = get(b);
    const na = va === null || va === undefined || va === '' || (typeof va === 'number' && Number.isNaN(va));
    const nb = vb === null || vb === undefined || vb === '' || (typeof vb === 'number' && Number.isNaN(vb));
    if (na && nb) return 0;
    if (na) return 1;
    if (nb) return -1;
    const cmp = typeof va === 'number' && typeof vb === 'number'
      ? va - vb
      : String(va).localeCompare(String(vb), 'pt-BR', { sensitivity: 'base', numeric: true });
    return sort.dir === 'asc' ? cmp : -cmp;
  });
}

/* ---------------- componentes e helpers de coluna (paleta 3 cores) -------- */
const DeltaCell = ({ v, pct }) => {
  if (v === null || v === undefined || !Number.isFinite(v)) return <span className="text-slate-300">—</span>;
  const cor = v > 0 ? 'text-teal-700' : v < 0 ? 'text-rose-700' : 'text-slate-500';
  return (
    <span className={`font-bold ${cor}`}>
      {fmtSigned(v)}
      {pct !== undefined && pct !== null && Number.isFinite(pct) && (
        <span className="font-medium text-[10px]"> ({fmtSignedPct(pct)})</span>
      )}
    </span>
  );
};

const Pill = ({ label, tom = 'slate', title = '' }) => {
  const tons = {
    teal: 'bg-teal-700 text-white',
    tealSoft: 'bg-teal-200 text-teal-950 border border-teal-500',
    crimson: 'bg-rose-800 text-white',
    crimsonSoft: 'bg-rose-200 text-rose-950 border border-rose-300',
    amber: 'bg-amber-400 text-slate-950',
    psol: 'bg-purple-100 text-purple-900 border border-purple-400',
    slate: 'bg-slate-200 text-slate-700',
  };
  return (
    <span title={title} className={`inline-block px-1.5 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap ${tons[tom] || tons.slate}`}>
      {label}
    </span>
  );
};

const tomConv = (chave) => {
  const k = String(chave || '').toLowerCase();
  if (!k) return 'slate';
  if (k.includes('nao_converteu') || k.includes('nao_cresceu') || k.includes('_caiu')) return 'crimson';
  if (k === 'organico' || k.startsWith('cresceu_sem_')) return 'tealSoft';
  if (k.includes('pouco') || k === 'cresceu') return 'amber';
  if (k === 'converteu' || k.endsWith('_cresceu')) return 'teal';
  if (k.startsWith('sem_')) return 'crimsonSoft';
  return 'slate';
};

const tomEvolucaoCirculo = (chave) => {
  const k = String(chave || '').toLowerCase();
  if (['floresceu', 'subiu_consolidacao', 'subiu_expansao', 'subiu'].includes(k)) return 'teal';
  if (['expandiu_raizes', 'germinou', 'manteve_cresceu'].includes(k)) return 'tealSoft';
  if (['manteve', 'estavel'].includes(k)) return 'amber';
  if (['atencao_estagnou', 'desceu', 'manteve_caiu', 'recuou'].includes(k)) return 'crimson';
  return 'crimsonSoft';
};

const colTxt = (key, group, label, width, opts = {}) => ({
  key, group, label, align: opts.align || 'left', width, resumo: Boolean(opts.resumo),
  csvValue: opts.csvValue || ((r) => r[key] || ''),
  render: (r) => {
    const v = opts.val ? opts.val(r) : r[key];
    return v ? <span className={opts.cls || ''}>{v}</span> : <span className="text-slate-300">—</span>;
  },
  ...opts,
});

const colInt = (key, group, label, width, opts = {}) => ({
  key, group, label, align: opts.align || 'right', width, resumo: Boolean(opts.resumo),
  csvValue: (r) => r[key] || 0,
  render: (r) => (r[key] ? <span className={opts.cls || ''}>{fmtInt(r[key])}</span> : <span className="text-slate-300">{opts.zero || '0'}</span>),
  renderTotal: opts.semTotal ? undefined : (t) => fmtInt(t[key] || 0),
});

const colBRL = (key, group, label, width, opts = {}) => ({
  key, group, label, align: 'right', width, resumo: Boolean(opts.resumo),
  csvValue: (r) => dinheiroCsv(r[key]),
  render: (r) => (r[key] ? <span className={opts.cls || ''}>{opts.full ? fmtBRL(r[key]) : fmtBRLCompact(r[key])}</span> : <span className="text-slate-300">—</span>),
  renderTotal: (t) => (t[key] !== null && t[key] !== undefined ? (opts.full ? fmtBRL(t[key]) : fmtBRLCompact(t[key])) : '—'),
});

const colConv = (key, group, label, dict, width = 132) => ({
  key, group, label, align: 'left', width,
  sortValue: (r) => dict[r[key]]?.label || '',
  csvValue: (r) => dict[r[key]]?.label || '',
  render: (r) => <Pill label={dict[r[key]]?.label || '—'} tom={tomConv(r[key])} />,
});

/* ==================== GRADE INTERATIVA ESTILO QBITTORRENT ================= */
function PlanilhaInterativa({
  gruposMeta, colunasBase, linhas, totaisRow, sort, onToggleSort, onRowPrimaryClick,
  colOrder, colWidths, onReorderCols, onResizeCol, onResetColWidth, telaCheia,
}) {
  const [dragKey, setDragKey] = useState(null);
  const [overKey, setOverKey] = useState(null);
  const justResizedRef = useRef(false);

  const colunas = useMemo(() => {
    const frozen = colunasBase.filter((c) => c.frozen);
    const movable = colunasBase.filter((c) => !c.frozen);
    if (!colOrder?.length) return [...frozen, ...movable];
    const rank = new Map(colOrder.map((k, i) => [k, i]));
    return [...frozen, ...[...movable].sort((a, b) => (rank.has(a.key) ? rank.get(a.key) : 9999) - (rank.has(b.key) ? rank.get(b.key) : 9999))];
  }, [colunasBase, colOrder]);

  const faixasGrupo = useMemo(() => {
    const out = [];
    const metaPorId = new Map(gruposMeta.map((g) => [g.id, g]));
    colunas.forEach((col) => {
      const last = out[out.length - 1];
      if (last && last.id === col.group && Boolean(last.frozen) === Boolean(col.frozen)) {
        last.span += 1;
      } else {
        const meta = metaPorId.get(col.group) || { id: col.group, label: col.group, corBg: 'bg-slate-800 text-white' };
        out.push({ id: col.group, label: meta.label, corBg: meta.corBg, span: 1, frozen: Boolean(col.frozen) });
      }
    });
    return out;
  }, [colunas, gruposMeta]);

  const getWidth = (c) => colWidths[c.key] || c.width || 110;
  const totalWidth = useMemo(() => colunas.reduce((s, c) => s + getWidth(c), 0), [colunas, colWidths]);

  const iniciarResize = (e, colKey, larguraInicial) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    let moved = false;
    const onMove = (ev) => {
      const delta = ev.clientX - startX;
      if (Math.abs(delta) > 2) moved = true;
      onResizeCol(colKey, Math.max(66, Math.min(560, Math.round(larguraInicial + delta))));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      if (moved) {
        justResizedRef.current = true;
        setTimeout(() => { justResizedRef.current = false; }, 120);
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleDropOn = (targetKey) => {
    if (!dragKey || dragKey === targetKey) { setDragKey(null); setOverKey(null); return; }
    const moveis = colunas.filter((c) => !c.frozen).map((c) => c.key);
    const fromIdx = moveis.indexOf(dragKey);
    const toIdx = moveis.indexOf(targetKey);
    if (fromIdx !== -1 && toIdx !== -1) {
      moveis.splice(fromIdx, 1);
      moveis.splice(toIdx, 0, dragKey);
      onReorderCols(moveis);
    }
    setDragKey(null);
    setOverKey(null);
  };

  const al = (a) => (a === 'right' ? 'text-right' : a === 'center' ? 'text-center' : 'text-left');

  return (
    <div className={`bg-white border-2 border-slate-800 shadow-xs flex flex-col overflow-hidden ${telaCheia ? 'flex-1 min-h-0' : ''}`}>
      <div className={`${telaCheia ? 'flex-1 min-h-0' : 'max-h-[66vh]'} overflow-auto relative`}>
        <table className="border-collapse table-fixed" style={{ width: totalWidth, minWidth: '100%' }}>
          <colgroup>
            {colunas.map((c) => <col key={c.key} style={{ width: `${getWidth(c)}px` }} />)}
          </colgroup>

          <thead>
            <tr>
              {faixasGrupo.map((fg, idx) => (
                <th
                  key={`${fg.id}-${idx}`}
                  colSpan={fg.span}
                  className={`h-[26px] sticky top-0 ${fg.frozen ? 'left-0 z-30 border-r-2 border-r-slate-500' : 'z-20 border-r border-slate-600'} px-2 text-[10px] font-extrabold uppercase tracking-wider border-b border-slate-600 whitespace-nowrap overflow-hidden text-ellipsis text-left ${fg.corBg}`}
                >
                  {fg.label}
                </th>
              ))}
            </tr>

            <tr className="bg-amber-100 text-slate-900">
              {colunas.map((c) => {
                const ativo = sort.key === c.key;
                const w = getWidth(c);
                const alvoDrop = overKey === c.key && dragKey && dragKey !== c.key;
                return (
                  <th
                    key={c.key}
                    draggable={!c.frozen}
                    onDragStart={(e) => { if (!c.frozen) { setDragKey(c.key); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.key); } }}
                    onDragOver={(e) => { if (!c.frozen && dragKey) { e.preventDefault(); if (overKey !== c.key) setOverKey(c.key); } }}
                    onDragLeave={() => { if (overKey === c.key) setOverKey(null); }}
                    onDrop={(e) => { e.preventDefault(); if (!c.frozen) handleDropOn(c.key); }}
                    onDragEnd={() => { setDragKey(null); setOverKey(null); }}
                    onClick={() => { if (!justResizedRef.current) onToggleSort(c.key); }}
                    title={`${c.title || c.label} • Clique para ordenar${c.frozen ? '' : ' • Arraste o título para mover'} • Arraste a borda direita para redimensionar`}
                    className={`sticky top-[26px] relative group select-none border-b-2 border-b-slate-500 px-2 py-2 text-[10px] font-extrabold uppercase transition-colors ${
                      c.frozen
                        ? 'left-0 z-30 bg-amber-200 border-r-2 border-r-slate-500 cursor-pointer'
                        : 'z-20 bg-amber-100 border-r border-slate-300 cursor-grab active:cursor-grabbing hover:bg-amber-200/80'
                    } ${dragKey === c.key ? 'opacity-40' : ''} ${alvoDrop ? 'border-l-4 border-l-rose-700 bg-rose-50' : ''} ${al(c.align)}`}
                  >
                    <div className={`flex items-center gap-1 overflow-hidden ${c.align === 'right' ? 'justify-end' : c.align === 'center' ? 'justify-center' : 'justify-between'}`}>
                      <span className="truncate flex items-center gap-1">
                        {!c.frozen && <span className="text-slate-400 group-hover:text-slate-700 text-[9px]">⋮⋮</span>}
                        <span className="truncate">{c.label}</span>
                      </span>
                      <span className={`flex-shrink-0 ${ativo ? 'text-teal-800 font-black' : 'text-slate-400 text-[9px]'}`}>
                        {ativo ? (sort.dir === 'asc' ? '▲' : '▼') : '⇅'}
                      </span>
                    </div>
                    <div
                      onMouseDown={(e) => iniciarResize(e, c.key, w)}
                      onDoubleClick={(e) => { e.stopPropagation(); onResetColWidth(c.key); }}
                      onClick={(e) => e.stopPropagation()}
                      title="Arraste para redimensionar • Duplo clique para restaurar largura"
                      className="absolute top-0 right-0 h-full w-[6px] cursor-col-resize hover:bg-teal-700/70 z-40"
                    />
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200">
            {totaisRow && (
              <tr className="bg-teal-50 border-b-2 border-b-slate-400 font-extrabold text-slate-900 text-xs">
                {colunas.map((c) => (
                  <td
                    key={`tot-${c.key}`}
                    className={`px-2 py-1.5 overflow-hidden text-ellipsis whitespace-nowrap ${al(c.align)} ${
                      c.frozen ? 'sticky left-0 z-10 bg-teal-100 border-r-2 border-r-slate-500 uppercase text-teal-950' : 'border-r border-slate-200'
                    }`}
                  >
                    {c.renderTotal ? c.renderTotal(totaisRow) : (totaisRow[c.key] !== undefined ? totaisRow[c.key] : '')}
                  </td>
                ))}
              </tr>
            )}

            {linhas.map((row, idx) => {
              const zebra = idx % 2 === 1 ? 'bg-slate-50/80' : 'bg-white';
              const zebraFrozen = idx % 2 === 1 ? 'bg-slate-100' : 'bg-white';
              return (
                <tr key={row.norm || row.id || idx} className={`${zebra} hover:bg-amber-50/80 transition-colors text-xs`}>
                  {colunas.map((c) => (
                    <td
                      key={c.key}
                      onClick={c.frozen && onRowPrimaryClick ? () => onRowPrimaryClick(row) : undefined}
                      title={c.frozen && onRowPrimaryClick ? `${row.nome} — clique para abrir a Ficha Completa` : (c.csvValue ? String(c.csvValue(row) || '') : undefined)}
                      className={`px-2 py-1.5 overflow-hidden text-ellipsis whitespace-nowrap ${al(c.align)} ${
                        c.frozen
                          ? `sticky left-0 z-10 ${zebraFrozen} border-r-2 border-r-slate-400 font-extrabold text-teal-900 ${onRowPrimaryClick ? 'hover:bg-amber-100 cursor-pointer' : ''}`
                          : 'border-r border-slate-200 text-slate-800'
                      }`}
                    >
                      {c.render ? c.render(row) : (row[c.key] ?? '—')}
                    </td>
                  ))}
                </tr>
              );
            })}

            {linhas.length === 0 && (
              <tr>
                <td colSpan={colunas.length} className="py-10 text-center text-xs font-bold uppercase text-slate-400">
                  Nenhuma linha encontrada com os filtros atuais.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="bg-slate-100 border-t border-slate-300 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 print:hidden">
        <span><strong>{fmtInt(linhas.length)}</strong> linhas × <strong>{fmtInt(colunas.length)}</strong> colunas</span>
        <span>Clique no título para ordenar • Arraste o título (⋮⋮) para mover colunas • Arraste a borda direita para redimensionar</span>
      </div>
    </div>
  );
}

/* =========================== COMPONENTE PRINCIPAL ========================= */
export function PlanilhaGeralView({
  dadosBase, eleitoral, agenda, leads, emendasTodas = [], mobilizacao, materiais,
  floripaData, openEntityFicha, recarregarTudo, atualizando = false, exportRows,
}) {
  const [escala, setEscala] = useState('sc');
  const [nivelFloripa, setNivelFloripa] = useState('bairro');
  const [modoDetalhe, setModoDetalhe] = useState('resumo'); // 'resumo' | 'completo'
  const [telaCheia, setTelaCheia] = useState(false);

  const [gruposSC, setGruposSC] = useState(TODOS_GRUPOS_SC);
  const [gruposFln, setGruposFln] = useState(TODOS_GRUPOS_FLN);
  const [sortSC, setSortSC] = useState({ key: 'vComp', dir: 'desc' });
  const [sortFln, setSortFln] = useState({ key: 'vComp', dir: 'desc' });
  const [layout, setLayout] = useState(lerLayoutSalvo);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_LAYOUT_KEY, JSON.stringify(layout)); } catch (e) {}
  }, [layout]);

  useEffect(() => {
    if (!telaCheia) return;
    const onKey = (e) => { if (e.key === 'Escape') setTelaCheia(false); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [telaCheia]);

  const [filtrosSC, setFiltrosSCState] = useState({
    busca: '', regiao: '', associacao: '', articulador: '', circulo: '', psol: 'todos',
    soInterior: false, soComEmenda: false, soComAgenda: false, soComMob: false, soComMaterial: false, soComLeads: false,
  });
  const setFiltrosSC = (p) => setFiltrosSCState((prev) => ({ ...prev, ...p }));

  const [filtrosFln, setFiltrosFlnState] = useState({
    busca: '', regiao: '', distrito: '', zona: '', ocultarAlesc: true,
    soComUrna: false, soComMob: false, soComMaterial: false, soComLeads: false, soComEmenda: false,
  });
  const setFiltrosFln = (p) => setFiltrosFlnState((prev) => ({ ...prev, ...p }));

  /* --------------------- 1) CONSOLIDAÇÃO ESTADUAL (SC) -------------------- */
  const dadosMobInt = useMemo(
    () => calcularResumoInterior({ mobilizacao, leads, eleitoral, emendasTodas, agenda, filtros: {} }),
    [mobilizacao, leads, eleitoral, emendasTodas, agenda]
  );

  const dadosMatSC = useMemo(
    () => calcularAnaliseMateriais({ materiais, mobilizacao, eleitoral, leads, emendasTodas, filtros: { status: 'ENVIADO', escopo: 'todos' } }),
    [materiais, mobilizacao, eleitoral, leads, emendasTodas]
  );

  const temasPorMun = useMemo(() => {
    const mapa = new Map();
    const somar = (kMun, rawTema, peso) => {
      if (!kMun || !rawTema) return;
      const t = resolverTema(rawTema);
      if (!t) return;
      let rec = mapa.get(kMun);
      if (!rec) { rec = { classes: new Map(), subs: new Map() }; mapa.set(kMun, rec); }
      rec.classes.set(t.classeCurto, (rec.classes.get(t.classeCurto) || 0) + peso);
      rec.subs.set(t.subclasse, (rec.subs.get(t.subclasse) || 0) + peso);
    };
    (emendasTodas || []).forEach((e) => somar(norm(e['MUNICÍPIO']), e.TEMA, 3));
    (agenda?.eventos || []).forEach((ev) => { if (!ev.online && ev.norm) somar(ev.norm, ev.tema, 2); });
    (leads?.grupos || []).forEach((g) => { if (g.norm) somar(g.norm, g.tema, 1); });

    const out = new Map();
    mapa.forEach((rec, k) => {
      let temaClasse = '', maxCl = 0, temaSub = '', maxSub = 0;
      rec.classes.forEach((v, n) => { if (v > maxCl) { maxCl = v; temaClasse = n; } });
      rec.subs.forEach((v, n) => { if (v > maxSub) { maxSub = v; temaSub = n; } });
      out.set(k, { temaClasse, temaSub, temasQtd: rec.subs.size });
    });
    return out;
  }, [emendasTodas, agenda, leads]);

  const emendasArtPorMun = useMemo(() => {
    const m = new Map();
    (emendasTodas || []).forEach((e) => {
      const k = norm(e['MUNICÍPIO']), a = String(e.ARTICULADOR || '').trim();
      if (!k || !a) return;
      if (!m.has(k)) m.set(k, new Set());
      m.get(k).add(a);
    });
    return m;
  }, [emendasTodas]);

  const linhasSCBase = useMemo(() => {
    const cidades = dadosBase?.cidadesBase || [];
    const mobIntPorNorm = new Map((dadosMobInt?.porMunicipio || []).map((m) => [m.norm, m]));
    const matPorNorm = new Map((dadosMatSC?.porMunicipio || []).map((m) => [m.norm, m]));

    let flnBairrosMob = 0;
    if (mobilizacao?.acoes) {
      const setB = new Set();
      mobilizacao.acoes.forEach((a) => {
        if (!a.cancelado) (a.bairros || []).forEach((b) => { if (b && !norm(b).includes('FORADEFLORIANOPOLIS')) setB.add(norm(b)); });
      });
      flnBairrosMob = setB.size;
    }

    return cidades.map((r) => {
      const dir = r.diretorioPsol || DIRETORIO_POR_NORM.get(r.norm) || null;
      const mobInt = mobIntPorNorm.get(r.norm) || null;
      const mat = matPorNorm.get(r.norm) || null;
      const temaInfo = temasPorMun.get(r.norm) || null;
      const artEmSet = emendasArtPorMun.get(r.norm);
      const ehFln = r.norm === 'FLORIANOPOLIS';

      const mobAcoes = ehFln ? (mobilizacao?.totalRealizadas || 0) : (mobInt?.ativacoes || 0);
      const mobArticulador = ehFln ? (mobilizacao ? `${mobilizacao.equipes.length} equipes (Floripa)` : '') : (mobInt?.articuladores || '');
      const mobForma = ehFln ? (mobAcoes > 0 ? 'Estandes, banquinhas e cortejos' : '') : (mobInt?.formaPresenca || '');
      const mobBairrosQtd = ehFln ? flnBairrosMob : (mobInt?.bairrosQtd || 0);
      const mobBairrosTexto = ehFln ? (flnBairrosMob > 0 ? `${flnBairrosMob}/56 bairros REPLAN` : '') : (mobInt?.bairrosTexto || '');

      const todosArts = new Set();
      String(r.articuladores || '').split(',').forEach((x) => { if (x.trim()) todosArts.add(x.trim()); });
      if (artEmSet) artEmSet.forEach((x) => todosArts.add(x));
      if (mobInt?.articuladores) mobInt.articuladores.split(',').forEach((x) => { if (x.trim()) todosArts.add(x.trim()); });
      if (mat?.articuladores) mat.articuladores.split(',').forEach((x) => { if (x.trim()) todosArts.add(x.trim()); });

      return {
        ...r,
        associacaoSigla: r.associacao ? r.associacao.split(' - ')[0].trim() : '',
        temDiretorioPsol: Boolean(dir),
        psolResponsavel: dir ? dir.responsavel : '',
        saldoEmendas: Math.max((r.emendas || 0) - (r.pago || 0), 0),
        emendasArticuladores: artEmSet ? [...artEmSet].sort((a, b) => a.localeCompare(b, 'pt-BR')).join(', ') : '',
        mobAcoes, mobArticulador, mobForma, mobBairrosQtd, mobBairrosTexto,
        matPedidos: mat?.pedidosEnviados || 0,
        matUnidades: mat?.unidEnviadas || 0,
        matUnidPorVoto: mat && mat.unidPorVoto !== null ? mat.unidPorVoto : null,
        matResultado: mat?.resultado || 'sem_material',
        matUltimaData: mat?.ultimaData || '',
        matArticuladores: mat?.articuladores || '',
        temaClasse: temaInfo?.temaClasse || '',
        temaSub: temaInfo?.temaSub || '',
        temasQtd: temaInfo?.temasQtd || 0,
        todosArticuladores: [...todosArts],
      };
    });
  }, [dadosBase, dadosMobInt, dadosMatSC, mobilizacao, temasPorMun, emendasArtPorMun]);

  const opcoesSC = useMemo(() => ({
    regioes: [...new Set(linhasSCBase.map((r) => r.regiao).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    associacoes: [...new Set(linhasSCBase.map((r) => r.associacao).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    arts: [...new Set(linhasSCBase.flatMap((r) => r.todosArticuladores))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
  }), [linhasSCBase]);

  const linhasSCFiltradas = useMemo(() => {
    const bNorm = norm(filtrosSC.busca), fArtNorm = norm(filtrosSC.articulador);
    return linhasSCBase.filter((r) => {
      if (filtrosSC.soInterior && r.norm === 'FLORIANOPOLIS') return false;
      if (filtrosSC.regiao && r.regiao !== filtrosSC.regiao) return false;
      if (filtrosSC.associacao && r.associacao !== filtrosSC.associacao) return false;
      if (filtrosSC.circulo && r.circulo !== filtrosSC.circulo) return false;
      if (filtrosSC.psol === 'com' && !r.temDiretorioPsol) return false;
      if (filtrosSC.psol === 'sem' && r.temDiretorioPsol) return false;
      if (filtrosSC.soComEmenda && !(r.emendasQtd > 0)) return false;
      if (filtrosSC.soComAgenda && !(r.agendas > 0)) return false;
      if (filtrosSC.soComMob && !(r.mobAcoes > 0)) return false;
      if (filtrosSC.soComMaterial && !(r.matUnidades > 0)) return false;
      if (filtrosSC.soComLeads && !(r.leads > 0)) return false;
      if (fArtNorm && !r.todosArticuladores.some((a) => norm(a) === fArtNorm)) return false;
      if (bNorm && !norm(`${r.nome} ${r.regiao} ${r.associacao} ${r.psolResponsavel} ${r.articuladores} ${r.mobArticulador} ${r.mobBairrosTexto} ${r.matArticuladores} ${r.temaClasse} ${r.temaSub}`).includes(bNorm)) return false;
      return true;
    });
  }, [linhasSCBase, filtrosSC]);

  const anoBaseSC = dadosBase?.elBase?.ano || '2022';
  const anoCompSC = dadosBase?.elComp?.ano || '2026';
  const eleicoesSC = eleitoral?.eleicoes || [];

  const colunasSC = useMemo(() => {
    const ativas = new Set(gruposSC);
    const todas = [
      { key: 'nome', group: 'territorio', label: 'Município', align: 'left', frozen: true, width: 175, resumo: true, csvValue: (r) => r.nome, render: (r) => <span className="hover:underline">{r.nome}</span>, renderTotal: (t) => `TOTAL (${fmtInt(t.qtdLinhas)})` },
      colTxt('regiao', 'territorio', 'Região', 135, { resumo: true }),
      colTxt('associacaoSigla', 'territorio', 'Associação', 95, { csvValue: (r) => r.associacao }),
      { key: 'temDiretorioPsol', group: 'territorio', label: 'PSOL', align: 'center', width: 70, resumo: true, sortValue: (r) => (r.temDiretorioPsol ? 1 : 0), csvValue: (r) => (r.temDiretorioPsol ? 'Sim' : 'Não'), render: (r) => (r.temDiretorioPsol ? <Pill label="Sim" tom="psol" /> : <span className="text-slate-300">—</span>), renderTotal: (t) => fmtInt(t.comPsol) },
      colTxt('psolResponsavel', 'territorio', 'Resp. PSOL', 130),

      { key: 'circulo', group: 'estrategia', label: `Círculo ${anoBaseSC}`, align: 'left', width: 115, sortValue: (r) => CIRCULOS_TERRITORIAIS[r.circulo]?.ordem || 0, csvValue: (r) => CIRCULOS_TERRITORIAIS[r.circulo]?.label || '', render: (r) => <Pill label={CIRCULOS_TERRITORIAIS[r.circulo]?.curto || '—'} tom={r.circulo === 'consolidacao' ? 'teal' : r.circulo === 'expansao' ? 'amber' : 'crimsonSoft'} /> },
      { key: 'circuloAtual', group: 'estrategia', label: `Círculo ${anoCompSC}`, align: 'left', width: 115, resumo: true, sortValue: (r) => CIRCULOS_TERRITORIAIS[r.circuloAtual]?.ordem || 0, csvValue: (r) => CIRCULOS_TERRITORIAIS[r.circuloAtual]?.label || '', render: (r) => <Pill label={CIRCULOS_TERRITORIAIS[r.circuloAtual]?.curto || '—'} tom={r.circuloAtual === 'consolidacao' ? 'teal' : r.circuloAtual === 'expansao' ? 'amber' : 'crimsonSoft'} /> },
      { key: 'evolucaoCirculo', group: 'estrategia', label: 'Evolução Estrat.', align: 'left', width: 142, sortValue: (r) => EVOLUCAO_CIRCULO[r.evolucaoCirculo]?.label || '', csvValue: (r) => EVOLUCAO_CIRCULO[r.evolucaoCirculo]?.label || '', render: (r) => <Pill label={EVOLUCAO_CIRCULO[r.evolucaoCirculo]?.label || '—'} tom={tomEvolucaoCirculo(r.evolucaoCirculo)} /> },
      { key: 'celId', group: 'estrategia', label: 'Matriz 3×3', align: 'left', width: 118, sortValue: (r) => (r.fy || 0) * 10 + (r.fx || 0), csvValue: (r) => MATRIZ_3X3[r.celId]?.titulo || '', render: (r) => (MATRIZ_3X3[r.celId] ? <span title={MATRIZ_3X3[r.celId].desc} style={{ background: MATRIZ_3X3[r.celId].cor, color: MATRIZ_3X3[r.celId].texto }} className="inline-block px-1.5 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap border border-slate-400/50">{MATRIZ_3X3[r.celId].curto}</span> : '—') },

      ...eleicoesSC.map((el) => ({
        key: `v_${el.key}`, group: 'eleicoes', label: `Votos ${el.ano}`, title: el.label, align: 'right', width: 92,
        resumo: el.key === dadosBase?.baseKey || el.key === dadosBase?.compKey,
        sortValue: (r) => r.v?.[el.key]?.votos || 0,
        csvValue: (r) => r.v?.[el.key]?.votos || 0,
        render: (r) => {
          const val = r.v?.[el.key]?.votos || 0;
          return val > 0 ? <span className={el.key === dadosBase?.compKey ? 'font-extrabold text-teal-900' : ''}>{fmtInt(val)}</span> : <span className="text-slate-300">0</span>;
        },
        renderTotal: (t) => fmtInt(t.votosPorEleicao[el.key] || 0),
      })),
      { key: 'delta', group: 'eleicoes', label: `Var. (${anoBaseSC}→${anoCompSC})`, align: 'right', width: 108, resumo: true, csvValue: (r) => r.delta, render: (r) => <DeltaCell v={r.delta} />, renderTotal: (t) => <DeltaCell v={t.delta} /> },
      { key: 'deltaPct', group: 'eleicoes', label: 'Var. %', align: 'right', width: 86, resumo: true, csvValue: (r) => numCsv(r.deltaPct, 1), render: (r) => (r.deltaPct !== null ? <span className={`font-bold ${r.deltaPct > 0 ? 'text-teal-700' : r.deltaPct < 0 ? 'text-rose-700' : 'text-slate-500'}`}>{fmtSignedPct(r.deltaPct)}</span> : <span className="text-slate-300">—</span>), renderTotal: (t) => (t.deltaPct !== null ? fmtSignedPct(t.deltaPct) : '—') },

      colInt('emendasQtd', 'emendas', 'Emendas', 78, { align: 'center', cls: 'font-bold' }),
      colBRL('emendas', 'emendas', 'Emendas (R$)', 120, { resumo: true, cls: 'font-bold text-slate-900' }),
      colBRL('pago', 'emendas', 'Pago (R$)', 115, { cls: 'font-semibold text-teal-800' }),
      colBRL('saldoEmendas', 'emendas', 'A Pagar (R$)', 112, { cls: 'font-semibold text-rose-800' }),
      colBRL('roiAtual', 'emendas', `ROI ${anoCompSC}`, 102, { full: true, cls: 'font-bold text-teal-800' }),
      colBRL('roiNovo', 'emendas', 'ROI Voto Novo', 108, { full: true }),
      colConv('resEmenda', 'emendas', 'Conv. Emendas', RESULTADOS_EMENDAS),
      colTxt('emendasArticuladores', 'emendas', 'Artic. Emendas', 128),

      { key: 'diariasAgenda', group: 'agendas', label: 'Diárias', align: 'right', width: 82, resumo: true, csvValue: (r) => numCsv(r.diariasAgenda, 1), render: (r) => (r.diariasAgenda ? <strong className="text-amber-800">{fmtDec(r.diariasAgenda)}</strong> : <span className="text-slate-300">0</span>), renderTotal: (t) => fmtDec(t.diariasAgenda) },
      { key: 'diariasPlanilha', group: 'agendas', label: 'Diárias (Plan.)', align: 'right', width: 98, csvValue: (r) => numCsv(r.diariasPlanilha, 1), render: (r) => (r.diariasPlanilha ? fmtDec(r.diariasPlanilha) : <span className="text-slate-300">—</span>), renderTotal: (t) => fmtDec(t.diariasPlanilha) },
      colInt('agendas', 'agendas', 'Agendas', 80),
      { key: 'horas', group: 'agendas', label: 'Horas', align: 'right', width: 82, csvValue: (r) => numCsv(r.horas, 1), render: (r) => (r.horas ? fmtHoras(r.horas) : <span className="text-slate-300">—</span>), renderTotal: (t) => fmtHoras(t.horas) },
      colTxt('ultimaVisita', 'agendas', 'Última Visita', 100, { align: 'center', val: (r) => fmtDataBr(r.ultimaVisita), csvValue: (r) => fmtDataBr(r.ultimaVisita) }),
      colConv('resAgenda', 'agendas', 'Conv. Agendas', RESULTADOS_AGENDAS, 138),
      colTxt('articuladores', 'agendas', 'Articuladores', 132, { cls: 'font-semibold text-slate-700' }),

      colInt('leads', 'leads', 'Leads', 78, { resumo: true, cls: 'font-bold text-teal-700' }),
      colTxt('leadsTopTema', 'leads', 'Tema (Leads)', 160),
      colConv('resLeads', 'leads', 'Conv. Leads', RESULTADOS_LEADS),

      colInt('mobAcoes', 'mobilizacao', 'Mobilização', 94, { resumo: true, cls: 'font-bold text-amber-800' }),
      colTxt('mobArticulador', 'mobilizacao', 'Artic. Mob.', 120, { cls: 'font-semibold text-slate-700' }),
      colTxt('mobForma', 'mobilizacao', 'Forma Presença', 150),
      colInt('mobBairrosQtd', 'mobilizacao', 'Bairros Mob.', 90, { align: 'center', zero: '—' }),
      colTxt('mobBairrosTexto', 'mobilizacao', 'Lista de Bairros', 195),

      colInt('matPedidos', 'materiais', 'Ped. Env.', 78, { align: 'center' }),
      colInt('matUnidades', 'materiais', 'Materiais (un.)', 110, { resumo: true, cls: 'font-bold text-amber-800' }),
      { key: 'matUnidPorVoto', group: 'materiais', label: 'Unid./Voto', align: 'right', width: 86, csvValue: (r) => numCsv(r.matUnidPorVoto, 1), render: (r) => (r.matUnidPorVoto !== null ? fmtDec(r.matUnidPorVoto) : <span className="text-slate-300">—</span>), renderTotal: (t) => (t.matUnidPorVoto !== null ? fmtDec(t.matUnidPorVoto) : '—') },
      colConv('matResultado', 'materiais', 'Conv. Mat.', RESULTADOS_MATERIAIS, 126),
      colTxt('matUltimaData', 'materiais', 'Último Envio', 98, { align: 'center', val: (r) => fmtDataBr(r.matUltimaData), csvValue: (r) => fmtDataBr(r.matUltimaData) }),
      colTxt('matArticuladores', 'materiais', 'Artic. Mat.', 118),

      colTxt('temaClasse', 'temas', 'Tema Principal', 152, { resumo: true, cls: 'font-semibold text-teal-800' }),
      colTxt('temaSub', 'temas', 'Subtema', 162),
      colInt('temasQtd', 'temas', 'Qtd. Temas', 82, { align: 'center', semTotal: true }),
    ];

    return todas.filter((c) => c.frozen || (modoDetalhe === 'resumo' ? Boolean(c.resumo) : ativas.has(c.group)));
  }, [gruposSC, modoDetalhe, eleicoesSC, anoBaseSC, anoCompSC, dadosBase]);

  const linhasSCOrdenadas = useMemo(() => ordenarLista(linhasSCFiltradas, colunasSC, sortSC), [linhasSCFiltradas, colunasSC, sortSC]);

  const totaisSC = useMemo(() => {
    const votosPorEleicao = {};
    eleicoesSC.forEach((el) => { votosPorEleicao[el.key] = linhasSCOrdenadas.reduce((s, r) => s + (r.v?.[el.key]?.votos || 0), 0); });
    const vBase = linhasSCOrdenadas.reduce((s, r) => s + (r.vBase || 0), 0);
    const vComp = linhasSCOrdenadas.reduce((s, r) => s + (r.vComp || 0), 0);
    const delta = vComp - vBase;
    const emendas = linhasSCOrdenadas.reduce((s, r) => s + (r.emendas || 0), 0);
    const pago = linhasSCOrdenadas.reduce((s, r) => s + (r.pago || 0), 0);
    const matUnidades = linhasSCOrdenadas.reduce((s, r) => s + (r.matUnidades || 0), 0);
    const vCompComMat = linhasSCOrdenadas.filter((r) => r.matUnidades > 0).reduce((s, r) => s + (r.vComp || 0), 0);
    return {
      qtdLinhas: linhasSCOrdenadas.length,
      comPsol: linhasSCOrdenadas.filter((r) => r.temDiretorioPsol).length,
      votosPorEleicao, vBase, vComp, delta,
      deltaPct: vBase > 0 ? (delta / vBase) * 100 : null,
      emendasQtd: linhasSCOrdenadas.reduce((s, r) => s + (r.emendasQtd || 0), 0),
      emendas, pago, saldoEmendas: Math.max(emendas - pago, 0),
      roiAtual: vComp > 0 && emendas > 0 ? emendas / vComp : null,
      roiNovo: delta > 0 && emendas > 0 ? emendas / delta : null,
      diariasAgenda: linhasSCOrdenadas.reduce((s, r) => s + (r.diariasAgenda || 0), 0),
      diariasPlanilha: linhasSCOrdenadas.reduce((s, r) => s + (r.diariasPlanilha || 0), 0),
      agendas: linhasSCOrdenadas.reduce((s, r) => s + (r.agendas || 0), 0),
      horas: linhasSCOrdenadas.reduce((s, r) => s + (r.horas || 0), 0),
      leads: linhasSCOrdenadas.reduce((s, r) => s + (r.leads || 0), 0),
      mobAcoes: linhasSCOrdenadas.reduce((s, r) => s + (r.mobAcoes || 0), 0),
      mobBairrosQtd: linhasSCOrdenadas.reduce((s, r) => s + (r.mobBairrosQtd || 0), 0),
      matPedidos: linhasSCOrdenadas.reduce((s, r) => s + (r.matPedidos || 0), 0),
      matUnidades,
      matUnidPorVoto: matUnidades > 0 && vCompComMat > 0 ? matUnidades / vCompComMat : null,
    };
  }, [linhasSCOrdenadas, eleicoesSC]);

  /* --------------------- 2) CONSOLIDAÇÃO FLORIANÓPOLIS -------------------- */
  const painelFloripa = useMemo(
    () => calcularPainelFloripa({ floripaData, mobilizacao, agenda, leads, emendasTodas, filtros: { ...FILTROS_FLORIPA_PADRAO, ocultarAlesc: filtrosFln.ocultarAlesc } }),
    [floripaData, mobilizacao, agenda, leads, emendasTodas, filtrosFln.ocultarAlesc]
  );

  const matBairrosFloripaMap = useMemo(() => {
    const m = new Map();
    (dadosMatSC?.porBairroFloripa || []).forEach((b) => {
      const kb = norm(b.bairro);
      if (!kb) return;
      const cur = m.get(kb) || { pedidos: 0, unidades: 0 };
      cur.pedidos += b.pedidos || 0;
      cur.unidades += b.unidades || 0;
      m.set(kb, cur);
    });
    return m;
  }, [dadosMatSC]);

  const eleicoesFln = painelFloripa?.eleicoes || [];
  const anoBaseFln = painelFloripa?.elBase?.ano || '2022';
  const anoCompFln = painelFloripa?.elComp?.ano || '2026';

  const bairrosFlnEnriquecidos = useMemo(() => {
    if (!painelFloripa) return [];
    return painelFloripa.bairrosBase.map((b) => {
      const mat = matBairrosFloripaMap.get(b.norm) || { pedidos: 0, unidades: 0 };
      return { ...b, nome: b.bairro, matPedidos: mat.pedidos, matUnidades: mat.unidades, matUnidPorVoto: mat.unidades > 0 && b.vComp > 0 ? mat.unidades / b.vComp : null };
    });
  }, [painelFloripa, matBairrosFloripaMap]);

  const opcoesFln = useMemo(() => ({
    regioes: [...new Set(bairrosFlnEnriquecidos.map((b) => b.regiao).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    distritos: [...new Set(bairrosFlnEnriquecidos.map((b) => b.distrito).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    zonas: [...new Set(bairrosFlnEnriquecidos.flatMap((b) => (b.zonas || []).map(String)))].sort((a, b) => Number(a) - Number(b)),
  }), [bairrosFlnEnriquecidos]);

  const bairrosFlnFiltrados = useMemo(() => {
    const bNorm = norm(filtrosFln.busca);
    return bairrosFlnEnriquecidos.filter((b) => {
      if (filtrosFln.regiao && b.regiao !== filtrosFln.regiao) return false;
      if (filtrosFln.distrito && b.distrito !== filtrosFln.distrito) return false;
      if (filtrosFln.zona && !(b.zonas || []).map(String).includes(filtrosFln.zona)) return false;
      if (filtrosFln.soComUrna && !b.temUrna) return false;
      if (filtrosFln.soComMob && !(b.mobilizacao > 0)) return false;
      if (filtrosFln.soComMaterial && !(b.matUnidades > 0)) return false;
      if (filtrosFln.soComLeads && !(b.leads > 0)) return false;
      if (filtrosFln.soComEmenda && !(b.emendas > 0)) return false;
      if (bNorm && !norm(`${b.bairro} ${b.distrito} ${b.regiao} ${b.mobEquipes} ${b.leadsTopTema}`).includes(bNorm)) return false;
      return true;
    });
  }, [bairrosFlnEnriquecidos, filtrosFln]);

  const linhasFlnBase = useMemo(() => {
    if (nivelFloripa === 'bairro') return bairrosFlnFiltrados;
    const totalCapComp = bairrosFlnEnriquecidos.reduce((s, b) => s + (b.vComp || 0), 0);
    const map = new Map();
    bairrosFlnFiltrados.forEach((b) => {
      const chave = nivelFloripa === 'distrito' ? b.distrito : b.regiao;
      let g = map.get(chave);
      if (!g) {
        g = {
          norm: norm(chave), nome: chave, distrito: nivelFloripa === 'distrito' ? chave : '', regiao: b.regiao,
          bairrosQtd: 0, secoes: 0, zonasSet: new Set(), v: {}, vBase: 0, vComp: 0, cComp: 0,
          mobilizacao: 0, mobDias: 0, mobEquipesSet: new Set(), mobUltimaData: '',
          matPedidos: 0, matUnidades: 0, agendas: 0, agHoras: 0, agUltimaData: '', leads: 0, emendasQtd: 0, emendas: 0, pago: 0,
        };
        eleicoesFln.forEach((el) => { g.v[el.key] = { votos: 0, comp: 0 }; });
        map.set(chave, g);
      }
      g.bairrosQtd += 1; g.secoes += b.secoes || 0;
      (b.zonas || []).forEach((z) => g.zonasSet.add(String(z)));
      eleicoesFln.forEach((el) => { if (b.v?.[el.key]) { g.v[el.key].votos += b.v[el.key].votos || 0; g.v[el.key].comp += b.v[el.key].comp || 0; } });
      g.vBase += b.vBase || 0; g.vComp += b.vComp || 0; g.cComp += b.cComp || 0;
      g.mobilizacao += b.mobilizacao || 0; g.mobDias += b.mobDias || 0;
      String(b.mobEquipes || '').split(',').forEach((eq) => { if (eq.trim()) g.mobEquipesSet.add(eq.trim()); });
      if (b.mobUltimaData && (!g.mobUltimaData || b.mobUltimaData > g.mobUltimaData)) g.mobUltimaData = b.mobUltimaData;
      g.matPedidos += b.matPedidos || 0; g.matUnidades += b.matUnidades || 0;
      g.agendas += b.agendas || 0; g.agHoras += b.agHoras || 0;
      if (b.agUltimaData && (!g.agUltimaData || b.agUltimaData > g.agUltimaData)) g.agUltimaData = b.agUltimaData;
      g.leads += b.leads || 0; g.emendasQtd += b.emendasQtd || 0; g.emendas += b.emendas || 0; g.pago += b.pago || 0;
    });
    return [...map.values()].map((g) => {
      const delta = g.vComp - g.vBase;
      const zonasArr = [...g.zonasSet].sort((a, b) => Number(a) - Number(b));
      return {
        ...g,
        zonasLabel: zonasArr.length ? zonasArr.map((z) => `Z${z}`).join(', ') : '—',
        delta, deltaPct: g.vBase > 0 ? (delta / g.vBase) * 100 : null,
        pctComp: g.cComp > 0 ? (g.vComp / g.cComp) * 100 : null,
        shareCapital: totalCapComp > 0 ? (g.vComp / totalCapComp) * 100 : null,
        mobEquipesQtd: g.mobEquipesSet.size,
        mobEquipes: [...g.mobEquipesSet].sort((a, b) => a.localeCompare(b, 'pt-BR')).join(', '),
        matUnidPorVoto: g.matUnidades > 0 && g.vComp > 0 ? g.matUnidades / g.vComp : null,
        roiAtual: g.vComp > 0 && g.emendas > 0 ? g.emendas / g.vComp : null,
      };
    });
  }, [bairrosFlnFiltrados, bairrosFlnEnriquecidos, nivelFloripa, eleicoesFln]);

  const colunasFln = useMemo(() => {
    const ativas = new Set(gruposFln);
    const labelPrim = nivelFloripa === 'bairro' ? 'Bairro REPLAN' : nivelFloripa === 'distrito' ? 'Distrito' : 'Região Adm.';
    const todas = [
      { key: 'nome', group: 'territorio', label: labelPrim, align: 'left', frozen: true, width: 175, resumo: true, csvValue: (r) => r.nome, render: (r) => <strong>{r.nome}</strong>, renderTotal: (t) => `TOTAL (${fmtInt(t.qtdLinhas)})` },
      ...(nivelFloripa === 'bairro' ? [
        colTxt('distrito', 'territorio', 'Distrito', 142, { resumo: true }),
        colTxt('regiao', 'territorio', 'Região Adm.', 102, { resumo: true }),
        { key: 'ilha', group: 'territorio', label: 'Setor', align: 'center', width: 86, sortValue: (r) => (r.ilha ? 'Ilha' : 'Continente'), csvValue: (r) => (r.ilha ? 'Ilha' : 'Continente'), render: (r) => (r.ilha ? 'Ilha' : 'Continente') },
      ] : nivelFloripa === 'distrito' ? [
        colTxt('regiao', 'territorio', 'Região Adm.', 110, { resumo: true }),
        colInt('bairrosQtd', 'territorio', 'Bairros', 76, { align: 'center', resumo: true }),
      ] : [
        colInt('bairrosQtd', 'territorio', 'Bairros', 76, { align: 'center', resumo: true }),
      ]),
      colTxt('zonasLabel', 'territorio', 'Zonas', 86, { align: 'center' }),
      colInt('secoes', 'territorio', 'Seções', 76),

      ...eleicoesFln.map((el) => ({
        key: `v_${el.key}`, group: 'eleicoes', label: `Votos ${el.ano}`, title: el.label, align: 'right', width: 92,
        resumo: el.key === painelFloripa?.baseKey || el.key === painelFloripa?.compKey,
        sortValue: (r) => r.v?.[el.key]?.votos || 0,
        csvValue: (r) => r.v?.[el.key]?.votos || 0,
        render: (r) => {
          const val = r.v?.[el.key]?.votos || 0;
          return val > 0 ? <span className={el.key === painelFloripa?.compKey ? 'font-extrabold text-teal-900' : ''}>{fmtInt(val)}</span> : <span className="text-slate-300">0</span>;
        },
        renderTotal: (t) => fmtInt(t.votosPorEleicao[el.key] || 0),
      })),
      { key: 'delta', group: 'eleicoes', label: `Var. (${anoBaseFln}→${anoCompFln})`, align: 'right', width: 106, resumo: true, csvValue: (r) => r.delta, render: (r) => <DeltaCell v={r.delta} />, renderTotal: (t) => <DeltaCell v={t.delta} /> },
      { key: 'deltaPct', group: 'eleicoes', label: 'Var. %', align: 'right', width: 86, resumo: true, csvValue: (r) => numCsv(r.deltaPct, 1), render: (r) => (r.deltaPct !== null ? <span className={`font-bold ${r.deltaPct > 0 ? 'text-teal-700' : r.deltaPct < 0 ? 'text-rose-700' : 'text-slate-500'}`}>{fmtSignedPct(r.deltaPct)}</span> : <span className="text-slate-300">—</span>), renderTotal: (t) => (t.deltaPct !== null ? fmtSignedPct(t.deltaPct) : '—') },
      { key: 'pctComp', group: 'eleicoes', label: `% Comp. ${anoCompFln}`, align: 'right', width: 94, csvValue: (r) => numCsv(r.pctComp, 1), render: (r) => (r.pctComp !== null ? fmtPct(r.pctComp, 1) : <span className="text-slate-300">—</span>), renderTotal: (t) => (t.pctComp !== null ? fmtPct(t.pctComp, 1) : '—') },
      { key: 'shareCapital', group: 'eleicoes', label: '% Capital', align: 'right', width: 86, csvValue: (r) => numCsv(r.shareCapital, 1), render: (r) => (r.shareCapital !== null ? fmtPct(r.shareCapital, 1) : <span className="text-slate-300">—</span>), renderTotal: (t) => (t.shareCapital !== null ? fmtPct(t.shareCapital, 1) : '—') },

      colInt('mobilizacao', 'mobilizacao', 'Ações Rua', 90, { resumo: true, cls: 'font-bold text-amber-800' }),
      colInt('mobDias', 'mobilizacao', 'Dias Rua', 80, { align: 'center', zero: '—' }),
      colInt('mobEquipesQtd', 'mobilizacao', 'Equipes', 76, { align: 'center', zero: '—', semTotal: true }),
      colTxt('mobUltimaData', 'mobilizacao', 'Última Ação', 100, { align: 'center', val: (r) => fmtDataBr(r.mobUltimaData), csvValue: (r) => fmtDataBr(r.mobUltimaData) }),
      colTxt('mobEquipes', 'mobilizacao', 'Equipes Atuantes', 170),
      ...(nivelFloripa === 'bairro' ? [colConv('resMob', 'mobilizacao', 'Conv. Mob.', RESULTADOS_MOBILIZACAO, 145)] : []),

      colInt('matPedidos', 'materiais', 'Ped. Mat.', 80, { align: 'center' }),
      colInt('matUnidades', 'materiais', 'Materiais (un.)', 110, { resumo: true, cls: 'font-bold text-amber-800' }),
      { key: 'matUnidPorVoto', group: 'materiais', label: 'Unid./Voto', align: 'right', width: 86, csvValue: (r) => numCsv(r.matUnidPorVoto, 1), render: (r) => (r.matUnidPorVoto !== null ? fmtDec(r.matUnidPorVoto) : <span className="text-slate-300">—</span>) },

      colInt('agendas', 'agendas', 'Agendas', 82, { resumo: true }),
      { key: 'agHoras', group: 'agendas', label: 'Horas', align: 'right', width: 82, csvValue: (r) => numCsv(r.agHoras, 1), render: (r) => (r.agHoras ? fmtHoras(r.agHoras) : <span className="text-slate-300">—</span>), renderTotal: (t) => fmtHoras(t.agHoras) },
      colTxt('agUltimaData', 'agendas', 'Última Agenda', 102, { align: 'center', val: (r) => fmtDataBr(r.agUltimaData), csvValue: (r) => fmtDataBr(r.agUltimaData) }),

      colInt('leads', 'leads', 'Leads', 78, { resumo: true, cls: 'font-bold text-teal-700' }),
      ...(nivelFloripa === 'bairro' ? [colTxt('leadsTopTema', 'leads', 'Tema (Leads)', 160)] : []),

      colInt('emendasQtd', 'emendas', 'Emendas', 78, { align: 'center' }),
      colBRL('emendas', 'emendas', 'Emendas (R$)', 118, { resumo: true, cls: 'font-bold text-slate-900' }),
      colBRL('pago', 'emendas', 'Pago (R$)', 110, { cls: 'text-teal-800' }),
      colBRL('roiAtual', 'emendas', `ROI ${anoCompFln}`, 96, { full: true }),
    ];

    return todas.filter((c) => c.frozen || (modoDetalhe === 'resumo' ? Boolean(c.resumo) : ativas.has(c.group)));
  }, [gruposFln, modoDetalhe, nivelFloripa, eleicoesFln, anoBaseFln, anoCompFln, painelFloripa]);

  const linhasFlnOrdenadas = useMemo(() => ordenarLista(linhasFlnBase, colunasFln, sortFln), [linhasFlnBase, colunasFln, sortFln]);

  const totaisFln = useMemo(() => {
    const votosPorEleicao = {};
    eleicoesFln.forEach((el) => { votosPorEleicao[el.key] = linhasFlnOrdenadas.reduce((s, r) => s + (r.v?.[el.key]?.votos || 0), 0); });
    const vBase = linhasFlnOrdenadas.reduce((s, r) => s + (r.vBase || 0), 0);
    const vComp = linhasFlnOrdenadas.reduce((s, r) => s + (r.vComp || 0), 0);
    const cComp = linhasFlnOrdenadas.reduce((s, r) => s + (r.cComp || 0), 0);
    const totalCapComp = bairrosFlnEnriquecidos.reduce((s, b) => s + (b.vComp || 0), 0);
    const delta = vComp - vBase;
    const emendas = linhasFlnOrdenadas.reduce((s, r) => s + (r.emendas || 0), 0);
    return {
      qtdLinhas: linhasFlnOrdenadas.length,
      bairrosQtd: linhasFlnOrdenadas.reduce((s, r) => s + (r.bairrosQtd || 1), 0),
      secoes: linhasFlnOrdenadas.reduce((s, r) => s + (r.secoes || 0), 0),
      votosPorEleicao, vBase, vComp, delta,
      deltaPct: vBase > 0 ? (delta / vBase) * 100 : null,
      pctComp: cComp > 0 ? (vComp / cComp) * 100 : null,
      shareCapital: totalCapComp > 0 ? (vComp / totalCapComp) * 100 : null,
      mobilizacao: linhasFlnOrdenadas.reduce((s, r) => s + (r.mobilizacao || 0), 0),
      mobDias: linhasFlnOrdenadas.reduce((s, r) => s + (r.mobDias || 0), 0),
      matPedidos: linhasFlnOrdenadas.reduce((s, r) => s + (r.matPedidos || 0), 0),
      matUnidades: linhasFlnOrdenadas.reduce((s, r) => s + (r.matUnidades || 0), 0),
      agendas: linhasFlnOrdenadas.reduce((s, r) => s + (r.agendas || 0), 0),
      agHoras: linhasFlnOrdenadas.reduce((s, r) => s + (r.agHoras || 0), 0),
      leads: linhasFlnOrdenadas.reduce((s, r) => s + (r.leads || 0), 0),
      emendasQtd: linhasFlnOrdenadas.reduce((s, r) => s + (r.emendasQtd || 0), 0),
      emendas, pago: linhasFlnOrdenadas.reduce((s, r) => s + (r.pago || 0), 0),
      roiAtual: vComp > 0 && emendas > 0 ? emendas / vComp : null,
    };
  }, [linhasFlnOrdenadas, eleicoesFln, bairrosFlnEnriquecidos]);

  /* -------------------------- handlers de layout e CSV -------------------- */
  const viewId = escala === 'sc' ? `sc_${modoDetalhe}` : `fln_${nivelFloripa}_${modoDetalhe}`;
  const curOrder = layout.orders?.[viewId] || [];
  const curWidths = layout.widths?.[viewId] || {};
  const temLayoutCustom = curOrder.length > 0 || Object.keys(curWidths).length > 0;

  const setOrderAtual = (novaOrdem) => setLayout((prev) => ({ ...prev, orders: { ...(prev.orders || {}), [viewId]: novaOrdem } }));
  const setWidthAtual = (colKey, px) => setLayout((prev) => ({ ...prev, widths: { ...(prev.widths || {}), [viewId]: { ...((prev.widths || {})[viewId] || {}), [colKey]: px } } }));
  const resetColWidth = (colKey) => setLayout((prev) => {
    const atual = { ...((prev.widths || {})[viewId] || {}) };
    delete atual[colKey];
    return { ...prev, widths: { ...(prev.widths || {}), [viewId]: atual } };
  });
  const resetLayoutAtual = () => setLayout((prev) => {
    const orders = { ...(prev.orders || {}) }, widths = { ...(prev.widths || {}) };
    delete orders[viewId]; delete widths[viewId];
    return { orders, widths };
  });

  const toggleGrupo = (lista, setter, id) => {
    if (lista.includes(id)) { if (lista.length > 1) setter(lista.filter((x) => x !== id)); }
    else setter([...lista, id]);
  };

  const toggleSortSC = (key) => setSortSC((s) => (s.key === key ? { key, dir: s.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: key === 'nome' || key === 'regiao' ? 'asc' : 'desc' }));
  const toggleSortFln = (key) => setSortFln((s) => (s.key === key ? { key, dir: s.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: key === 'nome' || key === 'distrito' || key === 'regiao' ? 'asc' : 'desc' }));

  const exportarCSVAtivo = () => {
    if (!exportRows) return;
    const baseCols = escala === 'sc' ? colunasSC : colunasFln;
    const frozen = baseCols.filter((c) => c.frozen), movable = baseCols.filter((c) => !c.frozen);
    const rank = new Map(curOrder.map((k, i) => [k, i]));
    const colsOrdenadas = curOrder.length
      ? [...frozen, ...[...movable].sort((a, b) => (rank.has(a.key) ? rank.get(a.key) : 9999) - (rank.has(b.key) ? rank.get(b.key) : 9999))]
      : baseCols;
    const rows = escala === 'sc' ? linhasSCOrdenadas : linhasFlnOrdenadas;
    exportRows(
      rows.map((r) => {
        const obj = {};
        colsOrdenadas.forEach((c) => { const v = c.csvValue ? c.csvValue(r) : r[c.key]; obj[c.label] = v !== undefined && v !== null ? v : ''; });
        return obj;
      }),
      escala === 'sc' ? `tabulum_visao_geral_sc_${modoDetalhe}.csv` : `tabulum_visao_geral_florianopolis_${nivelFloripa}_${modoDetalhe}.csv`
    );
  };

  const temFiltroSC = Boolean(filtrosSC.busca || filtrosSC.regiao || filtrosSC.associacao || filtrosSC.articulador || filtrosSC.circulo || filtrosSC.psol !== 'todos' || filtrosSC.soInterior || filtrosSC.soComEmenda || filtrosSC.soComAgenda || filtrosSC.soComMob || filtrosSC.soComMaterial || filtrosSC.soComLeads);
  const limparFiltrosSC = () => setFiltrosSCState({ busca: '', regiao: '', associacao: '', articulador: '', circulo: '', psol: 'todos', soInterior: false, soComEmenda: false, soComAgenda: false, soComMob: false, soComMaterial: false, soComLeads: false });

  const temFiltroFln = Boolean(filtrosFln.busca || filtrosFln.regiao || filtrosFln.distrito || filtrosFln.zona || !filtrosFln.ocultarAlesc || filtrosFln.soComUrna || filtrosFln.soComMob || filtrosFln.soComMaterial || filtrosFln.soComLeads || filtrosFln.soComEmenda);
  const limparFiltrosFln = () => setFiltrosFlnState({ busca: '', regiao: '', distrito: '', zona: '', ocultarAlesc: true, soComUrna: false, soComMob: false, soComMaterial: false, soComLeads: false, soComEmenda: false });

  const T = escala === 'sc' ? totaisSC : totaisFln;
  const anoCompAtivo = escala === 'sc' ? anoCompSC : anoCompFln;
  const linhasCount = escala === 'sc' ? linhasSCOrdenadas.length : linhasFlnOrdenadas.length;
  const colsCount = escala === 'sc' ? colunasSC.length : colunasFln.length;

  return (
    <div className={telaCheia ? 'fixed inset-0 z-50 bg-[#f8fafc] flex flex-col p-3 gap-2.5 overflow-hidden' : 'max-w-[99%] mx-auto px-3 sm:px-4 py-4 space-y-3'}>
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 print:hidden">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-base sm:text-lg font-extrabold uppercase text-slate-900 tracking-tight">
              Visão Geral — Painel Consolidado do Mandato
            </h1>
            <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase bg-slate-900 text-amber-300">Somente-leitura</span>
          </div>
          {!telaCheia && (
            <p className="text-xs text-slate-600">
              Resumo unificado de todas as planilhas (Eleições, Estratégia, PSOL, Emendas, Agendas, Leads, Mobilização, Materiais e Temas). Arraste colunas, redimensione larguras, ordene ou baixe o recorte em CSV.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex border-2 border-slate-900 bg-white overflow-hidden">
            <button type="button" onClick={() => setEscala('sc')} className={`px-2.5 py-1.5 text-xs font-extrabold transition-colors ${escala === 'sc' ? 'bg-teal-800 text-white' : 'text-slate-700 hover:bg-amber-100'}`}>
              Santa Catarina ({fmtInt(linhasSCBase.length)})
            </button>
            <button type="button" onClick={() => setEscala('floripa')} className={`px-2.5 py-1.5 text-xs font-extrabold border-l border-slate-900 transition-colors ${escala === 'floripa' ? 'bg-teal-800 text-white' : 'text-slate-700 hover:bg-amber-100'}`}>
              Florianópolis (56 bairros)
            </button>
          </div>

          <div className="flex border-2 border-slate-900 bg-white overflow-hidden">
            <button type="button" onClick={() => setModoDetalhe('resumo')} title="Resumo do Resumo: apenas os indicadores essenciais de cada módulo" className={`px-2.5 py-1.5 text-xs font-extrabold transition-colors ${modoDetalhe === 'resumo' ? 'bg-amber-400 text-slate-950' : 'text-slate-700 hover:bg-amber-50'}`}>
              Resumo
            </button>
            <button type="button" onClick={() => setModoDetalhe('completo')} title="Modo Completo: todas as colunas de todas as planilhas" className={`px-2.5 py-1.5 text-xs font-extrabold border-l border-slate-900 transition-colors ${modoDetalhe === 'completo' ? 'bg-amber-400 text-slate-950' : 'text-slate-700 hover:bg-amber-50'}`}>
              Completo
            </button>
          </div>

          <button
            type="button"
            onClick={() => setTelaCheia((v) => !v)}
            className={`px-2.5 py-1.5 text-xs font-extrabold border transition-colors ${telaCheia ? 'bg-rose-700 text-white border-rose-900 hover:bg-rose-800' : 'bg-teal-700 text-white border-teal-900 hover:bg-teal-800'}`}
          >
            {telaCheia ? '✕ Sair da Tela Cheia (Esc)' : '⛶ Ver em Tela Cheia'}
          </button>

          {temLayoutCustom && (
            <button type="button" onClick={resetLayoutAtual} title="Restaurar ordem e larguras padrão" className="px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-300 text-rose-700 hover:bg-rose-50">
              Resetar Colunas
            </button>
          )}

          <button type="button" onClick={exportarCSVAtivo} className="px-3 py-1.5 text-xs font-extrabold bg-amber-300 text-slate-950 border border-slate-800 hover:bg-amber-400">
            Baixar CSV ({fmtInt(linhasCount)} × {fmtInt(colsCount)})
          </button>

          {!telaCheia && (
            <button type="button" onClick={() => window.print()} className="px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-teal-700 hover:text-white">
              PDF
            </button>
          )}
          {!telaCheia && recarregarTudo && (
            <button type="button" onClick={recarregarTudo} className="px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-amber-100">
              {atualizando ? 'Atualizando...' : 'Atualizar'}
            </button>
          )}
        </div>
      </div>

      {/* Faixa Executiva Estilo Power BI (KPIs do recorte) */}
      {!telaCheia && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <div className="bg-white border border-slate-300 border-t-4 border-t-teal-700 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Votos {anoCompAtivo}</p>
            <p className="text-lg font-extrabold text-teal-900">{fmtInt(T.vComp)}</p>
            <p className="text-[11px]"><DeltaCell v={T.delta} pct={T.deltaPct} /></p>
          </div>
          <div className="bg-white border border-slate-300 border-t-4 border-t-rose-700 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Emendas &amp; ROI</p>
            <p className="text-lg font-extrabold text-rose-800">{fmtBRLCompact(T.emendas)}</p>
            <p className="text-[11px] text-slate-600">{fmtInt(T.emendasQtd)} em. • {T.roiAtual !== null ? `${fmtBRL(T.roiAtual)}/voto` : '—'}</p>
          </div>
          <div className="bg-white border border-slate-300 border-t-4 border-t-amber-400 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">{escala === 'sc' ? 'Diárias & Agendas' : 'Agendas (Floripa)'}</p>
            <p className="text-lg font-extrabold text-amber-800">{escala === 'sc' ? `${fmtDec(T.diariasAgenda)} diárias` : `${fmtInt(T.agendas)} ag.`}</p>
            <p className="text-[11px] text-slate-600">{escala === 'sc' ? `${fmtInt(T.agendas)} agendas • ${fmtHoras(T.horas)}` : fmtHoras(T.agHoras)}</p>
          </div>
          <div className="bg-white border border-slate-300 border-t-4 border-t-amber-600 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Mobilização</p>
            <p className="text-lg font-extrabold text-amber-900">{fmtInt(escala === 'sc' ? T.mobAcoes : T.mobilizacao)} ações</p>
            <p className="text-[11px] text-slate-600">{escala === 'sc' ? `${fmtInt(T.mobBairrosQtd)} bairros mapeados` : `${fmtInt(T.mobDias)} dias de rua`}</p>
          </div>
          <div className="bg-white border border-slate-300 border-t-4 border-t-amber-500 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Materiais Enviados</p>
            <p className="text-lg font-extrabold text-amber-900">{fmtInt(T.matUnidades)} un.</p>
            <p className="text-[11px] text-slate-600">{fmtInt(T.matPedidos)} pedidos enviados</p>
          </div>
          <div className="bg-white border border-slate-300 border-t-4 border-t-teal-800 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Leads {escala === 'sc' ? '& PSOL' : '(Capital)'}</p>
            <p className="text-lg font-extrabold text-teal-800">{fmtInt(T.leads)} leads</p>
            <p className="text-[11px] text-slate-600">
              {escala === 'sc' ? <span className="text-purple-900 font-bold">{fmtInt(T.comPsol)} diretórios PSOL</span> : `${fmtInt(T.secoes)} seções eleitorais`}
            </p>
          </div>
        </div>
      )}

      {/* Grupos (Modo Completo) + Filtros */}
      <div className="bg-white border border-slate-300 p-2.5 space-y-2 print:hidden">
        {modoDetalhe === 'completo' && (
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-extrabold uppercase text-slate-600 mr-1">Grupos:</span>
              {(escala === 'sc' ? GRUPOS_SC : GRUPOS_FLN).map((g) => {
                const lista = escala === 'sc' ? gruposSC : gruposFln;
                const setter = escala === 'sc' ? setGruposSC : setGruposFln;
                const ativo = lista.includes(g.id);
                return (
                  <button key={g.id} type="button" onClick={() => toggleGrupo(lista, setter, g.id)} className={`px-2 py-0.5 text-[11px] font-bold border transition-colors ${ativo ? `${g.corBg} border-slate-900` : 'bg-slate-50 text-slate-500 border-slate-300 hover:bg-slate-100'}`}>
                    {ativo ? '✓ ' : '+ '}{g.label}
                  </button>
                );
              })}
            </div>
            <button type="button" onClick={() => (escala === 'sc' ? setGruposSC(TODOS_GRUPOS_SC) : setGruposFln(TODOS_GRUPOS_FLN))} className="text-[11px] font-bold text-teal-800 hover:underline">
              Marcar todos
            </button>
          </div>
        )}

        {escala === 'sc' ? (
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 text-xs">
              <input type="text" value={filtrosSC.busca} onChange={(e) => setFiltrosSC({ busca: e.target.value })} placeholder="Buscar cidade, articulador, bairro, tema..." className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 focus:outline-none focus:border-teal-700 focus:bg-white" />
              <select value={filtrosSC.regiao} onChange={(e) => setFiltrosSC({ regiao: e.target.value })} className="px-2 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800">
                <option value="">Todas as Regiões ({opcoesSC.regioes.length})</option>
                {opcoesSC.regioes.map((rg) => <option key={rg} value={rg}>{rg}</option>)}
              </select>
              <select value={filtrosSC.associacao} onChange={(e) => setFiltrosSC({ associacao: e.target.value })} className="px-2 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800">
                <option value="">Todas as Associações ({opcoesSC.associacoes.length})</option>
                {opcoesSC.associacoes.map((as) => <option key={as} value={as}>{as}</option>)}
              </select>
              <select value={filtrosSC.articulador} onChange={(e) => setFiltrosSC({ articulador: e.target.value })} className="px-2 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800">
                <option value="">Todos os Articuladores ({opcoesSC.arts.length})</option>
                {opcoesSC.arts.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
              <select value={filtrosSC.circulo} onChange={(e) => setFiltrosSC({ circulo: e.target.value })} className="px-2 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800">
                <option value="">Todos os Círculos</option>
                {Object.values(CIRCULOS_TERRITORIAIS).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
              <select value={filtrosSC.psol} onChange={(e) => setFiltrosSC({ psol: e.target.value })} className="px-2 py-1.5 bg-purple-50/70 border border-purple-300 font-semibold text-purple-950">
                <option value="todos">Diretório PSOL: Todos</option>
                <option value="com">Só com Diretório PSOL</option>
                <option value="sem">Só sem Diretório PSOL</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                {[['soInterior', 'Só Interior (sem Floripa)'], ['soComEmenda', 'Com Emenda'], ['soComAgenda', 'Com Agenda'], ['soComMob', 'Com Mobilização'], ['soComMaterial', 'Com Material'], ['soComLeads', 'Com Leads']].map(([campo, label]) => (
                  <label key={campo} className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                    <input type="checkbox" className="accent-teal-700" checked={filtrosSC[campo]} onChange={(e) => setFiltrosSC({ [campo]: e.target.checked })} />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
              {temFiltroSC && <button type="button" onClick={limparFiltrosSC} className="text-rose-700 font-bold hover:underline">Limpar filtros</button>}
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-extrabold uppercase text-slate-600">Agrupar por:</span>
                <div className="flex border border-slate-400 bg-white overflow-hidden">
                  {[['bairro', 'Por Bairro (56)'], ['distrito', 'Por Distrito (18)'], ['regiao', 'Por Região (5)']].map(([id, label], i) => (
                    <button key={id} type="button" onClick={() => setNivelFloripa(id)} className={`px-2.5 py-1 text-xs font-bold ${i > 0 ? 'border-l border-slate-300' : ''} ${nivelFloripa === id ? 'bg-teal-700 text-white' : 'text-slate-700 hover:bg-teal-50'}`}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {temFiltroFln && <button type="button" onClick={limparFiltrosFln} className="text-xs text-rose-700 font-bold hover:underline">Limpar filtros</button>}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
              <input type="text" value={filtrosFln.busca} onChange={(e) => setFiltrosFln({ busca: e.target.value })} placeholder="Buscar bairro, distrito, equipe, tema..." className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 focus:outline-none focus:border-teal-700 focus:bg-white" />
              <select value={filtrosFln.regiao} onChange={(e) => setFiltrosFln({ regiao: e.target.value, distrito: '' })} className="px-2 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800">
                <option value="">Todas as Regiões ({opcoesFln.regioes.length})</option>
                {opcoesFln.regioes.map((rg) => <option key={rg} value={rg}>{rg}</option>)}
              </select>
              <select value={filtrosFln.distrito} onChange={(e) => setFiltrosFln({ distrito: e.target.value })} className="px-2 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800">
                <option value="">Todos os Distritos ({opcoesFln.distritos.length})</option>
                {opcoesFln.distritos.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              <select value={filtrosFln.zona} onChange={(e) => setFiltrosFln({ zona: e.target.value })} className="px-2 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800">
                <option value="">Todas as Zonas ({opcoesFln.zonas.length})</option>
                {opcoesFln.zonas.map((z) => <option key={z} value={z}>Zona {z}</option>)}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              {[['ocultarAlesc', 'Ocultar ALESC/Gabinete'], ['soComUrna', 'Só com Urna'], ['soComMob', 'Com Mobilização'], ['soComMaterial', 'Com Material'], ['soComLeads', 'Com Leads'], ['soComEmenda', 'Com Emenda']].map(([campo, label]) => (
                <label key={campo} className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                  <input type="checkbox" className="accent-teal-700" checked={filtrosFln[campo]} onChange={(e) => setFiltrosFln({ [campo]: e.target.checked })} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Grade Interativa */}
      {escala === 'sc' ? (
        <PlanilhaInterativa
          gruposMeta={GRUPOS_SC} colunasBase={colunasSC} linhas={linhasSCOrdenadas} totaisRow={totaisSC}
          sort={sortSC} onToggleSort={toggleSortSC}
          onRowPrimaryClick={openEntityFicha ? (r) => { setTelaCheia(false); openEntityFicha('municipio', r.nome); } : null}
          colOrder={curOrder} colWidths={curWidths} onReorderCols={setOrderAtual} onResizeCol={setWidthAtual} onResetColWidth={resetColWidth}
          telaCheia={telaCheia}
        />
      ) : (
        <PlanilhaInterativa
          gruposMeta={GRUPOS_FLN} colunasBase={colunasFln} linhas={linhasFlnOrdenadas} totaisRow={totaisFln}
          sort={sortFln} onToggleSort={toggleSortFln} onRowPrimaryClick={null}
          colOrder={curOrder} colWidths={curWidths} onReorderCols={setOrderAtual} onResizeCol={setWidthAtual} onResetColWidth={resetColWidth}
          telaCheia={telaCheia}
        />
      )}
    </div>
  );
}
