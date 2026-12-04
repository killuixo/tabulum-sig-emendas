import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { norm } from './eleitoral.jsx';
import {
  fmtInt, fmtBRL, fmtBRLCompact, fmtHoras, fmtPct, fmtSigned, fmtSignedPct, fmtDataBr, dinheiroCsv,
} from './motorUnificado.js';
import {
  FILTROS_FLORIPA_PADRAO, MODOS_MAPA_FLORIPA, METRICAS_ELEITORAIS,
  RESULTADOS_MOBILIZACAO, RESULTADOS_AGENDAS, RESULTADOS_LEADS, RESULTADOS_EMENDAS,
  MATRIZ_3X3, calcularPainelFloripa,
} from './motorFloripa.js';

/* ==========================================================================
   TABULUM — Mapa e Painel Interativo de Florianópolis (56 Bairros REPLAN)
   Contorno oficial IBGE (/api/floripa?malha=1) + dados eleitorais (/api/floripa)
   cruzados com Mobilização, Agendas, Leads e Emendas.
   ========================================================================== */

const CACHE_DATA_KEY = 'tabulum_floripa_data_v1';
const CACHE_MALHA_KEY = 'tabulum_floripa_malha_v1';

const REGIOES_ORD = ['Central', 'Sul', 'Norte', 'Continental', 'Leste'];
const ZONAS_ORD = ['12', '13', '100', '101'];

const POLOS_ROTULO = new Set([
  'CENTRO', 'CAMPECHE', 'TRINDADE', 'INGLESES', 'CANASVIEIRAS',
  'LAGOADACONCEICAO', 'BARRADALAGOA', 'RIOVERMELHO', 'PANTANODOSUL',
  'RIBEIRAODAILHA', 'ESTREITO', 'COQUEIROS', 'MONTECRISTO', 'ITACORUBI',
  'JURERE', 'ARMACAO', 'RIOTAVARES', 'TAPERADABASE', 'SANTOANTONIODELISBOA',
  'SACOGRANDE', 'AGRONOMICA', 'SACODOSLIMOES', 'CAPOEIRAS', 'ABRAO', 'ABRAAO',
]);

/* ---------------------------- hook de dados ------------------------------- */
export function useFloripaData() {
  const [state, setState] = useState({ status: 'loading', payload: null, erro: '' });
  const [malha, setMalha] = useState(null);

  const carregar = useCallback(async () => {
    setState((s) => ({ ...s, status: s.payload ? 'atualizando' : 'loading', erro: '' }));
    try {
      const r = await fetch('/api/floripa');
      if (!r.ok) {
        let msg = '';
        try { msg = (await r.json()).erro || ''; } catch (e) { /* sem JSON */ }
        throw new Error(msg || `HTTP ${r.status}`);
      }
      const payload = await r.json();
      if (!payload || !Array.isArray(payload.bairros)) {
        throw new Error('Resposta inesperada dos dados de Florianópolis');
      }
      try { localStorage.setItem(CACHE_DATA_KEY, JSON.stringify(payload)); } catch (e) { /* opcional */ }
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
      const c = localStorage.getItem(CACHE_DATA_KEY);
      if (c) setState({ status: 'atualizando', payload: JSON.parse(c), erro: '' });
    } catch (e) { /* ignora cache corrompido */ }
    carregar();
  }, [carregar]);

  useEffect(() => {
    try {
      const cm = localStorage.getItem(CACHE_MALHA_KEY);
      if (cm) setMalha(JSON.parse(cm));
    } catch (e) { /* ignora cache */ }

    fetch('/api/floripa?malha=1')
      .then((r) => (r.ok ? r.json() : null))
      .then((geo) => {
        if (!geo) return;
        setMalha(geo);
        try { localStorage.setItem(CACHE_MALHA_KEY, JSON.stringify(geo)); } catch (e) { /* opcional */ }
      })
      .catch(() => {});
  }, []);

  return {
    floripaData: state.payload,
    floripaGeoJson: malha,
    status: state.status,
    erro: state.erro,
    recarregar: carregar,
  };
}

/* --------------------- geometria do mapa (IBGE + Voronoi) ----------------- */
function extrairPoligonosGeo(geo) {
  const out = [];
  if (!geo) return out;
  const visitar = (g) => {
    if (!g) return;
    if (g.type === 'FeatureCollection' && Array.isArray(g.features)) {
      g.features.forEach((f) => visitar(f.geometry));
    } else if (g.type === 'Feature') {
      visitar(g.geometry);
    } else if (g.type === 'Polygon' && Array.isArray(g.coordinates)) {
      out.push(g.coordinates);
    } else if (g.type === 'MultiPolygon' && Array.isArray(g.coordinates)) {
      g.coordinates.forEach((p) => out.push(p));
    }
  };
  visitar(geo);
  return out;
}

// Recorte de semiplano (Sutherland-Hodgman) para gerar célula de Voronoi exata
function recortarSemiplano(poly, ax, ay, bx, by) {
  if (!poly.length) return [];
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  const dx = bx - ax;
  const dy = by - ay;
  const dentro = (p) => (p[0] - mx) * dx + (p[1] - my) * dy <= 0;
  const intersec = (p1, p2) => {
    const v1 = (p1[0] - mx) * dx + (p1[1] - my) * dy;
    const v2 = (p2[0] - mx) * dx + (p2[1] - my) * dy;
    const denom = v1 - v2;
    if (Math.abs(denom) < 1e-12) return p1;
    const t = v1 / denom;
    return [p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])];
  };

  const res = [];
  for (let i = 0; i < poly.length; i++) {
    const cur = poly[i];
    const prev = poly[(i + poly.length - 1) % poly.length];
    const cIn = dentro(cur);
    const pIn = dentro(prev);
    if (cIn) {
      if (!pIn) res.push(intersec(prev, cur));
      res.push(cur);
    } else if (pIn) {
      res.push(intersec(prev, cur));
    }
  }
  return res;
}

function gerarCelulasVoronoi(pontos, W, H) {
  const caixa = [[-20, -20], [W + 20, -20], [W + 20, H + 20], [-20, H + 20]];
  return pontos.map((p, i) => {
    let poly = caixa;
    for (let j = 0; j < pontos.length; j++) {
      if (i === j) continue;
      poly = recortarSemiplano(poly, p.x, p.y, pontos[j].x, pontos[j].y);
      if (!poly.length) break;
    }
    const d = poly.length
      ? 'M' + poly.map((c) => `${c[0].toFixed(1)},${c[1].toFixed(1)}`).join('L') + 'Z'
      : '';
    return { ...p, d };
  });
}

function baixarSvgPng(container, nome) {
  const svg = container && container.querySelector('svg');
  if (!svg) return;
  const vb = svg.viewBox && svg.viewBox.baseVal;
  const w = (vb && vb.width) || 680;
  const h = (vb && vb.height) || 760;
  const clone = svg.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', w);
  clone.setAttribute('height', h);
  const fundo = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  fundo.setAttribute('width', '100%');
  fundo.setAttribute('height', '100%');
  fundo.setAttribute('fill', '#f8fafc');
  clone.insertBefore(fundo, clone.firstChild);
  const xml = new XMLSerializer().serializeToString(clone);
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    const esc = 2;
    c.width = w * esc;
    c.height = h * esc;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    c.toBlob((b) => {
      if (!b) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = nome;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    });
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
}

/* --------------------------- helpers visuais ------------------------------ */
const corTextoSobre = (cor) =>
  cor === '#f59e0b' || cor === '#facc15' || cor === '#fef08a' || cor === '#38bdf8' || cor === '#94a3b8' || cor === '#cbd5e1' || cor === '#e2e8f0'
    ? '#0f172a'
    : '#ffffff';

const CartaoKpi = ({ label, value, sub, destaque = 'slate' }) => {
  const cores = {
    slate: 'text-slate-900 border-t-slate-700',
    pink: 'text-pink-700 border-t-pink-600',
    sky: 'text-sky-800 border-t-sky-600',
    amber: 'text-amber-700 border-t-amber-400',
    rose: 'text-rose-700 border-t-rose-700',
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
  const cor = v > 0 ? 'text-sky-700' : v < 0 ? 'text-rose-700' : 'text-slate-500';
  return (
    <span className={`font-bold ${cor}`}>
      {fmtSigned(v)}
      {pct !== undefined && pct !== null && Number.isFinite(pct) ? (
        <span className="font-medium text-[11px]"> ({fmtSignedPct(pct)})</span>
      ) : null}
    </span>
  );
};

const BadgeResultado = ({ mapa, chave }) => {
  const item = mapa && mapa[chave];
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

function TabelaFloripa({ columns, rows, initialSort, onRowClick, pageSize = 80, empty = 'Nenhum registro neste filtro.' }) {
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
                key={r.norm || r.local || r.nome || r.id || i}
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

/* --------------------- legenda da Matriz Bivariada 3x3 -------------------- */
function Legenda3x3Floripa({ modoInfo, metaX, faixasY, faixasX, contagemCelulas, celulaAtiva, onSelectCelula }) {
  const [guiaAberto, setGuiaAberto] = useState(false);

  return (
    <div className="bg-white border border-slate-300 p-3.5 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-extrabold uppercase text-slate-900">Matriz 3 × 3 (Cores Primárias)</p>
          <p className="text-xs text-slate-600">Toque em qualquer quadrado para filtrar o mapa</p>
        </div>
        <button
          onClick={() => setGuiaAberto((v) => !v)}
          className="text-xs font-bold text-sky-700 underline hover:text-pink-600 whitespace-nowrap"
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
                    title={`${c.titulo} (${qtd} bairros)\n${c.desc}`}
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
            Mostrar todos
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
                    {c.titulo} <span className="font-normal text-slate-500">({contagemCelulas[id] || 0} bairros)</span>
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

/* --------------------- mapa SVG de Florianópolis -------------------------- */
const ENQUADRAMENTOS = {
  todos: { label: 'Toda Floripa', vb: '0 0 640 760' },
  centro: { label: 'Centro + Continente', vb: '20 265 340 250' },
  norte: { label: 'Norte da Ilha', vb: '170 20 430 330' },
  sul: { label: 'Sul + Leste', vb: '125 315 440 435' },
};

function MapaFloripaSVG({
  dados, floripaGeoJson, modoMapa, celulaAtiva, zoomKey, mostrarNomes, bairroAtivo, onSelectBairro,
}) {
  const [hover, setHover] = useState(null);

  const geo = useMemo(() => {
    const W = 640;
    const H = 760;
    const cosLat = Math.cos((-27.58 * Math.PI) / 180);

    const poligonos = extrairPoligonosGeo(floripaGeoJson);
    let minX = -48.622 * cosLat;
    let maxX = -48.352 * cosLat;
    let minY = -27.862;
    let maxY = -27.372;

    if (poligonos.length) {
      minX = Infinity; maxX = -Infinity; minY = Infinity; maxY = -Infinity;
      poligonos.forEach((poly) => {
        poly.forEach((ring) => {
          ring.forEach((c) => {
            const x = c[0] * cosLat;
            const y = c[1];
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          });
        });
      });
    }

    const scale = Math.min(W / (maxX - minX), H / (maxY - minY)) * 0.94;
    const ox = (W - (maxX - minX) * scale) / 2;
    const oy = (H - (maxY - minY) * scale) / 2;
    const proj = (lon, lat) => [(lon * cosLat - minX) * scale + ox, H - (lat - minY) * scale - oy];

    const ringToPath = (rg) =>
      'M' + rg.map((c) => { const p = proj(c[0], c[1]); return `${p[0].toFixed(1)},${p[1].toFixed(1)}`; }).join('L') + 'Z';

    const pathsIlha = [];
    const pathsCont = [];
    poligonos.forEach((poly) => {
      if (!poly[0] || !poly[0].length) return;
      let maxLon = -Infinity;
      poly[0].forEach((c) => { if (c[0] > maxLon) maxLon = c[0]; });
      const d = poly.map(ringToPath).join(' ');
      if (maxLon < -48.564) pathsCont.push(d);
      else pathsIlha.push(d);
    });

    const ptsIlha = dados.bairrosBase
      .filter((b) => b.ilha)
      .map((b) => {
        const p = proj(b.lon, b.lat);
        return { norm: b.norm, bairro: b.bairro, ilha: true, x: p[0], y: p[1] };
      });
    const ptsCont = dados.bairrosBase
      .filter((b) => !b.ilha)
      .map((b) => {
        const p = proj(b.lon, b.lat);
        return { norm: b.norm, bairro: b.bairro, ilha: false, x: p[0], y: p[1] };
      });

    return {
      W,
      H,
      temContorno: pathsIlha.length > 0 || pathsCont.length > 0,
      dIlha: pathsIlha.join(' '),
      dCont: pathsCont.join(' '),
      celIlha: gerarCelulasVoronoi(ptsIlha, W, H),
      celCont: gerarCelulasVoronoi(ptsCont, W, H),
    };
  }, [floripaGeoJson, dados.bairrosBase]);

  const porNorm = useMemo(() => new Map(dados.bairrosFiltrados.map((b) => [b.norm, b])), [dados.bairrosFiltrados]);

  const obterEstilo = (b) => {
    if (!b) return { fill: '#e2e8f0', opacity: 0.45, stroke: '#94a3b8', sw: 0.7 };

    if (modoMapa === 'conv_mobilizacao') {
      const c = RESULTADOS_MOBILIZACAO[b.resMob];
      return { fill: c ? c.cor : '#ffffff', opacity: 1, stroke: '#334155', sw: 0.85 };
    }
    if (modoMapa === 'conv_agendas') {
      const c = RESULTADOS_AGENDAS[b.resAgenda];
      return { fill: c ? c.cor : '#ffffff', opacity: 1, stroke: '#334155', sw: 0.85 };
    }
    if (modoMapa === 'conv_leads') {
      const c = RESULTADOS_LEADS[b.resLeads];
      return { fill: c ? c.cor : '#ffffff', opacity: 1, stroke: '#334155', sw: 0.85 };
    }
    if (modoMapa === 'conv_emendas') {
      const c = RESULTADOS_EMENDAS[b.resEmenda];
      return { fill: c ? c.cor : '#ffffff', opacity: 1, stroke: '#334155', sw: 0.85 };
    }

    const cel = MATRIZ_3X3[b.celId];
    const fill = cel ? cel.cor : '#ffffff';
    if (celulaAtiva && b.celId !== celulaAtiva) {
      return { fill: '#f1f5f9', opacity: 0.35, stroke: '#cbd5e1', sw: 0.6 };
    }
    if (bairroAtivo && b.norm === bairroAtivo) {
      return { fill, opacity: 1, stroke: '#0f172a', sw: 2.2 };
    }
    return { fill, opacity: 1, stroke: '#334155', sw: 0.85 };
  };

  const renderCelulas = (celulas) =>
    celulas.map((c) => {
      const b = porNorm.get(c.norm);
      const st = obterEstilo(b);
      return (
        <path
          key={c.norm}
          d={c.d}
          fill={st.fill}
          fillOpacity={st.opacity}
          stroke={st.stroke}
          strokeWidth={st.sw}
          className="cursor-pointer transition-colors hover:stroke-slate-950"
          onMouseEnter={(e) => setHover({ b, nome: c.bairro, x: e.clientX, y: e.clientY })}
          onMouseMove={(e) => setHover((h) => (h ? { ...h, x: e.clientX, y: e.clientY } : h))}
          onMouseLeave={() => setHover(null)}
          onClick={(e) => {
            e.stopPropagation();
            if (b) onSelectBairro(b.norm);
          }}
        />
      );
    });

  const vbAtual = (ENQUADRAMENTOS[zoomKey] && ENQUADRAMENTOS[zoomKey].vb) || '0 0 640 760';
  const todasCelulas = [...geo.celIlha, ...geo.celCont];
  const ehZoomAproximado = zoomKey !== 'todos';

  return (
    <div className="relative bg-sky-50/40 border border-slate-200">
      <svg viewBox={vbAtual} className="w-full h-auto max-h-[610px] select-none" onClick={() => setHover(null)}>
        {geo.temContorno && (
          <defs>
            {geo.dIlha && (
              <clipPath id="tabulum-fln-ilha">
                <path d={geo.dIlha} />
              </clipPath>
            )}
            {geo.dCont && (
              <clipPath id="tabulum-fln-cont">
                <path d={geo.dCont} />
              </clipPath>
            )}
          </defs>
        )}

        {/* Área da Ilha de Santa Catarina */}
        <g clipPath={geo.dIlha ? 'url(#tabulum-fln-ilha)' : undefined}>
          {renderCelulas(geo.celIlha)}
        </g>
        {geo.dIlha && (
          <path d={geo.dIlha} fill="none" stroke="#0f172a" strokeWidth="1.2" className="pointer-events-none" />
        )}

        {/* Área Continental de Florianópolis */}
        <g clipPath={geo.dCont ? 'url(#tabulum-fln-cont)' : undefined}>
          {renderCelulas(geo.celCont)}
        </g>
        {geo.dCont && (
          <path d={geo.dCont} fill="none" stroke="#0f172a" strokeWidth="1.2" className="pointer-events-none" />
        )}

        {/* Rótulos discretos dos bairros (todos no zoom aproximado, polos na visão geral) */}
        {mostrarNomes &&
          todasCelulas.map((c) => {
            const b = porNorm.get(c.norm);
            if (!b) return null;
            if (!ehZoomAproximado && !POLOS_ROTULO.has(c.norm)) return null;
            const fs = ehZoomAproximado ? 5.6 : 7.4;
            return (
              <g key={`lbl-${c.norm}`} className="pointer-events-none">
                <circle cx={c.x} cy={c.y} r={ehZoomAproximado ? 1.5 : 1.8} fill="#0f172a" opacity="0.6" />
                <text
                  x={c.x}
                  y={c.y - 3.2}
                  textAnchor="middle"
                  fontSize={fs}
                  fontWeight="700"
                  fill="#0f172a"
                  stroke="#ffffff"
                  strokeWidth={ehZoomAproximado ? 1.8 : 2.3}
                  paintOrder="stroke"
                >
                  {c.bairro}
                </text>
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
            {hover.b ? hover.b.bairro : hover.nome}
          </p>
          {hover.b ? (
            <>
              <p className="text-[11px] text-slate-500 mb-1.5">
                {hover.b.regiao} • Distrito {hover.b.distrito} {hover.b.zonasLabel !== '—' ? `• ${hover.b.zonasLabel}` : ''}
              </p>
              <div className="space-y-1 border-t border-slate-200 pt-1.5 text-slate-800">
                <p>
                  <strong>Votos ({dados.elComp.ano}):</strong>{' '}
                  {hover.b.temUrna ? fmtInt(hover.b.vComp) : 'Sem urna própria'}{' '}
                  {hover.b.temUrna && <span className="text-slate-500">(antes: {fmtInt(hover.b.vBase)})</span>}
                </p>
                {hover.b.temUrna && (
                  <p>
                    <strong>Variação:</strong> <DeltaVotos v={hover.b.delta} pct={hover.b.deltaPct} />
                  </p>
                )}
                <p>
                  <strong>Mobilização de rua:</strong>{' '}
                  <strong className="text-pink-700">{fmtInt(hover.b.mobilizacao)}</strong> ações
                  {hover.b.mobDias > 0 ? ` (${hover.b.mobDias} dias)` : ''}
                </p>
                <p>
                  <strong>Agendas no bairro:</strong> {fmtInt(hover.b.agendas)}
                  {hover.b.agHoras > 0 ? ` (${fmtHoras(hover.b.agHoras)})` : ''}
                </p>
                <p>
                  <strong>Leads:</strong> {fmtInt(hover.b.leads)}
                  {hover.b.leadsTopTema ? (
                    <span className="text-[11px] text-slate-500"> ({hover.b.leadsTopTema.split(' - ').pop()})</span>
                  ) : null}
                </p>
                {hover.b.emendas > 0 && (
                  <p>
                    <strong>Emendas no bairro:</strong> {fmtInt(hover.b.emendasQtd)} • {fmtBRLCompact(hover.b.emendas)}
                  </p>
                )}
              </div>
              <div className="mt-2 pt-1.5 border-t border-slate-100">
                {dados.modoInfo.tipo === 'matriz' ? (
                  <span
                    className="inline-block px-2 py-0.5 text-[10px] font-bold uppercase border border-slate-400"
                    style={{ background: MATRIZ_3X3[hover.b.celId].cor, color: MATRIZ_3X3[hover.b.celId].texto }}
                  >
                    {MATRIZ_3X3[hover.b.celId].titulo}
                  </span>
                ) : modoMapa === 'conv_mobilizacao' ? (
                  <BadgeResultado mapa={RESULTADOS_MOBILIZACAO} chave={hover.b.resMob} />
                ) : modoMapa === 'conv_agendas' ? (
                  <BadgeResultado mapa={RESULTADOS_AGENDAS} chave={hover.b.resAgenda} />
                ) : modoMapa === 'conv_leads' ? (
                  <BadgeResultado mapa={RESULTADOS_LEADS} chave={hover.b.resLeads} />
                ) : (
                  <BadgeResultado mapa={RESULTADOS_EMENDAS} chave={hover.b.resEmenda} />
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

/* ------------------ ficha completa do bairro selecionado ------------------ */
function FichaBairroModal({ bairro, dados, onClose }) {
  if (!bairro || !dados) return null;

  const colegiosBairro = dados.colegiosFiltrados.filter((c) => c.bairroNorm === bairro.norm);

  return (
    <div className="bg-white border-2 border-slate-900 shadow-lg overflow-hidden">
      <div className="bg-sky-700 text-white px-4 py-3 flex flex-wrap justify-between items-center gap-2">
        <div>
          <span className="inline-block bg-amber-300 text-slate-900 px-2 py-0.5 text-[10px] font-bold uppercase mb-1">
            Ficha Completa do Bairro • {bairro.regiao} • Distrito {bairro.distrito}
          </span>
          <h3 className="text-lg sm:text-2xl font-extrabold uppercase leading-tight">{bairro.bairro}</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 text-xs font-bold bg-white text-slate-900 border border-slate-800 hover:bg-amber-200"
        >
          Fechar ficha ×
        </button>
      </div>

      <div className="p-4 space-y-4">
        {/* KPIs do bairro */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div className="border border-slate-200 p-3 bg-slate-50/50">
            <p className="text-[10px] font-bold uppercase text-slate-500">Votos {dados.elComp.ano}</p>
            <p className="text-lg font-extrabold text-sky-800">
              {bairro.temUrna ? fmtInt(bairro.vComp) : 'Sem urna'}
            </p>
            {bairro.temUrna && (
              <p className="text-[11px]"><DeltaVotos v={bairro.delta} pct={bairro.deltaPct} /></p>
            )}
          </div>
          <div className="border border-slate-200 p-3 bg-slate-50/50">
            <p className="text-[10px] font-bold uppercase text-slate-500">Mobilização de Rua</p>
            <p className="text-lg font-extrabold text-pink-700">{fmtInt(bairro.mobilizacao)} ações</p>
            <p className="text-[11px] text-slate-500">{fmtInt(bairro.mobDias)} dias • {fmtInt(bairro.mobEquipesQtd)} equipes</p>
          </div>
          <div className="border border-slate-200 p-3 bg-slate-50/50">
            <p className="text-[10px] font-bold uppercase text-slate-500">Agendas no Bairro</p>
            <p className="text-lg font-extrabold text-slate-900">{fmtInt(bairro.agendas)}</p>
            <p className="text-[11px] text-slate-500">{fmtHoras(bairro.agHoras)} registradas</p>
          </div>
          <div className="border border-slate-200 p-3 bg-slate-50/50">
            <p className="text-[10px] font-bold uppercase text-slate-500">Leads Cadastrados</p>
            <p className="text-lg font-extrabold text-sky-700">{fmtInt(bairro.leads)}</p>
            <p className="text-[11px] text-slate-500 truncate">{bairro.leadsTopTema || 'Sem tema dominante'}</p>
          </div>
          <div className="border border-slate-200 p-3 bg-slate-50/50">
            <p className="text-[10px] font-bold uppercase text-slate-500">Emendas no Bairro</p>
            <p className="text-lg font-extrabold text-rose-700">
              {bairro.emendas ? fmtBRLCompact(bairro.emendas) : '—'}
            </p>
            <p className="text-[11px] text-slate-500">{fmtInt(bairro.emendasQtd)} emendas identificadas</p>
          </div>
        </div>

        {/* Histórico das 6 eleições no bairro */}
        {bairro.temUrna && (
          <div className="border border-slate-200">
            <div className="bg-amber-100/80 px-3 py-1.5 text-xs font-bold uppercase text-slate-900 border-b border-slate-200">
              Histórico Eleitoral do Bairro (2016 a 2026 — {fmtInt(bairro.secoes)} seções • {bairro.zonasLabel})
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 text-xs">
              {dados.eleicoes.map((el) => {
                const vx = bairro.v[el.key] || { votos: 0, comp: 0 };
                const pct = vx.comp > 0 ? (vx.votos / vx.comp) * 100 : null;
                return (
                  <div key={el.key} className="p-2.5 text-center">
                    <p className="text-[10px] font-bold uppercase text-slate-500">{el.label}</p>
                    <p className="text-base font-extrabold text-slate-900">{fmtInt(vx.votos)}</p>
                    <p className="text-[10px] text-slate-500">{pct !== null ? `${fmtPct(pct, 2)} s/ comp.` : '—'}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Colégios eleitorais + Ações de mobilização lado a lado */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="border border-slate-300">
            <div className="bg-slate-100 px-3 py-1.5 text-xs font-bold uppercase text-slate-800 border-b border-slate-300">
              Colégios / Locais de Votação no Bairro ({colegiosBairro.length})
            </div>
            <div className="max-h-60 overflow-y-auto">
              <TabelaFloripa
                rows={colegiosBairro}
                initialSort={{ key: 'vComp', dir: 'desc' }}
                pageSize={30}
                empty="Este bairro não possui local de votação físico próprio (eleitores votam em bairros vizinhos)."
                columns={[
                  { key: 'zona', label: 'Zona', align: 'center', render: (c) => `Z${c.zona}` },
                  { key: 'local', label: 'Colégio', align: 'left', nowrap: false, render: (c) => <strong>{c.local}</strong> },
                  { key: 'vBase', label: `${dados.elBase.ano}`, align: 'right', render: (c) => fmtInt(c.vBase) },
                  { key: 'vComp', label: `${dados.elComp.ano}`, align: 'right', render: (c) => <strong className="text-sky-800">{fmtInt(c.vComp)}</strong> },
                  { key: 'delta', label: 'Var.', align: 'right', render: (c) => <DeltaVotos v={c.delta} pct={c.deltaPct} /> },
                ]}
              />
            </div>
          </div>

          <div className="border border-slate-300">
            <div className="bg-slate-100 px-3 py-1.5 text-xs font-bold uppercase text-slate-800 border-b border-slate-300">
              Ações de Mobilização Realizadas no Bairro ({bairro.mobLista.length})
            </div>
            <div className="max-h-60 overflow-y-auto">
              <TabelaFloripa
                rows={bairro.mobLista}
                initialSort={{ key: 'data', dir: 'desc' }}
                pageSize={40}
                empty="Nenhuma ação de mobilização registrada neste bairro no período."
                columns={[
                  { key: 'data', label: 'Data', align: 'left', render: (a) => fmtDataBr(a.data) },
                  { key: 'equipe', label: 'Equipe', align: 'left', render: (a) => <strong className="text-rose-700">{a.equipe}</strong> },
                  { key: 'acao', label: 'Ação / Local', align: 'left', nowrap: false },
                ]}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* --------------------- status na tela de Configurações -------------------- */
export function FloripaStatus({ floripaData, status, erro, recarregar }) {
  const ok = Boolean(floripaData);
  return (
    <div className="border border-slate-200 p-5 bg-white">
      <h3 className="text-sm font-bold uppercase text-sky-800 border-b border-slate-200 pb-2 mb-3">
        Mapa de Florianópolis (Bairros REPLAN & Colégios)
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
          {fmtInt(floripaData.bairros.length)} bairros REPLAN • {fmtInt(floripaData.colegios.length)} colégios eleitorais • lido em{' '}
          {floripaData.atualizadoEm ? new Date(floripaData.atualizadoEm).toLocaleString('pt-BR') : '—'}
        </p>
      )}
      {erro && <p className="text-xs text-rose-700 mb-1">{erro}</p>}
      <button onClick={recarregar} className="mt-2 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 hover:bg-amber-100">
        Recarregar Florianópolis
      </button>
    </div>
  );
}

/* ==================== PAINEL PRINCIPAL DE FLORIANÓPOLIS =================== */
export function FloripaDashboard({
  floripaData, floripaGeoJson, floripaStatus, floripaErro,
  mobilizacao, agenda, leads, emendasTodas,
  onVoltarSC, recarregarTudo, atualizando, exportRows,
}) {
  const [filtros, setFiltrosState] = useState(FILTROS_FLORIPA_PADRAO);
  const setFiltros = (p) => setFiltrosState((prev) => ({ ...prev, ...p }));
  const [modoMapa, setModoMapa] = useState('matriz_mobilizacao');
  const [metricaX, setMetricaX] = useState('vComp');
  const [zoomKey, setZoomKey] = useState('todos');
  const [mostrarNomes, setMostrarNomes] = useState(true);
  const [celulaAtiva, setCelulaAtiva] = useState('');
  const [bairroSelNorm, setBairroSelNorm] = useState('');
  const [abaTabela, setAbaTabela] = useState('bairros');
  const mapaRef = useRef(null);

  useEffect(() => {
    setCelulaAtiva('');
  }, [modoMapa, metricaX]);

  const dados = useMemo(
    () =>
      calcularPainelFloripa({
        floripaData,
        mobilizacao,
        agenda,
        leads,
        emendasTodas,
        filtros,
        modoMapa,
        metricaX,
      }),
    [floripaData, mobilizacao, agenda, leads, emendasTodas, filtros, modoMapa, metricaX]
  );

  if (!floripaData) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10">
        <div className="bg-white border border-slate-300 p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold uppercase text-slate-900">Mapa de Florianópolis</h2>
            {onVoltarSC && (
              <button onClick={onVoltarSC} className="px-3 py-1.5 text-xs font-bold bg-slate-800 text-white">
                ← Voltar para Santa Catarina
              </button>
            )}
          </div>
          {floripaStatus === 'loading' || floripaStatus === 'atualizando' ? (
            <p className="text-sm text-slate-600">Carregando 56 bairros REPLAN e 181 colégios de Florianópolis...</p>
          ) : (
            <>
              <p className="text-sm text-rose-700 font-semibold">{floripaErro || 'Não foi possível carregar /api/floripa.'}</p>
              <button onClick={recarregarTudo} className="px-4 py-2 text-xs font-bold uppercase bg-pink-600 text-white">
                Tentar novamente
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  const R = dados.resumoGeral;
  const I = dados.insights;
  const anoBase = dados.elBase.ano;
  const anoComp = dados.elComp.ano;

  const bairroSelecionado = bairroSelNorm
    ? dados.bairrosBase.find((b) => b.norm === bairroSelNorm) || null
    : null;

  const bairrosCelula = celulaAtiva
    ? dados.bairrosFiltrados.filter((b) => b.celId === celulaAtiva)
    : [];

  const distritosOpcoes = [...new Set(dados.bairrosBase.map((b) => b.distrito))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const equipesOpcoes = mobilizacao && Array.isArray(mobilizacao.equipes) ? mobilizacao.equipes : [];

  const toggleLista = (campo, val) => {
    const atual = filtros[campo] || [];
    setFiltros({ [campo]: atual.includes(val) ? atual.filter((x) => x !== val) : [...atual, val] });
  };

  const temFiltro = Boolean(
    filtros.busca ||
    filtros.regioes.length ||
    filtros.distritos.length ||
    filtros.zonas.length ||
    filtros.equipes.length ||
    filtros.dataIni ||
    filtros.dataFim ||
    filtros.resMob.length ||
    filtros.resAgenda.length ||
    filtros.resLeads.length ||
    filtros.resEmenda.length ||
    !filtros.ocultarAlesc ||
    filtros.incluirExecDireta
  );

  const limparFiltros = () => {
    setFiltrosState(FILTROS_FLORIPA_PADRAO);
    setCelulaAtiva('');
  };

  const exportarCSV = () => {
    if (!exportRows) return;
    if (abaTabela === 'colegios') {
      return exportRows(
        dados.colegiosFiltrados.map((c) => ({
          Zona: `Z${c.zona}`,
          'Local de Votação': c.local,
          Endereço: c.endereco,
          'Bairro REPLAN': c.bairro,
          Distrito: c.distrito,
          'Região Administrativa': c.regiao,
          Seções: c.secoes,
          [`Votos ${anoBase}`]: c.vBase,
          [`Votos ${anoComp}`]: c.vComp,
          Variação: c.delta,
          'Variação %': c.deltaPct !== null ? c.deltaPct.toFixed(1).replace('.', ',') : '',
        })),
        'tabulum_floripa_colegios_filtrados.csv'
      );
    }
    if (abaTabela === 'regioes') {
      return exportRows(
        dados.resumoRegioes.map((g) => ({
          'Região Administrativa': g.nome,
          Bairros: g.bairros,
          Seções: g.secoes,
          [`Votos ${anoBase}`]: g.vBase,
          [`Votos ${anoComp}`]: g.vComp,
          Variação: g.delta,
          'Variação %': g.deltaPct !== null ? g.deltaPct.toFixed(1).replace('.', ',') : '',
          'Mobilização (ações)': g.mobilizacao,
          'Agendas no território': g.agendas,
          Leads: g.leads,
          'Emendas no bairro': dinheiroCsv(g.emendas),
        })),
        'tabulum_floripa_regioes.csv'
      );
    }
    if (abaTabela === 'distritos') {
      return exportRows(
        dados.resumoDistritos.map((g) => ({
          Distrito: g.nome,
          'Região Administrativa': g.regiao,
          Bairros: g.bairros,
          Seções: g.secoes,
          [`Votos ${anoBase}`]: g.vBase,
          [`Votos ${anoComp}`]: g.vComp,
          Variação: g.delta,
          'Variação %': g.deltaPct !== null ? g.deltaPct.toFixed(1).replace('.', ',') : '',
          'Mobilização (ações)': g.mobilizacao,
          'Agendas no território': g.agendas,
          Leads: g.leads,
        })),
        'tabulum_floripa_distritos.csv'
      );
    }
    return exportRows(
      dados.bairrosFiltrados.map((b) => ({
        'Bairro REPLAN': b.bairro,
        Distrito: b.distrito,
        'Região Administrativa': b.regiao,
        Zonas: b.zonasLabel,
        Seções: b.secoes,
        [`Votos ${anoBase}`]: b.vBase,
        [`Votos ${anoComp}`]: b.vComp,
        Variação: b.delta,
        'Variação %': b.deltaPct !== null ? b.deltaPct.toFixed(1).replace('.', ',') : '',
        'Mobilização (ações)': b.mobilizacao,
        'Dias mobilizados': b.mobDias,
        Equipes: b.mobEquipes,
        'Agendas no bairro': b.agendas,
        Leads: b.leads,
        'Emendas (qtd)': b.emendasQtd,
        'Emendas (R$)': dinheiroCsv(b.emendas),
        'Conversão Mobilização': RESULTADOS_MOBILIZACAO[b.resMob]?.label || '',
        'Matriz 3x3': MATRIZ_3X3[b.celId].titulo,
      })),
      'tabulum_floripa_bairros_filtrados.csv'
    );
  };

  const badgeRelacao = (info) => {
    if (!info) return null;
    const estilos = {
      pink: 'bg-pink-600 text-white',
      sky: 'bg-sky-700 text-white',
      amber: 'bg-amber-300 text-slate-900',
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
        <Legenda3x3Floripa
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
      modoMapa === 'conv_mobilizacao'
        ? Object.entries(RESULTADOS_MOBILIZACAO).map(([k, r]) => ({
            k, label: r.label, desc: r.desc, cor: r.cor, qtd: dados.contagemMob[k] || 0,
            ativo: filtros.resMob.includes(k),
            onClick: () => toggleLista('resMob', k),
          }))
        : modoMapa === 'conv_agendas'
        ? Object.entries(RESULTADOS_AGENDAS).map(([k, r]) => ({
            k, label: r.label, desc: r.desc, cor: r.cor, qtd: dados.contagemAgendas[k] || 0,
            ativo: filtros.resAgenda.includes(k),
            onClick: () => toggleLista('resAgenda', k),
          }))
        : modoMapa === 'conv_leads'
        ? Object.entries(RESULTADOS_LEADS).map(([k, r]) => ({
            k, label: r.label, desc: r.desc, cor: r.cor, qtd: dados.contagemLeads[k] || 0,
            ativo: filtros.resLeads.includes(k),
            onClick: () => toggleLista('resLeads', k),
          }))
        : Object.entries(RESULTADOS_EMENDAS).map(([k, r]) => ({
            k, label: r.label, desc: r.desc, cor: r.cor, qtd: dados.contagemEmendas[k] || 0,
            ativo: filtros.resEmenda.includes(k),
            onClick: () => toggleLista('resEmenda', k),
          }));

    return (
      <div className="bg-white border border-slate-300 p-3.5 space-y-2">
        <p className="text-xs font-extrabold uppercase text-slate-900">Legenda ({dados.modoInfo.label})</p>
        <p className="text-xs text-slate-600 mb-2">Clique em qualquer item para filtrar os bairros</p>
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

  const listaAcao = (titulo, subtitulo, itens, renderDir) => (
    <Bloco title={titulo} subtitle={subtitulo}>
      {itens.length === 0 ? (
        <p className="p-4 text-xs text-slate-500">Nenhum bairro nesta condição com os filtros atuais.</p>
      ) : (
        <table className="w-full text-xs">
          <tbody className="divide-y divide-slate-100">
            {itens.map((b) => (
              <tr
                key={b.norm}
                onClick={() => setBairroSelNorm(b.norm)}
                className="hover:bg-pink-50/50 cursor-pointer transition-colors"
              >
                <td className="py-2 px-3">
                  <span className="font-bold text-sky-800 hover:underline block">{b.bairro}</span>
                  <span className="text-[10px] text-slate-500 uppercase">{b.regiao} • {b.distrito}</span>
                </td>
                <td className="py-2 px-3 text-right whitespace-nowrap text-slate-800">{renderDir(b)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Bloco>
  );

  return (
    <div className="max-w-[98%] xl:max-w-[1600px] mx-auto px-3 sm:px-4 py-4 space-y-5">
      {/* Cabeçalho + Alternador SC | Florianópolis */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-lg sm:text-xl font-extrabold uppercase text-slate-900 tracking-tight">
            Painel Estratégico — Florianópolis (56 Bairros REPLAN)
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            Cruzamento intramunicipal de <strong>Votos (6 eleições)</strong>, <strong>Mobilização de Rua</strong>,{' '}
            <strong>Agendas</strong>, <strong>Leads</strong>, <strong>Emendas</strong> e <strong>{fmtInt(R.colegios)} Colégios</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onVoltarSC && (
            <div className="flex border-2 border-slate-900 bg-white overflow-hidden">
              <button
                type="button"
                onClick={onVoltarSC}
                className="px-3 py-1.5 text-xs font-extrabold text-slate-700 hover:bg-amber-100"
              >
                Mapa de Santa Catarina
              </button>
              <button
                type="button"
                className="px-3 py-1.5 text-xs font-extrabold bg-pink-600 text-white border-l border-slate-900"
              >
                Mapa de Florianópolis
              </button>
            </div>
          )}
          <button onClick={exportarCSV} className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-amber-100">
            Baixar CSV
          </button>
          <button onClick={() => window.print()} className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-sky-700 hover:text-white">
            Imprimir / PDF
          </button>
          <button onClick={recarregarTudo} className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-amber-100">
            {atualizando ? 'Atualizando...' : 'Atualizar'}
          </button>
        </div>
      </div>

      {/* Barra de Filtros de Florianópolis */}
      <div className="bg-white border border-slate-300 p-3 space-y-2.5 print:hidden">
        {/* Linha 1: Regiões Administrativas + Zonas Eleitorais */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-extrabold uppercase text-slate-700 mr-1">Região:</span>
            {REGIOES_ORD.map((rg) => {
              const ativo = filtros.regioes.includes(rg);
              return (
                <button
                  key={rg}
                  type="button"
                  onClick={() => toggleLista('regioes', rg)}
                  className={`px-2.5 py-1 text-xs font-bold border transition-colors ${
                    ativo ? 'bg-pink-600 text-white border-pink-700' : 'bg-slate-50 text-slate-800 border-slate-300 hover:bg-amber-50'
                  }`}
                >
                  {rg}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-extrabold uppercase text-slate-700 mr-1">Zona Eleitoral:</span>
            {ZONAS_ORD.map((z) => {
              const ativo = filtros.zonas.includes(z);
              return (
                <button
                  key={z}
                  type="button"
                  onClick={() => toggleLista('zonas', z)}
                  className={`px-2 py-1 text-xs font-bold border ${
                    ativo ? 'bg-sky-700 text-white border-sky-800' : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-sky-50'
                  }`}
                >
                  Z{z}
                </button>
              );
            })}
          </div>
        </div>

        {/* Linha 2: Busca, Distrito, Equipe, Eleições, Datas */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2 text-xs">
          <input
            type="text"
            value={filtros.busca}
            onChange={(e) => setFiltros({ busca: e.target.value })}
            placeholder="Buscar bairro, distrito, equipe..."
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 focus:outline-none focus:border-pink-600 focus:bg-white"
          />
          <select
            value={filtros.distritos[0] || ''}
            onChange={(e) => setFiltros({ distritos: e.target.value ? [e.target.value] : [] })}
            className="px-2 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
          >
            <option value="">Todos os Distritos (18)</option>
            {distritosOpcoes.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <select
            value={filtros.equipes[0] || ''}
            onChange={(e) => setFiltros({ equipes: e.target.value ? [e.target.value] : [] })}
            className="px-2 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
          >
            <option value="">Todas as Equipes ({equipesOpcoes.length})</option>
            {equipesOpcoes.map((eq) => <option key={eq} value={eq}>{eq}</option>)}
          </select>
          <select
            value={dados.baseKey}
            onChange={(e) => setFiltros({ baseKey: e.target.value })}
            title="Eleição de partida (antes)"
            className="px-2 py-1.5 bg-sky-50 border border-sky-300 font-semibold text-sky-950"
          >
            {dados.eleicoes.map((el) => <option key={el.key} value={el.key}>De: {el.label}</option>)}
          </select>
          <select
            value={dados.compKey}
            onChange={(e) => setFiltros({ compKey: e.target.value })}
            title="Eleição de chegada (depois)"
            className="px-2 py-1.5 bg-sky-50 border border-sky-300 font-semibold text-sky-950"
          >
            {dados.eleicoes.map((el) => <option key={el.key} value={el.key}>Para: {el.label}</option>)}
          </select>
          <input
            type="date"
            value={filtros.dataIni}
            onChange={(e) => setFiltros({ dataIni: e.target.value })}
            title="Data inicial (Mobilização e Agendas)"
            className="px-2 py-1.5 bg-slate-50 border border-slate-300"
          />
          <input
            type="date"
            value={filtros.dataFim}
            onChange={(e) => setFiltros({ dataFim: e.target.value })}
            title="Data final (Mobilização e Agendas)"
            className="px-2 py-1.5 bg-slate-50 border border-slate-300"
          />
        </div>

        {/* Linha 3: Opções inteligentes (Ocultar ALESC + Execução Direta + Limpar) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer" title="Oculta reuniões de gabinete e plenário na ALESC para não inflar artificialmente o Centro">
              <input
                type="checkbox"
                checked={filtros.ocultarAlesc}
                onChange={(e) => setFiltros({ ocultarAlesc: e.target.checked })}
              />
              Ocultar agendas internas na ALESC/Gabinete
              {filtros.ocultarAlesc && dados.agendasAlescOcultadas > 0 && (
                <span className="text-[11px] font-normal text-slate-500">
                  ({fmtInt(dados.agendasAlescOcultadas)} ocultadas)
                </span>
              )}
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
          {temFiltro && (
            <button onClick={limparFiltros} className="text-rose-700 font-bold hover:underline">
              Limpar filtros de Florianópolis
            </button>
          )}
        </div>
      </div>

      {/* 1. Cartões KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <CartaoKpi
          label={`Votos ${dados.elComp.label}`}
          value={fmtInt(R.votosComp)}
          destaque="sky"
          sub={`${fmtSigned(R.deltaVotos)} (${fmtSignedPct(R.deltaPct)}) vs ${anoBase} • ${fmtInt(R.colegios)} colégios`}
        />
        <CartaoKpi
          label="Mobilização de Rua"
          value={`${fmtInt(R.mobTotal)} ações`}
          destaque="pink"
          sub={`${fmtInt(R.bairrosMobilizados)} de ${fmtInt(R.bairros)} bairros REPLAN alcançados`}
        />
        <CartaoKpi
          label="Agendas no Território"
          value={`${fmtInt(R.agendasTotal)} agendas`}
          destaque="amber"
          sub={`mapeadas em ${fmtInt(R.bairrosComAgenda)} bairros`}
        />
        <CartaoKpi
          label="Leads em Florianópolis"
          value={`${fmtInt(R.leadsTotal)} leads`}
          destaque="sky"
          sub={`distribuídos em ${fmtInt(R.bairrosComLeads)} bairros`}
        />
        <CartaoKpi
          label="Emendas na Capital"
          value={fmtBRLCompact(R.emendasTotalFln)}
          destaque="rose"
          sub={`${fmtBRLCompact(R.emendasBairro)} por bairro • ${R.roiFloripa !== null ? `${fmtBRL(R.roiFloripa)}/voto` : '—'}`}
        />
      </div>

      {/* Ficha do bairro selecionado (abre logo acima do mapa ao clicar em qualquer bairro) */}
      {bairroSelecionado && (
        <FichaBairroModal
          bairro={bairroSelecionado}
          dados={dados}
          onClose={() => setBairroSelNorm('')}
        />
      )}

      {/* 2. Mapa Único de Florianópolis + Matriz 3×3 + O que os dados mostram */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Bloco
          className="lg:col-span-8"
          title="Mapa Único de Florianópolis (56 Bairros REPLAN)"
          subtitle="Clique em qualquer bairro no mapa para abrir a Ficha com colégios eleitorais, histórico 2016–2026 e ações de rua"
          right={
            <div className="flex flex-wrap items-center gap-1.5 print:hidden">
              <button
                type="button"
                onClick={() => setMostrarNomes((v) => !v)}
                className={`px-2.5 py-1 text-xs font-bold border ${
                  mostrarNomes ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-400 hover:bg-slate-100'
                }`}
              >
                {mostrarNomes ? 'Ocultar nomes' : 'Mostrar nomes'}
              </button>
              <button
                onClick={() => baixarSvgPng(mapaRef.current, `tabulum_mapa_floripa_${modoMapa}.png`)}
                className="px-2.5 py-1 text-xs font-bold bg-white border border-slate-400 hover:bg-amber-200"
              >
                Baixar imagem (PNG)
              </button>
            </div>
          }
        >
          {/* Controles do Mapa */}
          <div className="p-3 border-b border-slate-200 bg-slate-50/80 space-y-2 print:hidden">
            <div className="flex flex-wrap gap-1.5">
              {MODOS_MAPA_FLORIPA.map((m) => (
                <button
                  key={m.key}
                  onClick={() => setModoMapa(m.key)}
                  className={`px-3 py-1.5 text-xs font-bold border transition-colors ${
                    modoMapa === m.key
                      ? 'bg-pink-600 text-white border-pink-700'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-50'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
              {dados.modoInfo.tipo === 'matriz' ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold uppercase text-[11px] text-slate-600">Eixo horizontal:</span>
                  {METRICAS_ELEITORAIS.map((mx) => (
                    <button
                      key={mx.key}
                      onClick={() => setMetricaX(mx.key)}
                      className={`px-2.5 py-0.5 text-xs font-semibold border ${
                        metricaX === mx.key
                          ? 'bg-sky-700 text-white border-sky-800'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {mx.label}
                    </button>
                  ))}
                </div>
              ) : (
                <span />
              )}

              {/* Zoom rápido para clicar fácil no Centro/Continente, Norte ou Sul */}
              <div className="flex flex-wrap items-center gap-1">
                <span className="font-bold uppercase text-[10px] text-slate-500 mr-0.5">Zoom:</span>
                {Object.entries(ENQUADRAMENTOS).map(([k, info]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setZoomKey(k)}
                    className={`px-2 py-0.5 text-[11px] font-bold border ${
                      zoomKey === k ? 'bg-amber-300 text-slate-900 border-slate-800' : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-50'
                    }`}
                  >
                    {info.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="p-3" ref={mapaRef}>
            <MapaFloripaSVG
              dados={dados}
              floripaGeoJson={floripaGeoJson}
              modoMapa={modoMapa}
              celulaAtiva={celulaAtiva}
              zoomKey={zoomKey}
              mostrarNomes={mostrarNomes}
              bairroAtivo={bairroSelNorm}
              onSelectBairro={(k) => setBairroSelNorm(k)}
            />
          </div>
        </Bloco>

        {/* Coluna direita: Legenda 3x3 + Leitura em Linguagem Natural */}
        <div className="lg:col-span-4 space-y-4">
          {renderLegendaLateral()}

          <Bloco title="O que os dados mostram na Capital" subtitle={`Régua da capital (${anoBase}→${anoComp}): ${fmtSignedPct(dados.crescCapital)}`}>
            <div className="p-3.5 space-y-3 text-xs text-slate-800">
              <div className="p-2.5 bg-pink-50/70 border-l-4 border-pink-600 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold uppercase text-[11px] text-pink-900">Efeito da Mobilização de Rua</span>
                  {badgeRelacao(I.mobilizacao)}
                </div>
                <p className="leading-snug">
                  Bairros com mobilização tiveram ganho típico de{' '}
                  <strong>{fmtSigned(I.ganhoMob)} votos ({fmtSignedPct(I.crescMob)})</strong>, contra{' '}
                  <strong>{fmtSigned(I.ganhoSemMob)} ({fmtSignedPct(I.crescSemMob)})</strong> nos bairros sem ações de rua.
                </p>
              </div>

              <div className="p-2.5 bg-amber-50/80 border-l-4 border-amber-400 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold uppercase text-[11px] text-amber-950">Efeito das Agendas no Bairro</span>
                  {badgeRelacao(I.agendas)}
                </div>
                <p className="leading-snug">
                  Bairros com agendas presenciais cresceram <strong>{fmtSignedPct(I.crescAg)}</strong>, contra{' '}
                  <strong>{fmtSignedPct(I.crescSemAg)}</strong> nos sem agendas identificadas.
                </p>
              </div>

              <div className="p-2.5 bg-sky-50/70 border-l-4 border-sky-600 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold uppercase text-[11px] text-sky-900">Efeito dos Leads</span>
                  {badgeRelacao(I.leads)}
                </div>
                <p className="leading-snug">
                  Bairros com leads cresceram <strong>{fmtSignedPct(I.crescLd)}</strong>, contra{' '}
                  <strong>{fmtSignedPct(I.crescSemLd)}</strong> nos sem leads.
                </p>
              </div>

              <details className="pt-1 text-[11px] text-slate-500">
                <summary className="cursor-pointer font-semibold text-slate-600 hover:text-sky-800">
                  Ver nota técnica (cálculos em Florianópolis)
                </summary>
                <div className="mt-2 p-2.5 bg-slate-50 border border-slate-200 space-y-1">
                  <p>Base: <strong>{I.notaTecnica.n} bairros com urna própria</strong> (5 bairros REPLAN não têm local de votação físico).</p>
                  <p>Correlação (postos de Spearman × variação de votos):</p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    <li>Mobilização × Variação: <strong>{I.notaTecnica.rhoMobDelta !== null ? I.notaTecnica.rhoMobDelta.toFixed(2).replace('.', ',') : '—'}</strong></li>
                    <li>Agendas × Variação: <strong>{I.notaTecnica.rhoAgDelta !== null ? I.notaTecnica.rhoAgDelta.toFixed(2).replace('.', ',') : '—'}</strong></li>
                    <li>Leads × Variação: <strong>{I.notaTecnica.rhoLdDelta !== null ? I.notaTecnica.rhoLdDelta.toFixed(2).replace('.', ',') : '—'}</strong></li>
                    <li>Atuação Total × Variação: <strong>{I.notaTecnica.rhoCombDelta !== null ? I.notaTecnica.rhoCombDelta.toFixed(2).replace('.', ',') : '—'}</strong></li>
                  </ul>
                  {dados.emendasCidadeInteira.qtd > 0 && (
                    <p className="pt-1">
                      Emendas institucionais/cidade inteira: <strong>{fmtInt(dados.emendasCidadeInteira.qtd)}</strong> ({fmtBRLCompact(dados.emendasCidadeInteira.total)}).
                    </p>
                  )}
                </div>
              </details>
            </div>
          </Bloco>
        </div>
      </div>

      {/* Seleção da célula da Matriz 3x3 */}
      {celulaAtiva && (
        <Bloco
          title={`Bairros selecionados na Matriz: ${MATRIZ_3X3[celulaAtiva].titulo} (${bairrosCelula.length})`}
          subtitle={MATRIZ_3X3[celulaAtiva].desc}
          right={
            <button onClick={() => setCelulaAtiva('')} className="text-xs font-bold text-rose-700 hover:underline">
              Fechar seleção
            </button>
          }
        >
          <TabelaFloripa
            rows={bairrosCelula}
            initialSort={{ key: 'vComp', dir: 'desc' }}
            onRowClick={(b) => setBairroSelNorm(b.norm)}
            pageSize={60}
            columns={[
              { key: 'bairro', label: 'Bairro REPLAN', align: 'left', render: (b) => <strong className="text-sky-800">{b.bairro}</strong> },
              { key: 'regiao', label: 'Região', align: 'left' },
              { key: 'distrito', label: 'Distrito', align: 'left' },
              { key: 'mobilizacao', label: 'Mobilização', align: 'right', render: (b) => <strong className="text-pink-700">{fmtInt(b.mobilizacao)}</strong> },
              { key: 'agendas', label: 'Agendas', align: 'right', render: (b) => fmtInt(b.agendas) },
              { key: 'leads', label: 'Leads', align: 'right', render: (b) => fmtInt(b.leads) },
              { key: 'vBase', label: `Votos ${anoBase}`, align: 'right', render: (b) => fmtInt(b.vBase) },
              { key: 'vComp', label: `Votos ${anoComp}`, align: 'right', render: (b) => <strong>{fmtInt(b.vComp)}</strong> },
              { key: 'delta', label: 'Variação', align: 'right', render: (b) => <DeltaVotos v={b.delta} pct={b.deltaPct} /> },
            ]}
          />
        </Bloco>
      )}

      {/* 3. Listas de Ação Prática */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {listaAcao(
          'Mobilização que mais converteu em votos',
          'Bairros com ações de rua e maior ganho absoluto nas urnas',
          dados.destaques.mobConverteu,
          (b) => (
            <div>
              <DeltaVotos v={b.delta} pct={b.deltaPct} />
              <span className="block text-[11px] text-pink-700 font-semibold">{fmtInt(b.mobilizacao)} ações • {fmtInt(b.vComp)} votos</span>
            </div>
          )
        )}
        {listaAcao(
          'Base forte sem mobilização de rua (oportunidade)',
          'Bairros com grande votação onde não houve ação registrada no cronograma',
          dados.destaques.altaVotacaoSemMob,
          (b) => (
            <div>
              <strong className="text-sky-800">{fmtInt(b.vComp)} votos</strong>
              <span className="block text-[11px]"><DeltaVotos v={b.delta} pct={b.deltaPct} /></span>
            </div>
          )
        )}
        {listaAcao(
          'Cresceu espontaneamente sem mobilização',
          'Bairros que ganharam mais votos mesmo sem estandes/banquinhas',
          dados.destaques.cresceuSemMob,
          (b) => (
            <div>
              <DeltaVotos v={b.delta} pct={b.deltaPct} />
              <span className="block text-[11px] text-slate-600">{fmtInt(b.leads)} leads • {fmtInt(b.agendas)} agendas</span>
            </div>
          )
        )}
        {listaAcao(
          'Pontos de atenção: mobilizado, mas abaixo da média',
          'Bairros com presença de rua que cresceram menos que a média da capital ou recuaram',
          dados.destaques.mobAtencao,
          (b) => (
            <div>
              <DeltaVotos v={b.delta} pct={b.deltaPct} />
              <span className="block text-[11px] text-pink-700 font-semibold">{fmtInt(b.mobilizacao)} ações de rua</span>
            </div>
          )
        )}
      </div>

      {/* 4. Quadros Completos: Bairros / Regiões / Distritos / Colégios */}
      <div className="space-y-3">
        <div className="flex flex-wrap border-b border-slate-300 print:hidden">
          {[
            ['bairros', `Bairros REPLAN (${dados.bairrosFiltrados.length})`],
            ['regioes', `Regiões Administrativas (${dados.resumoRegioes.length})`],
            ['distritos', `Distritos (${dados.resumoDistritos.length})`],
            ['colegios', `Colégios / Locais de Votação (${dados.colegiosFiltrados.length})`],
          ].map(([k, label]) => (
            <button
              key={k}
              onClick={() => setAbaTabela(k)}
              className={`px-3.5 py-2 text-xs font-bold uppercase border border-b-0 -mb-px ${
                abaTabela === k ? 'bg-white border-slate-300 text-pink-700' : 'bg-slate-100 border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="border border-slate-300 bg-white shadow-xs">
          {abaTabela === 'bairros' && (
            <TabelaFloripa
              rows={dados.bairrosFiltrados}
              initialSort={{ key: 'vComp', dir: 'desc' }}
              onRowClick={(b) => setBairroSelNorm(b.norm)}
              pageSize={60}
              columns={[
                { key: 'bairro', label: 'Bairro REPLAN', align: 'left', render: (b) => <strong className="text-sky-800 hover:underline">{b.bairro}</strong> },
                { key: 'regiao', label: 'Região', align: 'left' },
                { key: 'distrito', label: 'Distrito', align: 'left' },
                { key: 'zonasLabel', label: 'Zona', align: 'center' },
                { key: 'vBase', label: `Votos ${anoBase}`, align: 'right', render: (b) => (b.temUrna ? fmtInt(b.vBase) : <span className="text-slate-300">—</span>) },
                { key: 'vComp', label: `Votos ${anoComp}`, align: 'right', render: (b) => (b.temUrna ? <strong>{fmtInt(b.vComp)}</strong> : <span className="text-slate-400 text-[10px]">sem urna</span>) },
                { key: 'delta', label: 'Variação', align: 'right', render: (b) => (b.temUrna ? <DeltaVotos v={b.delta} pct={b.deltaPct} /> : <span className="text-slate-300">—</span>) },
                { key: 'mobilizacao', label: 'Mobilização', align: 'right', render: (b) => (b.mobilizacao ? <strong className="text-pink-700">{fmtInt(b.mobilizacao)}</strong> : <span className="text-slate-300">0</span>) },
                { key: 'agendas', label: 'Agendas', align: 'right', render: (b) => (b.agendas ? fmtInt(b.agendas) : <span className="text-slate-300">0</span>) },
                { key: 'leads', label: 'Leads', align: 'right', render: (b) => (b.leads ? <strong className="text-sky-700">{fmtInt(b.leads)}</strong> : <span className="text-slate-300">0</span>) },
                { key: 'emendas', label: 'Emendas', align: 'right', render: (b) => (b.emendas ? fmtBRLCompact(b.emendas) : <span className="text-slate-300">—</span>) },
                { key: 'resMob', label: 'Mob. × Votos', align: 'left', render: (b) => <BadgeResultado mapa={RESULTADOS_MOBILIZACAO} chave={b.resMob} /> },
              ]}
            />
          )}

          {abaTabela === 'regioes' && (
            <TabelaFloripa
              rows={dados.resumoRegioes}
              initialSort={{ key: 'vComp', dir: 'desc' }}
              onRowClick={(g) => setFiltros({ regioes: filtros.regioes.includes(g.nome) ? [] : [g.nome] })}
              pageSize={10}
              columns={[
                { key: 'nome', label: 'Região Administrativa', align: 'left', render: (g) => <strong className="text-sky-800 hover:underline">{g.nome}</strong> },
                { key: 'bairros', label: 'Bairros', align: 'center' },
                { key: 'secoes', label: 'Seções', align: 'center', render: (g) => fmtInt(g.secoes) },
                { key: 'vBase', label: `Votos ${anoBase}`, align: 'right', render: (g) => fmtInt(g.vBase) },
                { key: 'vComp', label: `Votos ${anoComp}`, align: 'right', render: (g) => <strong>{fmtInt(g.vComp)}</strong> },
                { key: 'delta', label: 'Variação', align: 'right', render: (g) => <DeltaVotos v={g.delta} pct={g.deltaPct} /> },
                { key: 'shareCapital', label: '% da Capital', align: 'right', render: (g) => fmtPct(g.shareCapital, 1) },
                { key: 'mobilizacao', label: 'Mobilização', align: 'right', render: (g) => <strong className="text-pink-700">{fmtInt(g.mobilizacao)}</strong> },
                { key: 'coberturaMob', label: 'Cobert. Mob.', align: 'right', render: (g) => fmtPct(g.coberturaMob, 0) },
                { key: 'agendas', label: 'Agendas', align: 'right', render: (g) => fmtInt(g.agendas) },
                { key: 'leads', label: 'Leads', align: 'right', render: (g) => fmtInt(g.leads) },
              ]}
            />
          )}

          {abaTabela === 'distritos' && (
            <TabelaFloripa
              rows={dados.resumoDistritos}
              initialSort={{ key: 'vComp', dir: 'desc' }}
              onRowClick={(g) => setFiltros({ distritos: filtros.distritos.includes(g.nome) ? [] : [g.nome] })}
              pageSize={30}
              columns={[
                { key: 'nome', label: 'Distrito', align: 'left', render: (g) => <strong className="text-sky-800 hover:underline">{g.nome}</strong> },
                { key: 'regiao', label: 'Região', align: 'left' },
                { key: 'bairros', label: 'Bairros', align: 'center' },
                { key: 'vBase', label: `Votos ${anoBase}`, align: 'right', render: (g) => fmtInt(g.vBase) },
                { key: 'vComp', label: `Votos ${anoComp}`, align: 'right', render: (g) => <strong>{fmtInt(g.vComp)}</strong> },
                { key: 'delta', label: 'Variação', align: 'right', render: (g) => <DeltaVotos v={g.delta} pct={g.deltaPct} /> },
                { key: 'mobilizacao', label: 'Mobilização', align: 'right', render: (g) => <strong className="text-pink-700">{fmtInt(g.mobilizacao)}</strong> },
                { key: 'agendas', label: 'Agendas', align: 'right', render: (g) => fmtInt(g.agendas) },
                { key: 'leads', label: 'Leads', align: 'right', render: (g) => fmtInt(g.leads) },
              ]}
            />
          )}

          {abaTabela === 'colegios' && (
            <TabelaFloripa
              rows={dados.colegiosFiltrados}
              initialSort={{ key: 'vComp', dir: 'desc' }}
              onRowClick={(c) => setBairroSelNorm(c.bairroNorm)}
              pageSize={100}
              columns={[
                { key: 'zona', label: 'Zona', align: 'center', render: (c) => <strong>Z{c.zona}</strong> },
                { key: 'local', label: 'Colégio / Local de Votação', align: 'left', nowrap: false, render: (c) => <strong className="text-slate-900">{c.local}</strong> },
                { key: 'bairro', label: 'Bairro REPLAN', align: 'left', render: (c) => <span className="font-bold text-sky-800 hover:underline">{c.bairro}</span> },
                { key: 'distrito', label: 'Distrito', align: 'left' },
                { key: 'regiao', label: 'Região', align: 'left' },
                { key: 'secoes', label: 'Seções', align: 'center', render: (c) => fmtInt(c.secoes) },
                { key: 'vBase', label: `Votos ${anoBase}`, align: 'right', render: (c) => fmtInt(c.vBase) },
                { key: 'vComp', label: `Votos ${anoComp}`, align: 'right', render: (c) => <strong className="text-sky-800">{fmtInt(c.vComp)}</strong> },
                { key: 'delta', label: 'Variação', align: 'right', render: (c) => <DeltaVotos v={c.delta} pct={c.deltaPct} /> },
              ]}
            />
          )}
        </div>
      </div>
    </div>
  );
}
