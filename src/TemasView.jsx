import React, { useState, useEffect, useMemo, useRef } from 'react';
import { norm, tituloMunicipio } from './eleitoral.jsx';
import {
  fmtInt, fmtBRL, fmtBRLCompact, fmtHoras, fmtPct, fmtSigned, fmtSignedPct, fmtDataBr, dinheiroCsv,
} from './motorUnificado.js';
import { baixarSvgPng } from './utilitarios.js';
import {
  CLASSES_TEMAS, FILTROS_TEMAS_PADRAO, MODOS_MAPA_TEMAS, RESULTADOS_TEMAS,
  PERIODOS_AGENDA, MATRIZ_3X3, METRICAS_ELEITORAIS, calcularPainelTemas,
} from './motorTemas.js';

/* ==========================================================================
   TABULUM — Módulo de Inteligência Temática
   Navegação: 5 Classes → 58 Subclasses × Emendas × Agendas × Leads × Votos
   ========================================================================== */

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
  const [corTexto, corBorda] = (cores[destaque] || cores.slate).split(' ');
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

const BadgeTemaRes = ({ chave }) => {
  const item = RESULTADOS_TEMAS[chave];
  if (!item) return <span className="text-slate-400">—</span>;
  return (
    <span
      className={`inline-block px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap ${item.badge}`}
      title={item.desc}
    >
      {item.label}
    </span>
  );
};

function TabelaTemas({ columns, rows, initialSort, onRowClick, pageSize = 80, empty = 'Nenhum registro neste filtro.' }) {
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
                key={r.norm || r.id || r['NÚMERO DA EMENDA'] || r.nome || i}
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

/* --------------------- legenda da Matriz Bivariada 3x3 -------------------- */
function Legenda3x3Temas({ modoInfo, metaX, faixasY, faixasX, contagemCelulas, celulaAtiva, onSelectCelula }) {
  const [guiaAberto, setGuiaAberto] = useState(false);

  return (
    <div className="bg-white border border-slate-300 p-3.5 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-extrabold uppercase text-slate-900">Matriz 3 × 3 (Temas × Votos)</p>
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
          <span>+ {modoInfo.labelY}</span>
          <span className="text-[10px] text-slate-400 font-semibold">│</span>
          <span>− {modoInfo.labelY}</span>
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

/* --------------------- mapa temático de Santa Catarina -------------------- */
function MapaTematicoSC({ dados, mapGeoJson, modoMapa, celulaAtiva, onOpenMunicipio }) {
  const [hover, setHover] = useState(null);

  const geo = useMemo(() => {
    if (!mapGeoJson || !mapGeoJson.features) return null;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const eachRing = (g, fn) => {
      if (g.type === 'Polygon') g.coordinates.forEach(fn);
      else if (g.type === 'MultiPolygon') g.coordinates.forEach((p) => p.forEach(fn));
    };
    mapGeoJson.features.forEach((f) =>
      eachRing(f.geometry, (ring) =>
        ring.forEach((c) => {
          if (c[0] < minX) minX = c[0];
          if (c[0] > maxX) maxX = c[0];
          if (c[1] < minY) minY = c[1];
          if (c[1] > maxY) maxY = c[1];
        })
      )
    );
    const w = 820, h = 580;
    const scale = Math.min(w / (maxX - minX), h / (maxY - minY)) * 0.95;
    const ox = (w - (maxX - minX) * scale) / 2;
    const oy = (h - (maxY - minY) * scale) / 2;
    const pt = (c) => `${(c[0] - minX) * scale + ox},${h - (c[1] - minY) * scale - oy}`;
    const ring = (rg) => 'M' + rg.map(pt).join('L') + 'Z';
    const path = (g) =>
      g.type === 'Polygon'
        ? g.coordinates.map(ring).join(' ')
        : g.type === 'MultiPolygon'
        ? g.coordinates.map((p) => p.map(ring).join(' ')).join(' ')
        : '';
    return {
      w,
      h,
      feats: mapGeoJson.features.map((f) => ({
        nome: f.properties.name,
        n: norm(f.properties.name),
        d: path(f.geometry),
      })),
    };
  }, [mapGeoJson]);

  const porNorm = useMemo(() => new Map(dados.cidadesMapa.map((r) => [r.norm, r])), [dados.cidadesMapa]);

  if (!geo) {
    return <div className="p-10 text-center text-sm text-slate-500">Carregando mapa temático de Santa Catarina...</div>;
  }

  const obterEstilo = (r) => {
    if (!r) return { fill: '#e2e8f0', opacity: 0.4, stroke: '#94a3b8', sw: 0.55 };

    if (modoMapa === 'conv_tema') {
      const c = RESULTADOS_TEMAS[r.resTema];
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

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${geo.w} ${geo.h}`} className="w-full h-auto select-none" onClick={() => setHover(null)}>
        {geo.feats.map((f, i) => {
          const r = porNorm.get(f.n);
          const st = obterEstilo(r);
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
                  <strong>Emendas no tema:</strong> {fmtInt(hover.r.emendasQtd)} • {hover.r.emendas ? fmtBRLCompact(hover.r.emendas) : '—'}
                </p>
                <p>
                  <strong>Agendas no tema:</strong> {fmtInt(hover.r.agendas)}{hover.r.horas > 0 ? ` (${fmtHoras(hover.r.horas)})` : ''}
                </p>
                <p>
                  <strong>Leads no tema:</strong> {fmtInt(hover.r.leads)}
                </p>
                {hover.r.topSubtema && (
                  <p className="text-[11px] text-teal-800">
                    <strong>Principal subtema:</strong> {hover.r.topSubtema}
                  </p>
                )}
                <p className="pt-1 border-t border-slate-100">
                  <strong>Votos ({dados.elComp ? dados.elComp.ano : ''}):</strong> {fmtInt(hover.r.vComp)}{' '}
                  <span className="text-slate-500">(antes: {fmtInt(hover.r.vBase)})</span>
                </p>
                <p>
                  <strong>Variação:</strong> <DeltaVotos v={hover.r.delta} pct={hover.r.deltaPct} />
                </p>
              </div>
              <div className="mt-2 pt-1.5 border-t border-slate-100">
                {dados.modoInfo.tipo === 'matriz' ? (
                  <span
                    className="inline-block px-2 py-0.5 text-[10px] font-bold uppercase border border-slate-400"
                    style={{ background: MATRIZ_3X3[hover.r.celId].cor, color: MATRIZ_3X3[hover.r.celId].texto }}
                  >
                    {MATRIZ_3X3[hover.r.celId].titulo}
                  </span>
                ) : (
                  <BadgeTemaRes chave={hover.r.resTema} />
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

/* ==================== TELA PRINCIPAL: MÓDULO DE TEMAS ===================== */
export function TemasView({
  emendasTodas = [],
  eleitoral = null,
  agenda = null,
  leads = null,
  mapGeoJson = null,
  openEntityFicha,
  openEmendaByNumber,
  recarregarTudo,
  atualizando = false,
  exportRows,
}) {
  const [filtros, setFiltrosState] = useState(FILTROS_TEMAS_PADRAO);
  const setFiltros = (p) => setFiltrosState((prev) => ({ ...prev, ...p }));
  const [modoMapa, setModoMapa] = useState('matriz_atuacao');
  const [metricaX, setMetricaX] = useState('vComp');
  const [celulaAtiva, setCelulaAtiva] = useState('');
  const [abaTabela, setAbaTabela] = useState('subclasses');
  const mapaRef = useRef(null);

  useEffect(() => {
    setCelulaAtiva('');
  }, [modoMapa, metricaX, filtros.classeId, filtros.rotuloNorm]);

  const dados = useMemo(
    () =>
      calcularPainelTemas({
        emendasTodas,
        eleitoral,
        agenda,
        leads,
        filtros,
        modoMapa,
        metricaX,
      }),
    [emendasTodas, eleitoral, agenda, leads, filtros, modoMapa, metricaX]
  );

  const regioesOpcoes = useMemo(() => {
    const s = new Set();
    if (eleitoral) eleitoral.regiaoPorChave.forEach((r) => s.add(r));
    (emendasTodas || []).forEach((e) => {
      if (e.REGIÃO && norm(e.REGIÃO) !== 'ESTADUAL') s.add(String(e.REGIÃO).trim());
    });
    return [...s].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [eleitoral, emendasTodas]);

  const associacoesOpcoes = useMemo(() => {
    if (!eleitoral) return [];
    return [...new Set([...eleitoral.associacaoPorChave.values()])].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [eleitoral]);

  const nomesEleicoes = eleitoral ? eleitoral.eleicoes.map((e) => [e.key, e.label]) : [];

  if (!eleitoral) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10">
        <div className="bg-white border border-slate-300 p-6">
          <h2 className="text-lg font-extrabold uppercase text-slate-900 mb-2">Módulo de Temas</h2>
          <p className="text-sm text-slate-600">Carregando bases eleitorais, emendas, agendas e leads...</p>
        </div>
      </div>
    );
  }

  const R = dados.resumoAtivo;
  const I = dados.insights;
  const anoBase = dados.elBase ? dados.elBase.ano : '';
  const anoComp = dados.elComp ? dados.elComp.ano : '';
  const abrirMunicipio = (nome) => openEntityFicha && openEntityFicha('municipio', nome);

  const selecionarClasse = (classeId) => {
    if (filtros.classeId === classeId && !filtros.rotuloNorm) {
      setFiltros({ classeId: '', rotuloNorm: '' });
    } else {
      setFiltros({ classeId, rotuloNorm: '' });
    }
  };

  const selecionarSubclasse = (sub) => {
    if (filtros.rotuloNorm === sub.norm) {
      setFiltros({ rotuloNorm: '' });
    } else {
      setFiltros({ classeId: sub.classeId, rotuloNorm: sub.norm });
    }
  };

  const toggleResTema = (k) => {
    const atual = filtros.resTema || [];
    setFiltros({ resTema: atual.includes(k) ? atual.filter((x) => x !== k) : [...atual, k] });
  };

  const temFiltro = Boolean(
    filtros.classeId ||
    filtros.rotuloNorm ||
    filtros.escopo !== 'todos' ||
    filtros.regioes.length ||
    filtros.associacoes.length ||
    filtros.periodoAgenda !== FILTROS_TEMAS_PADRAO.periodoAgenda ||
    filtros.dataIni ||
    filtros.dataFim ||
    !filtros.apenasPresenciais ||
    filtros.incluirExecDireta ||
    filtros.busca ||
    filtros.resTema.length
  );

  const limparFiltros = () => {
    setFiltrosState(FILTROS_TEMAS_PADRAO);
    setCelulaAtiva('');
  };

  const cidadesCelula = celulaAtiva
    ? dados.cidadesMapa.filter((c) => c.celId === celulaAtiva)
    : [];

  const subclassesDaClasseAtiva = filtros.classeId
    ? dados.subclassesTodas
        .filter((s) => s.classeId === filtros.classeId)
        .sort((a, b) => (b.totalRegistros - a.totalRegistros) || (a.ordem - b.ordem))
    : [];

  const exportarCSV = () => {
    if (!exportRows) return;
    if (abaTabela === 'subclasses') {
      return exportRows(
        dados.subclassesFiltradas.map((s) => ({
          Classe: s.classe,
          Subclasse: s.subclasse,
          'Rótulo Oficial': s.rotulo,
          'Municípios Alcançados': s.municipiosAlcance,
          'Frentes Ativas (0-3)': s.frentes,
          'Emendas (qtd)': s.emendasQtd,
          'Emendas (R$)': dinheiroCsv(s.emendasVal),
          'Agendas': s.agendas,
          'Horas': s.horas.toFixed(1).replace('.', ','),
          'Leads': s.leads,
          [`Votos ${anoBase} (alcance)`]: s.vBase,
          [`Votos ${anoComp} (alcance)`]: s.vComp,
          'Variação de votos': s.delta,
          'Crescimento mediano (c/ tema) %': s.crescMedianoCom !== null ? s.crescMedianoCom.toFixed(1).replace('.', ',') : '',
          'Crescimento mediano (s/ tema) %': s.crescMedianoSem !== null ? s.crescMedianoSem.toFixed(1).replace('.', ',') : '',
          'ROI (R$/voto)': s.roiAtual !== null ? dinheiroCsv(s.roiAtual) : '',
        })),
        'tabulum_temas_subclasses.csv'
      );
    }
    if (abaTabela === 'municipios') {
      return exportRows(
        dados.cidadesMapa.map((c) => ({
          'Tema / Recorte': dados.nomeTemaAtivo,
          Município: c.nome,
          Região: c.regiao,
          'Principal Subtema': c.topSubtema,
          'Frentes (0-3)': c.frentes,
          'Emendas (qtd)': c.emendasQtd,
          'Emendas (R$)': dinheiroCsv(c.emendas),
          Agendas: c.agendas,
          Horas: c.horas.toFixed(1).replace('.', ','),
          Leads: c.leads,
          [`Votos ${anoBase}`]: c.vBase,
          [`Votos ${anoComp}`]: c.vComp,
          Variação: c.delta,
          'Variação %': c.deltaPct !== null ? c.deltaPct.toFixed(1).replace('.', ',') : '',
          'Conversão Temática': RESULTADOS_TEMAS[c.resTema]?.label || '',
          'Matriz 3x3': MATRIZ_3X3[c.celId].titulo,
        })),
        'tabulum_temas_municipios.csv'
      );
    }
    if (abaTabela === 'regioes') {
      return exportRows(
        dados.regioesTema.map((g) => ({
          'Tema / Recorte': dados.nomeTemaAtivo,
          Região: g.nome,
          Municípios: g.munis,
          'Municípios com o tema': g.comTema,
          'Emendas (qtd)': g.emendasQtd,
          'Emendas (R$)': dinheiroCsv(g.emendas),
          Agendas: g.agendas,
          Leads: g.leads,
          [`Votos ${anoBase}`]: g.vBase,
          [`Votos ${anoComp}`]: g.vComp,
          Variação: g.delta,
        })),
        'tabulum_temas_regioes.csv'
      );
    }
    if (abaTabela === 'emendas') {
      return exportRows(
        dados.emendasTema.map((e) => ({
          Número: e['NÚMERO DA EMENDA'],
          Tema: e.temaObj.rotulo,
          Município: e['MUNICÍPIO'],
          Região: e.REGIÃO,
          Entidade: e['RAZÃO SOCIAL'],
          Objeto: e.OBJETO,
          Situação: e.SITUAÇÃO,
          Destinado: dinheiroCsv(e.totalNum),
          Pago: dinheiroCsv(e.pagoNum),
        })),
        'tabulum_temas_emendas.csv'
      );
    }
    if (abaTabela === 'agendas') {
      return exportRows(
        dados.agendasTema.map((a) => ({
          Data: fmtDataBr(a.data),
          Tema: a.temaObj.rotulo,
          Compromisso: a.titulo,
          Município: a.municipio,
          Articulador: a.articulador,
          'Duração (min)': a.duracao,
          Modalidade: a.online ? 'Online' : 'Presencial',
        })),
        'tabulum_temas_agendas.csv'
      );
    }
    return exportRows(
      dados.leadsTema.map((l) => ({
        Tema: l.temaObj.rotulo,
        Município: l.municipio,
        Bairro: l.bairro,
        'Origem / Campanha': l.origem,
        Quantidade: l.qtdNum,
      })),
      'tabulum_temas_leads.csv'
    );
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

  const renderLegendaLateral = () => {
    if (dados.modoInfo.tipo === 'matriz') {
      return (
        <Legenda3x3Temas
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

    return (
      <div className="bg-white border border-slate-300 p-3.5 space-y-2">
        <p className="text-xs font-extrabold uppercase text-slate-900">Legenda (Conversão Temática)</p>
        <p className="text-xs text-slate-600 mb-2">Clique em qualquer faixa para filtrar as cidades no mapa</p>
        <div className="space-y-1.5">
          {Object.entries(RESULTADOS_TEMAS).map(([k, r]) => {
            const ativo = filtros.resTema.includes(k);
            return (
              <button
                key={k}
                onClick={() => toggleResTema(k)}
                className={`w-full text-left flex items-start gap-2.5 p-2 border transition-colors ${
                  ativo ? 'border-slate-900 bg-amber-50/70' : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span className="w-4 h-4 border border-slate-500 flex-shrink-0 mt-0.5" style={{ background: r.cor }} />
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between items-baseline gap-2">
                    <span className="text-xs font-bold text-slate-900">{r.label}</span>
                    <span className="text-xs font-extrabold text-slate-700">{dados.contagemResTema[k] || 0}</span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-snug">{r.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const listaAcao = (titulo, subtitulo, itens, renderDir) => (
    <Bloco title={titulo} subtitle={subtitulo}>
      {itens.length === 0 ? (
        <p className="p-4 text-xs text-slate-500">Nenhuma cidade nesta condição com os filtros atuais.</p>
      ) : (
        <table className="w-full text-xs">
          <tbody className="divide-y divide-slate-100">
            {itens.map((c) => (
              <tr
                key={c.norm}
                onClick={() => abrirMunicipio(c.nome)}
                className="hover:bg-amber-50/60 cursor-pointer transition-colors"
              >
                <td className="py-2 px-3">
                  <span className="font-bold text-teal-800 hover:underline block">{c.nome}</span>
                  <span className="text-[10px] text-slate-500 uppercase">
                    {c.regiao || 'SC'}{c.topSubtema ? ` • ${c.topSubtema}` : ''}
                  </span>
                </td>
                <td className="py-2 px-3 text-right whitespace-nowrap text-slate-800">{renderDir(c)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Bloco>
  );

  return (
    <div className="max-w-[98%] xl:max-w-[1600px] mx-auto px-3 sm:px-4 py-4 space-y-5">
      {/* Cabeçalho + Seletor SC / Só Interior / Só Floripa */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-lg sm:text-xl font-extrabold uppercase text-slate-900 tracking-tight">
            Inteligência Temática — Causas do Mandato × Votos
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            Navegue pelas <strong>5 Grandes Classes</strong> e <strong>58 Subclasses</strong> oficiais cruzando{' '}
            <strong>Emendas</strong>, <strong>Agendas</strong>, <strong>Leads</strong> e <strong>Votos</strong> nos municípios de SC.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
                className={`px-3 py-1.5 text-xs font-bold transition-colors ${
                  idx > 0 ? 'border-l border-slate-300' : ''
                } ${filtros.escopo === opt.id ? 'bg-teal-700 text-white' : 'text-slate-700 hover:bg-teal-50'}`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button onClick={exportarCSV} className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-amber-100">
            Baixar CSV
          </button>
          <button onClick={() => window.print()} className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-teal-700 hover:text-white">
            Imprimir / PDF
          </button>
          <button onClick={recarregarTudo} className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-amber-100">
            {atualizando ? 'Atualizando...' : 'Atualizar'}
          </button>
        </div>
      </div>

      {/* 1. SELETOR VISUAL DAS 5 GRANDES CLASSES TEMÁTICAS */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-extrabold uppercase text-slate-700">
            1. Escolha uma Grande Classe Temática (ou veja todas juntas)
          </p>
          {(filtros.classeId || filtros.rotuloNorm) && (
            <button
              type="button"
              onClick={() => setFiltros({ classeId: '', rotuloNorm: '' })}
              className="text-xs font-bold text-rose-700 hover:underline print:hidden"
            >
              Mostrar todas as 5 classes juntas ×
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {dados.classesResumo.map((cl) => {
            const ativa = filtros.classeId === cl.id;
            const apagada = Boolean(filtros.classeId && !ativa);
            return (
              <button
                key={cl.id}
                type="button"
                onClick={() => selecionarClasse(cl.id)}
                className={`text-left bg-white border p-3.5 transition-all flex flex-col justify-between gap-2 ${
                  ativa
                    ? 'border-slate-900 ring-2 ring-slate-900 shadow-sm'
                    : 'border-slate-300 hover:border-slate-600'
                }`}
                style={{
                  borderTopWidth: '5px',
                  borderTopColor: cl.cor,
                  opacity: apagada ? 0.55 : 1,
                }}
              >
                <div>
                  <div className="flex items-start justify-between gap-1.5 mb-1">
                    <span className="text-xs font-extrabold uppercase leading-snug" style={{ color: cl.corTexto }}>
                      {cl.curto}
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 bg-slate-100 border border-slate-300 text-slate-700 whitespace-nowrap">
                      {cl.subclassesAtivas}/{cl.subclassesQtd}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-snug line-clamp-2">{cl.desc}</p>
                </div>

                <div className="pt-2 border-t border-slate-200 space-y-1 text-[11px] text-slate-700">
                  <div className="flex justify-between">
                    <span>Cidades alcançadas:</span>
                    <strong className="text-slate-900">{fmtInt(cl.municipiosAlcance)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Emendas ({fmtInt(cl.emendasQtd)}):</span>
                    <strong className="text-rose-700">{cl.emendasVal ? fmtBRLCompact(cl.emendasVal) : '—'}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Agendas / Leads:</span>
                    <strong>{fmtInt(cl.agendas)} / {fmtInt(cl.leads)}</strong>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-slate-100">
                    <span>Cresc. típico votos:</span>
                    <strong className={cl.crescMedianoCom > 0 ? 'text-teal-700' : 'text-slate-600'}>
                      {fmtSignedPct(cl.crescMedianoCom)}
                    </strong>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Navegação de Subclasses quando uma Classe está selecionada */}
        {dados.classeAtiva && (
          <div
            className="bg-white border-2 border-slate-900 p-3.5 space-y-2.5"
            style={{ backgroundColor: dados.classeAtiva.corClara }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`px-2 py-0.5 text-[11px] font-extrabold uppercase ${dados.classeAtiva.badge}`}>
                  {dados.classeAtiva.nome}
                </span>
                <span className="text-xs font-bold text-slate-800">
                  2. Clique em uma subclasse para dar zoom no mapa (ou deixe todas da classe):
                </span>
              </div>
              {filtros.rotuloNorm && (
                <button
                  type="button"
                  onClick={() => setFiltros({ rotuloNorm: '' })}
                  className="text-xs font-bold text-rose-700 hover:underline"
                >
                  Ver toda a classe {dados.classeAtiva.curto} ×
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {subclassesDaClasseAtiva.map((sub) => {
                const sel = filtros.rotuloNorm === sub.norm;
                const vazio = sub.totalRegistros === 0;
                return (
                  <button
                    key={sub.norm}
                    type="button"
                    onClick={() => selecionarSubclasse(sub)}
                    title={`${sub.rotulo}\n${sub.municipiosAlcance} cidades • ${sub.emendasQtd} emendas • ${sub.agendas} agendas • ${sub.leads} leads`}
                    className={`px-2.5 py-1 text-xs font-bold border transition-colors flex items-center gap-1.5 ${
                      sel
                        ? 'bg-slate-900 text-white border-slate-900'
                        : vazio
                        ? 'bg-white/60 text-slate-400 border-slate-300 hover:bg-white'
                        : 'bg-white text-slate-800 border-slate-400 hover:bg-amber-100'
                    }`}
                  >
                    <span>{sub.subclasse}</span>
                    <span className={`text-[10px] px-1 rounded-xs ${sel ? 'bg-amber-300 text-slate-900' : 'bg-slate-100 text-slate-600'}`}>
                      {fmtInt(sub.municipiosAlcance)} mun.
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 2. BARRA DE REFINAMENTO (Busca, Região, Associação, Período, Eleições) */}
      <div className="bg-white border border-slate-300 p-3 space-y-2.5 print:hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2 text-xs">
          <input
            type="text"
            value={filtros.busca}
            onChange={(e) => setFiltros({ busca: e.target.value })}
            placeholder="Buscar subclasse ou tema..."
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 focus:outline-none focus:border-teal-700 focus:bg-white"
          />
          <select
            value={filtros.regioes[0] || ''}
            onChange={(e) => setFiltros({ regioes: e.target.value ? [e.target.value] : [] })}
            className="px-2 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
          >
            <option value="">Todas as Regiões de SC</option>
            {regioesOpcoes.map((rg) => <option key={rg} value={rg}>{rg}</option>)}
          </select>
          <select
            value={filtros.associacoes[0] || ''}
            onChange={(e) => setFiltros({ associacoes: e.target.value ? [e.target.value] : [] })}
            className="px-2 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
          >
            <option value="">Todas as Associações</option>
            {associacoesOpcoes.map((a) => <option key={a} value={a}>{a.split(' - ')[0]}</option>)}
          </select>
          <select
            value={filtros.periodoAgenda}
            onChange={(e) => setFiltros({ periodoAgenda: e.target.value, dataIni: '', dataFim: '' })}
            title="Período das agendas"
            className="px-2 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
          >
            {PERIODOS_AGENDA.map((p) => <option key={p.key} value={p.key}>Agendas: {p.label}</option>)}
          </select>
          <select
            value={dados.baseKey}
            onChange={(e) => setFiltros({ baseKey: e.target.value })}
            className="px-2 py-1.5 bg-teal-50 border border-teal-300 font-semibold text-teal-950"
          >
            {nomesEleicoes.map(([k, l]) => <option key={k} value={k}>De: {l}</option>)}
          </select>
          <select
            value={dados.compKey}
            onChange={(e) => setFiltros({ compKey: e.target.value })}
            className="px-2 py-1.5 bg-teal-50 border border-teal-300 font-semibold text-teal-950"
          >
            {nomesEleicoes.map(([k, l]) => <option key={k} value={k}>Para: {l}</option>)}
          </select>
          <div className="flex items-center justify-end">
            {temFiltro && (
              <button onClick={limparFiltros} className="w-full py-1.5 px-2 bg-rose-50 text-rose-700 border border-rose-300 font-bold hover:bg-rose-100">
                Limpar filtros
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={filtros.apenasPresenciais}
                onChange={(e) => setFiltros({ apenasPresenciais: e.target.checked })}
              />
              Apenas agendas presenciais
            </label>
            <label className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={filtros.incluirExecDireta}
                onChange={(e) => setFiltros({ incluirExecDireta: e.target.checked })}
              />
              Incluir Execução Direta nas emendas
            </label>
          </div>

          <span className="text-[11px] font-bold text-slate-600">
            Recorte ativo: <strong className="text-slate-900">{dados.nomeTemaAtivo}</strong>
          </span>
        </div>
      </div>

      {/* 3. CARTÕES KPI DO TEMA ATIVO */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <CartaoKpi
          label="Municípios no Tema"
          value={`${fmtInt(R.municipiosComTema)} / ${fmtInt(R.municipiosNoRecorte)}`}
          destaque="teal"
          sub={`cobrem ${fmtPct(R.coberturaVotos, 1)} dos votos de ${anoComp}`}
        />
        <CartaoKpi
          label="Emendas no Tema"
          value={R.emendasVal ? fmtBRLCompact(R.emendasVal) : 'R$ 0'}
          destaque="rose"
          sub={`${fmtInt(R.emendasQtd)} emendas em ${fmtInt(R.municipiosComEmenda)} cidades • pago ${fmtBRLCompact(R.emendasPago)}`}
        />
        <CartaoKpi
          label="Agendas no Tema"
          value={`${fmtInt(R.agendasQtd)} agendas`}
          destaque="amber"
          sub={`${fmtHoras(R.horas)} em ${fmtInt(R.municipiosComAgenda)} cidades`}
        />
        <CartaoKpi
          label="Leads no Tema"
          value={`${fmtInt(R.leadsQtd)} leads`}
          destaque="tealLight"
          sub={`distribuídos em ${fmtInt(R.municipiosComLeads)} cidades`}
        />
        <CartaoKpi
          label={`Votos nas Cidades do Tema`}
          value={fmtInt(R.votosCompAlcance)}
          destaque="teal"
          sub={`${fmtSigned(R.deltaAlcance)} (${fmtSignedPct(R.deltaPctAlcance)}) vs ${anoBase}`}
        />
      </div>

      {/* 4. GRANDE MAPA TEMÁTICO + MATRIZ 3×3 + LEITURA EM LINGUAGEM NATURAL */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Bloco
          className="lg:col-span-8"
          title={`Mapa Temático de SC — ${dados.nomeTemaAtivo}`}
          subtitle="Clique em qualquer cidade para abrir a Ficha Completa do Município"
          right={
            <button
              onClick={() => baixarSvgPng(mapaRef.current, `tabulum_mapa_tema_${modoMapa}.png`)}
              className="px-2.5 py-1 text-xs font-bold bg-white border border-slate-400 hover:bg-amber-200 print:hidden"
            >
              Baixar imagem (PNG)
            </button>
          }
        >
          <div className="p-3 border-b border-slate-200 bg-slate-50/80 space-y-2 print:hidden">
            <div className="flex flex-wrap gap-1.5">
              {MODOS_MAPA_TEMAS.map((m) => (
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
              <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
                <span className="font-bold uppercase text-[11px] text-slate-600">Eixo horizontal:</span>
                {METRICAS_ELEITORAIS.map((mx) => (
                  <button
                    key={mx.key}
                    onClick={() => setMetricaX(mx.key)}
                    className={`px-2.5 py-0.5 text-xs font-semibold border ${
                      metricaX === mx.key
                        ? 'bg-amber-600 text-white border-amber-800'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-50'
                    }`}
                  >
                    {mx.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="p-3" ref={mapaRef}>
            <MapaTematicoSC
              dados={dados}
              mapGeoJson={mapGeoJson}
              modoMapa={modoMapa}
              celulaAtiva={celulaAtiva}
              onOpenMunicipio={abrirMunicipio}
            />
          </div>
        </Bloco>

        {/* Coluna direita: Legenda + Leitura em Linguagem Natural */}
        <div className="lg:col-span-4 space-y-4">
          {renderLegendaLateral()}

          <Bloco
            title="Relação entre este Tema e os Votos"
            subtitle={`Régua do recorte (${anoBase}→${anoComp}): ${fmtSignedPct(dados.crescRecorte)}`}
          >
            <div className="p-3.5 space-y-3 text-xs text-slate-800">
              <div className="p-2.5 bg-teal-50/70 border-l-4 border-teal-700 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold uppercase text-[11px] text-teal-950">Com ação no tema vs. Sem ação</span>
                  {badgeRelacao(I.geral)}
                </div>
                <p className="leading-snug">
                  Cidades onde atuamos neste tema tiveram ganho típico de{' '}
                  <strong>{fmtSigned(I.ganhoComTema)} votos ({fmtSignedPct(I.crescComTema)})</strong>, contra{' '}
                  <strong>{fmtSigned(I.ganhoSemTema)} ({fmtSignedPct(I.crescSemTema)})</strong> onde não há registro deste tema.
                </p>
                {I.taxaCresceramCom !== null && (
                  <p className="text-[11px] text-slate-600">
                    {fmtPct(I.taxaCresceramCom, 0)} das cidades com atuação neste tema cresceram em votos
                    {I.taxaCresceramSem !== null ? ` (contra ${fmtPct(I.taxaCresceramSem, 0)} nas sem)` : ''}.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="border border-slate-200 p-2 bg-slate-50/60">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">Emendas</span>
                  <div className="mt-1">{badgeRelacao(I.emendas)}</div>
                </div>
                <div className="border border-slate-200 p-2 bg-slate-50/60">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">Agendas</span>
                  <div className="mt-1">{badgeRelacao(I.agendas)}</div>
                </div>
                <div className="border border-slate-200 p-2 bg-slate-50/60">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">Leads</span>
                  <div className="mt-1">{badgeRelacao(I.leads)}</div>
                </div>
              </div>

              <details className="pt-1 text-[11px] text-slate-500">
                <summary className="cursor-pointer font-semibold text-slate-600 hover:text-teal-800">
                  Ver nota técnica (correlações de Spearman e cobertura)
                </summary>
                <div className="mt-2 p-2.5 bg-slate-50 border border-slate-200 space-y-1">
                  <p>Base: <strong>{I.notaTecnica.n} municípios</strong> (medianas reduzem distorção de cidades muito grandes).</p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    <li>Atuação Temática × Variação: <strong>{I.notaTecnica.rhoIndiceDelta !== null ? I.notaTecnica.rhoIndiceDelta.toFixed(2).replace('.', ',') : '—'}</strong></li>
                    <li>Emendas no Tema × Variação: <strong>{I.notaTecnica.rhoEmDelta !== null ? I.notaTecnica.rhoEmDelta.toFixed(2).replace('.', ',') : '—'}</strong></li>
                    <li>Agendas no Tema × Variação: <strong>{I.notaTecnica.rhoAgDelta !== null ? I.notaTecnica.rhoAgDelta.toFixed(2).replace('.', ',') : '—'}</strong></li>
                    <li>Leads no Tema × Variação: <strong>{I.notaTecnica.rhoLdDelta !== null ? I.notaTecnica.rhoLdDelta.toFixed(2).replace('.', ',') : '—'}</strong></li>
                  </ul>
                  <p className="pt-1 text-slate-400">
                    Registros sem tema no recorte: {fmtInt(dados.semTemaStats.emendasSemTema)} emendas • {fmtInt(dados.semTemaStats.agendasSemTema)} agendas • {fmtInt(dados.semTemaStats.leadsSemTema)} leads.
                  </p>
                </div>
              </details>
            </div>
          </Bloco>
        </div>
      </div>

      {/* Seleção da célula da Matriz 3x3 */}
      {celulaAtiva && (
        <Bloco
          title={`Municípios selecionados na Matriz: ${MATRIZ_3X3[celulaAtiva].titulo} (${cidadesCelula.length})`}
          subtitle={MATRIZ_3X3[celulaAtiva].desc}
          right={
            <button onClick={() => setCelulaAtiva('')} className="text-xs font-bold text-rose-700 hover:underline">
              Fechar seleção
            </button>
          }
        >
          <TabelaTemas
            rows={cidadesCelula}
            initialSort={{ key: 'vComp', dir: 'desc' }}
            onRowClick={(c) => abrirMunicipio(c.nome)}
            pageSize={60}
            columns={[
              { key: 'nome', label: 'Município', align: 'left', render: (c) => <strong className="text-teal-800">{c.nome}</strong> },
              { key: 'regiao', label: 'Região', align: 'left', render: (c) => c.regiao || '—' },
              { key: 'topSubtema', label: 'Principal Subtema', align: 'left', render: (c) => c.topSubtema || '—' },
              { key: 'emendas', label: 'Emendas', align: 'right', render: (c) => (c.emendas ? fmtBRLCompact(c.emendas) : '—') },
              { key: 'agendas', label: 'Agendas', align: 'right', render: (c) => fmtInt(c.agendas) },
              { key: 'leads', label: 'Leads', align: 'right', render: (c) => fmtInt(c.leads) },
              { key: 'vBase', label: `Votos ${anoBase}`, align: 'right', render: (c) => fmtInt(c.vBase) },
              { key: 'vComp', label: `Votos ${anoComp}`, align: 'right', render: (c) => <strong>{fmtInt(c.vComp)}</strong> },
              { key: 'delta', label: 'Variação', align: 'right', render: (c) => <DeltaVotos v={c.delta} pct={c.deltaPct} /> },
            ]}
          />
        </Bloco>
      )}

      {/* 5. LISTAS DE AÇÃO PRÁTICA NO TEMA */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {listaAcao(
          'Maiores ganhos de votos onde atuamos neste tema',
          'Cidades com presença temática e maior crescimento absoluto',
          dados.destaques.maioresGanhosNoTema,
          (c) => (
            <div>
              <DeltaVotos v={c.delta} pct={c.deltaPct} />
              <span className="block text-[11px] text-slate-600">
                {c.emendas ? `${fmtBRLCompact(c.emendas)} • ` : ''}{fmtInt(c.agendas)} ag. • {fmtInt(c.leads)} leads
              </span>
            </div>
          )
        )}
        {listaAcao(
          'Sinergia temática (2 ou 3 frentes na mesma cidade)',
          'Onde combinamos Emenda + Agenda + Leads neste tema',
          dados.destaques.sinergia3Frentes,
          (c) => (
            <div>
              <strong className="text-teal-800">{c.frentes} frentes</strong> • <DeltaVotos v={c.delta} pct={c.deltaPct} />
              <span className="block text-[11px] text-slate-600">
                {fmtInt(c.emendasQtd)} em. • {fmtInt(c.agendas)} ag. • {fmtInt(c.leads)} leads
              </span>
            </div>
          )
        )}
        {listaAcao(
          'Oportunidade: base eleitoral forte ainda sem ação neste tema',
          'Cidades com boa votação onde esta pauta ainda não foi trabalhada',
          dados.destaques.baseForteSemTema,
          (c) => (
            <div>
              <strong className="text-teal-800">{fmtInt(c.vComp)} votos</strong>
              <span className="block text-[11px]"><DeltaVotos v={c.delta} pct={c.deltaPct} /></span>
            </div>
          )
        )}
        {listaAcao(
          'Pontos de atenção: teve ação no tema, mas votos não subiram',
          'Cidades com investimento/presença temática sem crescimento nas urnas',
          dados.destaques.atencaoNoTema,
          (c) => (
            <div>
              <DeltaVotos v={c.delta} pct={c.deltaPct} />
              <span className="block text-[11px] text-slate-600">
                {c.emendas ? `${fmtBRLCompact(c.emendas)} • ` : ''}{fmtInt(c.agendas)} ag. • {fmtInt(c.leads)} leads
              </span>
            </div>
          )
        )}
      </div>

      {/* 6. QUADROS COMPLETOS: SUBCLASSES / MUNICÍPIOS / REGIÕES / EMENDAS / AGENDAS / LEADS */}
      <div className="space-y-3">
        <div className="flex flex-wrap border-b border-slate-300 print:hidden">
          {[
            ['subclasses', `Comparativo de Subclasses (${dados.subclassesFiltradas.length})`],
            ['municipios', `Municípios no Tema (${R.municipiosComTema} ativos / ${dados.cidadesMapa.length})`],
            ['regioes', `Por Região (${dados.regioesTema.length})`],
            ['emendas', `Emendas do Tema (${dados.emendasTema.length})`],
            ['agendas', `Agendas do Tema (${dados.agendasTema.length})`],
            ['leads', `Leads do Tema (${fmtInt(R.leadsQtd)})`],
          ].map(([k, label]) => (
            <button
              key={k}
              onClick={() => setAbaTabela(k)}
              className={`px-3.5 py-2 text-xs font-bold uppercase border border-b-0 -mb-px ${
                abaTabela === k ? 'bg-white border-slate-300 text-teal-800' : 'bg-slate-100 border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="border border-slate-300 bg-white shadow-xs">
          {abaTabela === 'subclasses' && (
            <TabelaTemas
              rows={dados.subclassesFiltradas}
              initialSort={{ key: 'municipiosAlcance', dir: 'desc' }}
              onRowClick={(s) => {
                selecionarSubclasse(s);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              pageSize={60}
              columns={[
                {
                  key: 'classeCurto', label: 'Classe', align: 'left',
                  render: (s) => (
                    <span className={`inline-block px-1.5 py-0.5 text-[10px] font-bold uppercase ${s.badge}`}>
                      {s.classeCurto}
                    </span>
                  ),
                },
                {
                  key: 'subclasse', label: 'Subclasse (clique para abrir no mapa)', align: 'left', nowrap: false,
                  render: (s) => (
                    <strong className={filtros.rotuloNorm === s.norm ? 'text-rose-700 underline' : 'text-teal-800 hover:underline'}>
                      {s.subclasse}
                    </strong>
                  ),
                },
                { key: 'municipiosAlcance', label: 'Cidades', align: 'center', render: (s) => <strong>{fmtInt(s.municipiosAlcance)}</strong> },
                { key: 'frentes', label: 'Frentes', align: 'center', title: 'Quantas frentes atuam (Emendas, Agendas, Leads)', render: (s) => `${s.frentes}/3` },
                { key: 'emendasQtd', label: 'Emendas', align: 'center', render: (s) => s.emendasQtd || <span className="text-slate-300">0</span> },
                { key: 'emendasVal', label: 'Destinado', align: 'right', render: (s) => (s.emendasVal ? <strong className="text-rose-700">{fmtBRLCompact(s.emendasVal)}</strong> : <span className="text-slate-300">—</span>) },
                { key: 'agendas', label: 'Agendas', align: 'right', render: (s) => (s.agendas ? <strong className="text-amber-800">{fmtInt(s.agendas)}</strong> : <span className="text-slate-300">0</span>) },
                { key: 'leads', label: 'Leads', align: 'right', render: (s) => (s.leads ? <strong className="text-teal-700">{fmtInt(s.leads)}</strong> : <span className="text-slate-300">0</span>) },
                { key: 'vComp', label: `Votos ${anoComp} (alcance)`, align: 'right', render: (s) => (s.municipiosAlcance ? fmtInt(s.vComp) : <span className="text-slate-300">—</span>) },
                {
                  key: 'crescMedianoCom', label: 'Cresc. típico (c/ tema)', align: 'right',
                  title: 'Crescimento percentual mediano nas cidades com atuação nesta subclasse',
                  render: (s) => (s.crescMedianoCom !== null ? <strong className={s.crescMedianoCom > 0 ? 'text-teal-700' : 'text-rose-700'}>{fmtSignedPct(s.crescMedianoCom)}</strong> : <span className="text-slate-300">—</span>),
                },
                { key: 'roiAtual', label: 'ROI (R$/voto)', align: 'right', render: (s) => (s.roiAtual !== null ? fmtBRL(s.roiAtual) : <span className="text-slate-300">—</span>) },
              ]}
            />
          )}

          {abaTabela === 'municipios' && (
            <TabelaTemas
              rows={dados.cidadesMapa}
              initialSort={{ key: 'indice', dir: 'desc' }}
              onRowClick={(c) => abrirMunicipio(c.nome)}
              pageSize={100}
              columns={[
                { key: 'nome', label: 'Município', align: 'left', render: (c) => <strong className="text-teal-800 hover:underline">{c.nome}</strong> },
                { key: 'regiao', label: 'Região', align: 'left', render: (c) => c.regiao || '—' },
                { key: 'topSubtema', label: 'Principal Subtema', align: 'left', render: (c) => c.topSubtema || <span className="text-slate-300">—</span> },
                { key: 'frentes', label: 'Frentes', align: 'center', render: (c) => (c.frentes ? <strong>{c.frentes}/3</strong> : <span className="text-slate-300">0</span>) },
                { key: 'emendas', label: 'Emendas (R$)', align: 'right', render: (c) => (c.emendas ? <strong className="text-rose-700">{fmtBRLCompact(c.emendas)}</strong> : <span className="text-slate-300">—</span>) },
                { key: 'agendas', label: 'Agendas', align: 'right', render: (c) => (c.agendas ? fmtInt(c.agendas) : <span className="text-slate-300">0</span>) },
                { key: 'leads', label: 'Leads', align: 'right', render: (c) => (c.leads ? <strong className="text-teal-700">{fmtInt(c.leads)}</strong> : <span className="text-slate-300">0</span>) },
                { key: 'vBase', label: `Votos ${anoBase}`, align: 'right', render: (c) => fmtInt(c.vBase) },
                { key: 'vComp', label: `Votos ${anoComp}`, align: 'right', render: (c) => <strong>{fmtInt(c.vComp)}</strong> },
                { key: 'delta', label: 'Variação', align: 'right', render: (c) => <DeltaVotos v={c.delta} pct={c.deltaPct} /> },
                { key: 'resTema', label: 'Tema × Votos', align: 'left', render: (c) => <BadgeTemaRes chave={c.resTema} /> },
              ]}
            />
          )}

          {abaTabela === 'regioes' && (
            <TabelaTemas
              rows={dados.regioesTema}
              initialSort={{ key: 'comTema', dir: 'desc' }}
              onRowClick={(g) => g.definida && openEntityFicha && openEntityFicha('regiao', g.nome)}
              pageSize={30}
              columns={[
                { key: 'nome', label: 'Região de SC', align: 'left', render: (g) => <strong className={g.definida ? 'text-teal-800 hover:underline' : 'text-slate-400 italic'}>{g.nome}</strong> },
                { key: 'comTema', label: 'Cidades c/ Tema', align: 'center', render: (g) => <strong>{g.comTema} / {g.munis}</strong> },
                { key: 'emendasQtd', label: 'Emendas', align: 'center', render: (g) => fmtInt(g.emendasQtd) },
                { key: 'emendas', label: 'Destinado', align: 'right', render: (g) => (g.emendas ? fmtBRLCompact(g.emendas) : '—') },
                { key: 'agendas', label: 'Agendas', align: 'right', render: (g) => fmtInt(g.agendas) },
                { key: 'leads', label: 'Leads', align: 'right', render: (g) => fmtInt(g.leads) },
                { key: 'vBase', label: `Votos ${anoBase}`, align: 'right', render: (g) => fmtInt(g.vBase) },
                { key: 'vComp', label: `Votos ${anoComp}`, align: 'right', render: (g) => <strong>{fmtInt(g.vComp)}</strong> },
                { key: 'delta', label: 'Variação', align: 'right', render: (g) => <DeltaVotos v={g.delta} pct={g.deltaPct} /> },
              ]}
            />
          )}

          {abaTabela === 'emendas' && (
            <TabelaTemas
              rows={dados.emendasTema}
              initialSort={{ key: 'totalNum', dir: 'desc' }}
              onRowClick={(e) => openEmendaByNumber && openEmendaByNumber(e['NÚMERO DA EMENDA'])}
              pageSize={80}
              empty="Nenhuma emenda encontrada para este recorte temático."
              columns={[
                { key: 'NÚMERO DA EMENDA', label: 'Nº Emenda', align: 'left', render: (e) => <strong>#{e['NÚMERO DA EMENDA']}</strong> },
                { key: 'sub', label: 'Subclasse', align: 'left', sortValue: (e) => e.temaObj.subclasse, render: (e) => <span className={`px-1.5 py-0.5 text-[10px] font-bold uppercase ${e.temaObj.badge}`}>{e.temaObj.subclasse}</span> },
                {
                  key: 'MUNICÍPIO', label: 'Município', align: 'left',
                  render: (e) => e['MUNICÍPIO'] ? (
                    <button onClick={(ev) => { ev.stopPropagation(); abrirMunicipio(e['MUNICÍPIO']); }} className="font-bold text-teal-800 hover:underline">
                      {e['MUNICÍPIO']}
                    </button>
                  ) : '—',
                },
                { key: 'RAZÃO SOCIAL', label: 'Entidade', align: 'left', nowrap: false, render: (e) => e['RAZÃO SOCIAL'] || '—' },
                { key: 'OBJETO', label: 'Objeto', align: 'left', nowrap: false },
                { key: 'SITUAÇÃO', label: 'Situação', align: 'center' },
                { key: 'totalNum', label: 'Destinado', align: 'right', render: (e) => <strong>{fmtBRL(e.totalNum)}</strong> },
                { key: 'pagoNum', label: 'Pago', align: 'right', render: (e) => (e.pagoNum ? fmtBRL(e.pagoNum) : '—') },
              ]}
            />
          )}

          {abaTabela === 'agendas' && (
            <TabelaTemas
              rows={dados.agendasTema}
              initialSort={{ key: 'data', dir: 'desc' }}
              pageSize={100}
              empty="Nenhuma agenda classificada neste recorte temático."
              columns={[
                { key: 'data', label: 'Data', align: 'left', render: (a) => <strong>{fmtDataBr(a.data)}</strong> },
                { key: 'sub', label: 'Subclasse', align: 'left', sortValue: (a) => a.temaObj.subclasse, render: (a) => <span className={`px-1.5 py-0.5 text-[10px] font-bold uppercase ${a.temaObj.badge}`}>{a.temaObj.subclasse}</span> },
                {
                  key: 'titulo', label: 'Compromisso', align: 'left', nowrap: false,
                  render: (a) => (
                    <span>
                      {a.titulo}
                      {a.online && <span className="ml-1.5 px-1 bg-amber-100 border border-amber-300 text-[9px] font-bold uppercase">Online</span>}
                    </span>
                  ),
                },
                {
                  key: 'municipio', label: 'Município', align: 'left',
                  render: (a) => a.municipio ? (
                    <button onClick={(ev) => { ev.stopPropagation(); abrirMunicipio(a.municipio); }} className="font-bold text-teal-800 hover:underline">
                      {a.municipio}
                    </button>
                  ) : <span className="text-slate-300">—</span>,
                },
                { key: 'articulador', label: 'Articulador', align: 'left', render: (a) => a.articulador || <span className="text-slate-300">—</span> },
                { key: 'duracao', label: 'Duração', align: 'right', render: (a) => (a.duracao ? `${a.duracao}m` : '—') },
              ]}
            />
          )}

          {abaTabela === 'leads' && (
            <TabelaTemas
              rows={dados.leadsTema}
              initialSort={{ key: 'qtdNum', dir: 'desc' }}
              pageSize={100}
              empty="Nenhum lead classificado neste recorte temático."
              columns={[
                { key: 'sub', label: 'Subclasse', align: 'left', sortValue: (l) => l.temaObj.subclasse, render: (l) => <span className={`px-1.5 py-0.5 text-[10px] font-bold uppercase ${l.temaObj.badge}`}>{l.temaObj.subclasse}</span> },
                {
                  key: 'municipio', label: 'Município', align: 'left',
                  render: (l) => l.municipio ? (
                    <button onClick={(ev) => { ev.stopPropagation(); abrirMunicipio(l.municipio); }} className="font-bold text-teal-800 hover:underline">
                      {l.municipio}
                    </button>
                  ) : <span className="text-slate-300">—</span>,
                },
                { key: 'bairro', label: 'Bairro', align: 'left', render: (l) => l.bairro || <span className="text-slate-300">—</span> },
                { key: 'origem', label: 'Origem / Campanha', align: 'left', nowrap: false, render: (l) => l.origem || '—' },
                { key: 'qtdNum', label: 'Leads', align: 'right', render: (l) => <strong className="text-teal-700">{fmtInt(l.qtdNum)}</strong> },
              ]}
            />
          )}
        </div>
      </div>
    </div>
  );
}
