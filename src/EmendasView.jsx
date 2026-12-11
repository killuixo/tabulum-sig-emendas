import React, { useState, useMemo, useEffect } from 'react';
import { VotosEvolucao, textoEvolucaoMunicipio, norm as chaveMun } from './eleitoral.jsx';
import {
  fmtInt, fmtBRL, fmtBRLCompact, fmtPct, parseCurrency, dinheiroCsv,
} from './motorUnificado.js';

/* ==========================================================================
   TABULUM — Módulo Dedicado de Emendas & Entidades Beneficiadas
   Paleta Mondrian oficial: Ciano (teal), Mostarda (amber), Carmesim (rose),
   e Neutros (slate). Zero bibliotecas externas de ícones ou gráficos.
   ========================================================================== */

/* ----------------------------- ícones SVG --------------------------------- */
const Icon = ({ path, className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    {path}
  </svg>
);

const ChevronUpIcon = (p) => <Icon {...p} path={<path d="m18 15-6-6-6 6" />} />;
const ChevronDownIcon = (p) => <Icon {...p} path={<path d="m6 9 6 6 6-6" />} />;
const ListIcon = (p) => (
  <Icon
    {...p}
    path={
      <>
        <line x1="8" y1="6" x2="21" y2="6" />
        <line x1="8" y1="12" x2="21" y2="12" />
        <line x1="8" y1="18" x2="21" y2="18" />
        <line x1="3" y1="6" x2="3.01" y2="6" />
        <line x1="3" y1="12" x2="3.01" y2="12" />
        <line x1="3" y1="18" x2="3.01" y2="18" />
      </>
    }
  />
);
const GridIcon = (p) => (
  <Icon
    {...p}
    path={
      <>
        <rect width="7" height="7" x="3" y="3" rx="1" />
        <rect width="7" height="7" x="14" y="3" rx="1" />
        <rect width="7" height="7" x="14" y="14" rx="1" />
        <rect width="7" height="7" x="3" y="14" rx="1" />
      </>
    }
  />
);
const DownloadIcon = (p) => (
  <Icon
    {...p}
    path={
      <>
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <polyline points="7 10 12 15 17 10" />
        <line x1="12" x2="12" y1="15" y2="3" />
      </>
    }
  />
);
const PrinterIcon = (p) => (
  <Icon
    {...p}
    path={
      <>
        <polyline points="6 9 6 2 18 2 18 9" />
        <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
        <rect width="12" height="8" x="6" y="14" />
      </>
    }
  />
);
const MapPinIcon = (p) => (
  <Icon
    {...p}
    path={
      <>
        <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
        <circle cx="12" cy="10" r="3" />
      </>
    }
  />
);
const MapIcon = (p) => (
  <Icon
    {...p}
    path={
      <>
        <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
        <line x1="9" x2="9" y1="3" y2="18" />
        <line x1="15" x2="15" y1="6" y2="21" />
      </>
    }
  />
);
const SearchIcon = (p) => (
  <Icon
    {...p}
    path={
      <>
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
      </>
    }
  />
);

/* ----------------------- utilitários exportáveis -------------------------- */
export const SORTABLE_EMENDAS = [
  { key: 'NÚMERO DA EMENDA', label: 'Número' },
  { key: 'ANO', label: 'Ano' },
  { key: 'REGIÃO', label: 'Região' },
  { key: 'MUNICÍPIO', label: 'Município' },
  { key: 'MODALIDADE', label: 'Modalidade' },
  { key: 'RAZÃO SOCIAL', label: 'Entidade' },
  { key: 'OBJETO', label: 'Objeto' },
  { key: 'UNIDADE ORÇAMENTÁRIA', label: 'Unidade Orçamentária' },
  { key: 'SGPe', label: 'SGPe' },
  { key: 'TEMA', label: 'Tema' },
  { key: 'ARTICULADOR', label: 'Articulador' },
  { key: 'LIDERANÇA', label: 'Liderança' },
  { key: 'SITUAÇÃO', label: 'Situação' },
  { key: 'TOTAL', label: 'Valor Total' },
  { key: 'PAGO', label: 'Valor Pago' },
  { key: 'DATA DO PAGAMENTO', label: 'Data de Pagamento' },
];

function parseBrDateTimeLocal(str) {
  if (!str) return 0;
  const s = String(str).trim();
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) {
    const [, dd, mm, yyyy, hh = '00', min = '00', ss = '00'] = m;
    return new Date(`${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}`).getTime() || 0;
  }
  const t = Date.parse(s);
  return Number.isNaN(t) ? 0 : t;
}

export function sortEmendasList(list, sortConfig) {
  if (!sortConfig || !sortConfig.key) return list;
  const sorted = [...list];
  sorted.sort((a, b) => {
    const valA = a[sortConfig.key];
    const valB = b[sortConfig.key];

    if (sortConfig.key === 'TOTAL' || sortConfig.key === 'PAGO') {
      const numA = parseCurrency(valA);
      const numB = parseCurrency(valB);
      return sortConfig.direction === 'asc' ? numA - numB : numB - numA;
    }

    if (sortConfig.key === 'DATA DO PAGAMENTO') {
      const tA = parseBrDateTimeLocal(valA);
      const tB = parseBrDateTimeLocal(valB);
      if (!tA && tB) return 1;
      if (tA && !tB) return -1;
      return sortConfig.direction === 'asc' ? tA - tB : tB - tA;
    }

    if (sortConfig.key === 'ANO') {
      const numA = parseInt(valA, 10) || 0;
      const numB = parseInt(valB, 10) || 0;
      return sortConfig.direction === 'asc' ? numA - numB : numB - numA;
    }

    if (sortConfig.key === 'NÚMERO DA EMENDA' || sortConfig.key === 'SGPe') {
      const strA = String(valA || '').replace(/[^\d/]/g, '');
      const strB = String(valB || '').replace(/[^\d/]/g, '');
      const partsA = strA.split('/');
      const partsB = strB.split('/');
      const numA = parseInt(partsA[0], 10) || 0;
      const yearA = parseInt(partsA[1], 10) || 0;
      const numB = parseInt(partsB[0], 10) || 0;
      const yearB = parseInt(partsB[1], 10) || 0;
      if (yearA !== yearB) {
        return sortConfig.direction === 'asc' ? yearA - yearB : yearB - yearA;
      }
      return sortConfig.direction === 'asc' ? numA - numB : numB - numA;
    }

    const strA = String(valA || '').trim();
    const strB = String(valB || '').trim();
    if (!strA && strB) return 1;
    if (strA && !strB) return -1;

    const cmp = strA.localeCompare(strB, 'pt-BR', { sensitivity: 'base', numeric: true });
    return sortConfig.direction === 'asc' ? cmp : -cmp;
  });
  return sorted;
}

export function getSituacaoClasses(situacao) {
  const s = String(situacao || '').toLowerCase();
  if (s === 'pago') return 'bg-teal-700 text-white border-slate-700 hover:bg-teal-800';
  if (s.includes('parcial')) return 'bg-teal-100 text-teal-950 border-teal-700 hover:bg-teal-200';
  if (s.includes('pagar')) return 'bg-amber-300 text-slate-900 border-slate-700 hover:bg-amber-400';
  return 'bg-slate-100 text-slate-800 border-slate-400 hover:bg-slate-200';
}

export function getModalidadeClasses(modalidade) {
  const m = String(modalidade || '').toLowerCase();
  if (m.includes('convênio') || m.includes('convenio') || m.includes('entidade')) {
    return 'bg-rose-50 text-rose-800 border-rose-600/70 hover:bg-rose-100';
  }
  if (m.includes('transferência') || m.includes('transferencia')) {
    return 'bg-teal-50 text-teal-800 border-teal-600/70 hover:bg-teal-100';
  }
  if (m.includes('execução') || m.includes('execucao') || m.includes('órgão')) {
    return 'bg-amber-50 text-amber-900 border-amber-500/80 hover:bg-amber-100';
  }
  return 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100';
}

function classificarTipoEsfera(emenda) {
  const esf = chaveMun(emenda['ESFERA DE APLICAÇÃO'] || '');
  const mod = chaveMun(emenda.MODALIDADE || '');
  if (esf.includes('ENTIDADE') || mod.includes('CONVENIO')) return 'entidade';
  if (esf.includes('ORGAOESTADUAL') || mod.includes('EXECUCAODIRETA')) return 'orgao';
  if (esf.includes('TRANSFERENCIA') || mod.includes('TRANSFERENCIA')) return 'transferencia';
  return 'outro';
}

const TIPO_ESFERA_META = {
  entidade: {
    label: 'Entidade / OSC',
    badge: 'bg-rose-50 text-rose-900 border-rose-600/70',
  },
  orgao: {
    label: 'Órgão Estadual',
    badge: 'bg-amber-50 text-amber-950 border-amber-500/80',
  },
  transferencia: {
    label: 'Transf. Especial',
    badge: 'bg-teal-50 text-teal-900 border-teal-600/70',
  },
  outro: {
    label: 'Outros',
    badge: 'bg-slate-100 text-slate-700 border-slate-300',
  },
};

function limparChaveEntidade(nome) {
  return String(nome || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function escolherNomeCanonico(atual, candidato) {
  if (!atual) return candidato;
  if (!candidato) return atual;
  const temMaiuscAtual = /^[A-ZÀ-Ú0-9]/.test(atual);
  const temMaiuscCand = /^[A-ZÀ-Ú0-9]/.test(candidato);
  if (!temMaiuscAtual && temMaiuscCand) return candidato;
  return atual;
}

/* --------------------- cartões KPI padronizados --------------------------- */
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
    <div className={`bg-white border border-slate-300 border-t-4 ${corBorda} p-3.5 shadow-xs`}>
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">{label}</p>
      <p className={`text-lg sm:text-xl font-extrabold leading-tight ${corTexto}`}>{value}</p>
      {sub && <p className="text-xs font-medium text-slate-600 mt-1 leading-snug">{sub}</p>}
    </div>
  );
};

/* ================ COMPONENTE REUTILIZÁVEL: TABELA / CARDS ================= */
export function EmendasTabelaOuCards({
  rows,
  sortConfig,
  onRequestSort,
  viewMode = 'table',
  eleitoral = null,
  openEntityFicha,
  onSelectEmenda,
}) {
  const [cardsPerPage, setCardsPerPage] = useState(50);
  const [currentCardPage, setCurrentCardPage] = useState(1);

  useEffect(() => {
    setCurrentCardPage(1);
  }, [rows, sortConfig, cardsPerPage]);

  const SortableHeader = ({ label, sortKey, extraClasses = '' }) => {
    const isActive = sortConfig?.key === sortKey;
    return (
      <th
        className={`py-2.5 text-left text-[11px] font-bold text-slate-800 uppercase cursor-pointer hover:bg-amber-300/70 transition-colors border-r border-slate-300 print:border-slate-800 select-none ${extraClasses}`}
        onClick={() => onRequestSort && onRequestSort(sortKey)}
        title={`Ordenar por ${label}`}
      >
        <div className="flex items-center justify-between gap-1">
          <span>{label}</span>
          {isActive ? (
            sortConfig.direction === 'asc' ? (
              <ChevronUpIcon className="w-3.5 h-3.5 flex-shrink-0" />
            ) : (
              <ChevronDownIcon className="w-3.5 h-3.5 flex-shrink-0" />
            )
          ) : (
            <ChevronUpIcon className="w-3.5 h-3.5 opacity-20 print:hidden flex-shrink-0" />
          )}
        </div>
      </th>
    );
  };

  if (viewMode === 'table') {
    return (
      <div className="bg-white border border-slate-300 overflow-x-auto shadow-xs print:shadow-none print:border print:overflow-visible print:w-full">
        <table className={`${eleitoral ? 'min-w-[1350px]' : 'min-w-[1200px]'} w-full border-collapse table-fixed print:min-w-0 print:w-full`}>
          <thead className="bg-amber-200/85 border-b border-slate-400 print:bg-amber-200">
            <tr>
              <SortableHeader label="Número" sortKey="NÚMERO DA EMENDA" extraClasses="w-[82px] px-2.5 print:w-[7%]" />
              <SortableHeader label="Região" sortKey="REGIÃO" extraClasses="w-[105px] px-2.5 print:w-[8%]" />
              <SortableHeader label="Município" sortKey="MUNICÍPIO" extraClasses="w-[125px] px-2.5 print:w-[10%]" />
              {eleitoral && (
                <th
                  className="w-[150px] px-2 py-2.5 text-left text-[11px] font-bold text-slate-800 uppercase border-r border-slate-300 print:border-slate-800 print:w-[8%]"
                  title="Votos do mandato no município"
                >
                  Votos (evolução)
                </th>
              )}
              <SortableHeader label="Modalidade" sortKey="MODALIDADE" extraClasses="w-[120px] px-2 print:w-[9%]" />
              <SortableHeader label="Entidade" sortKey="RAZÃO SOCIAL" extraClasses="w-[155px] px-2.5 print:w-[13%]" />
              <SortableHeader label="Objeto" sortKey="OBJETO" extraClasses="w-[34%] min-w-[300px] px-3 print:w-[21%]" />
              <SortableHeader label="Unid. Orç." sortKey="UNIDADE ORÇAMENTÁRIA" extraClasses="w-[105px] px-2 print:w-[7%]" />
              <SortableHeader label="Articulador" sortKey="ARTICULADOR" extraClasses="w-[95px] px-2.5 print:w-[7%]" />
              <SortableHeader label="Situação" sortKey="SITUAÇÃO" extraClasses="w-[95px] px-2 print:w-[7%]" />
              <SortableHeader label="Total" sortKey="TOTAL" extraClasses="w-[108px] px-2.5 print:w-[7%]" />
              <SortableHeader label="Pago" sortKey="PAGO" extraClasses="w-[108px] px-2.5 border-r-0 print:w-[7%]" />
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-slate-200 print:text-[9px]">
            {rows.map((emenda, idx) => (
              <tr
                key={emenda['NÚMERO DA EMENDA'] || idx}
                onClick={() => onSelectEmenda && onSelectEmenda(emenda)}
                className="hover:bg-amber-50/50 cursor-pointer transition-colors print:break-inside-avoid print:cursor-auto"
              >
                <td className="px-2.5 py-2.5 text-xs print:text-[9px] font-bold text-slate-900 border-r border-slate-200 align-top whitespace-normal break-words">
                  {emenda['NÚMERO DA EMENDA']}
                </td>
                <td
                  onClick={(e) => emenda.REGIÃO && openEntityFicha && openEntityFicha('regiao', emenda.REGIÃO, e)}
                  className="px-2.5 py-2.5 text-[11px] print:text-[9px] font-medium uppercase text-slate-700 hover:text-teal-700 hover:underline border-r border-slate-200 align-top whitespace-normal break-words leading-snug"
                >
                  {emenda.REGIÃO || '-'}
                </td>
                <td
                  onClick={(e) => emenda['MUNICÍPIO'] && openEntityFicha && openEntityFicha('municipio', emenda['MUNICÍPIO'], e)}
                  className="px-2.5 py-2.5 text-xs print:text-[9px] font-bold uppercase text-teal-700 hover:text-rose-700 hover:underline border-r border-slate-200 align-top whitespace-normal break-words leading-snug"
                >
                  {emenda['MUNICÍPIO']}
                </td>
                {eleitoral && (
                  <td
                    onClick={(e) => emenda['MUNICÍPIO'] && openEntityFicha && openEntityFicha('municipio', emenda['MUNICÍPIO'], e)}
                    className="px-2 py-2.5 border-r border-slate-200 align-top cursor-pointer"
                  >
                    <VotosEvolucao eleitoral={eleitoral} municipio={emenda['MUNICÍPIO']} />
                  </td>
                )}
                <td
                  onClick={(e) => emenda.MODALIDADE && openEntityFicha && openEntityFicha('modalidade', emenda.MODALIDADE, e)}
                  className="px-2 py-2.5 border-r border-slate-200 align-top"
                >
                  <span className={`block w-full text-center border px-1.5 py-0.5 text-[10px] print:text-[8px] font-semibold uppercase whitespace-normal break-words leading-tight transition-colors ${getModalidadeClasses(emenda.MODALIDADE)}`}>
                    {emenda.MODALIDADE || '-'}
                  </span>
                </td>
                <td
                  onClick={(e) => emenda['RAZÃO SOCIAL'] && openEntityFicha && openEntityFicha('entidade', emenda['RAZÃO SOCIAL'], e)}
                  className={`px-2.5 py-2.5 text-xs print:text-[9px] font-medium border-r border-slate-200 align-top whitespace-normal break-words leading-snug ${
                    emenda['RAZÃO SOCIAL'] ? 'text-slate-900 hover:text-rose-700 hover:underline' : 'text-slate-400'
                  }`}
                >
                  {emenda['RAZÃO SOCIAL'] || '-'}
                </td>
                <td className="px-3 py-2.5 text-xs print:text-[9px] text-slate-800 border-r border-slate-200 align-top whitespace-normal break-words leading-relaxed">
                  {emenda.OBJETO}
                </td>
                <td
                  onClick={(e) => emenda['UNIDADE ORÇAMENTÁRIA'] && openEntityFicha && openEntityFicha('uo', emenda['UNIDADE ORÇAMENTÁRIA'], e)}
                  className="px-2 py-2.5 text-[11px] print:text-[9px] font-semibold uppercase text-slate-700 hover:text-teal-700 hover:underline border-r border-slate-200 align-top text-center whitespace-normal break-words leading-snug"
                >
                  {emenda['UNIDADE ORÇAMENTÁRIA'] || '-'}
                </td>
                <td
                  onClick={(e) => emenda.ARTICULADOR && openEntityFicha && openEntityFicha('articulador', emenda.ARTICULADOR, e)}
                  className="px-2.5 py-2.5 text-xs print:text-[9px] font-semibold text-rose-700 hover:text-teal-700 hover:underline border-r border-slate-200 align-top whitespace-normal break-words leading-snug"
                >
                  {emenda.ARTICULADOR || '-'}
                </td>
                <td
                  onClick={(e) => emenda.SITUAÇÃO && openEntityFicha && openEntityFicha('situacao', emenda.SITUAÇÃO, e)}
                  className="px-2 py-2.5 border-r border-slate-200 align-top"
                >
                  <span className={`block w-full text-center border px-1 py-0.5 text-[10px] print:text-[8px] font-semibold uppercase whitespace-normal break-words leading-tight transition-colors ${getSituacaoClasses(emenda.SITUAÇÃO)}`}>
                    {emenda.SITUAÇÃO || 'Indefinida'}
                  </span>
                </td>
                <td className="px-2.5 py-2.5 text-xs print:text-[9px] font-bold text-slate-900 border-r border-slate-200 align-top text-right whitespace-nowrap">
                  {fmtBRL(parseCurrency(emenda.TOTAL))}
                </td>
                <td className="px-2.5 py-2.5 text-xs print:text-[9px] font-semibold text-teal-800 align-top text-right border-r-0 whitespace-nowrap">
                  <div>{parseCurrency(emenda.PAGO) > 0 ? fmtBRL(parseCurrency(emenda.PAGO)) : '-'}</div>
                  {emenda['DATA DO PAGAMENTO'] && (
                    <div className="text-[10px] font-normal text-slate-500 mt-0.5">{emenda['DATA DO PAGAMENTO']}</div>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={eleitoral ? 12 : 11} className="px-6 py-10 text-center font-medium text-slate-400 uppercase text-xs">
                  Nenhuma emenda encontrada com os filtros atuais.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <div className="bg-slate-50 px-4 py-2 text-xs text-slate-600 flex flex-wrap justify-between gap-2 border-t border-slate-300 print:hidden">
          <span>Exibindo todas as <strong>{rows.length}</strong> emendas filtradas</span>
          <span className="text-slate-500">Clique em qualquer Município, Região, Entidade ou Articulador para abrir a Ficha Completa</span>
        </div>
      </div>
    );
  }

  const totalCards = rows.length;
  const effectivePerPage = cardsPerPage === 'all' ? (totalCards || 1) : Number(cardsPerPage);
  const totalPages = Math.max(Math.ceil(totalCards / effectivePerPage), 1);
  const safePage = Math.min(currentCardPage, totalPages);
  const startIndex = cardsPerPage === 'all' ? 0 : (safePage - 1) * effectivePerPage;
  const endIndex = cardsPerPage === 'all' ? totalCards : Math.min(startIndex + effectivePerPage, totalCards);
  const paginatedCards = rows.slice(startIndex, endIndex);

  const PaginationBar = () => (
    <div className="bg-white border border-slate-300 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 print:hidden">
      <div>
        Exibindo <strong>{totalCards > 0 ? startIndex + 1 : 0}–{endIndex}</strong> de <strong>{totalCards}</strong> emendas
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-slate-600">
          <span>Por página:</span>
          <select
            value={cardsPerPage}
            onChange={(e) => setCardsPerPage(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            className="px-2 py-0.5 border border-slate-300 rounded-xs bg-slate-50 text-slate-800 font-semibold cursor-pointer"
          >
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
            <option value="all">Todas</option>
          </select>
        </label>
        {cardsPerPage !== 'all' && totalPages > 1 && (
          <div className="flex items-center gap-1 ml-2">
            <button
              disabled={safePage <= 1}
              onClick={() => {
                setCurrentCardPage((p) => Math.max(1, p - 1));
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="px-2 py-0.5 border border-slate-300 bg-slate-50 hover:bg-amber-100 disabled:opacity-40 font-medium"
            >
              ← Anterior
            </button>
            <span className="px-2 font-semibold text-slate-800">Pág. {safePage} de {totalPages}</span>
            <button
              disabled={safePage >= totalPages}
              onClick={() => {
                setCurrentCardPage((p) => Math.min(totalPages, p + 1));
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="px-2 py-0.5 border border-slate-300 bg-slate-50 hover:bg-amber-100 disabled:opacity-40 font-medium"
            >
              Próxima →
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <PaginationBar />
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 print:grid-cols-2">
        {paginatedCards.map((emenda, idx) => (
          <div
            key={emenda['NÚMERO DA EMENDA'] || idx}
            className="border border-slate-300 bg-white shadow-xs hover:border-slate-500 transition-all flex flex-col cursor-pointer print:break-inside-avoid"
            onClick={() => onSelectEmenda && onSelectEmenda(emenda)}
          >
            <div className="bg-amber-100/90 border-b border-slate-300 px-3.5 py-2.5 flex justify-between items-center gap-2">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900 text-sm">#{emenda['NÚMERO DA EMENDA']}</span>
                {emenda['UNIDADE ORÇAMENTÁRIA'] && (
                  <button
                    onClick={(e) => openEntityFicha && openEntityFicha('uo', emenda['UNIDADE ORÇAMENTÁRIA'], e)}
                    className="bg-white border border-slate-300 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-700 hover:bg-teal-700 hover:text-white"
                  >
                    {emenda['UNIDADE ORÇAMENTÁRIA']}
                  </button>
                )}
              </div>
              <button
                onClick={(e) => emenda.SITUAÇÃO && openEntityFicha && openEntityFicha('situacao', emenda.SITUAÇÃO, e)}
                className={`border px-2 py-0.5 text-[10px] font-semibold uppercase ${getSituacaoClasses(emenda.SITUAÇÃO)}`}
              >
                {emenda.SITUAÇÃO || 'Indefinida'}
              </button>
            </div>

            <div className="p-4 flex-1 flex flex-col space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <button
                  onClick={(e) => emenda['MUNICÍPIO'] && openEntityFicha && openEntityFicha('municipio', emenda['MUNICÍPIO'], e)}
                  className="flex items-start text-left hover:underline"
                >
                  <MapPinIcon className="w-3.5 h-3.5 mr-1 mt-0.5 text-teal-700 flex-shrink-0" />
                  <span className="text-teal-700 font-bold uppercase text-xs">{emenda['MUNICÍPIO']}</span>
                </button>
                {emenda.REGIÃO && (
                  <button
                    onClick={(e) => openEntityFicha && openEntityFicha('regiao', emenda.REGIÃO, e)}
                    className="flex items-start text-left hover:underline"
                  >
                    <MapIcon className="w-3.5 h-3.5 mr-1 mt-0.5 text-slate-500 flex-shrink-0" />
                    <span className="text-slate-500 font-semibold uppercase text-[11px]">{emenda.REGIÃO}</span>
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-b border-slate-100 py-1.5 gap-2">
                <span className="text-[10px] font-semibold uppercase text-slate-400">Modalidade:</span>
                <button
                  onClick={(e) => emenda.MODALIDADE && openEntityFicha && openEntityFicha('modalidade', emenda.MODALIDADE, e)}
                  className={`border px-2 py-0.5 text-[10px] font-semibold uppercase ${getModalidadeClasses(emenda.MODALIDADE)}`}
                >
                  {emenda.MODALIDADE || '-'}
                </button>
              </div>

              {emenda['RAZÃO SOCIAL'] && (
                <div
                  onClick={(e) => openEntityFicha && openEntityFicha('entidade', emenda['RAZÃO SOCIAL'], e)}
                  className="bg-rose-50/60 border-l-2 border-rose-700 px-2.5 py-1.5 hover:bg-rose-100/70"
                >
                  <p className="text-[10px] font-semibold uppercase text-rose-700">Entidade</p>
                  <p className="text-xs font-semibold text-slate-900 hover:underline">{emenda['RAZÃO SOCIAL']}</p>
                </div>
              )}

              <div className="flex-1">
                <p className="text-[10px] font-semibold uppercase text-slate-400 mb-0.5">Objeto</p>
                <p className="text-xs text-slate-800 leading-relaxed">{emenda.OBJETO}</p>
              </div>
            </div>

            <div className="bg-slate-50/80 border-t border-slate-200 px-3.5 py-2.5 flex justify-between items-end">
              <div>
                <p className="text-[10px] font-semibold uppercase text-slate-400 mb-0.5">Articulador</p>
                <button
                  onClick={(e) => emenda.ARTICULADOR && openEntityFicha && openEntityFicha('articulador', emenda.ARTICULADOR, e)}
                  className="text-rose-700 font-semibold text-xs uppercase hover:underline text-left"
                >
                  {emenda.ARTICULADOR || '-'}
                </button>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-semibold uppercase text-slate-400 mb-0.5">Total</p>
                <p className="font-bold text-slate-900 text-sm leading-none">{fmtBRL(parseCurrency(emenda.TOTAL))}</p>
                {parseCurrency(emenda.PAGO) > 0 && (
                  <p className="text-[11px] font-semibold text-teal-800 mt-1">Pago: {fmtBRL(parseCurrency(emenda.PAGO))}</p>
                )}
                {emenda['DATA DO PAGAMENTO'] && (
                  <p className="text-[10px] text-slate-500 mt-0.5">Em {emenda['DATA DO PAGAMENTO']}</p>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
      {totalCards > 0 && <PaginationBar />}
    </div>
  );
}

/* =================== TELA PRINCIPAL: MÓDULO DE EMENDAS ==================== */
export function EmendasView({
  emendasOrdenadas = [],
  sortConfig = { key: null, direction: 'asc' },
  setSortConfig,
  onRequestSort,
  viewMode = 'table',
  setViewMode,
  eleitoral = null,
  openEntityFicha,
  onSelectEmenda,
  exportRows,
}) {
  // Sub-abas internas: 'entidades' (Diretório Dinâmico) | 'lista' (Base de Emendas) | 'sem_entidade' (Auditoria)
  const [subAba, setSubAba] = useState('entidades');

  // Filtros locais do Diretório de Entidades
  const [filtroTipoEnt, setFiltroTipoEnt] = useState('todos'); // 'todos' | 'entidade' | 'orgao' | 'transferencia'
  const [filtroPagtoEnt, setFiltroPagtoEnt] = useState('todos'); // 'todos' | 'pago' | 'pendente'
  const [buscaEnt, setBuscaEnt] = useState('');
  const [sortEnt, setSortEnt] = useState({ key: 'total', dir: 'desc' });
  const [entidadeExpandida, setEntidadeExpandida] = useState('');

  // Filtros locais da Auditoria (emendas sem entidade)
  const [filtroTipoSem, setFiltroTipoSem] = useState('entidade'); // 'todos' | 'entidade' | 'orgao' | 'transferencia'
  const [buscaSem, setBuscaSem] = useState('');

  // Consolidação 100% dinâmica das Entidades a partir da RAZÃO SOCIAL de cada emenda no recorte
  const resumoGeral = useMemo(() => {
    let totalPrevisto = 0;
    let totalPago = 0;
    let qtdEntidadeEsfera = 0;
    let qtdEntidadeComNome = 0;
    let qtdComNomeGeral = 0;

    const mapEnt = new Map();
    const semEntidade = [];

    emendasOrdenadas.forEach((em) => {
      const vTot = parseCurrency(em.TOTAL);
      const vPag = parseCurrency(em.PAGO);
      const tipo = classificarTipoEsfera(em);

      totalPrevisto += vTot;
      totalPago += vPag;
      if (tipo === 'entidade') qtdEntidadeEsfera += 1;

      const rs = String(em['RAZÃO SOCIAL'] || '').trim();
      if (!rs) {
        semEntidade.push({ ...em, _tipoEsfera: tipo, _vTot: vTot, _vPag: vPag });
        return;
      }

      qtdComNomeGeral += 1;
      if (tipo === 'entidade') qtdEntidadeComNome += 1;

      const k = limparChaveEntidade(rs);
      let g = mapEnt.get(k);
      if (!g) {
        g = {
          key: k,
          nome: rs,
          tiposCount: { entidade: 0, orgao: 0, transferencia: 0, outro: 0 },
          modalidades: new Set(),
          municipios: new Set(),
          regioes: new Set(),
          anos: new Set(),
          temas: new Set(),
          articuladores: new Set(),
          uos: new Set(),
          liderancas: new Map(),
          qtd: 0,
          qtdPagas: 0,
          total: 0,
          pago: 0,
          emendas: [],
        };
        mapEnt.set(k, g);
      } else {
        g.nome = escolherNomeCanonico(g.nome, rs);
      }

      g.tiposCount[tipo] = (g.tiposCount[tipo] || 0) + 1;
      if (em.MODALIDADE) g.modalidades.add(em.MODALIDADE);
      if (em['MUNICÍPIO']) g.municipios.add(em['MUNICÍPIO']);
      if (em.REGIÃO) g.regioes.add(em.REGIÃO);
      if (em.ANO) g.anos.add(String(em.ANO).trim());
      if (em.TEMA) g.temas.add(em.TEMA);
      if (em.ARTICULADOR) g.articuladores.add(em.ARTICULADOR);
      if (em['UNIDADE ORÇAMENTÁRIA']) g.uos.add(em['UNIDADE ORÇAMENTÁRIA']);

      const lid = String(em.LIDERANÇA || '').trim();
      const tel = String(em['TELEFONE DA LIDERANÇA'] || '').trim();
      const mail = String(em['EMAIL DA LIDERANÇA'] || '').trim();
      if (lid || tel || mail) {
        const lKey = lid || mail || tel;
        const curL = g.liderancas.get(lKey) || { nome: lid || 'Contato', tel: '', email: '' };
        if (tel && !curL.tel) curL.tel = tel;
        if (mail && !curL.email) curL.email = mail;
        g.liderancas.set(lKey, curL);
      }

      g.qtd += 1;
      if (vPag > 0 || String(em.SITUAÇÃO || '').toLowerCase() === 'pago') g.qtdPagas += 1;
      g.total += vTot;
      g.pago += vPag;
      g.emendas.push(em);
    });

    const entidades = [...mapEnt.values()].map((g) => {
      // Tipo predominante da entidade
      const tipoPrincipal = Object.entries(g.tiposCount).sort((a, b) => b[1] - a[1])[0][0];
      const saldo = Math.max(g.total - g.pago, 0);
      const pctPago = g.total > 0 ? (g.pago / g.total) * 100 : 0;
      const anosOrd = [...g.anos].sort();
      const liderancasLista = [...g.liderancas.values()];
      return {
        key: g.key,
        nome: g.nome,
        tipoPrincipal,
        modalidadesTexto: [...g.modalidades].join(', '),
        municipiosLista: [...g.municipios].sort((a, b) => a.localeCompare(b, 'pt-BR')),
        municipiosTexto: [...g.municipios].sort((a, b) => a.localeCompare(b, 'pt-BR')).join(', '),
        regioesTexto: [...g.regioes].sort((a, b) => a.localeCompare(b, 'pt-BR')).join(', '),
        anosTexto: anosOrd.join(', '),
        temasTexto: [...g.temas].sort((a, b) => a.localeCompare(b, 'pt-BR')).join(' • '),
        articuladoresLista: [...g.articuladores].sort((a, b) => a.localeCompare(b, 'pt-BR')),
        articuladoresTexto: [...g.articuladores].sort((a, b) => a.localeCompare(b, 'pt-BR')).join(', '),
        uosTexto: [...g.uos].sort((a, b) => a.localeCompare(b, 'pt-BR')).join(', '),
        liderancasLista,
        liderancasTexto: liderancasLista.map((l) => l.nome).join(', '),
        telefonesTexto: liderancasLista.map((l) => l.tel).filter(Boolean).join(' / '),
        emailsTexto: liderancasLista.map((l) => l.email).filter(Boolean).join(' / '),
        qtd: g.qtd,
        qtdPagas: g.qtdPagas,
        total: g.total,
        pago: g.pago,
        saldo,
        pctPago,
        emendas: g.emendas,
      };
    });

    const contPorTipo = {
      todos: entidades.length,
      entidade: entidades.filter((e) => e.tipoPrincipal === 'entidade').length,
      orgao: entidades.filter((e) => e.tipoPrincipal === 'orgao').length,
      transferencia: entidades.filter((e) => e.tipoPrincipal === 'transferencia').length,
    };

    const contSemPorTipo = {
      todos: semEntidade.length,
      entidade: semEntidade.filter((e) => e._tipoEsfera === 'entidade').length,
      orgao: semEntidade.filter((e) => e._tipoEsfera === 'orgao').length,
      transferencia: semEntidade.filter((e) => e._tipoEsfera === 'transferencia').length,
    };

    return {
      totalPrevisto,
      totalPago,
      saldoPagar: Math.max(totalPrevisto - totalPago, 0),
      pctPago: totalPrevisto > 0 ? (totalPago / totalPrevisto) * 100 : 0,
      qtdComNomeGeral,
      qtdEntidadeEsfera,
      qtdEntidadeComNome,
      pctCoberturaEntidade: qtdEntidadeEsfera > 0 ? (qtdEntidadeComNome / qtdEntidadeEsfera) * 100 : 100,
      entidades,
      semEntidade,
      contPorTipo,
      contSemPorTipo,
    };
  }, [emendasOrdenadas]);

  // Lista filtrada e ordenada do Diretório de Entidades
  const entidadesFiltradas = useMemo(() => {
    const b = chaveMun(buscaEnt);
    const list = resumoGeral.entidades.filter((ent) => {
      if (filtroTipoEnt !== 'todos' && ent.tipoPrincipal !== filtroTipoEnt) return false;
      if (filtroPagtoEnt === 'pago' && ent.pago <= 0) return false;
      if (filtroPagtoEnt === 'pendente' && ent.saldo <= 0) return false;
      if (b) {
        const alvo = chaveMun(
          `${ent.nome} ${ent.municipiosTexto} ${ent.regioesTexto} ${ent.temasTexto} ${ent.articuladoresTexto} ${ent.liderancasTexto} ${ent.modalidadesTexto} ${ent.uosTexto}`
        );
        if (!alvo.includes(b)) return false;
      }
      return true;
    });

    list.sort((a, bItem) => {
      const k = sortEnt.key;
      const va = a[k];
      const vb = bItem[k];
      const cmp =
        typeof va === 'number' && typeof vb === 'number'
          ? va - vb
          : String(va || '').localeCompare(String(vb || ''), 'pt-BR', { sensitivity: 'base', numeric: true });
      return sortEnt.dir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [resumoGeral.entidades, filtroTipoEnt, filtroPagtoEnt, buscaEnt, sortEnt]);

  // Lista filtrada da Auditoria (sem entidade)
  const semEntidadeFiltradas = useMemo(() => {
    const b = chaveMun(buscaSem);
    return resumoGeral.semEntidade.filter((em) => {
      if (filtroTipoSem !== 'todos' && em._tipoEsfera !== filtroTipoSem) return false;
      if (b) {
        const alvo = chaveMun(
          `${em['NÚMERO DA EMENDA']} ${em['MUNICÍPIO']} ${em.OBJETO} ${em['UNIDADE ORÇAMENTÁRIA']} ${em.SGPe} ${em.TEMA} ${em.LIDERANÇA}`
        );
        if (!alvo.includes(b)) return false;
      }
      return true;
    });
  }, [resumoGeral.semEntidade, filtroTipoSem, buscaSem]);

  const toggleSortEnt = (key) => {
    setSortEnt((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' }
    );
  };

  const exportarCSVAtual = () => {
    if (!exportRows) return;
    if (subAba === 'entidades') {
      return exportRows(
        entidadesFiltradas.map((e) => ({
          Entidade: e.nome,
          Esfera: TIPO_ESFERA_META[e.tipoPrincipal]?.label || e.tipoPrincipal,
          Modalidades: e.modalidadesTexto,
          Municípios: e.municipiosTexto,
          Regiões: e.regioesTexto,
          Anos: e.anosTexto,
          'Qtd Emendas': e.qtd,
          'Emendas Pagas': e.qtdPagas,
          'Valor Destinado': dinheiroCsv(e.total),
          'Valor Pago': dinheiroCsv(e.pago),
          'Saldo a Pagar': dinheiroCsv(e.saldo),
          '% Pago': e.pctPago.toFixed(1).replace('.', ','),
          'Unidades Orçamentárias': e.uosTexto,
          Temas: e.temasTexto,
          Articuladores: e.articuladoresTexto,
          Lideranças: e.liderancasTexto,
          Telefones: e.telefonesTexto,
          Emails: e.emailsTexto,
          'Números das Emendas': e.emendas.map((x) => x['NÚMERO DA EMENDA']).join(', '),
        })),
        'tabulum_diretorio_entidades_emendas.csv'
      );
    }

    if (subAba === 'sem_entidade') {
      return exportRows(
        semEntidadeFiltradas.map((e) => ({
          Número: e['NÚMERO DA EMENDA'],
          Ano: e.ANO,
          Esfera: e['ESFERA DE APLICAÇÃO'],
          Modalidade: e.MODALIDADE,
          Município: e['MUNICÍPIO'],
          'Unidade Orçamentária': e['UNIDADE ORÇAMENTÁRIA'],
          SGPe: e.SGPe,
          Situação: e.SITUAÇÃO,
          'Valor Total': dinheiroCsv(e._vTot),
          'Valor Pago': dinheiroCsv(e._vPag),
          Objeto: e.OBJETO,
          Liderança: e.LIDERANÇA,
          'Email Liderança': e['EMAIL DA LIDERANÇA'],
        })),
        'tabulum_emendas_sem_entidade_identificada.csv'
      );
    }

    const rowsExport = eleitoral
      ? emendasOrdenadas.map((e) => ({
          ...e,
          'EVOLUÇÃO DE VOTOS DO MUNICÍPIO': textoEvolucaoMunicipio(eleitoral, e['MUNICÍPIO']),
        }))
      : emendasOrdenadas;
    return exportRows(rowsExport, 'tabulum_emendas_filtradas.csv');
  };

  const somaEntDestinado = entidadesFiltradas.reduce((s, e) => s + e.total, 0);
  const somaEntPago = entidadesFiltradas.reduce((s, e) => s + e.pago, 0);
  const somaEntEmendas = entidadesFiltradas.reduce((s, e) => s + e.qtd, 0);

  return (
    <div className="max-w-[98%] xl:max-w-[1600px] mx-auto px-3 sm:px-4 py-4 space-y-4">
      {/* Cabeçalho principal do módulo */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold uppercase text-slate-900 tracking-tight flex items-center gap-2">
            <span className="w-2.5 h-5 bg-teal-700 inline-block" />
            Módulo de Emendas & Entidades Beneficiadas
          </h2>
          <p className="text-xs text-slate-600">
            Entidades organizadas automaticamente a partir da razão social recuperada do objeto das emendas no recorte atual.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={exportarCSVAtual}
            className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-amber-100 flex items-center gap-1"
          >
            <DownloadIcon className="w-3.5 h-3.5" />
            {subAba === 'entidades'
              ? `CSV Entidades (${fmtInt(entidadesFiltradas.length)})`
              : subAba === 'sem_entidade'
              ? `CSV Pendências (${fmtInt(semEntidadeFiltradas.length)})`
              : `CSV Emendas (${fmtInt(emendasOrdenadas.length)})`}
          </button>
          <button
            onClick={() => window.print()}
            className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-teal-700 hover:text-white flex items-center gap-1"
          >
            <PrinterIcon className="w-3.5 h-3.5" /> PDF
          </button>
        </div>
      </div>

      {/* 5 KPIs do Módulo de Emendas */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <CartaoKpi
          label="Emendas no Recorte"
          value={fmtInt(emendasOrdenadas.length)}
          sub={`${fmtInt(resumoGeral.qtdComNomeGeral)} com entidade identificada`}
          destaque="slate"
        />
        <CartaoKpi
          label="Valor Total Destinado"
          value={fmtBRLCompact(resumoGeral.totalPrevisto)}
          sub={fmtBRL(resumoGeral.totalPrevisto)}
          destaque="amberDark"
        />
        <CartaoKpi
          label="Valor Pago"
          value={fmtBRLCompact(resumoGeral.totalPago)}
          sub={`${fmtPct(resumoGeral.pctPago, 1)} executado`}
          destaque="teal"
        />
        <CartaoKpi
          label="Saldo a Pagar"
          value={fmtBRLCompact(resumoGeral.saldoPagar)}
          sub={fmtBRL(resumoGeral.saldoPagar)}
          destaque="rose"
        />
        <CartaoKpi
          label="Entidades Identificadas"
          value={fmtInt(resumoGeral.entidades.length)}
          sub={`${fmtInt(resumoGeral.contPorTipo.entidade)} OSCs/Entidades • ${fmtPct(resumoGeral.pctCoberturaEntidade, 0)} de cobertura`}
          destaque="tealLight"
        />
      </div>

      {/* Sub-abas do Módulo de Emendas */}
      <div className="flex flex-wrap border-b border-slate-300 print:hidden">
        {[
          ['entidades', `Diretório de Entidades (${fmtInt(resumoGeral.entidades.length)})`],
          ['lista', `Base de Emendas (${fmtInt(emendasOrdenadas.length)})`],
          ['sem_entidade', `Sem Entidade Identificada (${fmtInt(resumoGeral.semEntidade.length)})`],
        ].map(([k, label]) => (
          <button
            key={k}
            onClick={() => setSubAba(k)}
            className={`px-4 py-2 text-xs font-bold uppercase border border-b-0 -mb-px transition-colors ${
              subAba === k
                ? 'bg-white border-slate-300 text-teal-800'
                : 'bg-slate-100 border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ==================== SUB-ABA 1: DIRETÓRIO DE ENTIDADES ==================== */}
      {subAba === 'entidades' && (
        <div className="space-y-3">
          {/* Barra de filtros internos do Diretório */}
          <div className="bg-white border border-slate-300 p-3 flex flex-wrap items-center justify-between gap-2.5 print:hidden">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <SearchIcon className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={buscaEnt}
                  onChange={(e) => setBuscaEnt(e.target.value)}
                  placeholder="Filtrar entidade, cidade, tema, liderança..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 focus:outline-none focus:border-teal-700 focus:bg-white"
                />
              </div>

              <div className="flex flex-wrap border border-slate-300 bg-white overflow-hidden">
                {[
                  { id: 'todos', label: `Todas (${resumoGeral.contPorTipo.todos})` },
                  { id: 'entidade', label: `Entidades / OSCs (${resumoGeral.contPorTipo.entidade})` },
                  { id: 'orgao', label: `Órgãos Estaduais (${resumoGeral.contPorTipo.orgao})` },
                  { id: 'transferencia', label: `Transf. Especial (${resumoGeral.contPorTipo.transferencia})` },
                ].map((opt, idx) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFiltroTipoEnt(opt.id)}
                    className={`px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                      idx > 0 ? 'border-l border-slate-300' : ''
                    } ${filtroTipoEnt === opt.id ? 'bg-teal-700 text-white' : 'text-slate-700 hover:bg-amber-50'}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex border border-slate-300 bg-white overflow-hidden">
                {[
                  { id: 'todos', label: 'Qualquer status' },
                  { id: 'pago', label: 'Com pagamento' },
                  { id: 'pendente', label: 'Com saldo a pagar' },
                ].map((opt, idx) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFiltroPagtoEnt(opt.id)}
                    className={`px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                      idx > 0 ? 'border-l border-slate-300' : ''
                    } ${filtroPagtoEnt === opt.id ? 'bg-amber-600 text-white' : 'text-slate-700 hover:bg-amber-50'}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="text-xs text-slate-600 whitespace-nowrap">
              <strong>{fmtInt(entidadesFiltradas.length)}</strong> entidades •{' '}
              <strong>{fmtInt(somaEntEmendas)}</strong> emendas •{' '}
              <strong>{fmtBRLCompact(somaEntDestinado)}</strong> ({fmtBRLCompact(somaEntPago)} pago)
            </div>
          </div>

          {/* Tabela consolidada de Entidades */}
          <div className="bg-white border border-slate-300 overflow-x-auto shadow-xs print:overflow-visible">
            <table className="min-w-[1180px] w-full border-collapse text-xs">
              <thead className="bg-amber-200/85 border-b border-slate-400">
                <tr>
                  {[
                    { key: 'nome', label: 'Entidade / Razão Social', align: 'left', cls: 'w-[24%]' },
                    { key: 'tipoPrincipal', label: 'Esfera', align: 'center', cls: 'w-[10%]' },
                    { key: 'municipiosTexto', label: 'Municípios', align: 'left', cls: 'w-[12%]' },
                    { key: 'anosTexto', label: 'Anos', align: 'center', cls: 'w-[7%]' },
                    { key: 'qtd', label: 'Emendas', align: 'center', cls: 'w-[6%]' },
                    { key: 'total', label: 'Destinado', align: 'right', cls: 'w-[10%]' },
                    { key: 'pago', label: 'Pago', align: 'right', cls: 'w-[10%]' },
                    { key: 'pctPago', label: '% Pago', align: 'right', cls: 'w-[6%]' },
                    { key: 'articuladoresTexto', label: 'Articulador / Liderança', align: 'left', cls: 'w-[15%]' },
                  ].map((col, idx, arr) => (
                    <th
                      key={col.key}
                      onClick={() => toggleSortEnt(col.key)}
                      className={`py-2.5 px-2.5 text-[11px] font-bold uppercase text-slate-800 cursor-pointer hover:bg-amber-300/70 select-none whitespace-nowrap ${
                        idx < arr.length - 1 ? 'border-r border-slate-300' : ''
                      } ${col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'} ${col.cls}`}
                    >
                      {col.label}
                      {sortEnt.key === col.key ? (sortEnt.dir === 'asc' ? ' ▲' : ' ▼') : ''}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {entidadesFiltradas.map((ent) => {
                  const metaTipo = TIPO_ESFERA_META[ent.tipoPrincipal] || TIPO_ESFERA_META.outro;
                  const aberta = entidadeExpandida === ent.key;
                  return (
                    <React.Fragment key={ent.key}>
                      <tr className="hover:bg-amber-50/50 transition-colors">
                        <td className="py-2.5 px-2.5 border-r border-slate-200 align-top">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => openEntityFicha && openEntityFicha('entidade', ent.nome)}
                              className="font-bold text-slate-900 hover:text-teal-800 hover:underline text-left leading-snug"
                            >
                              {ent.nome}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEntidadeExpandida(aberta ? '' : ent.key)}
                              className="px-1.5 py-0.5 text-[10px] font-bold uppercase border border-slate-300 bg-slate-50 hover:bg-amber-100 text-slate-700 flex-shrink-0 print:hidden"
                              title="Ver emendas desta entidade aqui na tabela"
                            >
                              {aberta ? 'Ocultar ▲' : 'Ver ▼'}
                            </button>
                          </div>
                          {ent.temasTexto && (
                            <p className="text-[10px] text-slate-500 mt-1 line-clamp-1" title={ent.temasTexto}>
                              {ent.temasTexto}
                            </p>
                          )}
                        </td>
                        <td className="py-2.5 px-2 border-r border-slate-200 align-top text-center">
                          <span className={`inline-block px-2 py-0.5 text-[10px] font-bold uppercase border whitespace-nowrap ${metaTipo.badge}`}>
                            {metaTipo.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-2.5 border-r border-slate-200 align-top">
                          <div className="flex flex-wrap gap-x-1.5 gap-y-0.5">
                            {ent.municipiosLista.map((mun, i) => (
                              <button
                                key={mun}
                                type="button"
                                onClick={() => openEntityFicha && openEntityFicha('municipio', mun)}
                                className="font-semibold text-teal-800 hover:underline text-left"
                              >
                                {mun}{i < ent.municipiosLista.length - 1 ? ',' : ''}
                              </button>
                            ))}
                          </div>
                          {ent.regioesTexto && (
                            <p className="text-[10px] text-slate-400 uppercase mt-0.5">{ent.regioesTexto}</p>
                          )}
                        </td>
                        <td className="py-2.5 px-2 border-r border-slate-200 align-top text-center text-slate-700 font-semibold">
                          {ent.anosTexto || '—'}
                        </td>
                        <td className="py-2.5 px-2 border-r border-slate-200 align-top text-center">
                          <span className="font-extrabold text-slate-900">{fmtInt(ent.qtd)}</span>
                          <span className="block text-[10px] text-slate-500">{ent.qtdPagas} paga(s)</span>
                        </td>
                        <td className="py-2.5 px-2.5 border-r border-slate-200 align-top text-right font-bold text-slate-900 whitespace-nowrap">
                          {fmtBRL(ent.total)}
                        </td>
                        <td className="py-2.5 px-2.5 border-r border-slate-200 align-top text-right font-semibold text-teal-800 whitespace-nowrap">
                          {ent.pago > 0 ? fmtBRL(ent.pago) : <span className="text-slate-300">—</span>}
                          {ent.saldo > 0 && (
                            <span className="block text-[10px] font-medium text-rose-700">
                              falta {fmtBRLCompact(ent.saldo)}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-2 border-r border-slate-200 align-top text-right">
                          <span className={`font-bold ${ent.pctPago >= 99.9 ? 'text-teal-700' : ent.pctPago > 0 ? 'text-amber-800' : 'text-rose-700'}`}>
                            {fmtPct(ent.pctPago, 0)}
                          </span>
                          <div className="h-1.5 bg-slate-200 mt-1">
                            <div
                              className={`h-1.5 ${ent.pctPago >= 99.9 ? 'bg-teal-700' : 'bg-amber-500'}`}
                              style={{ width: `${Math.min(100, ent.pctPago)}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-2.5 px-2.5 align-top text-[11px] space-y-0.5">
                          {ent.articuladoresLista.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {ent.articuladoresLista.map((art) => (
                                <button
                                  key={art}
                                  type="button"
                                  onClick={() => openEntityFicha && openEntityFicha('articulador', art)}
                                  className="font-bold text-rose-700 hover:underline"
                                >
                                  {art}
                                </button>
                              ))}
                            </div>
                          )}
                          {ent.liderancasLista.length > 0 ? (
                            <div className="text-slate-700 space-y-0.5">
                              {ent.liderancasLista.slice(0, 2).map((l, idxL) => (
                                <div key={idxL} className="leading-tight">
                                  <span className="font-semibold">{l.nome}</span>
                                  {(l.tel || l.email) && (
                                    <span className="block text-[10px] text-slate-500">
                                      {[l.tel, l.email].filter(Boolean).join(' • ')}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          ) : (
                            ent.articuladoresLista.length === 0 && <span className="text-slate-300">—</span>
                          )}
                        </td>
                      </tr>

                      {aberta && (
                        <tr className="bg-slate-50/90 print:hidden">
                          <td colSpan={9} className="p-3 border-b border-slate-300">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                              <span className="text-[11px] font-extrabold uppercase text-slate-800">
                                Emendas de {ent.nome} ({ent.emendas.length})
                              </span>
                              <button
                                type="button"
                                onClick={() => openEntityFicha && openEntityFicha('entidade', ent.nome)}
                                className="px-2.5 py-1 text-[11px] font-bold bg-teal-700 text-white hover:bg-teal-800"
                              >
                                Abrir Ficha Completa da Entidade →
                              </button>
                            </div>
                            <div className="border border-slate-300 bg-white overflow-x-auto">
                              <table className="w-full text-xs border-collapse">
                                <thead className="bg-slate-100 border-b border-slate-300">
                                  <tr>
                                    <th className="py-1.5 px-2 text-left text-[10px] font-bold uppercase text-slate-700">Número</th>
                                    <th className="py-1.5 px-2 text-left text-[10px] font-bold uppercase text-slate-700">Município</th>
                                    <th className="py-1.5 px-2 text-left text-[10px] font-bold uppercase text-slate-700">UO / SGPe</th>
                                    <th className="py-1.5 px-2 text-left text-[10px] font-bold uppercase text-slate-700">Objeto</th>
                                    <th className="py-1.5 px-2 text-center text-[10px] font-bold uppercase text-slate-700">Situação</th>
                                    <th className="py-1.5 px-2 text-right text-[10px] font-bold uppercase text-slate-700">Total</th>
                                    <th className="py-1.5 px-2 text-right text-[10px] font-bold uppercase text-slate-700">Pago</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {ent.emendas.map((em, j) => (
                                    <tr
                                      key={em['NÚMERO DA EMENDA'] || j}
                                      onClick={() => onSelectEmenda && onSelectEmenda(em)}
                                      className="hover:bg-amber-50/70 cursor-pointer"
                                    >
                                      <td className="py-1.5 px-2 font-bold text-slate-900 whitespace-nowrap">{em['NÚMERO DA EMENDA']}</td>
                                      <td className="py-1.5 px-2 font-semibold text-teal-800 whitespace-nowrap">{em['MUNICÍPIO']}</td>
                                      <td className="py-1.5 px-2 text-[11px] text-slate-600 whitespace-nowrap">
                                        {em['UNIDADE ORÇAMENTÁRIA'] || '—'}
                                        {em.SGPe ? ` • ${em.SGPe}` : ''}
                                      </td>
                                      <td className="py-1.5 px-2 text-slate-800 leading-snug">{em.OBJETO}</td>
                                      <td className="py-1.5 px-2 text-center whitespace-nowrap">
                                        <span className={`px-1.5 py-0.5 text-[10px] font-bold uppercase border ${getSituacaoClasses(em.SITUAÇÃO)}`}>
                                          {em.SITUAÇÃO || '—'}
                                        </span>
                                      </td>
                                      <td className="py-1.5 px-2 text-right font-bold whitespace-nowrap">{fmtBRL(parseCurrency(em.TOTAL))}</td>
                                      <td className="py-1.5 px-2 text-right font-semibold text-teal-800 whitespace-nowrap">
                                        {parseCurrency(em.PAGO) > 0 ? fmtBRL(parseCurrency(em.PAGO)) : '—'}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
                {entidadesFiltradas.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-400 uppercase text-xs">
                      Nenhuma entidade encontrada com os filtros atuais.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== SUB-ABA 2: BASE COMPLETA DE EMENDAS ================== */}
      {subAba === 'lista' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-300 px-3 py-2 print:hidden">
            <span className="text-xs text-slate-700">
              Exibindo <strong>{fmtInt(emendasOrdenadas.length)}</strong> emendas • Destinado:{' '}
              <strong>{fmtBRL(resumoGeral.totalPrevisto)}</strong> • Pago:{' '}
              <strong className="text-teal-800">{fmtBRL(resumoGeral.totalPago)}</strong>
            </span>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center border border-slate-300 bg-white">
                <select
                  value={sortConfig.key || ''}
                  onChange={(e) => setSortConfig && setSortConfig({ key: e.target.value || null, direction: sortConfig.direction })}
                  className="px-2.5 py-1 text-xs text-slate-800 bg-transparent focus:outline-none cursor-pointer"
                >
                  <option value="">Ordenar por...</option>
                  {SORTABLE_EMENDAS.map((f) => (
                    <option key={f.key} value={f.key}>{f.label}</option>
                  ))}
                </select>
                {sortConfig.key && (
                  <button
                    onClick={() =>
                      setSortConfig &&
                      setSortConfig((prev) => ({ ...prev, direction: prev.direction === 'asc' ? 'desc' : 'asc' }))
                    }
                    className="px-2 py-1 border-l border-slate-300 bg-amber-100 hover:bg-amber-200 text-xs font-bold"
                  >
                    {sortConfig.direction === 'asc' ? <ChevronUpIcon className="w-3.5 h-3.5" /> : <ChevronDownIcon className="w-3.5 h-3.5" />}
                  </button>
                )}
              </div>

              <div className="flex border border-slate-300 bg-white overflow-hidden">
                <button
                  onClick={() => setViewMode && setViewMode('table')}
                  className={`px-2.5 py-1 flex items-center text-xs font-bold border-r border-slate-300 ${
                    viewMode === 'table' ? 'bg-slate-800 text-white' : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <ListIcon className="w-3.5 h-3.5 mr-1" /> Lista
                </button>
                <button
                  onClick={() => setViewMode && setViewMode('cards')}
                  className={`px-2.5 py-1 flex items-center text-xs font-bold ${
                    viewMode === 'cards' ? 'bg-slate-800 text-white' : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <GridIcon className="w-3.5 h-3.5 mr-1" /> Cards
                </button>
              </div>
            </div>
          </div>

          <EmendasTabelaOuCards
            rows={emendasOrdenadas}
            sortConfig={sortConfig}
            onRequestSort={onRequestSort}
            viewMode={viewMode}
            eleitoral={eleitoral}
            openEntityFicha={openEntityFicha}
            onSelectEmenda={onSelectEmenda}
          />
        </div>
      )}

      {/* ============ SUB-ABA 3: SEM ENTIDADE IDENTIFICADA (AUDITORIA) ============= */}
      {subAba === 'sem_entidade' && (
        <div className="space-y-3">
          <div className="bg-amber-50/80 border border-amber-300 border-l-4 border-l-rose-700 p-3 text-xs text-slate-800">
            <strong className="uppercase text-rose-800">Auditoria automática de recuperação:</strong>{' '}
            estas emendas estão com a coluna <strong>RAZÃO SOCIAL</strong> vazia porque o texto do <strong>OBJETO</strong> ainda não cita o nome da entidade ou ainda não possui regra correspondente na fórmula da planilha. Ao ajustar a fórmula ou preencher a entidade na planilha, esta lista diminui automaticamente.
          </div>

          <div className="bg-white border border-slate-300 p-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <SearchIcon className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={buscaSem}
                  onChange={(e) => setBuscaSem(e.target.value)}
                  placeholder="Buscar número, município, objeto, SGPe..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 focus:outline-none focus:border-teal-700 focus:bg-white"
                />
              </div>

              <div className="flex flex-wrap border border-slate-300 bg-white overflow-hidden">
                {[
                  { id: 'entidade', label: `Entidade / OSC (${resumoGeral.contSemPorTipo.entidade})` },
                  { id: 'orgao', label: `Órgão Estadual (${resumoGeral.contSemPorTipo.orgao})` },
                  { id: 'transferencia', label: `Transf. Especial (${resumoGeral.contSemPorTipo.transferencia})` },
                  { id: 'todos', label: `Todas (${resumoGeral.contSemPorTipo.todos})` },
                ].map((opt, idx) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFiltroTipoSem(opt.id)}
                    className={`px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                      idx > 0 ? 'border-l border-slate-300' : ''
                    } ${filtroTipoSem === opt.id ? 'bg-rose-700 text-white' : 'text-slate-700 hover:bg-rose-50'}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <span className="text-xs font-bold text-slate-700">
              {fmtInt(semEntidadeFiltradas.length)} emenda(s) exibida(s)
            </span>
          </div>

          <div className="bg-white border border-slate-300 overflow-x-auto shadow-xs">
            <table className="min-w-[1050px] w-full border-collapse text-xs">
              <thead className="bg-amber-200/85 border-b border-slate-400">
                <tr>
                  <th className="py-2 px-2.5 text-left text-[11px] font-bold uppercase text-slate-800 border-r border-slate-300">Número</th>
                  <th className="py-2 px-2.5 text-center text-[11px] font-bold uppercase text-slate-800 border-r border-slate-300">Esfera</th>
                  <th className="py-2 px-2.5 text-left text-[11px] font-bold uppercase text-slate-800 border-r border-slate-300">Município</th>
                  <th className="py-2 px-2.5 text-left text-[11px] font-bold uppercase text-slate-800 border-r border-slate-300">UO / SGPe</th>
                  <th className="py-2 px-2.5 text-left text-[11px] font-bold uppercase text-slate-800 border-r border-slate-300 w-[42%]">Objeto (texto original SEF/SC)</th>
                  <th className="py-2 px-2.5 text-left text-[11px] font-bold uppercase text-slate-800 border-r border-slate-300">Liderança / Pista</th>
                  <th className="py-2 px-2.5 text-right text-[11px] font-bold uppercase text-slate-800">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {semEntidadeFiltradas.map((em, idx) => {
                  const metaTipo = TIPO_ESFERA_META[em._tipoEsfera] || TIPO_ESFERA_META.outro;
                  return (
                    <tr
                      key={em['NÚMERO DA EMENDA'] || idx}
                      onClick={() => onSelectEmenda && onSelectEmenda(em)}
                      className="hover:bg-amber-50/50 cursor-pointer"
                    >
                      <td className="py-2 px-2.5 font-bold text-slate-900 border-r border-slate-200 align-top whitespace-nowrap">
                        {em['NÚMERO DA EMENDA']}
                      </td>
                      <td className="py-2 px-2 border-r border-slate-200 align-top text-center">
                        <span className={`inline-block px-1.5 py-0.5 text-[10px] font-bold uppercase border whitespace-nowrap ${metaTipo.badge}`}>
                          {metaTipo.label}
                        </span>
                      </td>
                      <td
                        onClick={(e) => em['MUNICÍPIO'] && openEntityFicha && openEntityFicha('municipio', em['MUNICÍPIO'], e)}
                        className="py-2 px-2.5 font-bold text-teal-800 hover:underline border-r border-slate-200 align-top whitespace-nowrap"
                      >
                        {em['MUNICÍPIO'] || '—'}
                      </td>
                      <td className="py-2 px-2.5 text-[11px] text-slate-700 border-r border-slate-200 align-top whitespace-nowrap">
                        <div className="font-semibold">{em['UNIDADE ORÇAMENTÁRIA'] || '—'}</div>
                        {em.SGPe && <div className="text-[10px] text-slate-500">{em.SGPe}</div>}
                      </td>
                      <td className="py-2 px-2.5 text-slate-800 border-r border-slate-200 align-top leading-relaxed">
                        {em.OBJETO || <span className="text-slate-400 italic">Sem objeto</span>}
                      </td>
                      <td className="py-2 px-2.5 text-[11px] text-slate-700 border-r border-slate-200 align-top">
                        {em.LIDERANÇA && <div className="font-semibold text-rose-700">{em.LIDERANÇA}</div>}
                        {em['EMAIL DA LIDERANÇA'] && <div className="text-[10px] text-slate-500">{em['EMAIL DA LIDERANÇA']}</div>}
                        {!em.LIDERANÇA && !em['EMAIL DA LIDERANÇA'] && <span className="text-slate-300">—</span>}
                      </td>
                      <td className="py-2 px-2.5 text-right font-bold text-slate-900 align-top whitespace-nowrap">
                        {fmtBRL(em._vTot)}
                      </td>
                    </tr>
                  );
                })}
                {semEntidadeFiltradas.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-teal-700 font-bold uppercase text-xs">
                      Nenhuma pendência neste recorte — todas as emendas já possuem entidade identificada.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
