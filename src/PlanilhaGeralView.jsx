import React, { useState, useMemo } from 'react';
import { norm, BadgeRes } from './eleitoral.jsx';
import { DIRETORIO_POR_NORM } from './diretoriosPsol.jsx';
import { BadgeCirculo, BadgeEvolucaoCirculo } from './estrategia.jsx';
import { BadgeLeads } from './leads.jsx';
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
   TABULUM — Visão Geral (Planilha Espelho Somente-Leitura)
   Consolida em formato de planilha ordenável TODOS os módulos conectados:
     1) Santa Catarina (295 Municípios): Território & PSOL, Estratégia,
        Eleições (todas as eleições), Emendas & ROI, Agendas & Diárias,
        Leads, Mobilização (Floripa + Interior), Materiais e Temas.
     2) Florianópolis (56 Bairros REPLAN · 18 Distritos · 5 Regiões):
        Território & Urnas, Eleições (6 eleições), Mobilização, Materiais,
        Agendas, Leads e Emendas.
   100% somente-leitura (protege as planilhas originais) com ordenação em
   todas as colunas, coluna principal congelada, linha de totais e CSV.
   ========================================================================== */

const GRUPOS_SC = [
  { id: 'territorio', label: 'Território & PSOL', corBg: 'bg-slate-800 text-white' },
  { id: 'estrategia', label: 'Estratégia', corBg: 'bg-amber-400 text-slate-950' },
  { id: 'eleicoes', label: 'Eleições (TSE)', corBg: 'bg-sky-700 text-white' },
  { id: 'emendas', label: 'Emendas & ROI', corBg: 'bg-rose-700 text-white' },
  { id: 'agendas', label: 'Agendas & Diárias', corBg: 'bg-pink-600 text-white' },
  { id: 'leads', label: 'Leads', corBg: 'bg-sky-600 text-white' },
  { id: 'mobilizacao', label: 'Mobilização', corBg: 'bg-fuchsia-700 text-white' },
  { id: 'materiais', label: 'Materiais', corBg: 'bg-amber-600 text-white' },
  { id: 'temas', label: 'Temas', corBg: 'bg-teal-700 text-white' },
];

const GRUPOS_FLN = [
  { id: 'territorio', label: 'Território & Urnas', corBg: 'bg-slate-800 text-white' },
  { id: 'eleicoes', label: 'Eleições (TSE)', corBg: 'bg-sky-700 text-white' },
  { id: 'mobilizacao', label: 'Mobilização de Rua', corBg: 'bg-pink-600 text-white' },
  { id: 'materiais', label: 'Materiais', corBg: 'bg-amber-600 text-white' },
  { id: 'agendas', label: 'Agendas', corBg: 'bg-rose-700 text-white' },
  { id: 'leads', label: 'Leads', corBg: 'bg-sky-600 text-white' },
  { id: 'emendas', label: 'Emendas', corBg: 'bg-teal-700 text-white' },
];

const TODOS_GRUPOS_SC = GRUPOS_SC.map((g) => g.id);
const ESSENCIAL_GRUPOS_SC = ['territorio', 'estrategia', 'eleicoes', 'emendas', 'agendas', 'mobilizacao', 'materiais'];
const TODOS_GRUPOS_FLN = GRUPOS_FLN.map((g) => g.id);

const numCsv = (v, casas = 1) => {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return '';
  return Number(v).toFixed(casas).replace('.', ',');
};

const DeltaCell = ({ v, pct }) => {
  if (v === null || v === undefined || !Number.isFinite(v)) return <span className="text-slate-300">—</span>;
  const cor = v > 0 ? 'text-sky-700' : v < 0 ? 'text-rose-700' : 'text-slate-500';
  return (
    <span className={`font-bold ${cor}`}>
      {fmtSigned(v)}
      {pct !== undefined && pct !== null && Number.isFinite(pct) ? (
        <span className="font-medium text-[10px]"> ({fmtSignedPct(pct)})</span>
      ) : null}
    </span>
  );
};

const BadgeAgendaMini = ({ resultado }) => {
  const r = RESULTADOS_AGENDAS[resultado];
  if (!r) return <span className="text-slate-300">—</span>;
  return <span className={`inline-block px-1.5 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap ${r.badge}`}>{r.label}</span>;
};

const BadgeMobMini = ({ resultado }) => {
  const r = RESULTADOS_MOBILIZACAO[resultado];
  if (!r) return <span className="text-slate-300">—</span>;
  return <span className={`inline-block px-1.5 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap ${r.badge}`}>{r.label}</span>;
};

const BadgeMatMini = ({ resultado }) => {
  const r = RESULTADOS_MATERIAIS[resultado];
  if (!r) return <span className="text-slate-300">—</span>;
  return <span className={`inline-block px-1.5 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap ${r.badge}`}>{r.label}</span>;
};

/* =================== GRADE ESTILO PLANILHA (SOMENTE-LEITURA) =============== */
function PlanilhaGrade({
  gruposMeta,
  colunas,
  linhas,
  totaisRow,
  sort,
  onToggleSort,
  compacto,
  onRowPrimaryClick,
}) {
  // Agrupa colunas consecutivas por grupo para desenhar a faixa superior (estilo cabeçalho mesclado)
  const faixasGrupo = useMemo(() => {
    const out = [];
    const metaPorId = new Map(gruposMeta.map((g) => [g.id, g]));
    colunas.forEach((col) => {
      const last = out[out.length - 1];
      if (last && last.id === col.group) {
        last.span += 1;
      } else {
        const meta = metaPorId.get(col.group) || { id: col.group, label: col.group, corBg: 'bg-slate-700 text-white' };
        out.push({ id: col.group, label: meta.label, corBg: meta.corBg, span: 1, frozen: Boolean(col.frozen) });
      }
    });
    return out;
  }, [colunas, gruposMeta]);

  const al = (a) => (a === 'right' ? 'text-right' : a === 'center' ? 'text-center' : 'text-left');
  const padCell = compacto ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs';

  return (
    <div className="bg-white border-2 border-slate-800 shadow-xs overflow-hidden">
      <div className="max-h-[72vh] overflow-auto relative">
        <table className="w-full border-collapse">
          <thead>
            {/* Linha 1: Grupos temáticos (estilo células mescladas do Sheets) */}
            <tr>
              {faixasGrupo.map((fg, idx) => (
                <th
                  key={`${fg.id}-${idx}`}
                  colSpan={fg.span}
                  className={`h-[28px] sticky top-0 ${fg.frozen ? 'left-0 z-30' : 'z-20'} px-2.5 text-[10px] font-extrabold uppercase tracking-wider border-b border-r border-slate-600 whitespace-nowrap text-left ${fg.corBg}`}
                >
                  {fg.label}
                </th>
              ))}
            </tr>

            {/* Linha 2: Títulos ordenáveis de cada coluna */}
            <tr className="bg-amber-100 text-slate-900">
              {colunas.map((c) => {
                const ativo = sort.key === c.key;
                return (
                  <th
                    key={c.key}
                    onClick={() => onToggleSort(c.key)}
                    title={c.title || `Clique para ordenar por ${c.label}`}
                    className={`sticky top-[28px] ${
                      c.frozen
                        ? 'left-0 z-30 bg-amber-200 border-r-2 border-r-slate-500 min-w-[175px]'
                        : 'z-20 bg-amber-100 border-r border-slate-300'
                    } border-b-2 border-b-slate-500 px-2.5 py-2 text-[10px] font-extrabold uppercase cursor-pointer hover:bg-amber-300/80 select-none whitespace-nowrap transition-colors ${al(c.align)}`}
                  >
                    <span className="inline-flex items-center gap-1">
                      <span>{c.label}</span>
                      <span className={ativo ? 'text-pink-700 font-black' : 'text-slate-400 text-[9px]'}>
                        {ativo ? (sort.dir === 'asc' ? '▲' : '▼') : '⇅'}
                      </span>
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200">
            {/* Linha fixa de Totais / Resumo do recorte filtrado */}
            {totaisRow && (
              <tr className="bg-sky-50/90 border-b-2 border-b-slate-400 font-extrabold text-slate-900">
                {colunas.map((c) => (
                  <td
                    key={`tot-${c.key}`}
                    className={`${padCell} whitespace-nowrap ${al(c.align)} ${
                      c.frozen
                        ? 'sticky left-0 z-10 bg-sky-100 border-r-2 border-r-slate-500 uppercase text-sky-950'
                        : 'border-r border-slate-200'
                    }`}
                  >
                    {c.renderTotal ? c.renderTotal(totaisRow) : (totaisRow[c.key] !== undefined ? totaisRow[c.key] : '')}
                  </td>
                ))}
              </tr>
            )}

            {linhas.map((row, idx) => {
              const zebra = idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white';
              const zebraFrozen = idx % 2 === 1 ? 'bg-slate-100' : 'bg-white';
              return (
                <tr
                  key={row.norm || row.id || idx}
                  className={`${zebra} hover:bg-amber-50/70 transition-colors`}
                >
                  {colunas.map((c) => {
                    if (c.frozen && onRowPrimaryClick) {
                      return (
                        <td
                          key={c.key}
                          onClick={() => onRowPrimaryClick(row)}
                          className={`sticky left-0 z-10 ${zebraFrozen} hover:bg-amber-100 cursor-pointer border-r-2 border-r-slate-400 ${padCell} whitespace-nowrap font-extrabold text-sky-900`}
                          title="Clique para abrir a Ficha Completa"
                        >
                          {c.render ? c.render(row) : row[c.key]}
                        </td>
                      );
                    }
                    return (
                      <td
                        key={c.key}
                        className={`${padCell} border-r border-slate-200 text-slate-800 ${al(c.align)} ${
                          c.nowrap === false ? 'max-w-[260px] whitespace-normal leading-snug' : 'whitespace-nowrap'
                        }`}
                      >
                        {c.render ? c.render(row) : (row[c.key] ?? '—')}
                      </td>
                    );
                  })}
                </tr>
              );
            })}

            {linhas.length === 0 && (
              <tr>
                <td colSpan={colunas.length} className="py-12 text-center text-xs font-bold uppercase text-slate-400">
                  Nenhuma linha encontrada com os filtros atuais.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="bg-slate-100 border-t border-slate-300 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 print:hidden">
        <span>
          Exibindo <strong>{fmtInt(linhas.length)}</strong> linhas × <strong>{fmtInt(colunas.length)}</strong> colunas ativas
        </span>
        <span>
          Dica: role horizontalmente para ver todos os módulos • a 1ª coluna e os títulos ficam congelados • clique em qualquer título para ordenar
        </span>
      </div>
    </div>
  );
}

/* =========================== COMPONENTE PRINCIPAL ========================= */
export function PlanilhaGeralView({
  dadosBase,
  eleitoral,
  agenda,
  leads,
  emendasTodas = [],
  mobilizacao,
  materiais,
  floripaData,
  openEntityFicha,
  recarregarTudo,
  atualizando = false,
  exportRows,
}) {
  const [escala, setEscala] = useState('sc'); // 'sc' | 'floripa'
  const [nivelFloripa, setNivelFloripa] = useState('bairro'); // 'bairro' | 'distrito' | 'regiao'
  const [compacto, setCompacto] = useState(true);

  // Grupos de colunas ativos
  const [gruposSC, setGruposSC] = useState(TODOS_GRUPOS_SC);
  const [gruposFln, setGruposFln] = useState(TODOS_GRUPOS_FLN);

  // Ordenação independente por escala
  const [sortSC, setSortSC] = useState({ key: 'vComp', dir: 'desc' });
  const [sortFln, setSortFln] = useState({ key: 'vComp', dir: 'desc' });

  // Filtros próprios da planilha SC
  const [filtrosSC, setFiltrosSCState] = useState({
    busca: '',
    regiao: '',
    associacao: '',
    articulador: '',
    circulo: '',
    psol: 'todos',      // 'todos' | 'com' | 'sem'
    soInterior: false,
    soComEmenda: false,
    soComAgenda: false,
    soComMob: false,
    soComMaterial: false,
    soComLeads: false,
  });
  const setFiltrosSC = (p) => setFiltrosSCState((prev) => ({ ...prev, ...p }));

  // Filtros próprios da planilha Florianópolis
  const [filtrosFln, setFiltrosFlnState] = useState({
    busca: '',
    regiao: '',
    distrito: '',
    zona: '',
    ocultarAlesc: true,
    soComUrna: false,
    soComMob: false,
    soComMaterial: false,
    soComLeads: false,
    soComEmenda: false,
  });
  const setFiltrosFln = (p) => setFiltrosFlnState((prev) => ({ ...prev, ...p }));

  /* --------------------- 1) CONSOLIDAÇÃO ESTADUAL (SC) -------------------- */
  const dadosMobilizacaoInterior = useMemo(
    () =>
      calcularResumoInterior({
        mobilizacao,
        leads,
        eleitoral,
        emendasTodas,
        agenda,
        filtros: {},
      }),
    [mobilizacao, leads, eleitoral, emendasTodas, agenda]
  );

  const dadosMateriaisSC = useMemo(
    () =>
      calcularAnaliseMateriais({
        materiais,
        mobilizacao,
        eleitoral,
        leads,
        emendasTodas,
        filtros: { status: 'ENVIADO', escopo: 'todos' },
      }),
    [materiais, mobilizacao, eleitoral, leads, emendasTodas]
  );

  // Tema/Classe predominante por município (cruzando Emendas + Agendas + Leads)
  const temasPorMun = useMemo(() => {
    const mapa = new Map();
    const somar = (kMun, rawTema, peso = 1) => {
      if (!kMun || !rawTema) return;
      const t = resolverTema(rawTema);
      if (!t) return;
      let rec = mapa.get(kMun);
      if (!rec) {
        rec = { classes: new Map(), subs: new Map() };
        mapa.set(kMun, rec);
      }
      rec.classes.set(t.classeCurto, (rec.classes.get(t.classeCurto) || 0) + peso);
      rec.subs.set(t.subclasse, (rec.subs.get(t.subclasse) || 0) + peso);
    };

    (emendasTodas || []).forEach((e) => somar(norm(e['MUNICÍPIO']), e.TEMA, 3));
    (agenda && Array.isArray(agenda.eventos) ? agenda.eventos : []).forEach((ev) => {
      if (!ev.online && ev.norm) somar(ev.norm, ev.tema, 2);
    });
    (leads && Array.isArray(leads.grupos) ? leads.grupos : []).forEach((g) => {
      if (g.norm) somar(g.norm, g.tema, 1);
    });

    const out = new Map();
    mapa.forEach((rec, kMun) => {
      let topClasse = '', maxCl = 0;
      rec.classes.forEach((v, k) => { if (v > maxCl) { maxCl = v; topClasse = k; } });
      let topSub = '', maxSub = 0;
      rec.subs.forEach((v, k) => { if (v > maxSub) { maxSub = v; topSub = k; } });
      out.set(kMun, {
        temaClasse: topClasse,
        temaSub: topSub,
        temasQtd: rec.subs.size,
      });
    });
    return out;
  }, [emendasTodas, agenda, leads]);

  // Articuladores de Emendas por município (além de r.articuladores)
  const emendasArtPorMun = useMemo(() => {
    const m = new Map();
    (emendasTodas || []).forEach((e) => {
      const k = norm(e['MUNICÍPIO']);
      const a = String(e.ARTICULADOR || '').trim();
      if (!k || !a) return;
      if (!m.has(k)) m.set(k, new Set());
      m.get(k).add(a);
    });
    return m;
  }, [emendasTodas]);

  // Monta a base completa dos 295 municípios unindo TODOS os módulos
  const linhasSCBase = useMemo(() => {
    const cidades = (dadosBase && Array.isArray(dadosBase.cidadesBase)) ? dadosBase.cidadesBase : [];
    const mobIntPorNorm = new Map(
      (dadosMobilizacaoInterior && Array.isArray(dadosMobilizacaoInterior.porMunicipio)
        ? dadosMobilizacaoInterior.porMunicipio
        : []
      ).map((m) => [m.norm, m])
    );
    const matPorNorm = new Map(
      (dadosMateriaisSC && Array.isArray(dadosMateriaisSC.porMunicipio)
        ? dadosMateriaisSC.porMunicipio
        : []
      ).map((m) => [m.norm, m])
    );

    // Resumo de Mobilização de Florianópolis para a linha de FLORIANOPOLIS na tabela SC
    let flnMobBairrosQtd = 0;
    if (mobilizacao && Array.isArray(mobilizacao.acoes)) {
      const setB = new Set();
      mobilizacao.acoes.forEach((a) => {
        if (a.cancelado) return;
        (a.bairros || []).forEach((b) => { if (b && !norm(b).includes('FORADEFLORIANOPOLIS')) setB.add(norm(b)); });
      });
      flnMobBairrosQtd = setB.size;
    }

    return cidades.map((r) => {
      const dir = r.diretorioPsol || DIRETORIO_POR_NORM.get(r.norm) || null;
      const mobInt = mobIntPorNorm.get(r.norm) || null;
      const mat = matPorNorm.get(r.norm) || null;
      const temaInfo = temasPorMun.get(r.norm) || null;
      const artEmSet = emendasArtPorMun.get(r.norm);

      const ehFln = r.norm === 'FLORIANOPOLIS';
      const mobAcoes = ehFln
        ? (mobilizacao ? mobilizacao.totalRealizadas || 0 : 0)
        : (mobInt ? mobInt.ativacoes || 0 : 0);
      const mobArticulador = ehFln
        ? (mobilizacao ? `${mobilizacao.equipes.length} equipes (Floripa)` : '')
        : (mobInt ? mobInt.articuladores || '' : '');
      const mobForma = ehFln
        ? (mobAcoes > 0 ? 'Estandes, banquinhas e cortejos (REPLAN)' : '')
        : (mobInt ? mobInt.formaPresenca || '' : '');
      const mobBairrosQtd = ehFln ? flnMobBairrosQtd : (mobInt ? mobInt.bairrosQtd || 0 : 0);
      const mobBairrosTexto = ehFln
        ? (flnMobBairrosQtd > 0 ? `${flnMobBairrosQtd} de 56 bairros REPLAN` : '')
        : (mobInt ? mobInt.bairrosTexto || '' : '');
      const mobObs = ehFln ? '' : (mobInt ? mobInt.observacoes || '' : '');

      const todosArtsSet = new Set();
      String(r.articuladores || '').split(',').forEach((x) => { if (x.trim()) todosArtsSet.add(x.trim()); });
      if (artEmSet) artEmSet.forEach((x) => todosArtsSet.add(x));
      if (mobInt && mobInt.articuladores) mobInt.articuladores.split(',').forEach((x) => { if (x.trim()) todosArtsSet.add(x.trim()); });
      if (mat && mat.articuladores) mat.articuladores.split(',').forEach((x) => { if (x.trim()) todosArtsSet.add(x.trim()); });

      return {
        ...r,
        associacaoSigla: r.associacao ? r.associacao.split(' - ')[0].trim() : '',
        temDiretorioPsol: Boolean(dir),
        psolResponsavel: dir ? dir.responsavel : '',
        saldoEmendas: Math.max((r.emendas || 0) - (r.pago || 0), 0),
        emendasArticuladores: artEmSet ? [...artEmSet].sort((a, b) => a.localeCompare(b, 'pt-BR')).join(', ') : '',
        mobAcoes,
        mobArticulador,
        mobForma,
        mobBairrosQtd,
        mobBairrosTexto,
        mobObs,
        matPedidos: mat ? mat.pedidosEnviados || 0 : 0,
        matUnidades: mat ? mat.unidEnviadas || 0 : 0,
        matSolicitado: mat ? mat.unidSolicitadas || 0 : 0,
        matUnidPorVoto: mat && mat.unidPorVoto !== null ? mat.unidPorVoto : null,
        matResultado: mat ? mat.resultado : 'sem_material',
        matUltimaData: mat ? mat.ultimaData || '' : '',
        matArticuladores: mat ? mat.articuladores || '' : '',
        temaClasse: temaInfo ? temaInfo.temaClasse : '',
        temaSub: temaInfo ? temaInfo.temaSub : '',
        temasQtd: temaInfo ? temaInfo.temasQtd : 0,
        todosArticuladores: [...todosArtsSet],
      };
    });
  }, [dadosBase, dadosMobilizacaoInterior, dadosMateriaisSC, mobilizacao, temasPorMun, emendasArtPorMun]);

  const opcoesSC = useMemo(() => {
    const regioes = [...new Set(linhasSCBase.map((r) => r.regiao).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const associacoes = [...new Set(linhasSCBase.map((r) => r.associacao).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const arts = [...new Set(linhasSCBase.flatMap((r) => r.todosArticuladores))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    return { regioes, associacoes, arts };
  }, [linhasSCBase]);

  const linhasSCFiltradas = useMemo(() => {
    const bNorm = norm(filtrosSC.busca);
    const fArtNorm = norm(filtrosSC.articulador);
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
      if (bNorm) {
        const hay = norm(
          `${r.nome} ${r.regiao} ${r.associacao} ${r.psolResponsavel} ${r.articuladores} ${r.mobArticulador} ${r.mobBairrosTexto} ${r.matArticuladores} ${r.temaClasse} ${r.temaSub} ${r.leadsTopTema}`
        );
        if (!hay.includes(bNorm)) return false;
      }
      return true;
    });
  }, [linhasSCBase, filtrosSC]);

  const anoBaseSC = dadosBase && dadosBase.elBase ? dadosBase.elBase.ano : '2022';
  const anoCompSC = dadosBase && dadosBase.elComp ? dadosBase.elComp.ano : '2026';
  const eleicoesSC = eleitoral && Array.isArray(eleitoral.eleicoes) ? eleitoral.eleicoes : [];

  const colunasSC = useMemo(() => {
    const ativas = new Set(gruposSC);
    const cols = [
      {
        key: 'nome',
        group: 'territorio',
        label: 'Município',
        align: 'left',
        frozen: true,
        csvValue: (r) => r.nome,
        render: (r) => <span className="hover:underline">{r.nome}</span>,
        renderTotal: (t) => `TOTAL (${fmtInt(t.qtdLinhas)} mun.)`,
      },
    ];

    if (ativas.has('territorio')) {
      cols.push(
        { key: 'regiao', group: 'territorio', label: 'Região', align: 'left', csvValue: (r) => r.regiao, render: (r) => r.regiao || <span className="text-slate-300">—</span> },
        { key: 'associacaoSigla', group: 'territorio', label: 'Associação', align: 'left', title: 'Associação oficial de municípios', csvValue: (r) => r.associacao, render: (r) => r.associacaoSigla || <span className="text-slate-300">—</span> },
        {
          key: 'temDiretorioPsol', group: 'territorio', label: 'PSOL', align: 'center', title: 'Diretório municipal do PSOL',
          sortValue: (r) => (r.temDiretorioPsol ? 1 : 0),
          csvValue: (r) => (r.temDiretorioPsol ? 'Sim' : 'Não'),
          render: (r) => (r.temDiretorioPsol ? <span className="px-1.5 py-0.5 bg-purple-100 text-purple-900 border border-purple-300 text-[10px] font-bold">Sim</span> : <span className="text-slate-300">—</span>),
          renderTotal: (t) => fmtInt(t.comPsol),
        },
        { key: 'psolResponsavel', group: 'territorio', label: 'Resp. PSOL', align: 'left', csvValue: (r) => r.psolResponsavel, render: (r) => r.psolResponsavel || <span className="text-slate-300">—</span> }
      );
    }

    if (ativas.has('estrategia')) {
      cols.push(
        {
          key: 'circulo', group: 'estrategia', label: `Círculo (${anoBaseSC})`, align: 'left',
          sortValue: (r) => CIRCULOS_TERRITORIAIS[r.circulo]?.ordem || 0,
          csvValue: (r) => CIRCULOS_TERRITORIAIS[r.circulo]?.label || '',
          render: (r) => <BadgeCirculo circulo={r.circulo} manual={r.circuloManual} />,
        },
        {
          key: 'circuloAtual', group: 'estrategia', label: `Círculo (${anoCompSC})`, align: 'left',
          sortValue: (r) => CIRCULOS_TERRITORIAIS[r.circuloAtual]?.ordem || 0,
          csvValue: (r) => CIRCULOS_TERRITORIAIS[r.circuloAtual]?.label || '',
          render: (r) => <BadgeCirculo circulo={r.circuloAtual} />,
        },
        {
          key: 'evolucaoCirculo', group: 'estrategia', label: 'Evolução Estrat.', align: 'left',
          sortValue: (r) => EVOLUCAO_CIRCULO[r.evolucaoCirculo]?.label || '',
          csvValue: (r) => EVOLUCAO_CIRCULO[r.evolucaoCirculo]?.label || '',
          render: (r) => <BadgeEvolucaoCirculo evolucao={r.evolucaoCirculo} />,
        },
        {
          key: 'celId', group: 'estrategia', label: 'Matriz 3×3', align: 'left',
          sortValue: (r) => (r.fy || 0) * 10 + (r.fx || 0),
          csvValue: (r) => (MATRIZ_3X3[r.celId] ? MATRIZ_3X3[r.celId].titulo : ''),
          render: (r) => MATRIZ_3X3[r.celId] ? (
            <span className="inline-block px-1.5 py-0.5 text-[10px] font-bold uppercase border border-slate-400/50" style={{ background: MATRIZ_3X3[r.celId].cor, color: MATRIZ_3X3[r.celId].texto }}>
              {MATRIZ_3X3[r.celId].curto}
            </span>
          ) : '—',
        }
      );
    }

    if (ativas.has('eleicoes')) {
      eleicoesSC.forEach((el) => {
        cols.push({
          key: `v_${el.key}`,
          group: 'eleicoes',
          label: `Votos ${el.ano}`,
          title: el.label,
          align: 'right',
          sortValue: (r) => (r.v && r.v[el.key] ? r.v[el.key].votos || 0 : 0),
          csvValue: (r) => (r.v && r.v[el.key] ? r.v[el.key].votos || 0 : 0),
          render: (r) => {
            const val = r.v && r.v[el.key] ? r.v[el.key].votos || 0 : 0;
            return val > 0 ? <span className={el.key === dadosBase?.compKey ? 'font-extrabold text-slate-900' : ''}>{fmtInt(val)}</span> : <span className="text-slate-300">0</span>;
          },
          renderTotal: (t) => fmtInt(t.votosPorEleicao[el.key] || 0),
        });
      });
      cols.push(
        {
          key: 'delta', group: 'eleicoes', label: `Var. (${anoBaseSC}→${anoCompSC})`, align: 'right',
          csvValue: (r) => r.delta,
          render: (r) => <DeltaCell v={r.delta} />,
          renderTotal: (t) => <DeltaCell v={t.delta} />,
        },
        {
          key: 'deltaPct', group: 'eleicoes', label: 'Var. %', align: 'right',
          csvValue: (r) => numCsv(r.deltaPct, 1),
          render: (r) => (r.deltaPct !== null ? <span className={`font-bold ${r.deltaPct > 0 ? 'text-sky-700' : r.deltaPct < 0 ? 'text-rose-700' : 'text-slate-500'}`}>{fmtSignedPct(r.deltaPct)}</span> : <span className="text-slate-300">—</span>),
          renderTotal: (t) => (t.deltaPct !== null ? fmtSignedPct(t.deltaPct) : '—'),
        }
      );
    }

    if (ativas.has('emendas')) {
      cols.push(
        { key: 'emendasQtd', group: 'emendas', label: 'Emendas', align: 'center', csvValue: (r) => r.emendasQtd, render: (r) => (r.emendasQtd ? <strong>{fmtInt(r.emendasQtd)}</strong> : <span className="text-slate-300">0</span>), renderTotal: (t) => fmtInt(t.emendasQtd) },
        { key: 'emendas', group: 'emendas', label: 'Destinado (R$)', align: 'right', csvValue: (r) => dinheiroCsv(r.emendas), render: (r) => (r.emendas ? <strong>{fmtBRL(r.emendas)}</strong> : <span className="text-slate-300">—</span>), renderTotal: (t) => fmtBRLCompact(t.emendas) },
        { key: 'pago', group: 'emendas', label: 'Pago (R$)', align: 'right', csvValue: (r) => dinheiroCsv(r.pago), render: (r) => (r.pago ? <span className="text-sky-800 font-semibold">{fmtBRL(r.pago)}</span> : <span className="text-slate-300">—</span>), renderTotal: (t) => fmtBRLCompact(t.pago) },
        { key: 'saldoEmendas', group: 'emendas', label: 'A Pagar (R$)', align: 'right', csvValue: (r) => dinheiroCsv(r.saldoEmendas), render: (r) => (r.saldoEmendas ? <span className="text-rose-700">{fmtBRL(r.saldoEmendas)}</span> : <span className="text-slate-300">—</span>), renderTotal: (t) => fmtBRLCompact(t.saldoEmendas) },
        { key: 'roiAtual', group: 'emendas', label: `ROI (${anoCompSC})`, align: 'right', title: 'R$ em emendas por voto', csvValue: (r) => dinheiroCsv(r.roiAtual), render: (r) => (r.roiAtual !== null ? <strong className="text-sky-800">{fmtBRL(r.roiAtual)}</strong> : <span className="text-slate-300">—</span>), renderTotal: (t) => (t.roiAtual !== null ? fmtBRL(t.roiAtual) : '—') },
        { key: 'roiNovo', group: 'emendas', label: 'ROI Voto Novo', align: 'right', csvValue: (r) => dinheiroCsv(r.roiNovo), render: (r) => (r.roiNovo !== null ? fmtBRL(r.roiNovo) : <span className="text-slate-300">—</span>), renderTotal: (t) => (t.roiNovo !== null ? fmtBRL(t.roiNovo) : '—') },
        { key: 'resEmenda', group: 'emendas', label: 'Conv. Emendas', align: 'left', sortValue: (r) => RESULTADOS_EMENDAS[r.resEmenda]?.label || '', csvValue: (r) => RESULTADOS_EMENDAS[r.resEmenda]?.label || '', render: (r) => <BadgeRes resultado={r.resEmenda} /> },
        { key: 'emendasArticuladores', group: 'emendas', label: 'Artic. Emendas', align: 'left', csvValue: (r) => r.emendasArticuladores, render: (r) => r.emendasArticuladores || <span className="text-slate-300">—</span> }
      );
    }

    if (ativas.has('agendas')) {
      cols.push(
        { key: 'diariasAgenda', group: 'agendas', label: 'Diárias (Ag.)', align: 'right', csvValue: (r) => numCsv(r.diariasAgenda, 1), render: (r) => (r.diariasAgenda ? <strong className="text-pink-700">{fmtDec(r.diariasAgenda)}</strong> : <span className="text-slate-300">0</span>), renderTotal: (t) => fmtDec(t.diariasAgenda) },
        { key: 'diariasPlanilha', group: 'agendas', label: 'Diárias (Plan.)', align: 'right', csvValue: (r) => numCsv(r.diariasPlanilha, 1), render: (r) => (r.diariasPlanilha ? fmtDec(r.diariasPlanilha) : <span className="text-slate-300">—</span>), renderTotal: (t) => fmtDec(t.diariasPlanilha) },
        { key: 'agendas', group: 'agendas', label: 'Agendas', align: 'right', csvValue: (r) => r.agendas, render: (r) => (r.agendas ? fmtInt(r.agendas) : <span className="text-slate-300">0</span>), renderTotal: (t) => fmtInt(t.agendas) },
        { key: 'horas', group: 'agendas', label: 'Horas', align: 'right', csvValue: (r) => numCsv(r.horas, 1), render: (r) => (r.horas ? fmtHoras(r.horas) : <span className="text-slate-300">—</span>), renderTotal: (t) => fmtHoras(t.horas) },
        { key: 'ultimaVisita', group: 'agendas', label: 'Última Visita', align: 'center', csvValue: (r) => fmtDataBr(r.ultimaVisita), render: (r) => (r.ultimaVisita ? fmtDataBr(r.ultimaVisita) : <span className="text-slate-300">—</span>) },
        { key: 'resAgenda', group: 'agendas', label: 'Conv. Agendas', align: 'left', sortValue: (r) => RESULTADOS_AGENDAS[r.resAgenda]?.label || '', csvValue: (r) => RESULTADOS_AGENDAS[r.resAgenda]?.label || '', render: (r) => <BadgeAgendaMini resultado={r.resAgenda} /> },
        { key: 'articuladores', group: 'agendas', label: 'Articuladores', align: 'left', csvValue: (r) => r.articuladores, render: (r) => (r.articuladores ? <span className="text-rose-700 font-semibold">{r.articuladores}</span> : <span className="text-slate-300">—</span>) }
      );
    }

    if (ativas.has('leads')) {
      cols.push(
        { key: 'leads', group: 'leads', label: 'Leads', align: 'right', csvValue: (r) => r.leads, render: (r) => (r.leads ? <strong className="text-sky-700">{fmtInt(r.leads)}</strong> : <span className="text-slate-300">0</span>), renderTotal: (t) => fmtInt(t.leads) },
        { key: 'leadsTopTema', group: 'leads', label: 'Tema (Leads)', align: 'left', nowrap: false, csvValue: (r) => r.leadsTopTema, render: (r) => r.leadsTopTema || <span className="text-slate-300">—</span> },
        { key: 'resLeads', group: 'leads', label: 'Conv. Leads', align: 'left', sortValue: (r) => RESULTADOS_LEADS[r.resLeads]?.label || '', csvValue: (r) => RESULTADOS_LEADS[r.resLeads]?.label || '', render: (r) => <BadgeLeads resultado={r.resLeads} /> }
      );
    }

    if (ativas.has('mobilizacao')) {
      cols.push(
        { key: 'mobAcoes', group: 'mobilizacao', label: 'Mob. (Ações)', align: 'right', csvValue: (r) => r.mobAcoes, render: (r) => (r.mobAcoes ? <strong className="text-fuchsia-700">{fmtInt(r.mobAcoes)}</strong> : <span className="text-slate-300">0</span>), renderTotal: (t) => fmtInt(t.mobAcoes) },
        { key: 'mobArticulador', group: 'mobilizacao', label: 'Artic. Mob.', align: 'left', csvValue: (r) => r.mobArticulador, render: (r) => (r.mobArticulador ? <strong className="text-rose-700">{r.mobArticulador}</strong> : <span className="text-slate-300">—</span>) },
        { key: 'mobForma', group: 'mobilizacao', label: 'Forma Presença', align: 'left', csvValue: (r) => r.mobForma, render: (r) => r.mobForma || <span className="text-slate-300">—</span> },
        { key: 'mobBairrosQtd', group: 'mobilizacao', label: 'Bairros Mob.', align: 'center', csvValue: (r) => r.mobBairrosQtd, render: (r) => (r.mobBairrosQtd ? fmtInt(r.mobBairrosQtd) : <span className="text-slate-300">—</span>), renderTotal: (t) => fmtInt(t.mobBairrosQtd) },
        { key: 'mobBairrosTexto', group: 'mobilizacao', label: 'Lista de Bairros', align: 'left', nowrap: false, csvValue: (r) => r.mobBairrosTexto, render: (r) => (r.mobBairrosTexto ? <span className="text-[10px] text-slate-600">{r.mobBairrosTexto}</span> : <span className="text-slate-300">—</span>) }
      );
    }

    if (ativas.has('materiais')) {
      cols.push(
        { key: 'matPedidos', group: 'materiais', label: 'Ped. Env.', align: 'center', csvValue: (r) => r.matPedidos, render: (r) => (r.matPedidos ? fmtInt(r.matPedidos) : <span className="text-slate-300">0</span>), renderTotal: (t) => fmtInt(t.matPedidos) },
        { key: 'matUnidades', group: 'materiais', label: 'Mat. Enviado (un.)', align: 'right', csvValue: (r) => r.matUnidades, render: (r) => (r.matUnidades ? <strong className="text-amber-700">{fmtInt(r.matUnidades)}</strong> : <span className="text-slate-300">0</span>), renderTotal: (t) => fmtInt(t.matUnidades) },
        { key: 'matUnidPorVoto', group: 'materiais', label: 'Unid./Voto', align: 'right', csvValue: (r) => numCsv(r.matUnidPorVoto, 1), render: (r) => (r.matUnidPorVoto !== null ? fmtDec(r.matUnidPorVoto) : <span className="text-slate-300">—</span>), renderTotal: (t) => (t.matUnidPorVoto !== null ? fmtDec(t.matUnidPorVoto) : '—') },
        { key: 'matResultado', group: 'materiais', label: 'Conv. Mat.', align: 'left', sortValue: (r) => RESULTADOS_MATERIAIS[r.matResultado]?.label || '', csvValue: (r) => RESULTADOS_MATERIAIS[r.matResultado]?.label || '', render: (r) => <BadgeMatMini resultado={r.matResultado} /> },
        { key: 'matUltimaData', group: 'materiais', label: 'Último Envio', align: 'center', csvValue: (r) => fmtDataBr(r.matUltimaData), render: (r) => (r.matUltimaData ? fmtDataBr(r.matUltimaData) : <span className="text-slate-300">—</span>) },
        { key: 'matArticuladores', group: 'materiais', label: 'Artic. Mat.', align: 'left', csvValue: (r) => r.matArticuladores, render: (r) => r.matArticuladores || <span className="text-slate-300">—</span> }
      );
    }

    if (ativas.has('temas')) {
      cols.push(
        { key: 'temaClasse', group: 'temas', label: 'Classe Predominante', align: 'left', csvValue: (r) => r.temaClasse, render: (r) => (r.temaClasse ? <span className="font-semibold text-teal-800">{r.temaClasse}</span> : <span className="text-slate-300">—</span>) },
        { key: 'temaSub', group: 'temas', label: 'Subtema Principal', align: 'left', nowrap: false, csvValue: (r) => r.temaSub, render: (r) => r.temaSub || <span className="text-slate-300">—</span> },
        { key: 'temasQtd', group: 'temas', label: 'Temas', align: 'center', title: 'Subtemas distintos com atuação', csvValue: (r) => r.temasQtd, render: (r) => (r.temasQtd ? fmtInt(r.temasQtd) : <span className="text-slate-300">0</span>) }
      );
    }

    return cols;
  }, [gruposSC, eleicoesSC, anoBaseSC, anoCompSC, dadosBase]);

  const linhasSCOrdenadas = useMemo(() => {
    const col = colunasSC.find((c) => c.key === sortSC.key) || colunasSC[0];
    const get = col.sortValue || ((r) => r[col.key]);
    const arr = [...linhasSCFiltradas];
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
      return sortSC.dir === 'asc' ? cmp : -cmp;
    });
    return arr;
  }, [linhasSCFiltradas, colunasSC, sortSC]);

  const totaisSC = useMemo(() => {
    const votosPorEleicao = {};
    eleicoesSC.forEach((el) => {
      votosPorEleicao[el.key] = linhasSCOrdenadas.reduce((s, r) => s + ((r.v && r.v[el.key] && r.v[el.key].votos) || 0), 0);
    });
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
      votosPorEleicao,
      delta,
      deltaPct: vBase > 0 ? (delta / vBase) * 100 : null,
      emendasQtd: linhasSCOrdenadas.reduce((s, r) => s + (r.emendasQtd || 0), 0),
      emendas,
      pago,
      saldoEmendas: Math.max(emendas - pago, 0),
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
    () =>
      calcularPainelFloripa({
        floripaData,
        mobilizacao,
        agenda,
        leads,
        emendasTodas,
        filtros: {
          ...FILTROS_FLORIPA_PADRAO,
          ocultarAlesc: filtrosFln.ocultarAlesc,
        },
      }),
    [floripaData, mobilizacao, agenda, leads, emendasTodas, filtrosFln.ocultarAlesc]
  );

  const matBairrosFloripaMap = useMemo(() => {
    const m = new Map();
    const lista = dadosMateriaisSC && Array.isArray(dadosMateriaisSC.porBairroFloripa)
      ? dadosMateriaisSC.porBairroFloripa
      : [];
    lista.forEach((b) => {
      const kb = norm(b.bairro);
      if (!kb) return;
      const cur = m.get(kb) || { pedidos: 0, unidades: 0 };
      cur.pedidos += b.pedidos || 0;
      cur.unidades += b.unidades || 0;
      m.set(kb, cur);
    });
    return m;
  }, [dadosMateriaisSC]);

  const eleicoesFln = painelFloripa ? painelFloripa.eleicoes : [];
  const anoBaseFln = painelFloripa && painelFloripa.elBase ? painelFloripa.elBase.ano : '2022';
  const anoCompFln = painelFloripa && painelFloripa.elComp ? painelFloripa.elComp.ano : '2026';

  const bairrosFlnEnriquecidos = useMemo(() => {
    if (!painelFloripa) return [];
    return painelFloripa.bairrosBase.map((b) => {
      const mat = matBairrosFloripaMap.get(b.norm) || { pedidos: 0, unidades: 0 };
      return {
        ...b,
        nome: b.bairro,
        matPedidos: mat.pedidos,
        matUnidades: mat.unidades,
        matUnidPorVoto: mat.unidades > 0 && b.vComp > 0 ? mat.unidades / b.vComp : null,
      };
    });
  }, [painelFloripa, matBairrosFloripaMap]);

  const opcoesFln = useMemo(() => {
    const regioes = [...new Set(bairrosFlnEnriquecidos.map((b) => b.regiao).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const distritos = [...new Set(bairrosFlnEnriquecidos.map((b) => b.distrito).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const zonas = [...new Set(bairrosFlnEnriquecidos.flatMap((b) => (b.zonas || []).map(String)))].sort((a, b) => Number(a) - Number(b));
    return { regioes, distritos, zonas };
  }, [bairrosFlnEnriquecidos]);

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
      if (bNorm) {
        const hay = norm(`${b.bairro} ${b.distrito} ${b.regiao} ${b.mobEquipes} ${b.leadsTopTema}`);
        if (!hay.includes(bNorm)) return false;
      }
      return true;
    });
  }, [bairrosFlnEnriquecidos, filtrosFln]);

  // Agrega por Distrito ou Região Administrativa quando escolhido no seletor
  const linhasFlnBase = useMemo(() => {
    if (nivelFloripa === 'bairro') return bairrosFlnFiltrados;

    const totalCapComp = bairrosFlnEnriquecidos.reduce((s, b) => s + (b.vComp || 0), 0);
    const map = new Map();
    bairrosFlnFiltrados.forEach((b) => {
      const chave = nivelFloripa === 'distrito' ? b.distrito : b.regiao;
      let g = map.get(chave);
      if (!g) {
        g = {
          norm: norm(chave),
          nome: chave,
          distrito: nivelFloripa === 'distrito' ? chave : '',
          regiao: b.regiao,
          ilhaLabel: b.ilha ? 'Ilha' : 'Continente',
          bairrosQtd: 0,
          comUrnaQtd: 0,
          secoes: 0,
          zonasSet: new Set(),
          v: {},
          vBase: 0,
          vComp: 0,
          cComp: 0,
          mobilizacao: 0,
          mobDias: 0,
          mobEquipesSet: new Set(),
          mobUltimaData: '',
          matPedidos: 0,
          matUnidades: 0,
          agendas: 0,
          agHoras: 0,
          agUltimaData: '',
          leads: 0,
          emendasQtd: 0,
          emendas: 0,
          pago: 0,
        };
        eleicoesFln.forEach((el) => { g.v[el.key] = { votos: 0, comp: 0 }; });
        map.set(chave, g);
      }
      g.bairrosQtd += 1;
      if (b.temUrna) g.comUrnaQtd += 1;
      g.secoes += b.secoes || 0;
      (b.zonas || []).forEach((z) => g.zonasSet.add(String(z)));
      eleicoesFln.forEach((el) => {
        const vb = b.v && b.v[el.key] ? b.v[el.key] : null;
        if (vb) {
          g.v[el.key].votos += vb.votos || 0;
          g.v[el.key].comp += vb.comp || 0;
        }
      });
      g.vBase += b.vBase || 0;
      g.vComp += b.vComp || 0;
      g.cComp += b.cComp || 0;
      g.mobilizacao += b.mobilizacao || 0;
      g.mobDias += b.mobDias || 0;
      String(b.mobEquipes || '').split(',').forEach((eq) => { if (eq.trim()) g.mobEquipesSet.add(eq.trim()); });
      if (b.mobUltimaData && (!g.mobUltimaData || b.mobUltimaData > g.mobUltimaData)) g.mobUltimaData = b.mobUltimaData;
      g.matPedidos += b.matPedidos || 0;
      g.matUnidades += b.matUnidades || 0;
      g.agendas += b.agendas || 0;
      g.agHoras += b.agHoras || 0;
      if (b.agUltimaData && (!g.agUltimaData || b.agUltimaData > g.agUltimaData)) g.agUltimaData = b.agUltimaData;
      g.leads += b.leads || 0;
      g.emendasQtd += b.emendasQtd || 0;
      g.emendas += b.emendas || 0;
      g.pago += b.pago || 0;
    });

    return [...map.values()].map((g) => {
      const delta = g.vComp - g.vBase;
      const zonasArr = [...g.zonasSet].sort((a, b) => Number(a) - Number(b));
      return {
        ...g,
        zonasLabel: zonasArr.length ? zonasArr.map((z) => `Z${z}`).join(', ') : '—',
        delta,
        deltaPct: g.vBase > 0 ? (delta / g.vBase) * 100 : null,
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
    const labelPrimaria = nivelFloripa === 'bairro' ? 'Bairro REPLAN' : nivelFloripa === 'distrito' ? 'Distrito' : 'Região Adm.';
    const cols = [
      {
        key: 'nome',
        group: 'territorio',
        label: labelPrimaria,
        align: 'left',
        frozen: true,
        csvValue: (r) => r.nome,
        render: (r) => <strong>{r.nome}</strong>,
        renderTotal: (t) => `TOTAL (${fmtInt(t.qtdLinhas)})`,
      },
    ];

    if (ativas.has('territorio')) {
      if (nivelFloripa === 'bairro') {
        cols.push(
          { key: 'distrito', group: 'territorio', label: 'Distrito', align: 'left', csvValue: (r) => r.distrito },
          { key: 'regiao', group: 'territorio', label: 'Região Adm.', align: 'left', csvValue: (r) => r.regiao },
          { key: 'ilha', group: 'territorio', label: 'Setor', align: 'center', sortValue: (r) => (r.ilha ? 'Ilha' : 'Continente'), csvValue: (r) => (r.ilha ? 'Ilha' : 'Continente'), render: (r) => (r.ilha ? 'Ilha' : 'Continente') }
        );
      } else if (nivelFloripa === 'distrito') {
        cols.push(
          { key: 'regiao', group: 'territorio', label: 'Região Adm.', align: 'left', csvValue: (r) => r.regiao },
          { key: 'bairrosQtd', group: 'territorio', label: 'Bairros', align: 'center', csvValue: (r) => r.bairrosQtd, renderTotal: (t) => fmtInt(t.bairrosQtd) }
        );
      } else {
        cols.push(
          { key: 'bairrosQtd', group: 'territorio', label: 'Bairros', align: 'center', csvValue: (r) => r.bairrosQtd, renderTotal: (t) => fmtInt(t.bairrosQtd) }
        );
      }
      cols.push(
        { key: 'zonasLabel', group: 'territorio', label: 'Zonas', align: 'center', csvValue: (r) => r.zonasLabel },
        { key: 'secoes', group: 'territorio', label: 'Seções', align: 'right', csvValue: (r) => r.secoes, render: (r) => (r.secoes ? fmtInt(r.secoes) : <span className="text-slate-300">0</span>), renderTotal: (t) => fmtInt(t.secoes) }
      );
    }

    if (ativas.has('eleicoes')) {
      eleicoesFln.forEach((el) => {
        cols.push({
          key: `v_${el.key}`,
          group: 'eleicoes',
          label: `Votos ${el.ano}`,
          title: el.label,
          align: 'right',
          sortValue: (r) => (r.v && r.v[el.key] ? r.v[el.key].votos || 0 : 0),
          csvValue: (r) => (r.v && r.v[el.key] ? r.v[el.key].votos || 0 : 0),
          render: (r) => {
            const val = r.v && r.v[el.key] ? r.v[el.key].votos || 0 : 0;
            return val > 0 ? <span className={el.key === painelFloripa?.compKey ? 'font-extrabold text-slate-900' : ''}>{fmtInt(val)}</span> : <span className="text-slate-300">0</span>;
          },
          renderTotal: (t) => fmtInt(t.votosPorEleicao[el.key] || 0),
        });
      });
      cols.push(
        { key: 'delta', group: 'eleicoes', label: `Var. (${anoBaseFln}→${anoCompFln})`, align: 'right', csvValue: (r) => r.delta, render: (r) => <DeltaCell v={r.delta} />, renderTotal: (t) => <DeltaCell v={t.delta} /> },
        { key: 'deltaPct', group: 'eleicoes', label: 'Var. %', align: 'right', csvValue: (r) => numCsv(r.deltaPct, 1), render: (r) => (r.deltaPct !== null ? <span className={`font-bold ${r.deltaPct > 0 ? 'text-sky-700' : r.deltaPct < 0 ? 'text-rose-700' : 'text-slate-500'}`}>{fmtSignedPct(r.deltaPct)}</span> : <span className="text-slate-300">—</span>), renderTotal: (t) => (t.deltaPct !== null ? fmtSignedPct(t.deltaPct) : '—') },
        { key: 'pctComp', group: 'eleicoes', label: `% Comp. ${anoCompFln}`, align: 'right', csvValue: (r) => numCsv(r.pctComp, 1), render: (r) => (r.pctComp !== null ? fmtPct(r.pctComp, 1) : <span className="text-slate-300">—</span>), renderTotal: (t) => (t.pctComp !== null ? fmtPct(t.pctComp, 1) : '—') },
        { key: 'shareCapital', group: 'eleicoes', label: '% Capital', align: 'right', csvValue: (r) => numCsv(r.shareCapital, 1), render: (r) => (r.shareCapital !== null ? fmtPct(r.shareCapital, 1) : <span className="text-slate-300">—</span>), renderTotal: (t) => (t.shareCapital !== null ? fmtPct(t.shareCapital, 1) : '—') }
      );
    }

    if (ativas.has('mobilizacao')) {
      cols.push(
        { key: 'mobilizacao', group: 'mobilizacao', label: 'Ações Rua', align: 'right', csvValue: (r) => r.mobilizacao, render: (r) => (r.mobilizacao ? <strong className="text-pink-700">{fmtInt(r.mobilizacao)}</strong> : <span className="text-slate-300">0</span>), renderTotal: (t) => fmtInt(t.mobilizacao) },
        { key: 'mobDias', group: 'mobilizacao', label: 'Dias Rua', align: 'center', csvValue: (r) => r.mobDias, render: (r) => (r.mobDias ? fmtInt(r.mobDias) : <span className="text-slate-300">—</span>), renderTotal: (t) => fmtInt(t.mobDias) },
        { key: 'mobEquipesQtd', group: 'mobilizacao', label: 'Equipes', align: 'center', csvValue: (r) => r.mobEquipesQtd, render: (r) => (r.mobEquipesQtd ? fmtInt(r.mobEquipesQtd) : <span className="text-slate-300">—</span>) },
        { key: 'mobUltimaData', group: 'mobilizacao', label: 'Última Ação', align: 'center', csvValue: (r) => fmtDataBr(r.mobUltimaData), render: (r) => (r.mobUltimaData ? fmtDataBr(r.mobUltimaData) : <span className="text-slate-300">—</span>) },
        { key: 'mobEquipes', group: 'mobilizacao', label: 'Equipes Atuantes', align: 'left', nowrap: false, csvValue: (r) => r.mobEquipes, render: (r) => (r.mobEquipes ? <span className="text-[10px] text-slate-600">{r.mobEquipes}</span> : <span className="text-slate-300">—</span>) }
      );
      if (nivelFloripa === 'bairro') {
        cols.push({
          key: 'resMob', group: 'mobilizacao', label: 'Conv. Mob.', align: 'left',
          sortValue: (r) => RESULTADOS_MOBILIZACAO[r.resMob]?.label || '',
          csvValue: (r) => RESULTADOS_MOBILIZACAO[r.resMob]?.label || '',
          render: (r) => <BadgeMobMini resultado={r.resMob} />,
        });
      }
    }

    if (ativas.has('materiais')) {
      cols.push(
        { key: 'matPedidos', group: 'materiais', label: 'Ped. Mat.', align: 'center', csvValue: (r) => r.matPedidos, render: (r) => (r.matPedidos ? fmtInt(r.matPedidos) : <span className="text-slate-300">0</span>), renderTotal: (t) => fmtInt(t.matPedidos) },
        { key: 'matUnidades', group: 'materiais', label: 'Mat. Enviado (un.)', align: 'right', csvValue: (r) => r.matUnidades, render: (r) => (r.matUnidades ? <strong className="text-amber-700">{fmtInt(r.matUnidades)}</strong> : <span className="text-slate-300">0</span>), renderTotal: (t) => fmtInt(t.matUnidades) },
        { key: 'matUnidPorVoto', group: 'materiais', label: 'Unid./Voto', align: 'right', csvValue: (r) => numCsv(r.matUnidPorVoto, 1), render: (r) => (r.matUnidPorVoto !== null ? fmtDec(r.matUnidPorVoto) : <span className="text-slate-300">—</span>) }
      );
    }

    if (ativas.has('agendas')) {
      cols.push(
        { key: 'agendas', group: 'agendas', label: 'Agendas', align: 'right', csvValue: (r) => r.agendas, render: (r) => (r.agendas ? fmtInt(r.agendas) : <span className="text-slate-300">0</span>), renderTotal: (t) => fmtInt(t.agendas) },
        { key: 'agHoras', group: 'agendas', label: 'Horas', align: 'right', csvValue: (r) => numCsv(r.agHoras, 1), render: (r) => (r.agHoras ? fmtHoras(r.agHoras) : <span className="text-slate-300">—</span>), renderTotal: (t) => fmtHoras(t.agHoras) },
        { key: 'agUltimaData', group: 'agendas', label: 'Última Agenda', align: 'center', csvValue: (r) => fmtDataBr(r.agUltimaData), render: (r) => (r.agUltimaData ? fmtDataBr(r.agUltimaData) : <span className="text-slate-300">—</span>) }
      );
    }

    if (ativas.has('leads')) {
      cols.push(
        { key: 'leads', group: 'leads', label: 'Leads', align: 'right', csvValue: (r) => r.leads, render: (r) => (r.leads ? <strong className="text-sky-700">{fmtInt(r.leads)}</strong> : <span className="text-slate-300">0</span>), renderTotal: (t) => fmtInt(t.leads) }
      );
      if (nivelFloripa === 'bairro') {
        cols.push({ key: 'leadsTopTema', group: 'leads', label: 'Tema (Leads)', align: 'left', nowrap: false, csvValue: (r) => r.leadsTopTema, render: (r) => r.leadsTopTema || <span className="text-slate-300">—</span> });
      }
    }

    if (ativas.has('emendas')) {
      cols.push(
        { key: 'emendasQtd', group: 'emendas', label: 'Emendas', align: 'center', csvValue: (r) => r.emendasQtd, render: (r) => (r.emendasQtd ? fmtInt(r.emendasQtd) : <span className="text-slate-300">0</span>), renderTotal: (t) => fmtInt(t.emendasQtd) },
        { key: 'emendas', group: 'emendas', label: 'Destinado (R$)', align: 'right', csvValue: (r) => dinheiroCsv(r.emendas), render: (r) => (r.emendas ? <strong>{fmtBRL(r.emendas)}</strong> : <span className="text-slate-300">—</span>), renderTotal: (t) => fmtBRLCompact(t.emendas) },
        { key: 'pago', group: 'emendas', label: 'Pago (R$)', align: 'right', csvValue: (r) => dinheiroCsv(r.pago), render: (r) => (r.pago ? <span className="text-sky-800">{fmtBRL(r.pago)}</span> : <span className="text-slate-300">—</span>), renderTotal: (t) => fmtBRLCompact(t.pago) },
        { key: 'roiAtual', group: 'emendas', label: `ROI (${anoCompFln})`, align: 'right', csvValue: (r) => dinheiroCsv(r.roiAtual), render: (r) => (r.roiAtual !== null ? fmtBRL(r.roiAtual) : <span className="text-slate-300">—</span>), renderTotal: (t) => (t.roiAtual !== null ? fmtBRL(t.roiAtual) : '—') }
      );
    }

    return cols;
  }, [gruposFln, nivelFloripa, eleicoesFln, anoBaseFln, anoCompFln, painelFloripa]);

  const linhasFlnOrdenadas = useMemo(() => {
    const col = colunasFln.find((c) => c.key === sortFln.key) || colunasFln[0];
    const get = col.sortValue || ((r) => r[col.key]);
    const arr = [...linhasFlnBase];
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
      return sortFln.dir === 'asc' ? cmp : -cmp;
    });
    return arr;
  }, [linhasFlnBase, colunasFln, sortFln]);

  const totaisFln = useMemo(() => {
    const votosPorEleicao = {};
    eleicoesFln.forEach((el) => {
      votosPorEleicao[el.key] = linhasFlnOrdenadas.reduce((s, r) => s + ((r.v && r.v[el.key] && r.v[el.key].votos) || 0), 0);
    });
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
      votosPorEleicao,
      delta,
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
      emendas,
      pago: linhasFlnOrdenadas.reduce((s, r) => s + (r.pago || 0), 0),
      roiAtual: vComp > 0 && emendas > 0 ? emendas / vComp : null,
    };
  }, [linhasFlnOrdenadas, eleicoesFln, bairrosFlnEnriquecidos]);

  /* -------------------------- ações da interface -------------------------- */
  const toggleGrupo = (lista, setter, id) => {
    if (lista.includes(id)) {
      if (lista.length <= 1) return;
      setter(lista.filter((x) => x !== id));
    } else {
      setter([...lista, id]);
    }
  };

  const toggleSortSC = (key) =>
    setSortSC((s) => (s.key === key ? { key, dir: s.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: key === 'nome' || key === 'regiao' ? 'asc' : 'desc' }));

  const toggleSortFln = (key) =>
    setSortFln((s) => (s.key === key ? { key, dir: s.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: key === 'nome' || key === 'distrito' || key === 'regiao' ? 'asc' : 'desc' }));

  const exportarCSVAtivo = () => {
    if (!exportRows) return;
    const cols = escala === 'sc' ? colunasSC : colunasFln;
    const rows = escala === 'sc' ? linhasSCOrdenadas : linhasFlnOrdenadas;
    const dataCsv = rows.map((r) => {
      const obj = {};
      cols.forEach((c) => {
        const val = c.csvValue ? c.csvValue(r) : r[c.key];
        obj[c.label] = val !== undefined && val !== null ? val : '';
      });
      return obj;
    });
    const nomeArq =
      escala === 'sc'
        ? 'tabulum_visao_geral_sc_municipios.csv'
        : `tabulum_visao_geral_florianopolis_${nivelFloripa}.csv`;
    exportRows(dataCsv, nomeArq);
  };

  const temFiltroSC = Boolean(
    filtrosSC.busca || filtrosSC.regiao || filtrosSC.associacao || filtrosSC.articulador || filtrosSC.circulo ||
    filtrosSC.psol !== 'todos' || filtrosSC.soInterior || filtrosSC.soComEmenda || filtrosSC.soComAgenda ||
    filtrosSC.soComMob || filtrosSC.soComMaterial || filtrosSC.soComLeads
  );
  const limparFiltrosSC = () =>
    setFiltrosSCState({
      busca: '', regiao: '', associacao: '', articulador: '', circulo: '', psol: 'todos',
      soInterior: false, soComEmenda: false, soComAgenda: false, soComMob: false, soComMaterial: false, soComLeads: false,
    });

  const temFiltroFln = Boolean(
    filtrosFln.busca || filtrosFln.regiao || filtrosFln.distrito || filtrosFln.zona ||
    !filtrosFln.ocultarAlesc || filtrosFln.soComUrna || filtrosFln.soComMob || filtrosFln.soComMaterial ||
    filtrosFln.soComLeads || filtrosFln.soComEmenda
  );
  const limparFiltrosFln = () =>
    setFiltrosFlnState({
      busca: '', regiao: '', distrito: '', zona: '', ocultarAlesc: true,
      soComUrna: false, soComMob: false, soComMaterial: false, soComLeads: false, soComEmenda: false,
    });

  const linhasAtivasCount = escala === 'sc' ? linhasSCOrdenadas.length : linhasFlnOrdenadas.length;
  const colunasAtivasCount = escala === 'sc' ? colunasSC.length : colunasFln.length;

  return (
    <div className="max-w-[99%] mx-auto px-3 sm:px-4 py-4 space-y-3.5">
      {/* Cabeçalho da Visão Geral */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg sm:text-xl font-extrabold uppercase text-slate-900 tracking-tight">
              Visão Geral — Planilha Espelho do Mandato
            </h1>
            <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase bg-slate-900 text-amber-300">
              Somente-leitura
            </span>
          </div>
          <p className="text-xs text-slate-600">
            Espelho consolidado de todas as planilhas conectadas (Eleições, Estratégia, PSOL, Emendas, Agendas, Leads, Mobilização, Materiais e Temas). Ordene qualquer coluna ou baixe o recorte em CSV sem alterar os dados originais.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Alternador SC (295 Municípios) | Florianópolis (Bairros / Distritos / Regiões) */}
          <div className="flex border-2 border-slate-900 bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setEscala('sc')}
              className={`px-3 py-1.5 text-xs font-extrabold transition-colors ${
                escala === 'sc' ? 'bg-pink-600 text-white' : 'text-slate-700 hover:bg-amber-100'
              }`}
            >
              Santa Catarina ({fmtInt(linhasSCBase.length)} mun.)
            </button>
            <button
              type="button"
              onClick={() => setEscala('floripa')}
              className={`px-3 py-1.5 text-xs font-extrabold border-l border-slate-900 transition-colors ${
                escala === 'floripa' ? 'bg-pink-600 text-white' : 'text-slate-700 hover:bg-amber-100'
              }`}
            >
              Florianópolis (56 bairros · 18 dist. · 5 reg.)
            </button>
          </div>

          <button
            type="button"
            onClick={() => setCompacto((v) => !v)}
            className="px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-slate-100"
            title="Alternar espaçamento das células"
          >
            {compacto ? 'Modo Confortável' : 'Modo Compacto'}
          </button>

          <button
            type="button"
            onClick={exportarCSVAtivo}
            className="px-3 py-1.5 text-xs font-extrabold bg-amber-300 text-slate-950 border border-slate-800 hover:bg-amber-400"
          >
            Baixar CSV ({fmtInt(linhasAtivasCount)} × {fmtInt(colunasAtivasCount)})
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-sky-700 hover:text-white"
          >
            PDF
          </button>

          {recarregarTudo && (
            <button
              type="button"
              onClick={recarregarTudo}
              className="px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-amber-100"
            >
              {atualizando ? 'Atualizando...' : 'Atualizar'}
            </button>
          )}
        </div>
      </div>

      {/* ===================== BARRA DE GRUPOS DE COLUNAS ===================== */}
      <div className="bg-white border border-slate-300 p-3 space-y-2.5 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-extrabold uppercase text-slate-600 mr-1">Colunas visíveis:</span>
            {(escala === 'sc' ? GRUPOS_SC : GRUPOS_FLN).map((g) => {
              const lista = escala === 'sc' ? gruposSC : gruposFln;
              const setter = escala === 'sc' ? setGruposSC : setGruposFln;
              const ativo = lista.includes(g.id);
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => toggleGrupo(lista, setter, g.id)}
                  className={`px-2.5 py-1 text-[11px] font-bold border transition-colors ${
                    ativo ? `${g.corBg} border-slate-900` : 'bg-slate-50 text-slate-500 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {ativo ? '✓ ' : '+ '}{g.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            {escala === 'sc' ? (
              <>
                <button type="button" onClick={() => setGruposSC(TODOS_GRUPOS_SC)} className="font-bold text-sky-800 hover:underline">
                  Todas ({TODOS_GRUPOS_SC.length})
                </button>
                <span className="text-slate-300">|</span>
                <button type="button" onClick={() => setGruposSC(ESSENCIAL_GRUPOS_SC)} className="font-bold text-slate-700 hover:underline">
                  Essenciais
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setGruposFln(TODOS_GRUPOS_FLN)} className="font-bold text-sky-800 hover:underline">
                Mostrar todas
              </button>
            )}
          </div>
        </div>

        {/* ===================== FILTROS ESTILO PLANILHA (SC) ===================== */}
        {escala === 'sc' && (
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 text-xs">
              <input
                type="text"
                value={filtrosSC.busca}
                onChange={(e) => setFiltrosSC({ busca: e.target.value })}
                placeholder="Buscar cidade, articulador, bairro, tema..."
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 focus:outline-none focus:border-pink-600 focus:bg-white"
              />
              <select
                value={filtrosSC.regiao}
                onChange={(e) => setFiltrosSC({ regiao: e.target.value })}
                className="px-2 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
              >
                <option value="">Todas as Regiões ({opcoesSC.regioes.length})</option>
                {opcoesSC.regioes.map((rg) => <option key={rg} value={rg}>{rg}</option>)}
              </select>
              <select
                value={filtrosSC.associacao}
                onChange={(e) => setFiltrosSC({ associacao: e.target.value })}
                className="px-2 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
              >
                <option value="">Todas as Associações ({opcoesSC.associacoes.length})</option>
                {opcoesSC.associacoes.map((as) => <option key={as} value={as}>{as}</option>)}
              </select>
              <select
                value={filtrosSC.articulador}
                onChange={(e) => setFiltrosSC({ articulador: e.target.value })}
                className="px-2 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
              >
                <option value="">Todos os Articuladores ({opcoesSC.arts.length})</option>
                {opcoesSC.arts.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
              <select
                value={filtrosSC.circulo}
                onChange={(e) => setFiltrosSC({ circulo: e.target.value })}
                className="px-2 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
              >
                <option value="">Todos os Círculos</option>
                {Object.values(CIRCULOS_TERRITORIAIS).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
              <select
                value={filtrosSC.psol}
                onChange={(e) => setFiltrosSC({ psol: e.target.value })}
                className="px-2 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
              >
                <option value="todos">Diretório PSOL: Todos</option>
                <option value="com">Só com Diretório PSOL</option>
                <option value="sem">Só sem Diretório PSOL</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                {[
                  ['soInterior', 'Só Interior (sem Floripa)'],
                  ['soComEmenda', 'Com Emenda'],
                  ['soComAgenda', 'Com Agenda'],
                  ['soComMob', 'Com Mobilização'],
                  ['soComMaterial', 'Com Material'],
                  ['soComLeads', 'Com Leads'],
                ].map(([campo, label]) => (
                  <label key={campo} className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      className="accent-pink-600"
                      checked={filtrosSC[campo]}
                      onChange={(e) => setFiltrosSC({ [campo]: e.target.checked })}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
              {temFiltroSC && (
                <button type="button" onClick={limparFiltrosSC} className="text-rose-700 font-bold hover:underline">
                  Limpar filtros
                </button>
              )}
            </div>
          </div>
        )}

        {/* ===================== FILTROS ESTILO PLANILHA (FLORIPA) ===================== */}
        {escala === 'floripa' && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-extrabold uppercase text-slate-600">Agrupar Florianópolis por:</span>
                <div className="flex border border-slate-400 bg-white overflow-hidden">
                  {[
                    { id: 'bairro', label: 'Por Bairro (56)' },
                    { id: 'distrito', label: 'Por Distrito (18)' },
                    { id: 'regiao', label: 'Por Região (5)' },
                  ].map((opt, i) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setNivelFloripa(opt.id)}
                      className={`px-2.5 py-1 text-xs font-bold ${i > 0 ? 'border-l border-slate-300' : ''} ${
                        nivelFloripa === opt.id ? 'bg-sky-700 text-white' : 'text-slate-700 hover:bg-sky-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {temFiltroFln && (
                <button type="button" onClick={limparFiltrosFln} className="text-xs text-rose-700 font-bold hover:underline">
                  Limpar filtros de Florianópolis
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
              <input
                type="text"
                value={filtrosFln.busca}
                onChange={(e) => setFiltrosFln({ busca: e.target.value })}
                placeholder="Buscar bairro, distrito, equipe, tema..."
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 focus:outline-none focus:border-pink-600 focus:bg-white"
              />
              <select
                value={filtrosFln.regiao}
                onChange={(e) => setFiltrosFln({ regiao: e.target.value, distrito: '' })}
                className="px-2 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
              >
                <option value="">Todas as Regiões ({opcoesFln.regioes.length})</option>
                {opcoesFln.regioes.map((rg) => <option key={rg} value={rg}>{rg}</option>)}
              </select>
              <select
                value={filtrosFln.distrito}
                onChange={(e) => setFiltrosFln({ distrito: e.target.value })}
                className="px-2 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
              >
                <option value="">Todos os Distritos ({opcoesFln.distritos.length})</option>
                {opcoesFln.distritos.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              <select
                value={filtrosFln.zona}
                onChange={(e) => setFiltrosFln({ zona: e.target.value })}
                className="px-2 py-1.5 bg-slate-50 border border-slate-300 font-semibold text-slate-800"
              >
                <option value="">Todas as Zonas ({opcoesFln.zonas.length})</option>
                {opcoesFln.zonas.map((z) => <option key={z} value={z}>Zona {z}</option>)}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              {[
                ['ocultarAlesc', 'Ocultar agendas internas na ALESC/Gabinete'],
                ['soComUrna', 'Só com Seção/Urna'],
                ['soComMob', 'Com Mobilização'],
                ['soComMaterial', 'Com Material'],
                ['soComLeads', 'Com Leads'],
                ['soComEmenda', 'Com Emenda'],
              ].map(([campo, label]) => (
                <label key={campo} className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    className="accent-pink-600"
                    checked={filtrosFln[campo]}
                    onChange={(e) => setFiltrosFln({ [campo]: e.target.checked })}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ===================== GRADE PLANILHA ESPELHO ===================== */}
      {escala === 'sc' ? (
        <PlanilhaGrade
          gruposMeta={GRUPOS_SC}
          colunas={colunasSC}
          linhas={linhasSCOrdenadas}
          totaisRow={totaisSC}
          sort={sortSC}
          onToggleSort={toggleSortSC}
          compacto={compacto}
          onRowPrimaryClick={openEntityFicha ? (r) => openEntityFicha('municipio', r.nome) : null}
        />
      ) : (
        <PlanilhaGrade
          gruposMeta={GRUPOS_FLN}
          colunas={colunasFln}
          linhas={linhasFlnOrdenadas}
          totaisRow={totaisFln}
          sort={sortFln}
          onToggleSort={toggleSortFln}
          compacto={compacto}
          onRowPrimaryClick={null}
        />
      )}
    </div>
  );
}
