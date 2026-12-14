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
import { calcularResumoFloripa, padronizarComCache, agruparPorNivel, lerHorasDoTexto, pontoDoTexto, pontoLegivel } from './motorMobilizacao.js';

/* ==========================================================================
   TABULUM — Ficha universal de Florianópolis (Bairro, Distrito, Região)
   Mesmo desenho para os três níveis. Os números vêm do MESMO motor do painel
   de Florianópolis e da aba Mobilização, então sempre batem com o resto do app.
   ========================================================================== */

export const TIPOS_FICHA_FLORIPA = ['bairro', 'distrito', 'regiaoAdm', 'equipe'];
export const ehTipoFichaFloripa = (t) => TIPOS_FICHA_FLORIPA.includes(t);
export const ROTULO_FICHA_FLORIPA = {
  bairro: 'Bairro REPLAN',
  distrito: 'Distrito',
  regiaoAdm: 'Região de Florianópolis',
  equipe: 'Equipe de mobilização',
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

function FichaTerritorio({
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
                  { titulo: 'Equipe', render: (e) => <Link onClick={() => openEntityFicha('equipe', e.equipe)}>{e.equipe}</Link> },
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
                  { titulo: 'Equipe', render: (a) => <Link onClick={() => openEntityFicha('equipe', a.equipe)}>{a.equipe}</Link> },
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

/* ============================ FICHA DA EQUIPE ============================== */

const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const isoDia = (d) => d.toISOString().slice(0, 10);

// Semanas de domingo a sábado cobrindo o período
function semanasDoPeriodo(iniIso, fimIso) {
  const ini = new Date(`${iniIso}T00:00:00Z`);
  const fim = new Date(`${fimIso}T00:00:00Z`);
  ini.setUTCDate(ini.getUTCDate() - ini.getUTCDay());
  fim.setUTCDate(fim.getUTCDate() + (6 - fim.getUTCDay()));
  const semanas = [];
  for (const d = new Date(ini); d <= fim; d.setUTCDate(d.getUTCDate() + 7)) {
    const sem = [];
    for (let k = 0; k < 7; k += 1) {
      const x = new Date(d);
      x.setUTCDate(x.getUTCDate() + k);
      sem.push(isoDia(x));
    }
    semanas.push(sem);
  }
  return semanas;
}

const corDoDia = (n) =>
  n === 0 ? 'bg-slate-100 text-slate-400' : n === 1 ? 'bg-teal-200 text-teal-900' : n === 2 ? 'bg-teal-500 text-white' : 'bg-teal-800 text-white';

function FichaEquipe({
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

  const d = useMemo(() => {
    const c = padronizarComCache(mobilizacao);
    if (!c) return null;
    const k = norm(value);
    const todos = c.P.registros.filter((r) => r.origem === 'florianopolis' && norm(r.responsavel) === k);
    if (!todos.length) return null;
    const ativos = todos.filter((r) => !r.cancelado);
    const rua = ativos.filter((r) => r.categoria !== 'bastidores');
    const bastidores = ativos.filter((r) => r.categoria === 'bastidores');
    const canceladas = todos.filter((r) => r.cancelado);
    const dias = new Set(rua.map((r) => r.data).filter(Boolean));
    const datas = [...dias].sort();

    // horas: só onde o texto traz um horário reconhecível
    let horas = 0;
    let comHorario = 0;
    rua.forEach((r) => {
      const h = lerHorasDoTexto(r.tipo);
      if (h !== null) {
        horas += h;
        comHorario += 1;
      }
    });

    // pontos que se repetem (agrupados pelo texto, sem horário)
    const pontos = new Map();
    rua.forEach((r) => {
      const p = pontoDoTexto(r.tipo);
      if (!p) return;
      let e = pontos.get(p);
      if (!e) {
        e = { ponto: p, exemplo: pontoLegivel(r.tipo) || String(r.tipo).replace(/\s+/g, ' ').trim(), acoes: 0, dias: new Set() };
        pontos.set(p, e);
      }
      e.acoes += 1;
      if (r.data) e.dias.add(r.data);
    });
    const pontosRepetidos = [...pontos.values()]
      .filter((e) => e.acoes >= 2)
      .map((e) => ({ ...e, dias: e.dias.size }))
      .sort((a, b) => b.acoes - a.acoes)
      .slice(0, 10);

    const porDia = new Map();
    rua.forEach((r) => {
      if (!r.data) return;
      if (!porDia.has(r.data)) porDia.set(r.data, []);
      porDia.get(r.data).push(r.tipo);
    });

    return {
      nome: todos[0].responsavel,
      todos,
      rua,
      bastidores,
      canceladas,
      dias,
      primeira: datas[0] || '',
      ultima: datas[datas.length - 1] || '',
      horas,
      comHorario,
      pontosRepetidos,
      porDia,
      gBairro: agruparPorNivel(rua, 'bairro'),
      gDistrito: agruparPorNivel(rua, 'distrito'),
      gRegiao: agruparPorNivel(rua, 'regiaoAdm'),
      periodoCampanha: c.P.periodoCampanha,
    };
  }, [mobilizacao, value]);

  if (!d) {
    return (
      <div className="bg-white border border-slate-300 p-6 space-y-3">
        <p className="text-sm text-slate-800">
          Não encontrei a equipe <strong>{value}</strong> na mobilização de Florianópolis.
        </p>
        <button type="button" onClick={onVoltar} className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-amber-100">
          ← Voltar
        </button>
      </div>
    );
  }

  const anoComp = painel.elComp ? painel.elComp.ano : '';
  const anoBase = painel.elBase ? painel.elBase.ano : '';
  const porNorm = new Map(painel.bairrosBase.map((b) => [b.norm, b]));
  const totalBairros = painel.bairrosBase.length;

  const linhasBairros = d.gBairro.grupos.map((g) => {
    const b = porNorm.get(g.chave);
    return {
      bairro: g.nome,
      distrito: b ? b.distrito : '',
      acoes: g.registros,
      dias: g.dias,
      ultima: g.ultimaData,
      votos: b ? b.vComp : null,
      deltaPct: b ? b.deltaPct : null,
      vBase: b ? b.vBase : 0,
    };
  });

  // Votos nos bairros onde a equipe atuou, comparados com a cidade toda
  const vCompEq = linhasBairros.reduce((s, l) => s + (l.votos || 0), 0);
  const vBaseEq = linhasBairros.reduce((s, l) => s + (l.vBase || 0), 0);
  const deltaEq = vBaseEq > 0 ? ((vCompEq - vBaseEq) / vBaseEq) * 100 : null;
  const vCompCid = painel.bairrosBase.reduce((s, b) => s + b.vComp, 0);
  const vBaseCid = painel.bairrosBase.reduce((s, b) => s + b.vBase, 0);
  const deltaCid = vBaseCid > 0 ? ((vCompCid - vBaseCid) / vBaseCid) * 100 : null;

  // calendário
  const ini = [d.periodoCampanha.ini, d.primeira].filter(Boolean).sort()[0];
  const fim = [d.periodoCampanha.fim, d.ultima].filter(Boolean).sort().slice(-1)[0];
  const semanas = semanasDoPeriodo(ini, fim);

  const baixar = () => {
    if (!exportRows) return;
    exportRows(
      d.todos.map((r) => ({
        Data: r.data,
        Equipe: r.responsavel,
        'Ação / local': r.tipo,
        'Horas lidas do texto': lerHorasDoTexto(r.tipo) ?? '',
        Bairros: r.bairros.join(' / '),
        Distritos: r.distritos.join(' / '),
        'Regiões': r.regioesAdm.join(' / '),
        'Contado em': NIVEL_CONTADO_EM[r.nivel] || '',
        Tipo: r.categoria === 'bastidores' ? 'Bastidores' : 'Rua',
        Situação: r.cancelado ? 'Cancelada / parcial' : 'Realizada',
      })),
      `tabulum_equipe_${norm(d.nome).toLowerCase()}.csv`
    );
  };

  const nota = (g) =>
    g.semDetalhe.registros > 0
      ? `${fmtInt(g.semDetalhe.registros)} ${g.semDetalhe.registros === 1 ? 'ação não informa' : 'ações não informam'} este nível e não ${g.semDetalhe.registros === 1 ? 'aparece' : 'aparecem'} na tabela.`
      : undefined;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-300 border-l-4 border-l-amber-500 p-4 space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase text-slate-500">{ROTULO_FICHA_FLORIPA.equipe}</p>
            <h1 className="text-2xl font-extrabold uppercase text-slate-900">{d.nome}</h1>
            <p className="text-xs text-slate-600 mt-0.5">
              {d.primeira ? `Na rua de ${fmtDataBr(d.primeira)} a ${fmtDataBr(d.ultima)}` : 'Sem datas registradas'} • Mobilização de rua em Florianópolis
            </p>
          </div>
          <div className="flex gap-2 print:hidden">
            {exportRows && (
              <button type="button" onClick={baixar} className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 hover:bg-amber-100">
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

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Cartao
          titulo="Ações de rua"
          valor={fmtInt(d.rua.length)}
          sub={`${fmtInt(d.dias.size)} dias de rua`}
          borda="border-t-amber-500"
          corValor="text-amber-800"
        />
        <Cartao
          titulo="Bairros alcançados"
          valor={`${fmtInt(d.gBairro.grupos.length)} / ${fmtInt(totalBairros)}`}
          sub={`${fmtInt(d.gDistrito.grupos.length)} distritos • ${fmtInt(d.gRegiao.grupos.length)} regiões`}
          borda="border-t-teal-700"
          corValor="text-teal-800"
        />
        <Cartao
          titulo="Horas de ação (somadas)"
          valor={`≈ ${fmtInt(Math.round(d.horas))} h`}
          sub={`lidas do texto de ${fmtInt(d.comHorario)} de ${fmtInt(d.rua.length)} ações; bancas simultâneas somam`}
          borda="border-t-rose-700"
          corValor="text-rose-800"
        />
        <Cartao
          titulo={`Votos ${anoComp} onde atuou`}
          valor={fmtInt(vCompEq)}
          sub={`${anoBase}: ${fmtInt(vBaseEq)} • ${deltaEq === null ? 'sem base' : fmtSignedPct(deltaEq)} (cidade toda: ${deltaCid === null ? '—' : fmtSignedPct(deltaCid)})`}
          borda="border-t-teal-700"
          corValor="text-teal-800"
        />
        <Cartao
          titulo="Fora da rua"
          valor={fmtInt(d.bastidores.length)}
          sub={`bastidores (à parte) • ${fmtInt(d.canceladas.length)} canceladas`}
          borda="border-t-slate-500"
          corValor="text-slate-700"
        />
      </div>

      <p className="text-[11px] text-slate-500 px-1">
        Os votos mostram onde a equipe esteve e como a votação se comportou ali. É uma comparação, não prova de causa: outras ações do mandato também atuaram nos mesmos bairros.
      </p>

      <Secao titulo="Calendário de dias de rua" nota="Cada quadrado é um dia; a cor mostra quantas ações a equipe fez. Passe o mouse para ver quais.">
        <div className="overflow-x-auto">
          <div className="inline-block">
            <div className="grid grid-cols-7 gap-1 mb-1">
              {SEMANA.map((n, i) => (
                <div key={i} className="w-9 text-center text-[10px] font-bold text-slate-500">{n}</div>
              ))}
            </div>
            {semanas.map((sem) => (
              <div key={sem[0]} className="grid grid-cols-7 gap-1 mb-1">
                {sem.map((dia) => {
                  const lista = d.porDia.get(dia) || [];
                  const fora = dia < d.periodoCampanha.ini || dia > d.periodoCampanha.fim;
                  return (
                    <div
                      key={dia}
                      title={lista.length ? `${fmtDataBr(dia)}: ${lista.length} ${lista.length === 1 ? 'ação' : 'ações'}\n${lista.map((x) => String(x).replace(/\s+/g, ' ').slice(0, 70)).join('\n')}` : fmtDataBr(dia)}
                      className={`w-9 h-8 flex flex-col items-center justify-center text-[10px] leading-tight ${corDoDia(lista.length)} ${fora ? 'opacity-50' : ''}`}
                    >
                      <span className="font-bold">{lista.length || ''}</span>
                      <span className="text-[8px] opacity-80">{dia.slice(8, 10)}/{dia.slice(5, 7)}</span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </Secao>

      <Secao titulo="Onde atuou" nota="Clique no nome para abrir a ficha. Cada ação conta uma vez em cada nível.">
        <div className="space-y-5">
          <div>
            <p className="text-[11px] font-bold uppercase text-slate-500 mb-1">Regiões de Florianópolis</p>
            <Tabela
              linhas={d.gRegiao.grupos}
              max={10}
              colunas={[
                { titulo: 'Região', render: (g) => <Link onClick={() => openEntityFicha('regiaoAdm', g.nome)}>{g.nome}</Link> },
                { titulo: 'Ações', alinha: 'right', render: (g) => fmtInt(g.registros) },
                { titulo: 'Dias', alinha: 'right', render: (g) => fmtInt(g.dias) },
              ]}
            />
            {nota(d.gRegiao) && <p className="mt-1 text-[11px] text-slate-500">{nota(d.gRegiao)}</p>}
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase text-slate-500 mb-1">Distritos</p>
            <Tabela
              linhas={d.gDistrito.grupos}
              max={10}
              colunas={[
                { titulo: 'Distrito', render: (g) => <Link onClick={() => openEntityFicha('distrito', g.nome)}>{g.nome}</Link> },
                { titulo: 'Ações', alinha: 'right', render: (g) => fmtInt(g.registros) },
                { titulo: 'Dias', alinha: 'right', render: (g) => fmtInt(g.dias) },
              ]}
            />
            {nota(d.gDistrito) && <p className="mt-1 text-[11px] text-slate-500">{nota(d.gDistrito)}</p>}
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase text-slate-500 mb-1">Bairros</p>
            <Tabela
              linhas={linhasBairros}
              max={15}
              colunas={[
                { titulo: 'Bairro', render: (l) => <Link onClick={() => openEntityFicha('bairro', l.bairro)}>{l.bairro}</Link> },
                { titulo: 'Distrito', render: (l) => (l.distrito ? <Link onClick={() => openEntityFicha('distrito', l.distrito)}>{l.distrito}</Link> : '—') },
                { titulo: 'Ações', alinha: 'right', render: (l) => fmtInt(l.acoes) },
                { titulo: 'Dias', alinha: 'right', render: (l) => fmtInt(l.dias) },
                { titulo: 'Última', nowrap: true, render: (l) => fmtDataBr(l.ultima) },
                { titulo: `Votos ${anoComp}`, alinha: 'right', render: (l) => (l.votos === null ? '—' : fmtInt(l.votos)) },
                { titulo: 'Variação', alinha: 'right', nowrap: true, render: (l) => (l.deltaPct === null ? '—' : fmtSignedPct(l.deltaPct)) },
              ]}
            />
            {nota(d.gBairro) && <p className="mt-1 text-[11px] text-slate-500">{nota(d.gBairro)}</p>}
          </div>
        </div>
      </Secao>

      {d.pontosRepetidos.length > 0 && (
        <Secao
          titulo="Pontos em que mais voltou"
          nota="Locais que aparecem repetidos no cronograma, agrupados pelo texto (sem os horários). Grafias diferentes do mesmo lugar ficam em linhas separadas."
        >
          <Tabela
            linhas={d.pontosRepetidos}
            max={10}
            colunas={[
              { titulo: 'Ponto', render: (p) => p.exemplo },
              { titulo: 'Ações', alinha: 'right', render: (p) => fmtInt(p.acoes) },
              { titulo: 'Dias', alinha: 'right', render: (p) => fmtInt(p.dias) },
            ]}
          />
        </Secao>
      )}

      <Secao titulo="Cronograma completo" nota="Todas as atividades da equipe, inclusive bastidores e canceladas.">
        <Tabela
          linhas={[...d.todos].sort((a, b) => String(a.data).localeCompare(String(b.data)))}
          max={15}
          colunas={[
            { titulo: 'Data', nowrap: true, render: (r) => fmtDataBr(r.data) },
            { titulo: 'Ação / local', render: (r) => r.tipo },
            { titulo: 'Horas', alinha: 'right', render: (r) => { const h = lerHorasDoTexto(r.tipo); return h === null ? '—' : fmtHoras(h); } },
            { titulo: 'Contado em', render: (r) => <span className="text-slate-600">{NIVEL_CONTADO_EM[r.nivel] || '—'}</span> },
            {
              titulo: 'Situação',
              render: (r) =>
                r.cancelado ? (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase bg-rose-100 text-rose-800">cancelada</span>
                ) : r.categoria === 'bastidores' ? (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase bg-slate-200 text-slate-700">bastidores</span>
                ) : (
                  <span className="text-slate-600">realizada</span>
                ),
            },
          ]}
        />
      </Secao>
    </div>
  );
}

/* Porteiro: escolhe a ficha certa conforme o tipo */
export function FichaFloripa(props) {
  return props.type === 'equipe' ? <FichaEquipe {...props} /> : <FichaTerritorio {...props} />;
}
