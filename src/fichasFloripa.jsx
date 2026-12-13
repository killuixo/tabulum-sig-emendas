import React, { useMemo, useState } from 'react';
import { norm } from './utilitarios.js';
import { fmtInt, fmtBRL, fmtBRLCompact, fmtPct, fmtSigned, fmtSignedPct, fmtDataBr, fmtHoras } from './motorUnificado.js';
import {
  calcularPainelFloripa,
  FILTROS_FLORIPA_PADRAO,
  RESULTADOS_MOBILIZACAO,
  RESULTADOS_AGENDAS,
  RESULTADOS_LEADS,
  RESULTADOS_EMENDAS,
  normalizarBairroLead,
  chaveEventoAgenda,
  chaveItemEmenda,
} from './motorFloripa.js';
import { calcularResumoFloripa } from './motorMobilizacao.js';

/* ==========================================================================
   TABULUM — Ficha universal de Florianópolis (Bairro, Distrito, Região)
   Mesmo desenho para os três níveis. Os números vêm do MESMO motor do painel
   de Florianópolis e da aba Mobilização, então sempre batem com o resto do app.
   ========================================================================== */

export const TIPOS_FICHA_FLORIPA = ['bairro', 'distrito', 'regiaoAdm'];
export const ehTipoFichaFloripa = (t) => TIPOS_FICHA_FLORIPA.includes(t);
export const ROTULO_FICHA_FLORIPA = {
  bairro: 'Bairro REPLAN',
  distrito: 'Distrito',
  regiaoAdm: 'Região de Florianópolis',
};

const NIVEL_CONTADO_EM = {
  bairro: 'Bairro',
  distrito: 'Distrito',
  regiaoAdm: 'Região',
  municipio: 'Florianópolis (sem local)',
};

const unicos = (listas, chave) => {
  const m = new Map();
  listas.forEach((l) => (l || []).forEach((x) => {
    const k = chave(x);
    if (!m.has(k)) m.set(k, x);
  }));
  return [...m.values()];
};

/* ------------------------------ peças visuais ----------------------------- */

const Cartao = ({ titulo, valor, sub, borda = 'border-t-teal-700', corValor = 'text-teal-800', children }) => (
  <div className={`bg-white border border-slate-300 border-t-4 ${borda} p-3.5 print:break-inside-avoid`}>
    <p className="text-[11px] font-bold uppercase text-slate-500">{titulo}</p>
    <p className={`text-2xl font-extrabold ${corValor}`}>{valor}</p>
    {sub && <p className="text-xs text-slate-600">{sub}</p>}
    {children}
  </div>
);

const Secao = ({ titulo, nota, acoes, children }) => (
  <section className="bg-white border border-slate-300 print:break-inside-avoid">
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 bg-slate-50">
      <h2 className="text-xs sm:text-sm font-bold uppercase text-slate-800 tracking-wider flex items-center">
        <span className="w-2 h-4 bg-amber-500 mr-2" />
        {titulo}
      </h2>
      {acoes}
    </div>
    {nota && <p className="px-4 pt-2 text-xs text-slate-600">{nota}</p>}
    <div className="p-4">{children}</div>
  </section>
);

const Selo = ({ info }) =>
  info ? (
    <span className={`inline-block px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap ${info.badge}`} title={info.desc}>
      {info.label}
    </span>
  ) : (
    <span className="text-slate-400">—</span>
  );

const Link = ({ onClick, children, titulo }) => (
  <button
    type="button"
    onClick={onClick}
    title={titulo || 'Abrir a ficha'}
    className="text-teal-800 font-semibold hover:underline text-left"
  >
    {children}
  </button>
);

function Tabela({ colunas, linhas, max = 12, vazio = 'Nada registrado.' }) {
  const [tudo, setTudo] = useState(false);
  if (!linhas.length) return <p className="text-xs text-slate-500">{vazio}</p>;
  const visiveis = tudo ? linhas : linhas.slice(0, max);
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-xs">
          <thead>
            <tr className="border-b border-slate-300 text-left text-slate-600 uppercase text-[10px]">
              {colunas.map((c) => (
                <th key={c.titulo} className={`py-1.5 pr-3 font-bold ${c.alinha === 'right' ? 'text-right' : ''}`}>
                  {c.titulo}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visiveis.map((l, i) => (
              <tr key={i} className="border-b border-slate-100 align-top">
                {colunas.map((c) => (
                  <td key={c.titulo} className={`py-1.5 pr-3 ${c.alinha === 'right' ? 'text-right tabular-nums' : ''} ${c.nowrap ? 'whitespace-nowrap' : ''}`}>
                    {c.render(l)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {linhas.length > max && (
        <button
          type="button"
          onClick={() => setTudo((v) => !v)}
          className="mt-2 text-xs font-bold text-teal-800 hover:underline print:hidden"
        >
          {tudo ? 'Mostrar menos ▲' : `Mostrar todas as ${fmtInt(linhas.length)} ▼`}
        </button>
      )}
    </div>
  );
}

/* --------------------------------- ficha ---------------------------------- */

export function FichaFloripa({
  type,
  value,
  floripaData = null,
  mobilizacao = null,
  agenda = null,
  leads = null,
  emendasTodas = [],
  openEntityFicha = () => {},
  onVoltar = () => {},
  exportRows = null,
}) {
  const painel = useMemo(
    () => calcularPainelFloripa({ floripaData, mobilizacao, agenda, leads, emendasTodas, filtros: FILTROS_FLORIPA_PADRAO }),
    [floripaData, mobilizacao, agenda, leads, emendasTodas]
  );

  // Quem é esta entidade, e quais bairros ela reúne?
  const ent = useMemo(() => {
    const k = norm(value);
    const todos = painel.bairrosBase;
    if (type === 'bairro') {
      const b = todos.find((x) => x.norm === k);
      if (!b) return null;
      return { nome: b.bairro, bairros: [b], grupo: null, regiao: b.regiao, distrito: b.distrito };
    }
    if (type === 'distrito') {
      const bs = todos.filter((x) => norm(x.distrito) === k);
      if (!bs.length) return null;
      return {
        nome: bs[0].distrito,
        bairros: bs,
        grupo: painel.resumoDistritos.find((g) => norm(g.nome) === k) || null,
        regiao: bs[0].regiao,
        distrito: bs[0].distrito,
      };
    }
    if (type === 'regiaoAdm') {
      const bs = todos.filter((x) => norm(x.regiao) === k);
      if (!bs.length) return null;
      return {
        nome: bs[0].regiao,
        bairros: bs,
        grupo: painel.resumoRegioes.find((g) => norm(g.nome) === k) || null,
        regiao: bs[0].regiao,
        distrito: '',
      };
    }
    return null;
  }, [painel, type, value]);

  const conjunto = useMemo(() => new Set((ent ? ent.bairros : []).map((b) => b.norm)), [ent]);

  // Mobilização desta entidade (mesmo motor da aba Mobilização)
  const mob = useMemo(() => {
    if (!ent || !mobilizacao) return null;
    const filtros =
      type === 'bairro' ? { bairro: ent.nome } : type === 'distrito' ? { distrito: ent.nome } : { regiao: ent.nome };
    return calcularResumoFloripa({ mobilizacao, leads: null, votosBairros: null, filtros });
  }, [ent, mobilizacao, type]);

  const agendas = useMemo(
    () =>
      unicos((ent ? ent.bairros : []).map((b) => b.agLista), chaveEventoAgenda).sort((a, b) =>
        String(b.data || '').localeCompare(String(a.data || ''))
      ),
    [ent]
  );
  const emendas = useMemo(
    () => unicos((ent ? ent.bairros : []).map((b) => b.emLista), chaveItemEmenda),
    [ent]
  );

  const leadsTemas = useMemo(() => {
    const m = new Map();
    (leads && Array.isArray(leads.grupos) ? leads.grupos : []).forEach((g) => {
      if (g.norm !== 'FLORIANOPOLIS') return;
      const oficial = normalizarBairroLead(g.bairro);
      if (!oficial || !conjunto.has(norm(oficial))) return;
      const tema = g.tema || 'Sem tema';
      m.set(tema, (m.get(tema) || 0) + (Number(g.qtd) || 0));
    });
    return [...m.entries()].map(([tema, qtd]) => ({ tema, qtd })).sort((a, b) => b.qtd - a.qtd);
  }, [leads, conjunto]);

  const colegios = useMemo(
    () => painel.colegiosFiltrados.filter((c) => conjunto.has(c.bairroNorm)).sort((a, b) => b.vComp - a.vComp),
    [painel, conjunto]
  );

  if (!ent) {
    return (
      <div className="bg-white border border-slate-300 p-6 space-y-3">
        <p className="text-sm text-slate-800">
          Não encontrei {ROTULO_FICHA_FLORIPA[type] ? ROTULO_FICHA_FLORIPA[type].toLowerCase() : 'esta entidade'} chamado{' '}
          <strong>{value}</strong> nos dados de Florianópolis.
        </p>
        <button type="button" onClick={onVoltar} className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-amber-100">
          ← Voltar
        </button>
      </div>
    );
  }

  const g = ent.grupo;
  const b0 = type === 'bairro' ? ent.bairros[0] : null;
  const vBase = b0 ? b0.vBase : g ? g.vBase : 0;
  const vComp = b0 ? b0.vComp : g ? g.vComp : 0;
  const delta = vComp - vBase;
  const deltaPct = vBase > 0 ? (delta / vBase) * 100 : null;
  const share = b0 ? b0.shareCapital : g ? g.shareCapital : null;
  const anoComp = painel.elComp ? painel.elComp.ano : '';
  const anoBase = painel.elBase ? painel.elBase.ano : '';

  const horasAgenda = agendas.reduce((s, ev) => s + (Number(ev.horas) || 0), 0);
  const leadsTotal = leadsTemas.reduce((s, t) => s + t.qtd, 0);
  const emValor = ent.bairros.reduce((s, b) => s + b.emendas, 0);
  const emPago = ent.bairros.reduce((s, b) => s + b.pago, 0);
  const roi = vComp > 0 && emValor > 0 ? emValor / vComp : null;
  const mobTotal = mob ? mob.resumo.realizadas : 0;

  // Votos por eleição (soma dos bairros)
  const votosPorEleicao = painel.eleicoes.map((el) => ({
    key: el.key,
    label: el.label || `${el.ano} · ${el.cargo}`,
    votos: ent.bairros.reduce((s, b) => s + ((b.v && b.v[el.key] && b.v[el.key].votos) || 0), 0),
  }));
  const maxVotos = Math.max(1, ...votosPorEleicao.map((v) => v.votos));

  // Tabelas de "dentro de"
  const distritosDaRegiao =
    type === 'regiaoAdm' ? painel.resumoDistritos.filter((d) => norm(d.regiao) === norm(ent.nome)) : [];
  const irmaos = type === 'bairro' ? painel.bairrosBase.filter((x) => norm(x.distrito) === norm(ent.distrito) && x.norm !== ent.bairros[0].norm) : [];

  const linhaBairro = (b) => ({
    bairro: b.bairro,
    distrito: b.distrito,
    votos: b.vComp,
    deltaPct: b.deltaPct,
    mob: b.mobilizacao,
    agendas: b.agendas,
    leads: b.leads,
    emendas: b.emendas,
    resMob: b.resMob,
  });

  const colunasBairros = [
    { titulo: 'Bairro', render: (l) => <Link onClick={() => openEntityFicha('bairro', l.bairro)}>{l.bairro}</Link> },
    ...(type === 'regiaoAdm'
      ? [{ titulo: 'Distrito', render: (l) => <Link onClick={() => openEntityFicha('distrito', l.distrito)}>{l.distrito}</Link> }]
      : []),
    { titulo: `Votos ${anoComp}`, alinha: 'right', render: (l) => fmtInt(l.votos) },
    { titulo: 'Variação', alinha: 'right', nowrap: true, render: (l) => (l.deltaPct === null ? '—' : fmtSignedPct(l.deltaPct)) },
    { titulo: 'Mobilização', alinha: 'right', render: (l) => fmtInt(l.mob) },
    { titulo: 'Agendas', alinha: 'right', render: (l) => fmtInt(l.agendas) },
    { titulo: 'Leads', alinha: 'right', render: (l) => fmtInt(l.leads) },
    { titulo: 'Emendas', alinha: 'right', nowrap: true, render: (l) => fmtBRLCompact(l.emendas) },
    { titulo: 'Resultado', render: (l) => <Selo info={RESULTADOS_MOBILIZACAO[l.resMob]} /> },
  ];

  const baixarResumo = () => {
    if (!exportRows) return;
    exportRows(
      ent.bairros.map((b) => ({
        Bairro: b.bairro,
        Distrito: b.distrito,
        'Região': b.regiao,
        [`Votos ${anoBase}`]: b.vBase,
        [`Votos ${anoComp}`]: b.vComp,
        'Variação (%)': b.deltaPct === null ? '' : Number(b.deltaPct.toFixed(1)),
        'Ações de mobilização': b.mobilizacao,
        Agendas: b.agendas,
        Leads: b.leads,
        'Emendas (R$)': Number(b.emendas.toFixed(2)),
      })),
      `tabulum_ficha_${type}_${norm(ent.nome).toLowerCase()}.csv`
    );
  };

  return (
    <div className="space-y-4">
      {/* Caminho + título */}
      <div className="bg-white border border-slate-300 border-l-4 border-l-amber-500 p-4 space-y-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
          <Link onClick={() => openEntityFicha('municipio', 'Florianópolis')} titulo="Abrir a ficha do município">
            Florianópolis
          </Link>
          {type !== 'regiaoAdm' && (
            <>
              <span>›</span>
              <Link onClick={() => openEntityFicha('regiaoAdm', ent.regiao)}>Região {ent.regiao}</Link>
            </>
          )}
          {type === 'bairro' && (
            <>
              <span>›</span>
              <Link onClick={() => openEntityFicha('distrito', ent.distrito)}>Distrito {ent.distrito}</Link>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase text-slate-500">{ROTULO_FICHA_FLORIPA[type]}</p>
            <h1 className="text-2xl font-extrabold uppercase text-slate-900">{ent.nome}</h1>
            <p className="text-xs text-slate-600 mt-0.5">
              {type === 'bairro' &&
                `Distrito ${ent.distrito} • Região ${ent.regiao} • Zonas ${b0.zonasLabel} • ${fmtInt(b0.secoes)} seções`}
              {type === 'distrito' && `Região ${ent.regiao} • ${fmtInt(ent.bairros.length)} bairros`}
              {type === 'regiaoAdm' && `${fmtInt(distritosDaRegiao.length)} distritos • ${fmtInt(ent.bairros.length)} bairros`}
            </p>
          </div>
          <div className="flex gap-2 print:hidden">
            {exportRows && (
              <button type="button" onClick={baixarResumo} className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-amber-100">
                Baixar CSV
              </button>
            )}
            <button type="button" onClick={() => window.print()} className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-amber-100">
              Imprimir / PDF
            </button>
            <button type="button" onClick={onVoltar} className="px-3 py-1.5 text-xs font-bold bg-teal-700 text-white hover:bg-teal-800">
              ← Voltar
            </button>
          </div>
        </div>
      </div>

      {/* Cartões */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Cartao
          titulo={`Votos ${anoComp}`}
          valor={fmtInt(vComp)}
          sub={`${anoBase}: ${fmtInt(vBase)} • ${deltaPct === null ? 'sem base' : fmtSignedPct(deltaPct)}${share !== null && share !== undefined ? ` • ${fmtPct(share)} da capital` : ''}`}
          borda="border-t-teal-700"
          corValor="text-teal-800"
        />
        <Cartao
          titulo="Mobilização de rua"
          valor={fmtInt(mobTotal)}
          sub={mob ? `${fmtInt(mob.resumo.diasAtivos)} dias • ${fmtInt(mob.porEquipe.length)} equipes` : 'sem dados'}
          borda="border-t-amber-500"
          corValor="text-amber-800"
        >
          {b0 && (
            <div className="mt-1">
              <Selo info={RESULTADOS_MOBILIZACAO[b0.resMob]} />
            </div>
          )}
        </Cartao>
        <Cartao
          titulo="Agendas"
          valor={fmtInt(agendas.length)}
          sub={`${fmtHoras(horasAgenda)} de agenda`}
          borda="border-t-rose-700"
          corValor="text-rose-800"
        >
          {b0 && (
            <div className="mt-1">
              <Selo info={RESULTADOS_AGENDAS[b0.resAgenda]} />
            </div>
          )}
        </Cartao>
        <Cartao
          titulo="Leads"
          valor={fmtInt(leadsTotal)}
          sub={leadsTemas[0] ? `Tema principal: ${leadsTemas[0].tema}` : 'nenhum lead no território'}
          borda="border-t-teal-700"
          corValor="text-teal-800"
        >
          {b0 && (
            <div className="mt-1">
              <Selo info={RESULTADOS_LEADS[b0.resLeads]} />
            </div>
          )}
        </Cartao>
        <Cartao
          titulo="Emendas localizadas"
          valor={fmtBRLCompact(emValor)}
          sub={`${fmtInt(emendas.length)} emendas • pago ${fmtBRLCompact(emPago)}${roi !== null ? ` • ${fmtBRL(roi)}/voto` : ''}`}
          borda="border-t-amber-500"
          corValor="text-amber-800"
        >
          {b0 && (
            <div className="mt-1">
              <Selo info={RESULTADOS_EMENDAS[b0.resEmenda]} />
            </div>
          )}
        </Cartao>
      </div>

      {/* Dentro desta região / deste distrito */}
      {type === 'regiaoAdm' && (
        <Secao titulo={`Distritos da região ${ent.nome}`} nota="Clique no nome para abrir a ficha do distrito.">
          <Tabela
            linhas={distritosDaRegiao}
            max={20}
            colunas={[
              { titulo: 'Distrito', render: (d) => <Link onClick={() => openEntityFicha('distrito', d.nome)}>{d.nome}</Link> },
              { titulo: 'Bairros', alinha: 'right', render: (d) => fmtInt(d.bairros) },
              { titulo: `Votos ${anoComp}`, alinha: 'right', render: (d) => fmtInt(d.vComp) },
              { titulo: 'Variação', alinha: 'right', nowrap: true, render: (d) => (d.deltaPct === null ? '—' : fmtSignedPct(d.deltaPct)) },
              { titulo: 'Mobilização', alinha: 'right', render: (d) => fmtInt(d.mobilizacao) },
              { titulo: 'Agendas', alinha: 'right', render: (d) => fmtInt(d.agendas) },
              { titulo: 'Leads', alinha: 'right', render: (d) => fmtInt(d.leads) },
              { titulo: 'Emendas', alinha: 'right', nowrap: true, render: (d) => fmtBRLCompact(d.emendas) },
            ]}
          />
        </Secao>
      )}

      {type !== 'bairro' && (
        <Secao titulo={`Bairros ${type === 'distrito' ? 'do distrito' : 'da região'} ${ent.nome}`} nota="Clique no nome para abrir a ficha do bairro.">
          <Tabela linhas={ent.bairros.map(linhaBairro).sort((a, c) => c.votos - a.votos)} colunas={colunasBairros} max={20} />
        </Secao>
      )}

      {type === 'bairro' && irmaos.length > 0 && (
        <Secao titulo={`Outros bairros do distrito ${ent.distrito}`}>
          <div className="flex flex-wrap gap-2">
            {irmaos.map((b) => (
              <Link key={b.norm} onClick={() => openEntityFicha('bairro', b.bairro)}>
                {b.bairro}
              </Link>
            ))}
          </div>
        </Secao>
      )}

      {/* Votação por eleição */}
      <Secao titulo="Votação do mandato por eleição" nota="Soma dos votos do mandato nas seções deste território.">
        <div className="space-y-1.5">
          {votosPorEleicao.map((v) => (
            <div key={v.key} className="flex items-center gap-3 text-xs">
              <span className="w-40 shrink-0 text-slate-700">{v.label}</span>
              <div className="flex-1 bg-slate-100 h-3">
                <div className="bg-teal-700 h-3" style={{ width: `${(v.votos / maxVotos) * 100}%` }} />
              </div>
              <span className="w-16 text-right font-bold tabular-nums text-slate-900">{fmtInt(v.votos)}</span>
            </div>
          ))}
        </div>
      </Secao>

      {/* Mobilização */}
      <Secao
        titulo="Mobilização de rua"
        nota={mob ? mob.resumoFiltros.frase : undefined}
      >
        {!mob || mob.resumo.totalLinhas === 0 ? (
          <p className="text-xs text-slate-500">Nenhuma ação de mobilização registrada neste território.</p>
        ) : (
          <div className="space-y-4">
            <div>
              <p className="text-[11px] font-bold uppercase text-slate-500 mb-1">Equipes que atuaram</p>
              <Tabela
                linhas={mob.porEquipe}
                max={8}
                colunas={[
                  { titulo: 'Equipe', render: (e) => e.equipe },
                  { titulo: 'Ações', alinha: 'right', render: (e) => fmtInt(e.acoes) },
                  { titulo: 'Dias', alinha: 'right', render: (e) => fmtInt(e.dias) },
                  { titulo: 'Bairros', alinha: 'right', render: (e) => fmtInt(e.bairrosQtd) },
                ]}
              />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase text-slate-500 mb-1">Cronograma</p>
              <Tabela
                linhas={mob.acoesFiltradas}
                max={15}
                colunas={[
                  { titulo: 'Data', nowrap: true, render: (a) => fmtDataBr(a.data) },
                  { titulo: 'Equipe', render: (a) => a.equipe },
                  { titulo: 'Ação / local', render: (a) => a.acao },
                  { titulo: 'Contado em', render: (a) => <span className="text-slate-600">{NIVEL_CONTADO_EM[a.nivel] || '—'}</span> },
                ]}
              />
            </div>
          </div>
        )}
      </Secao>

      {/* Agendas */}
      <Secao titulo="Agendas" nota="Eventos da agenda do mandato que citam este território no local ou no título.">
        <Tabela
          linhas={agendas}
          max={10}
          vazio="Nenhuma agenda identificada neste território."
          colunas={[
            { titulo: 'Data', nowrap: true, render: (ev) => fmtDataBr(ev.data) },
            { titulo: 'Evento', render: (ev) => ev.titulo },
            { titulo: 'Local', render: (ev) => ev.local || '—' },
            {
              titulo: 'Articulador',
              render: (ev) =>
                ev.articulador ? (
                  <Link onClick={() => openEntityFicha('articulador', ev.articulador)}>{ev.articulador}</Link>
                ) : (
                  '—'
                ),
            },
            { titulo: 'Horas', alinha: 'right', render: (ev) => fmtHoras(Number(ev.horas) || 0) },
          ]}
        />
      </Secao>

      {/* Leads */}
      <Secao titulo="Leads" nota="Contatos captados neste território, por tema. Os dados nominais ficam protegidos na aba Leads.">
        <Tabela
          linhas={leadsTemas}
          max={10}
          vazio="Nenhum lead identificado neste território."
          colunas={[
            { titulo: 'Tema', render: (t) => t.tema },
            { titulo: 'Leads', alinha: 'right', render: (t) => fmtInt(t.qtd) },
          ]}
        />
      </Secao>

      {/* Emendas */}
      <Secao titulo="Emendas" nota="Emendas de Florianópolis cujo objeto ou entidade cita este território. Valores divididos quando citam mais de um bairro.">
        <Tabela
          linhas={emendas}
          max={10}
          vazio="Nenhuma emenda identificada neste território."
          colunas={[
            { titulo: 'Nº', nowrap: true, render: (e) => e['NÚMERO DA EMENDA'] || '—' },
            { titulo: 'Objeto', render: (e) => e.OBJETO || '—' },
            {
              titulo: 'Entidade',
              render: (e) =>
                e['RAZÃO SOCIAL'] ? (
                  <Link onClick={() => openEntityFicha('entidade', e['RAZÃO SOCIAL'])}>{e['RAZÃO SOCIAL']}</Link>
                ) : (
                  '—'
                ),
            },
            { titulo: 'Total', alinha: 'right', nowrap: true, render: (e) => fmtBRL(e.totalNum) },
            { titulo: 'Pago', alinha: 'right', nowrap: true, render: (e) => fmtBRL(e.pagoNum) },
          ]}
        />
      </Secao>

      {/* Colégios eleitorais */}
      {colegios.length > 0 && (
        <Secao titulo="Colégios eleitorais" nota="Locais de votação deste território, do mais votado para o menos votado.">
          <Tabela
            linhas={colegios}
            max={10}
            colunas={[
              { titulo: 'Colégio / local de votação', render: (c) => c.local || '—' },
              ...(type !== 'bairro' ? [{ titulo: 'Bairro', render: (c) => <Link onClick={() => openEntityFicha('bairro', c.bairro)}>{c.bairro}</Link> }] : []),
              { titulo: 'Zona', render: (c) => `Z${c.zona}` },
              { titulo: `Votos ${anoComp}`, alinha: 'right', render: (c) => fmtInt(c.vComp) },
              { titulo: 'Variação', alinha: 'right', nowrap: true, render: (c) => (c.deltaPct === null ? '—' : fmtSignedPct(c.deltaPct)) },
            ]}
          />
        </Secao>
      )}

      {/* Transparência sobre o que ficou de fora */}
      {(painel.agendasFloripaSemBairro > 0 || painel.leadsFloripaSemBairro > 0 || painel.emendasCidadeInteira.qtd > 0) && (
        <p className="text-[11px] text-slate-500 px-1">
          Para contexto: em toda Florianópolis, {fmtInt(painel.agendasFloripaSemBairro)} agendas, {fmtInt(painel.leadsFloripaSemBairro)} leads e{' '}
          {fmtInt(painel.emendasCidadeInteira.qtd)} emendas não citam um bairro específico e, por isso, não entram nas contas de nenhum território.
        </p>
      )}
    </div>
  );
}
