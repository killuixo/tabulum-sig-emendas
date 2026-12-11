import React, { useState, useMemo, useRef } from 'react';
import { norm, tituloMunicipio } from './eleitoral.jsx';
import { DIRETORIO_POR_NORM } from './diretoriosPsol.jsx';
import { baixarSvgPng } from './utilitarios.js';
import {
  RESULTADOS_TRAFEGO, MATRIZ_3X3_TRAFEGO, METRICAS_ELEITORAIS,
  calcularAnaliseTrafego, consultarTrafegoMunicipio,
  fmtInt, fmtDec, fmtBRL, fmtBRLCompact, fmtPct, fmtSigned, fmtSignedPct, fmtDataBr,
} from './motorTrafego.js';

/* ==========================================================================
   TABULUM — Módulo de Tráfego Online (BN3 / Meta × Eleições × Território)
   Paleta oficial: Carmesim (rose), Azul Esverdeado (teal), Amarelo (amber)
   e neutros (slate). Roxo (purple) usado EXCLUSIVAMENTE para o PSOL.
   Exporta: BadgeTrafego, TrafegoStatus, TrafegoPerfil, TrafegoView.
   ========================================================================== */

const fmtCompacto = (n) => {
  const v = Number(n) || 0;
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace('.', ',')} mi`;
  if (Math.abs(v) >= 1_000) return `${(v / 1_000).toFixed(1).replace('.', ',')} mil`;
  return fmtInt(v);
};

export function BadgeTrafego({ resultado }) {
  const r = RESULTADOS_TRAFEGO[resultado] || RESULTADOS_TRAFEGO.sem_trafego;
  return (
    <span title={r.desc} className={`inline-block px-1.5 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap ${r.badge}`}>
      {r.label}
    </span>
  );
}

const DeltaVotos = ({ v, pct }) => {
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

/* ---------------- Card de Status (para tela Configurações) ---------------- */
export function TrafegoStatus({ trafego, status, erro, recarregar }) {
  return (
    <div className="border border-slate-200 p-4 bg-white space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <h3 className="text-sm font-bold uppercase text-teal-800">Tráfego Online (BN3 / Meta)</h3>
        <div className="flex items-center gap-2">
          <span
            className={`px-2 py-0.5 text-[10px] font-extrabold uppercase ${
              status === 'ok'
                ? 'bg-teal-700 text-white'
                : status === 'ok-cache' || status === 'atualizando'
                ? 'bg-amber-300 text-slate-950'
                : 'bg-rose-700 text-white'
            }`}
          >
            {status === 'ok' ? 'Conectado' : status === 'atualizando' ? 'Atualizando...' : status === 'ok-cache' ? 'Cache local' : 'Indisponível'}
          </span>
          {recarregar && (
            <button type="button" onClick={recarregar} className="px-2.5 py-1 text-xs font-bold bg-amber-200 border border-slate-400 hover:bg-amber-300">
              Recarregar
            </button>
          )}
        </div>
      </div>
      {trafego ? (
        <p className="text-xs text-slate-700">
          <strong>{fmtInt(trafego.periodos.length)}</strong> períodos • <strong>{fmtInt(trafego.rgisMedidas)}/{fmtInt(trafego.regioes.length)}</strong> RGIs medidas •{' '}
          <strong>{fmtInt(trafego.posts.length)}</strong> posts catalogados •{' '}
          <strong>{fmtInt(trafego.evolucao.length)}</strong> leituras históricas.
        </p>
      ) : (
        <p className="text-xs text-slate-500">Sem dados carregados da planilha de Tráfego Online.</p>
      )}
      {erro && <p className="text-xs text-rose-700 font-semibold">Detalhe: {erro}</p>}
    </div>
  );
}

/* ---------------- Bloco para Ficha Completa do Município ------------------ */
export function TrafegoPerfil({ type, value, trafego }) {
  if (!trafego || type !== 'municipio' || !value) return null;
  const info = consultarTrafegoMunicipio(trafego, value);
  if (!info || !info.regiao) return null;
  const { rgi, regiao, posts } = info;

  return (
    <div className="p-4 border-b border-slate-200 bg-teal-50/40">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className="text-xs sm:text-sm font-bold uppercase text-teal-950 tracking-wider flex items-center">
          <span className="w-2 h-4 bg-teal-700 mr-2" />
          Tráfego Online (BN3 / Meta) • Região Imediata: {rgi}
        </h2>
        <span className="text-[11px] font-semibold text-slate-600">
          Leitura regional ({regiao.municipiosQtd} municípios)
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="bg-white border border-slate-200 p-2.5">
          <p className="text-[10px] font-bold uppercase text-slate-400">Envolvidos (04/10)</p>
          <p className="text-base font-extrabold text-teal-900">
            {regiao.semLeitura ? '< 1 mil' : fmtInt(regiao.envFinal || regiao.envAtualMedio)}
          </p>
          {regiao.crescEnvPct !== null && (
            <p className="text-[11px] font-bold text-teal-700">{fmtSignedPct(regiao.crescEnvPct)} vs 16/07</p>
          )}
        </div>
        <div className="bg-white border border-slate-200 p-2.5">
          <p className="text-[10px] font-bold uppercase text-slate-400">Cobertura Eleitorado</p>
          <p className="text-base font-extrabold text-rose-700">
            {regiao.semLeitura ? 'Sem leitura' : fmtPct(regiao.coberturaPct, 1)}
          </p>
          <p className="text-[11px] text-slate-500">Eleitorado RGI: {fmtCompacto(regiao.eleitoradoRegiao)}</p>
        </div>
        <div className="bg-white border border-slate-200 p-2.5">
          <p className="text-[10px] font-bold uppercase text-slate-400">Faixa Atual (Meta)</p>
          <p className="text-base font-extrabold text-slate-900">
            {regiao.envMinAtual > 0 ? `${fmtCompacto(regiao.envMinAtual)} – ${fmtCompacto(regiao.envMaxAtual)}` : '< 1 mil'}
          </p>
          <p className="text-[11px] text-slate-500">{regiao.statusLeitura}</p>
        </div>
        <div className="bg-white border border-slate-200 p-2.5">
          <p className="text-[10px] font-bold uppercase text-slate-400">Posts citando a cidade</p>
          <p className="text-base font-extrabold text-amber-800">{fmtInt(posts.length)}</p>
          <p className="text-[11px] text-slate-500">
            {posts.length > 0 ? `${fmtCompacto(posts.reduce((s, p) => s + p.vizTotal, 0))} viz.` : 'Nenhum post direto'}
          </p>
        </div>
      </div>

      {posts.length > 0 && (
        <div className="mt-2.5 bg-white border border-slate-200 divide-y divide-slate-100 text-xs">
          {posts.slice(0, 4).map((p) => (
            <div key={p.id} className="px-3 py-1.5 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <span className="text-[10px] font-bold uppercase text-teal-800 mr-2">{fmtDataBr(p.data)} • {p.temaClasse}</span>
                <span className="text-slate-700 truncate block">{p.legenda}</span>
              </div>
              <div className="flex items-center gap-3 flex-shrink-0 text-[11px]">
                <span><strong>{fmtCompacto(p.vizTotal)}</strong> viz.</span>
                <span className="text-rose-700 font-bold">{fmtCompacto(p.intTotal)} int.</span>
                {p.url && (
                  <a href={p.url} target="_blank" rel="noopener noreferrer" className="text-teal-700 font-bold hover:underline">
                    Abrir ↗
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------- Legenda Interativa da Matriz 3×3 ------------------------ */
function LegendaMatrizTrafego({ metaX, faixas, contagem, celulaAtiva, onSelect }) {
  return (
    <div className="bg-white border border-slate-300 p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold uppercase text-slate-900">Matriz 3×3: Cobertura Digital × {metaX.label}</span>
        {celulaAtiva && (
          <button type="button" onClick={() => onSelect('')} className="text-[11px] font-bold text-rose-700 hover:underline">
            Limpar
          </button>
        )}
      </div>
      <p className="text-[11px] text-slate-600 leading-snug">
        Clique em qualquer quadrado para destacar no mapa e listar as cidades correspondentes.
      </p>

      <div className="grid grid-cols-[64px_1fr] gap-2 items-center">
        <div className="space-y-3 text-[10px] font-bold uppercase text-slate-600 text-right pr-1">
          <div>Alta cob.<br /><span className="font-normal text-slate-400">≥ {fmtPct(faixas.p66Y, 1)}</span></div>
          <div>Média<br /><span className="font-normal text-slate-400">≥ {fmtPct(faixas.p33Y, 1)}</span></div>
          <div>Baixa<br /><span className="font-normal text-slate-400">&lt; {fmtPct(faixas.p33Y, 1)}</span></div>
        </div>

        <div className="space-y-1">
          {[2, 1, 0].map((fy) => (
            <div key={fy} className="grid grid-cols-3 gap-1">
              {[0, 1, 2].map((fx) => {
                const id = `${fy}_${fx}`;
                const cel = MATRIZ_3X3_TRAFEGO[id];
                const ativo = celulaAtiva === id;
                const qtd = contagem[id] || 0;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelect(ativo ? '' : id)}
                    title={`${cel.titulo}: ${cel.desc}`}
                    style={{ background: cel.cor, color: cel.texto }}
                    className={`p-1.5 text-center border transition-all ${
                      ativo ? 'ring-2 ring-slate-950 border-slate-950 scale-[1.03]' : 'border-slate-400/60 hover:opacity-90'
                    }`}
                  >
                    <div className="text-sm font-extrabold leading-tight">{fmtInt(qtd)}</div>
                    <div className="text-[9px] font-bold leading-tight truncate">{cel.curto}</div>
                  </button>
                );
              })}
            </div>
          ))}
          <div className="grid grid-cols-3 text-center text-[10px] font-bold uppercase text-slate-600 pt-1">
            <span>Baixo</span>
            <span>Médio</span>
            <span>Alto ({metaX.label})</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Mapa Interativo de SC (Tráfego Online) ------------------ */
function MapaTrafegoSC({ analise, mapGeoJson, modo, celulaAtiva, mostrarPinsPsol, onOpenMunicipio }) {
  const [hover, setHover] = useState(null);

  const geo = useMemo(() => {
    if (!mapGeoJson?.features) return null;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const eachRing = (g, fn) => {
      if (g.type === 'Polygon') g.coordinates.forEach(fn);
      else if (g.type === 'MultiPolygon') g.coordinates.forEach((p) => p.forEach(fn));
    };
    mapGeoJson.features.forEach((f) =>
      eachRing(f.geometry, (rg) =>
        rg.forEach((c) => {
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
    const proj = (c) => [(c[0] - minX) * scale + ox, h - (c[1] - minY) * scale - oy];
    const ringStr = (rg) => 'M' + rg.map((c) => proj(c).join(',')).join('L') + 'Z';
    const path = (g) =>
      g.type === 'Polygon'
        ? g.coordinates.map(ringStr).join(' ')
        : g.type === 'MultiPolygon'
        ? g.coordinates.map((p) => p.map(ringStr).join(' ')).join(' ')
        : '';

    const centroide = (g) => {
      const rg = g.type === 'Polygon' ? g.coordinates[0] : g.type === 'MultiPolygon' ? g.coordinates[0]?.[0] : null;
      if (!rg?.length) return null;
      let sx = 0, sy = 0;
      rg.forEach((c) => { sx += c[0]; sy += c[1]; });
      return proj([sx / rg.length, sy / rg.length]);
    };

    return {
      w, h,
      feats: mapGeoJson.features.map((f) => {
        const c = centroide(f.geometry);
        return { nome: f.properties.name, n: norm(f.properties.name), d: path(f.geometry), cx: c ? c[0] : null, cy: c ? c[1] : null };
      }),
    };
  }, [mapGeoJson]);

  if (!geo) return <div className="p-10 text-center text-xs text-slate-500">Carregando mapa de Santa Catarina...</div>;

  const obterEstilo = (c) => {
    if (!c) return { fill: '#e2e8f0', opacity: 0.45, stroke: '#94a3b8', sw: 0.55 };
    if (modo === 'conversao') {
      const res = RESULTADOS_TRAFEGO[c.resTrafego] || RESULTADOS_TRAFEGO.sem_trafego;
      return { fill: res.cor, opacity: 1, stroke: '#334155', sw: 0.65 };
    }
    if (modo === 'cobertura') {
      const p = c.coberturaRgi || 0;
      const fill = c.semLeituraRgi ? '#e2e8f0' : p >= 3 ? '#9f1239' : p >= 2 ? '#be123c' : p >= 1.3 ? '#0f766e' : p > 0 ? '#5eead4' : '#f1f5f9';
      return { fill, opacity: 1, stroke: '#334155', sw: 0.65 };
    }
    const cel = MATRIZ_3X3_TRAFEGO[c.celId] || MATRIZ_3X3_TRAFEGO['0_0'];
    if (celulaAtiva && c.celId !== celulaAtiva) return { fill: '#f1f5f9', opacity: 0.35, stroke: '#cbd5e1', sw: 0.5 };
    if (celulaAtiva && c.celId === celulaAtiva) return { fill: cel.cor, opacity: 1, stroke: '#0f172a', sw: 1.2 };
    return { fill: cel.cor, opacity: 1, stroke: '#334155', sw: 0.65 };
  };

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${geo.w} ${geo.h}`} className="w-full h-auto select-none" onClick={() => setHover(null)}>
        {geo.feats.map((f, i) => {
          const c = analise.cidadePorNorm.get(f.n);
          const st = obterEstilo(c);
          return (
            <path
              key={i}
              d={f.d}
              fill={st.fill}
              fillOpacity={st.opacity}
              stroke={st.stroke}
              strokeWidth={st.sw}
              className="hover:stroke-[2.2px] hover:stroke-slate-950 cursor-pointer transition-colors"
              onMouseEnter={(e) => setHover({ c, nomeGeo: f.nome, x: e.clientX, y: e.clientY })}
              onMouseMove={(e) => setHover((h) => (h ? { ...h, x: e.clientX, y: e.clientY } : h))}
              onMouseLeave={() => setHover(null)}
              onClick={(e) => {
                e.stopPropagation();
                if (onOpenMunicipio) onOpenMunicipio(c ? c.nome : tituloMunicipio(f.nome));
              }}
            />
          );
        })}

        {/* Pins exclusivos do PSOL (roxo com centro amarelo) */}
        {mostrarPinsPsol &&
          geo.feats.map((f, i) => {
            const dir = DIRETORIO_POR_NORM.get(f.n);
            if (!dir || f.cx === null || f.cy === null) return null;
            const c = analise.cidadePorNorm.get(f.n);
            const apagado = Boolean(modo === 'matriz' && celulaAtiva && c && c.celId !== celulaAtiva);
            return (
              <g key={`psol-${i}`} className="pointer-events-none" opacity={apagado ? 0.25 : 0.95}>
                <circle cx={f.cx} cy={f.cy} r={4.2} fill="#581c87" stroke="#ffffff" strokeWidth="1.2" />
                <circle cx={f.cx} cy={f.cy} r={1.5} fill="#fde047" />
              </g>
            );
          })}
      </svg>

      {hover && (
        <div
          className="fixed z-50 bg-white border-2 border-slate-900 shadow-lg p-3 text-xs pointer-events-none"
          style={{
            left: Math.min(hover.x + 16, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 290),
            top: Math.max(12, hover.y - 12),
            width: 278,
          }}
        >
          <p className="font-extrabold text-slate-900 uppercase text-sm">{hover.c ? hover.c.nome : tituloMunicipio(hover.nomeGeo)}</p>
          {hover.c ? (
            <div className="space-y-1 border-t border-slate-200 pt-1.5 mt-1 text-slate-800">
              <p><strong>RGI (BN3):</strong> {hover.c.rgi || '—'}</p>
              <p>
                <strong>Cobertura RGI:</strong>{' '}
                <strong className="text-rose-700">{hover.c.semLeituraRgi ? '< 1 mil (sem leitura)' : fmtPct(hover.c.coberturaRgi, 1)}</strong>
                {!hover.c.semLeituraRgi && <span className="text-slate-500"> ({fmtCompacto(hover.c.envRgi)} env.)</span>}
              </p>
              <p>
                <strong>Votos ({analise.anoComp}):</strong> {fmtInt(hover.c.vComp)}{' '}
                <DeltaVotos v={hover.c.delta} pct={hover.c.deltaPct} />
              </p>
              <p>
                <strong>Emendas / Diárias:</strong> {hover.c.emendas ? fmtBRLCompact(hover.c.emendas) : '—'} • {fmtDec(hover.c.diariasAgenda)} d.
              </p>
              <p><strong>Leads:</strong> {fmtInt(hover.c.leads)}</p>
              <div className="pt-1">
                {modo === 'conversao' ? (
                  <BadgeTrafego resultado={hover.c.resTrafego} />
                ) : (
                  <span
                    className="inline-block px-2 py-0.5 text-[10px] font-bold uppercase border border-slate-400"
                    style={{ background: MATRIZ_3X3_TRAFEGO[hover.c.celId].cor, color: MATRIZ_3X3_TRAFEGO[hover.c.celId].texto }}
                  >
                    {MATRIZ_3X3_TRAFEGO[hover.c.celId].titulo}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <p className="text-slate-500 mt-1">Fora do recorte ativo.</p>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------------- Curva SVG de Evolução dos Envolvidos -------------------- */
function CurvaEvolucaoSVG({ pontos }) {
  if (!pontos || pontos.length < 2) return <p className="text-xs text-slate-400 p-4">Sem série histórica suficiente.</p>;
  const w = 760, h = 210, padL = 56, padR = 24, padT = 20, padB = 34;
  const maxVal = Math.max(...pontos.map((p) => p.e90 || 0), 1) * 1.1;
  const xOf = (i) => padL + (i / (pontos.length - 1)) * (w - padL - padR);
  const yOf = (v) => padT + (1 - v / maxVal) * (h - padT - padB);
  const lineD = pontos.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(p.e90).toFixed(1)}`).join(' ');
  const areaD = `${lineD} L${xOf(pontos.length - 1).toFixed(1)},${(h - padB).toFixed(1)} L${padL},${(h - padB).toFixed(1)} Z`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto">
      {[0, 0.25, 0.5, 0.75, 1].map((t, idx) => {
        const y = padT + t * (h - padT - padB);
        const val = Math.round(maxVal * (1 - t));
        return (
          <g key={idx}>
            <line x1={padL} x2={w - padR} y1={y} y2={y} stroke="#e2e8f0" strokeWidth="1" />
            <text x={padL - 8} y={y + 3} textAnchor="end" fontSize="10" fill="#64748b">{fmtCompacto(val)}</text>
          </g>
        );
      })}
      <path d={areaD} fill="#0f766e" fillOpacity="0.12" />
      <path d={lineD} fill="none" stroke="#0f766e" strokeWidth="2.6" />
      {pontos.map((p, i) => {
        const x = xOf(i), y = yOf(p.e90);
        const mostrarLabel = i === 0 || i === pontos.length - 1 || i % Math.ceil(pontos.length / 8) === 0;
        const ehEleicao = p.data === '2026-10-04';
        return (
          <g key={p.data}>
            <circle cx={x} cy={y} r={ehEleicao ? 5 : 3.5} fill={ehEleicao ? '#be123c' : '#0f766e'} stroke="#ffffff" strokeWidth="1.5">
              <title>{`${fmtDataBr(p.data)} (${p.fase}): ${fmtInt(p.e90)} envolvidos (E90D)`}</title>
            </circle>
            {ehEleicao && (
              <text x={x} y={y - 10} textAnchor="middle" fontSize="10" fontWeight="bold" fill="#be123c">
                Eleição ({fmtCompacto(p.e90)})
              </text>
            )}
            {mostrarLabel && (
              <text x={x} y={h - 10} textAnchor="middle" fontSize="10" fill="#475569">
                {fmtDataBr(p.data).slice(0, 5)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/* ============================ TELA PRINCIPAL ============================== */
export function TrafegoView({
  trafego, status, erro, recarregar,
  dadosBase, emendasTodas = [], agenda, leads, mapGeoJson,
  openEntityFicha, exportRows,
}) {
  const [periodoId, setPeriodoId] = useState('');
  const [excluirFloripa, setExcluirFloripa] = useState(false);
  const [modoMapa, setModoMapa] = useState('matriz'); // 'matriz' | 'conversao' | 'cobertura'
  const [metricaX, setMetricaX] = useState('vComp');
  const [celulaAtiva, setCelulaAtiva] = useState('');
  const [mostrarPinsPsol, setMostrarPinsPsol] = useState(true);
  const [rgiAberta, setRgiAberta] = useState('');
  const [sortRgi, setSortRgi] = useState({ key: 'envFinal', dir: 'desc' });
  const [filtroPosts, setFiltroPosts] = useState({ busca: '', periodo: '', rede: '', origem: '', tema: '' });
  const [sortPosts, setSortPosts] = useState({ key: 'intTotal', dir: 'desc' });
  const mapaRef = useRef(null);

  const analise = useMemo(
    () => calcularAnaliseTrafego({ trafego, dadosBase, emendasTodas, agenda, leads, metricaX, excluirFloripa }),
    [trafego, dadosBase, emendasTodas, agenda, leads, metricaX, excluirFloripa]
  );

  const periodoAtivo = useMemo(() => {
    if (!trafego?.periodos?.length) return null;
    return trafego.periodos.find((p) => p.id === periodoId) || trafego.campanha || trafego.periodos[0];
  }, [trafego, periodoId]);

  const rgisOrdenadas = useMemo(() => {
    if (!analise) return [];
    const { key, dir } = sortRgi;
    return [...analise.rgis].sort((a, b) => {
      const va = a[key], vb = b[key];
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;
      const cmp = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'pt-BR');
      return dir === 'asc' ? cmp : -cmp;
    });
  }, [analise, sortRgi]);

  const opcoesPosts = useMemo(() => {
    const ps = trafego?.posts || [];
    return {
      periodos: [...new Set(ps.map((p) => p.periodo).filter(Boolean))],
      redes: [...new Set(ps.map((p) => p.rede).filter(Boolean))],
      origens: [...new Set(ps.map((p) => p.origem).filter(Boolean))],
      temas: [...new Set(ps.map((p) => p.temaClasse).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    };
  }, [trafego]);

  const postsFiltrados = useMemo(() => {
    const ps = trafego?.posts || [];
    const bNorm = norm(filtroPosts.busca);
    const list = ps.filter((p) => {
      if (filtroPosts.periodo && p.periodo !== filtroPosts.periodo) return false;
      if (filtroPosts.rede && p.rede !== filtroPosts.rede) return false;
      if (filtroPosts.origem && p.origem !== filtroPosts.origem) return false;
      if (filtroPosts.tema && p.temaClasse !== filtroPosts.tema) return false;
      if (bNorm && !norm(`${p.legenda} ${p.cidade} ${p.temaClasse} ${p.temaSub}`).includes(bNorm)) return false;
      return true;
    });
    const { key, dir } = sortPosts;
    return [...list].sort((a, b) => {
      const va = a[key], vb = b[key];
      const cmp = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va || '').localeCompare(String(vb || ''), 'pt-BR');
      return dir === 'asc' ? cmp : -cmp;
    });
  }, [trafego, filtroPosts, sortPosts]);

  if (!trafego || !analise) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10">
        <div className="bg-white border border-slate-300 p-6 space-y-3 text-center">
          <p className="text-sm font-extrabold uppercase text-slate-900">
            {status === 'loading' ? 'Carregando dados de Tráfego Online (BN3)...' : 'Base de Tráfego Online indisponível'}
          </p>
          {erro && <p className="text-xs text-rose-700">{erro}</p>}
          {recarregar && (
            <button type="button" onClick={recarregar} className="px-4 py-1.5 text-xs font-bold bg-teal-700 text-white hover:bg-teal-800">
              Tentar novamente
            </button>
          )}
        </div>
      </div>
    );
  }

  const metaX = METRICAS_ELEITORAIS.find((m) => m.key === metricaX) || METRICAS_ELEITORAIS[0];
  const cidadesCelula = celulaAtiva ? analise.cidades.filter((c) => c.celId === celulaAtiva).sort((a, b) => b.vComp - a.vComp) : [];
  const ultLeitura = trafego.evolucao[trafego.evolucao.length - 1] || null;
  const priLeitura = trafego.evolucao[0] || null;
  const leituraEleicao = trafego.evolucao.find((e) => e.data === '2026-10-04') || ultLeitura;
  const E = analise.efeito;

  const toggleSortRgi = (key) => setSortRgi((s) => ({ key, dir: s.key === key && s.dir === 'desc' ? 'asc' : 'desc' }));
  const toggleSortPosts = (key) => setSortPosts((s) => ({ key, dir: s.key === key && s.dir === 'desc' ? 'asc' : 'desc' }));

  const exportarRgisCsv = () => {
    if (!exportRows) return;
    exportRows(
      rgisOrdenadas.map((r) => ({
        RGI: r.rgi,
        Municipios: r.municipiosQtd,
        Envolvidos_16_07: r.envInicio,
        Envolvidos_04_10: r.envFinal,
        Cobertura_Eleitorado_Pct: r.coberturaPct.toFixed(1).replace('.', ','),
        Status: r.statusLeitura,
        Votos_Antes: r.vBase,
        Votos_Depois: r.vComp,
        Variacao_Votos: r.delta,
        Variacao_Pct: r.deltaPct.toFixed(1).replace('.', ','),
        Emendas_RS: r.emendas.toFixed(2).replace('.', ','),
        Diarias: r.diarias.toFixed(1).replace('.', ','),
        Leads: r.leads,
        Diretorios_PSOL: r.psolQtd,
        Conversao: RESULTADOS_TRAFEGO[r.resTrafego]?.label || '',
        Matriz_3x3: MATRIZ_3X3_TRAFEGO[r.celId]?.titulo || '',
      })),
      'tabulum_trafego_24_rgis.csv'
    );
  };

  return (
    <div className="max-w-[98%] xl:max-w-[1600px] mx-auto px-3 sm:px-4 py-4 space-y-4">
      {/* 1. CABEÇALHO E CONTROLES */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-base sm:text-lg font-extrabold uppercase text-slate-900 tracking-tight">
              Tráfego Online — BN3 / Meta × Território &amp; Votos
            </h1>
            <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase bg-teal-800 text-amber-200">
              Planilha Própria • Somente-leitura
            </span>
          </div>
          <p className="text-xs text-slate-600">
            Análise eleitoral e contínua de mídia orgânica, mídia paga, 24 Regiões Imediatas (RGIs), temas e conversão em votos ({analise.anoBase}→{analise.anoComp}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {trafego.periodos.length > 1 && (
            <select
              value={periodoAtivo?.id || ''}
              onChange={(e) => setPeriodoId(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-bold bg-white border-2 border-slate-900 text-slate-900"
            >
              {trafego.periodos.map((p) => (
                <option key={p.id} value={p.id}>{p.rotulo}</option>
              ))}
            </select>
          )}

          <div className="flex border-2 border-slate-900 bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setExcluirFloripa(false)}
              className={`px-2.5 py-1.5 text-xs font-extrabold ${!excluirFloripa ? 'bg-rose-700 text-white' : 'text-slate-700 hover:bg-amber-100'}`}
            >
              SC Inteira (24 RGIs)
            </button>
            <button
              type="button"
              onClick={() => setExcluirFloripa(true)}
              className={`px-2.5 py-1.5 text-xs font-extrabold border-l border-slate-900 ${excluirFloripa ? 'bg-rose-700 text-white' : 'text-slate-700 hover:bg-amber-100'}`}
            >
              Só Interior (sem Floripa)
            </button>
          </div>

          <button type="button" onClick={exportarRgisCsv} className="px-3 py-1.5 text-xs font-extrabold bg-amber-300 text-slate-950 border border-slate-800 hover:bg-amber-400">
            Baixar CSV (RGIs)
          </button>
          <button type="button" onClick={() => window.print()} className="px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-teal-700 hover:text-white">
            PDF
          </button>
          {recarregar && (
            <button type="button" onClick={recarregar} className="px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-amber-100">
              {status === 'atualizando' ? 'Atualizando...' : 'Atualizar'}
            </button>
          )}
        </div>
      </div>

      {/* 2. KPIs EXECUTIVOS DO PERÍODO SELECIONADO */}
      {periodoAtivo && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <div className="bg-white border border-slate-300 border-t-4 border-t-rose-700 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Investimento Mídia</p>
            <p className="text-lg font-extrabold text-rose-800">{fmtBRL(periodoAtivo.investimento)}</p>
            <p className="text-[11px] text-slate-600">
              {periodoAtivo.cpm !== null ? `CPM ${fmtBRL(periodoAtivo.cpm)} • CPI ${fmtBRL(periodoAtivo.cpi)}` : 'Período 100% orgânico'}
            </p>
          </div>
          <div className="bg-white border border-slate-300 border-t-4 border-t-teal-700 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Visualizações Totais</p>
            <p className="text-lg font-extrabold text-teal-900">{fmtCompacto(periodoAtivo.vizTotal)}</p>
            <p className="text-[11px] text-slate-600">
              Org: <strong>{fmtCompacto(periodoAtivo.vizOrg)}</strong> • Pago: <strong>{fmtPct(periodoAtivo.pctVizPaga, 0)}</strong>
            </p>
          </div>
          <div className="bg-white border border-slate-300 border-t-4 border-t-amber-400 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Interações Totais</p>
            <p className="text-lg font-extrabold text-amber-800">{fmtCompacto(periodoAtivo.intTotal)}</p>
            <p className="text-[11px] text-slate-600">
              Taxa: <strong>{fmtPct(periodoAtivo.taxaIntGeral, 1)}</strong> • Pago: <strong>{fmtPct(periodoAtivo.pctIntPaga, 0)}</strong>
            </p>
          </div>
          <div className="bg-white border border-slate-300 border-t-4 border-t-teal-800 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Base de Envolvidos (E90D)</p>
            <p className="text-lg font-extrabold text-teal-800">{fmtInt(leituraEleicao?.e90 || trafego.totalEnvCampanha)}</p>
            <p className="text-[11px] text-teal-700 font-bold">
              {priLeitura && leituraEleicao && priLeitura.e90 > 0
                ? `${fmtSignedPct(((leituraEleicao.e90 - priLeitura.e90) / priLeitura.e90) * 100)} desde ${fmtDataBr(priLeitura.data).slice(0, 5)}`
                : 'Leitura estadual'}
            </p>
          </div>
          <div className="bg-white border border-slate-300 border-t-4 border-t-rose-800 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Posts &amp; Impulsionados</p>
            <p className="text-lg font-extrabold text-slate-900">{fmtInt(periodoAtivo.postsPublicados)} posts</p>
            <p className="text-[11px] text-slate-600">
              {fmtInt(periodoAtivo.postsImpulsionados)} impulsionados • Darks: {fmtBRLCompact(periodoAtivo.invDarks)}
            </p>
          </div>
          <div className="bg-white border border-slate-300 border-t-4 border-t-amber-500 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Cobertura Regional</p>
            <p className="text-lg font-extrabold text-slate-900">{fmtInt(trafego.rgisMedidas)} / 24 RGIs</p>
            <p className="text-[11px] text-slate-600">
              Corte forte: <strong>≥ {fmtPct(analise.corteCobertura, 1)}</strong> do eleitorado
            </p>
          </div>
        </div>
      )}

      {/* 3. MAPA INTERATIVO DE SC + MATRIZ 3×3 + "O QUE OS DADOS MOSTRAM" */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-white border border-slate-300 shadow-xs">
          <div className="bg-slate-50 border-b border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs sm:text-sm font-extrabold uppercase text-slate-900">
                Mapa de Tráfego Online × Votos em Santa Catarina
              </h2>
              <p className="text-[11px] text-slate-600">
                Os 295 municípios herdam a leitura regional da sua RGI (IBGE/BN3) e cruzam com o resultado oficial das urnas.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <label className="flex items-center gap-1.5 text-[11px] font-bold text-purple-900 cursor-pointer">
                <input type="checkbox" className="accent-purple-900" checked={mostrarPinsPsol} onChange={(e) => setMostrarPinsPsol(e.target.checked)} />
                Pins PSOL
              </label>
              <button
                type="button"
                onClick={() => baixarSvgPng(mapaRef.current, `tabulum_mapa_trafego_${modoMapa}.png`)}
                className="px-2.5 py-1 text-[11px] font-bold bg-white border border-slate-300 hover:bg-amber-100"
              >
                Baixar PNG
              </button>
            </div>
          </div>

          <div className="p-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 print:hidden">
            <div className="flex flex-wrap gap-1.5">
              {[
                ['matriz', 'Matriz 3×3 (Tráfego × Votos)'],
                ['conversao', 'Conversão do Tráfego'],
                ['cobertura', 'Intensidade (% Eleitorado)'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => { setModoMapa(id); setCelulaAtiva(''); }}
                  className={`px-2.5 py-1 text-xs font-bold border transition-colors ${
                    modoMapa === id ? 'bg-teal-800 text-white border-teal-900' : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-amber-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {modoMapa === 'matriz' && (
              <div className="flex flex-wrap items-center gap-1 text-xs">
                <span className="text-[10px] font-bold uppercase text-slate-500 mr-1">Eixo X:</span>
                {METRICAS_ELEITORAIS.map((mx) => (
                  <button
                    key={mx.key}
                    type="button"
                    onClick={() => { setMetricaX(mx.key); setCelulaAtiva(''); }}
                    className={`px-2 py-0.5 text-[11px] font-bold border ${
                      metricaX === mx.key ? 'bg-rose-700 text-white border-rose-800' : 'bg-white text-slate-700 border-slate-300 hover:bg-rose-50'
                    }`}
                  >
                    {mx.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="p-3" ref={mapaRef}>
            <MapaTrafegoSC
              analise={analise}
              mapGeoJson={mapGeoJson}
              modo={modoMapa}
              celulaAtiva={celulaAtiva}
              mostrarPinsPsol={mostrarPinsPsol}
              onOpenMunicipio={openEntityFicha ? (nome) => openEntityFicha('municipio', nome) : null}
            />
          </div>
        </div>

        {/* Coluna lateral: Legenda + Efeito do Tráfego & Cruzamento com Emendas/Agendas/Leads */}
        <div className="lg:col-span-4 space-y-3">
          {modoMapa === 'matriz' ? (
            <LegendaMatrizTrafego
              metaX={metaX}
              faixas={analise.faixasMun}
              contagem={analise.contagemCelulasMun}
              celulaAtiva={celulaAtiva}
              onSelect={setCelulaAtiva}
            />
          ) : modoMapa === 'conversao' ? (
            <div className="bg-white border border-slate-300 p-3.5 space-y-2">
              <p className="text-xs font-extrabold uppercase text-slate-900">Conversão Eleitoral do Tráfego</p>
              {Object.entries(RESULTADOS_TRAFEGO).map(([k, r]) => (
                <div key={k} className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-3 h-3 flex-shrink-0 border border-slate-500" style={{ background: r.cor }} />
                    <span className="truncate font-semibold text-slate-800" title={r.desc}>{r.label}</span>
                  </div>
                  <strong className="text-slate-900">{fmtInt(analise.contagemResultadosMun[k] || 0)}</strong>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white border border-slate-300 p-3.5 space-y-2 text-xs">
              <p className="text-xs font-extrabold uppercase text-slate-900">Cobertura Digital (% do Eleitorado)</p>
              {[
                ['#9f1239', 'Acima de 3,0% (Fortaleza)'],
                ['#be123c', '2,0% a 3,0% (Muito forte)'],
                ['#0f766e', '1,3% a 2,0% (Acima do corte)'],
                ['#5eead4', 'Até 1,3% (Medida)'],
                ['#e2e8f0', 'Sem leitura final (<1 mil)'],
              ].map(([cor, lbl]) => (
                <div key={lbl} className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 border border-slate-500" style={{ background: cor }} />
                  <span>{lbl}</span>
                </div>
              ))}
            </div>
          )}

          {/* O que os dados mostram (Tráfego × Emendas × Agendas × Leads) */}
          <div className="bg-white border border-slate-300 p-3.5 space-y-2.5 text-xs text-slate-800">
            <h3 className="text-xs font-extrabold uppercase text-slate-900 border-b border-slate-200 pb-1.5">
              O que os dados mostram (Tráfego × Ativos)
            </h3>

            <div className="p-2.5 bg-teal-50/70 border-l-4 border-teal-700 space-y-1">
              <p className="font-bold uppercase text-[11px] text-teal-950">Efeito do Tráfego Forte (≥ {fmtPct(E.corteCobertura, 1)})</p>
              <p className="leading-snug">
                Cidades em RGIs com tráfego forte (<strong>{fmtInt(E.comTrafQtd)}</strong>) tiveram ganho típico de{' '}
                <strong>{fmtSigned(E.ganhoMedianoComTraf)} votos ({fmtSignedPct(E.crescTipicoComTraf)})</strong>, contra{' '}
                <strong>{fmtSigned(E.ganhoMedianoSemTraf)} ({fmtSignedPct(E.crescTipicoSemTraf)})</strong> onde o tráfego foi baixo.
              </p>
            </div>

            <div className="p-2.5 bg-rose-50/70 border-l-4 border-rose-700 space-y-1">
              <p className="font-bold uppercase text-[11px] text-rose-900">Tráfego + Emendas + Agendas</p>
              <ul className="space-y-0.5 text-[11px]">
                <li>• Tráfego forte + Emenda ({E.qtdTrafMaisEmenda} cid.): <strong>{fmtSignedPct(E.crescTrafMaisEmenda)}</strong></li>
                <li>• Tráfego forte + Visita/Agenda ({E.qtdTrafMaisAgenda} cid.): <strong>{fmtSignedPct(E.crescTrafMaisAgenda)}</strong></li>
                <li>• Tráfego forte + Leads ({E.qtdTrafMaisLeads} cid.): <strong>{fmtSignedPct(E.crescTrafMaisLeads)}</strong></li>
                <li className="text-slate-500">• Sem nenhum desses ativos: <strong>{fmtSignedPct(E.crescNenhum)}</strong></li>
              </ul>
            </div>

            <div className="p-2.5 bg-amber-50/80 border-l-4 border-amber-400 space-y-1 text-[11px]">
              <p className="font-bold uppercase text-amber-950">Correlação Regional (Spearman)</p>
              <p>
                Cobertura Digital × Votos ({analise.anoComp}): <strong>{E.rhoRgiCoberturaVotos !== null ? E.rhoRgiCoberturaVotos.toFixed(2).replace('.', ',') : '—'}</strong> •{' '}
                × % Válidos: <strong>{E.rhoRgiCoberturaPctVal !== null ? E.rhoRgiCoberturaPctVal.toFixed(2).replace('.', ',') : '—'}</strong>
              </p>
              <p className="text-slate-600">
                As RGIs medidas concentram <strong>{E.votosTotaisEscopo > 0 ? fmtPct((E.votosEmRgisMedidas / E.votosTotaisEscopo) * 100, 1) : '—'}</strong> dos votos do recorte.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Lista de cidades da célula clicada na Matriz 3×3 */}
      {celulaAtiva && (
        <div className="bg-white border-2 border-slate-900 overflow-hidden">
          <div className="bg-amber-100 border-b border-slate-300 px-3.5 py-2 flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase text-slate-900">
              Cidades na célula "{MATRIZ_3X3_TRAFEGO[celulaAtiva].titulo}" ({fmtInt(cidadesCelula.length)})
            </span>
            <button type="button" onClick={() => setCelulaAtiva('')} className="text-xs font-bold text-rose-700 hover:underline">
              Fechar
            </button>
          </div>
          <div className="max-h-64 overflow-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="bg-slate-50 sticky top-0 border-b border-slate-300">
                <tr>
                  <th className="py-1.5 px-3 text-left font-bold uppercase text-[10px]">Município</th>
                  <th className="py-1.5 px-3 text-left font-bold uppercase text-[10px]">RGI</th>
                  <th className="py-1.5 px-3 text-right font-bold uppercase text-[10px]">Cob. RGI</th>
                  <th className="py-1.5 px-3 text-right font-bold uppercase text-[10px]">Votos {analise.anoComp}</th>
                  <th className="py-1.5 px-3 text-right font-bold uppercase text-[10px]">Variação</th>
                  <th className="py-1.5 px-3 text-right font-bold uppercase text-[10px]">Emendas</th>
                  <th className="py-1.5 px-3 text-right font-bold uppercase text-[10px]">Diárias</th>
                  <th className="py-1.5 px-3 text-right font-bold uppercase text-[10px]">Leads</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cidadesCelula.map((c) => (
                  <tr
                    key={c.norm}
                    onClick={() => openEntityFicha && openEntityFicha('municipio', c.nome)}
                    className="hover:bg-amber-50 cursor-pointer"
                  >
                    <td className="py-1.5 px-3 font-bold text-teal-800 hover:underline">{c.nome}</td>
                    <td className="py-1.5 px-3 text-slate-600">{c.rgi}</td>
                    <td className="py-1.5 px-3 text-right font-semibold text-rose-700">{c.semLeituraRgi ? '<1k' : fmtPct(c.coberturaRgi, 1)}</td>
                    <td className="py-1.5 px-3 text-right font-bold">{fmtInt(c.vComp)}</td>
                    <td className="py-1.5 px-3 text-right"><DeltaVotos v={c.delta} pct={c.deltaPct} /></td>
                    <td className="py-1.5 px-3 text-right">{c.emendas ? fmtBRLCompact(c.emendas) : '—'}</td>
                    <td className="py-1.5 px-3 text-right">{fmtDec(c.diariasAgenda)}</td>
                    <td className="py-1.5 px-3 text-right">{fmtInt(c.leads)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. EVOLUÇÃO DOS ENVOLVIDOS + COMPRA DE MÍDIA (PÚBLICOS, DARKS, FORMATOS, RETENÇÃO) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white border border-slate-300 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
            <div>
              <h2 className="text-xs sm:text-sm font-extrabold uppercase text-slate-900">Evolução Histórica de Envolvidos (E90D)</h2>
              <p className="text-[11px] text-slate-500">Pessoas que interagiram no Instagram/Facebook nos últimos 90 dias (da pré-campanha ao pós-eleição).</p>
            </div>
            {ultLeitura && ultLeitura.e180 > 0 && (
              <div className="flex gap-2 text-[11px]">
                <span className="px-2 py-0.5 bg-teal-50 border border-teal-300 font-bold text-teal-900">E180D: {fmtCompacto(ultLeitura.e180)}</span>
                <span className="px-2 py-0.5 bg-amber-100 border border-amber-400 font-bold text-slate-900">E30D: {fmtCompacto(ultLeitura.e30)}</span>
                <span className="px-2 py-0.5 bg-rose-50 border border-rose-300 font-bold text-rose-900">E7D: {fmtCompacto(ultLeitura.e7)}</span>
              </div>
            )}
          </div>
          <CurvaEvolucaoSVG pontos={trafego.evolucao} />
        </div>

        {periodoAtivo && (
          <div className="lg:col-span-5 bg-white border border-slate-300 p-4 space-y-3 text-xs">
            <h2 className="text-xs sm:text-sm font-extrabold uppercase text-slate-900 border-b border-slate-200 pb-2">
              Raio-X de Mídia • {periodoAtivo.rotulo}
            </h2>

            {/* Split Orgânico × Pago */}
            <div className="space-y-2">
              {[
                ['Visualizações', periodoAtivo.vizOrg, periodoAtivo.vizPaga, periodoAtivo.pctVizPaga],
                ['Interações', periodoAtivo.intOrg, periodoAtivo.intPaga, periodoAtivo.pctIntPaga],
              ].map(([lbl, org, pago, pctPago]) => (
                <div key={lbl}>
                  <div className="flex justify-between text-[11px] font-bold mb-0.5">
                    <span>{lbl}</span>
                    <span>
                      <span className="text-teal-800">Org {fmtCompacto(org)}</span> •{' '}
                      <span className="text-rose-700">Pago {fmtCompacto(pago)} ({fmtPct(pctPago, 0)})</span>
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-teal-700 flex overflow-hidden">
                    <div className="bg-teal-700 h-full" style={{ width: `${Math.max(0, 100 - pctPago)}%` }} />
                    <div className="bg-amber-400 h-full" style={{ width: `${Math.min(100, pctPago)}%` }} />
                  </div>
                </div>
              ))}
            </div>

            {/* Compra por Público (quando houver investimento) */}
            {periodoAtivo.investimento > 0 && (
              <div className="pt-2 border-t border-slate-200 space-y-1.5">
                <p className="text-[11px] font-extrabold uppercase text-slate-700">Eficiência por Público (CPI × 100)</p>
                <div className="grid grid-cols-3 gap-2">
                  {periodoAtivo.publicos.map((pub) => (
                    <div key={pub.id} className="border border-slate-200 bg-slate-50 p-2">
                      <p className="text-[10px] font-bold uppercase text-slate-500">{pub.label}</p>
                      <p className="text-sm font-extrabold text-teal-900">{pub.cpi100 !== null ? fmtBRL(pub.cpi100) : '—'}</p>
                      <p className="text-[10px] text-slate-600">{fmtBRLCompact(pub.investido)} • {fmtCompacto(pub.interacoes)} int.</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Retenção de Vídeo OU Formatos */}
            {periodoAtivo.retencao.v25 > 0 ? (
              <div className="pt-2 border-t border-slate-200 space-y-1">
                <p className="text-[11px] font-extrabold uppercase text-slate-700">Funil de Retenção de Vídeo (Mídia Paga)</p>
                {[
                  ['Viu 25% (Início)', 100, periodoAtivo.retencao.v25, 'bg-teal-700'],
                  ['Viu 50%', periodoAtivo.retencao.pct50, periodoAtivo.retencao.v50, 'bg-teal-600'],
                  ['Viu 75%', periodoAtivo.retencao.pct75, periodoAtivo.retencao.v75, 'bg-amber-400'],
                  ['Viu 100% (Fim)', periodoAtivo.retencao.pct100, periodoAtivo.retencao.v100, 'bg-rose-700'],
                ].map(([lbl, pct, val, cor]) => (
                  <div key={lbl} className="flex items-center gap-2 text-[11px]">
                    <span className="w-24 font-semibold text-slate-700">{lbl}</span>
                    <div className="flex-1 h-2 bg-slate-100">
                      <div className={`h-full ${cor}`} style={{ width: `${Math.min(100, pct)}%` }} />
                    </div>
                    <span className="w-20 text-right font-bold">{fmtPct(pct, 0)} ({fmtCompacto(val)})</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="pt-2 border-t border-slate-200 space-y-1">
                <p className="text-[11px] font-extrabold uppercase text-slate-700">Visualizações por Formato &amp; Rede</p>
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  {periodoAtivo.formatos.map((f) => (
                    <div key={f.id} className="flex justify-between px-2 py-1 bg-slate-50 border border-slate-200">
                      <span className="font-semibold">{f.label}</span>
                      <strong>{fmtCompacto(f.viz)}</strong>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 5. CRUZAMENTO TEMÁTICO (POSTS × EMENDAS × AGENDAS × LEADS) */}
      <div className="bg-white border border-slate-300 overflow-hidden">
        <div className="bg-teal-900 text-white px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider">
            Cruzamento Temático: Tráfego Online × Emendas × Agendas × Leads
          </span>
          <span className="text-[11px] text-amber-200">Classificação alinhada aos 5 Eixos Temáticos do Mandato</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead className="bg-amber-100 border-b border-slate-400">
              <tr>
                <th className="py-2 px-3 text-left font-extrabold uppercase text-[10px]">Eixo Temático</th>
                <th className="py-2 px-3 text-center font-extrabold uppercase text-[10px]">Posts</th>
                <th className="py-2 px-3 text-right font-extrabold uppercase text-[10px]">Visualizações</th>
                <th className="py-2 px-3 text-right font-extrabold uppercase text-[10px]">Interações</th>
                <th className="py-2 px-3 text-right font-extrabold uppercase text-[10px]">Taxa Int.</th>
                <th className="py-2 px-3 text-right font-extrabold uppercase text-[10px]">Investido</th>
                <th className="py-2 px-3 text-right font-extrabold uppercase text-[10px]">Emendas (R$)</th>
                <th className="py-2 px-3 text-center font-extrabold uppercase text-[10px]">Agendas</th>
                <th className="py-2 px-3 text-right font-extrabold uppercase text-[10px]">Leads</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {analise.porTema.map((t) => (
                <tr key={t.classeId} className="hover:bg-amber-50/70">
                  <td className="py-2 px-3 font-extrabold text-teal-900">{t.classe}</td>
                  <td className="py-2 px-3 text-center font-bold">{fmtInt(t.posts)}</td>
                  <td className="py-2 px-3 text-right">{fmtCompacto(t.vizTotal)}</td>
                  <td className="py-2 px-3 text-right font-bold text-rose-700">{fmtCompacto(t.intTotal)}</td>
                  <td className="py-2 px-3 text-right">{t.posts ? fmtPct(t.taxaInt, 1) : '—'}</td>
                  <td className="py-2 px-3 text-right">{t.investido ? fmtBRL(t.investido) : '—'}</td>
                  <td className="py-2 px-3 text-right font-semibold text-amber-900">{t.emendasVal ? fmtBRLCompact(t.emendasVal) : '—'}</td>
                  <td className="py-2 px-3 text-center">{fmtInt(t.agendasQtd)}</td>
                  <td className="py-2 px-3 text-right font-semibold text-teal-800">{fmtInt(t.leadsQtd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 6. TABELA DAS 24 REGIÕES GEOGRÁFICAS IMEDIATAS (EXPANSÍVEL POR MUNICÍPIO) */}
      <div className="bg-white border border-slate-300 overflow-hidden">
        <div className="bg-slate-800 text-white px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider">
            Desempenho por Região Geográfica Imediata ({fmtInt(rgisOrdenadas.length)} RGIs)
          </span>
          <span className="text-[11px] text-amber-200">Clique em uma RGI para abrir os municípios e acessar suas fichas</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs min-w-[1060px]">
            <thead className="bg-amber-100 border-b border-slate-400 select-none">
              <tr>
                {[
                  ['rgi', 'Região (RGI)', 'left'],
                  ['envInicio', 'Env. 16/07', 'right'],
                  ['envFinal', 'Env. 04/10', 'right'],
                  ['coberturaPct', 'Cob. Eleit.', 'right'],
                  ['vBase', `Votos ${analise.anoBase}`, 'right'],
                  ['vComp', `Votos ${analise.anoComp}`, 'right'],
                  ['delta', 'Variação', 'right'],
                  ['votosPorEnvolvido', 'Votos/Env.', 'right'],
                  ['emendas', 'Emendas', 'right'],
                  ['diarias', 'Diárias', 'right'],
                  ['leads', 'Leads', 'right'],
                  ['psolQtd', 'PSOL', 'center'],
                  ['resTrafego', 'Conversão', 'left'],
                ].map(([k, lbl, al]) => (
                  <th
                    key={k}
                    onClick={() => toggleSortRgi(k)}
                    className={`py-2 px-2.5 font-extrabold uppercase text-[10px] cursor-pointer hover:bg-amber-200 border-r border-slate-300 ${
                      al === 'right' ? 'text-right' : al === 'center' ? 'text-center' : 'text-left'
                    }`}
                  >
                    {lbl} {sortRgi.key === k ? (sortRgi.dir === 'asc' ? '▲' : '▼') : ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rgisOrdenadas.map((r) => {
                const aberta = rgiAberta === r.rgi;
                return (
                  <React.Fragment key={r.rgi}>
                    <tr onClick={() => setRgiAberta(aberta ? '' : r.rgi)} className="hover:bg-amber-50 cursor-pointer">
                      <td className="py-2 px-2.5 font-extrabold text-teal-900 border-r border-slate-200">
                        {aberta ? '▼ ' : '▸ '}{r.rgi} <span className="text-[10px] font-normal text-slate-500">({r.municipiosQtd})</span>
                      </td>
                      <td className="py-2 px-2.5 text-right border-r border-slate-200">{r.envInicio ? fmtInt(r.envInicio) : '—'}</td>
                      <td className="py-2 px-2.5 text-right font-bold border-r border-slate-200">
                        {r.semLeitura ? <span className="text-slate-400">&lt; 1 mil</span> : fmtInt(r.envFinal || r.envAtualMedio)}
                      </td>
                      <td className="py-2 px-2.5 text-right font-bold text-rose-700 border-r border-slate-200">
                        {r.semLeitura ? '—' : fmtPct(r.coberturaPct, 1)}
                      </td>
                      <td className="py-2 px-2.5 text-right border-r border-slate-200">{fmtInt(r.vBase)}</td>
                      <td className="py-2 px-2.5 text-right font-extrabold border-r border-slate-200">{fmtInt(r.vComp)}</td>
                      <td className="py-2 px-2.5 text-right border-r border-slate-200"><DeltaVotos v={r.delta} pct={r.deltaPct} /></td>
                      <td className="py-2 px-2.5 text-right border-r border-slate-200">
                        {r.votosPorEnvolvido !== null ? `${r.votosPorEnvolvido.toFixed(2).replace('.', ',')}×` : '—'}
                      </td>
                      <td className="py-2 px-2.5 text-right border-r border-slate-200">{r.emendas ? fmtBRLCompact(r.emendas) : '—'}</td>
                      <td className="py-2 px-2.5 text-right border-r border-slate-200">{fmtDec(r.diarias)}</td>
                      <td className="py-2 px-2.5 text-right border-r border-slate-200">{fmtInt(r.leads)}</td>
                      <td className="py-2 px-2.5 text-center border-r border-slate-200">
                        {r.psolQtd > 0 ? <span className="px-1.5 py-0.5 text-[10px] font-extrabold bg-purple-100 text-purple-900 border border-purple-400">{r.psolQtd}</span> : <span className="text-slate-300">0</span>}
                      </td>
                      <td className="py-2 px-2.5"><BadgeTrafego resultado={r.resTrafego} /></td>
                    </tr>
                    {aberta && (
                      <tr className="bg-slate-50">
                        <td colSpan="13" className="p-3 border-b-2 border-slate-400">
                          <p className="text-[11px] font-bold uppercase text-slate-600 mb-2">
                            Municípios da RGI {r.rgi} (clique para abrir a Ficha Completa):
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {[...r.cidadesLista].sort((a, b) => b.vComp - a.vComp).map((c) => (
                              <button
                                key={c.norm}
                                type="button"
                                onClick={(e) => { e.stopPropagation(); if (openEntityFicha) openEntityFicha('municipio', c.nome); }}
                                className="px-2 py-1 text-[11px] bg-white border border-slate-300 hover:border-teal-700 hover:bg-teal-50 text-left"
                              >
                                <strong className="text-teal-900">{c.nome}</strong> • {fmtInt(c.vComp)} v.{' '}
                                <span className={c.delta >= 0 ? 'text-teal-700 font-bold' : 'text-rose-700 font-bold'}>({fmtSigned(c.delta)})</span>
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 7. POSTS & ANÚNCIOS (ORGÂNICO × PAGO × TEMA × CIDADE) */}
      <div className="bg-white border border-slate-300 overflow-hidden">
        <div className="bg-rose-800 text-white px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider">
            Posts &amp; Anúncios Catalogados ({fmtInt(postsFiltrados.length)})
          </span>
          <span className="text-[11px] text-amber-200">Clique no cabeçalho para ordenar ou na cidade para abrir a ficha</span>
        </div>

        <div className="p-2.5 bg-slate-50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-xs print:hidden">
          <input
            type="text"
            value={filtroPosts.busca}
            onChange={(e) => setFiltroPosts((f) => ({ ...f, busca: e.target.value }))}
            placeholder="Buscar legenda, tema ou cidade..."
            className="px-2.5 py-1.5 bg-white border border-slate-300 focus:outline-none focus:border-teal-700"
          />
          <select value={filtroPosts.periodo} onChange={(e) => setFiltroPosts((f) => ({ ...f, periodo: e.target.value }))} className="px-2 py-1.5 bg-white border border-slate-300 font-semibold">
            <option value="">Todos os Períodos</option>
            {opcoesPosts.periodos.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
          <select value={filtroPosts.origem} onChange={(e) => setFiltroPosts((f) => ({ ...f, origem: e.target.value }))} className="px-2 py-1.5 bg-white border border-slate-300 font-semibold">
            <option value="">Orgânico e Impulsionado</option>
            {opcoesPosts.origens.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
          <select value={filtroPosts.tema} onChange={(e) => setFiltroPosts((f) => ({ ...f, tema: e.target.value }))} className="px-2 py-1.5 bg-white border border-slate-300 font-semibold">
            <option value="">Todos os Temas</option>
            {opcoesPosts.temas.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
          <select value={filtroPosts.rede} onChange={(e) => setFiltroPosts((f) => ({ ...f, rede: e.target.value }))} className="px-2 py-1.5 bg-white border border-slate-300 font-semibold">
            <option value="">Instagram e Facebook</option>
            {opcoesPosts.redes.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </div>

        <div className="overflow-x-auto max-h-[520px]">
          <table className="w-full border-collapse text-xs min-w-[980px]">
            <thead className="bg-amber-100 sticky top-0 border-b border-slate-400 select-none">
              <tr>
                {[
                  ['data', 'Data', 'left'],
                  ['legenda', 'Legenda / Conteúdo', 'left'],
                  ['temaClasse', 'Tema', 'left'],
                  ['cidade', 'Território', 'left'],
                  ['vizTotal', 'Viz. Total', 'right'],
                  ['intTotal', 'Int. Total', 'right'],
                  ['taxaInt', 'Taxa', 'right'],
                  ['investido', 'Investido', 'right'],
                  ['retencao100', 'Ret. 100%', 'right'],
                ].map(([k, lbl, al]) => (
                  <th
                    key={k}
                    onClick={() => toggleSortPosts(k)}
                    className={`py-2 px-2.5 font-extrabold uppercase text-[10px] cursor-pointer hover:bg-amber-200 border-r border-slate-300 ${
                      al === 'right' ? 'text-right' : 'text-left'
                    }`}
                  >
                    {lbl} {sortPosts.key === k ? (sortPosts.dir === 'asc' ? '▲' : '▼') : ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {postsFiltrados.map((p) => (
                <tr key={p.id} className="hover:bg-amber-50/60">
                  <td className="py-2 px-2.5 whitespace-nowrap border-r border-slate-200">
                    <div className="font-bold text-slate-900">{fmtDataBr(p.data)}</div>
                    <div className="text-[10px] text-slate-500">{p.rede} • {p.formato}</div>
                  </td>
                  <td className="py-2 px-2.5 max-w-md border-r border-slate-200">
                    <p className="text-slate-800 line-clamp-2">{p.legenda}</p>
                    <div className="mt-0.5 flex items-center gap-2 text-[10px]">
                      <span className={`px-1.5 py-0.2 font-bold uppercase ${p.investido > 0 || p.vizPaga > 0 ? 'bg-amber-200 text-slate-900' : 'bg-teal-50 text-teal-800 border border-teal-300'}`}>
                        {p.origem}
                      </span>
                      {p.url && (
                        <a href={p.url} target="_blank" rel="noopener noreferrer" className="text-teal-700 font-bold hover:underline">
                          Abrir post ↗
                        </a>
                      )}
                    </div>
                  </td>
                  <td className="py-2 px-2.5 border-r border-slate-200">
                    <div className="font-bold text-teal-900">{p.temaClasse}</div>
                    <div className="text-[10px] text-slate-500">{p.temaSub}</div>
                  </td>
                  <td className="py-2 px-2.5 border-r border-slate-200">
                    {!p.ehEstadual && openEntityFicha ? (
                      <button type="button" onClick={() => openEntityFicha('municipio', p.cidade)} className="font-bold text-rose-700 hover:underline text-left">
                        {p.cidade}
                      </button>
                    ) : (
                      <span className="text-slate-500">{p.cidade}</span>
                    )}
                  </td>
                  <td className="py-2 px-2.5 text-right border-r border-slate-200">
                    <div className="font-bold">{fmtCompacto(p.vizTotal)}</div>
                    {p.vizPaga > 0 && <div className="text-[10px] text-amber-800">{fmtPct(p.pctPago, 0)} pago</div>}
                  </td>
                  <td className="py-2 px-2.5 text-right font-bold text-rose-700 border-r border-slate-200">
                    <div>{fmtCompacto(p.intTotal)}</div>
                    {p.intPaga > 0 && <div className="text-[10px] font-normal text-slate-500">Pago: {fmtCompacto(p.intPaga)}</div>}
                  </td>
                  <td className="py-2 px-2.5 text-right border-r border-slate-200">{fmtPct(p.taxaInt, 1)}</td>
                  <td className="py-2 px-2.5 text-right font-semibold border-r border-slate-200">{p.investido > 0 ? fmtBRL(p.investido) : '—'}</td>
                  <td className="py-2 px-2.5 text-right">{p.retencao100 > 0 ? `${p.retencao100}%` : '—'}</td>
                </tr>
              ))}
              {postsFiltrados.length === 0 && (
                <tr>
                  <td colSpan="9" className="py-8 text-center text-xs font-bold uppercase text-slate-400">
                    Nenhum post encontrado com os filtros atuais.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
