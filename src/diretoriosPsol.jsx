import React, { useState } from 'react';
import { norm } from './eleitoral.jsx';

/* ==========================================================================
   TABULUM — Diretórios Municipais do PSOL SC (dados públicos)
   Fonte: https://www.psol50sc.org/cidades
   Atualização manual simples: basta editar ou acrescentar uma linha abaixo.
   ========================================================================== */

export const DIRETORIOS_PSOL = [
  { municipio: 'Abelardo Luz', responsavel: 'Ivar Vissoli', contato: '49 99185-0288' },
  { municipio: 'Antônio Carlos', responsavel: 'Adilson Arruda', contato: '48 99645-7045' },
  { municipio: 'Barra Velha', responsavel: 'Gerson Ribeiro', contato: '47 99989-6451' },
  { municipio: 'Bela Vista do Toldo', responsavel: 'Amílcar Ludka', contato: '47 99993-0274' },
  { municipio: 'Biguaçu', responsavel: 'Thiago Xavier', contato: '48 99901-5907' },
  { municipio: 'Blumenau', responsavel: 'Rosane Martins', contato: '47 99104-5555' },
  { municipio: 'Bombinhas', responsavel: 'Gláucia Silva', contato: '47 99643-9507' },
  { municipio: 'Brusque', responsavel: 'Rubens Popper', contato: '47 99118-3871' },
  { municipio: 'Chapecó', responsavel: 'João Prior', contato: '49 99909-4004' },
  { municipio: 'Criciúma', responsavel: 'Mariana Sartor', contato: '48 99844-0045' },
  { municipio: 'Florianópolis', responsavel: 'Vic Borges', contato: '47 99950-4743' },
  { municipio: 'Garopaba', responsavel: 'Laura de Oliveira', contato: '51 99891-1869' },
  { municipio: 'Imbituba', responsavel: 'Paulo Barcelos', contato: '48 99211-4770' },
  { municipio: 'Itajaí', responsavel: 'Alex Stein', contato: '47 99146-8195' },
  { municipio: 'Itapema', responsavel: 'Diego Cabalheiro', contato: '47 99772-6099' },
  { municipio: 'Jaraguá do Sul', responsavel: 'Luiz Petry', contato: '47 99166-9923' },
  { municipio: 'Joaçaba', responsavel: 'Cristina de Marco', contato: '49 98800-0287' },
  { municipio: 'Joinville', responsavel: 'Mario Dutra', contato: '47 99734-5692' },
  { municipio: 'Lages', responsavel: 'Liandra Sartor', contato: '48 99671-6206' },
  { municipio: 'Maravilha', responsavel: 'Dirceu Johhan', contato: '49 98843-6370' },
  { municipio: 'Palhoça', responsavel: 'Francisco Martins', contato: '48 98833-3523' },
  { municipio: 'Palma Sola', responsavel: 'João Porsh', contato: '49 99908-6300' },
  { municipio: 'São José', responsavel: 'Patrícia de Oliveira', contato: '48 99619-2206' },
  { municipio: 'São Pedro de Alcântara', responsavel: 'Vinicius Zimmermann', contato: '48 98474-6757' },
  { municipio: 'Sombrio', responsavel: 'Marina Loewenthal', contato: '48 99663-2729' },
  { municipio: 'Tijucas', responsavel: 'Aurileia Matos', contato: '48 92000-4406' },
  { municipio: 'Tubarão', responsavel: 'Otávio Lemos', contato: '48 99928-0151' },
  { municipio: 'Videira', responsavel: 'Luana Barauna', contato: '49 98411-6482' },
].map((d) => ({ ...d, norm: norm(d.municipio) }));

export const DIRETORIO_POR_NORM = new Map(DIRETORIOS_PSOL.map((d) => [d.norm, d]));

export function getDiretorioPsol(municipio) {
  if (!municipio) return null;
  return DIRETORIO_POR_NORM.get(norm(municipio)) || null;
}

export function linkWhatsAppPsol(contato) {
  const digits = String(contato || '').replace(/\D/g, '');
  if (digits.length < 10) return null;
  const full = digits.startsWith('55') && digits.length >= 12 ? digits : `55${digits}`;
  return `https://wa.me/${full}`;
}

/* ---------- Faixa discreta nas Fichas de Município e Região --------------- */
export function DiretorioPsolFaixa({ type, value, eleitoral, openEntityFicha }) {
  const [expandido, setExpandido] = useState(false);

  if (type === 'municipio') {
    const dir = getDiretorioPsol(value);
    if (!dir) {
      return (
        <div className="px-4 py-2 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-600">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-300 border border-slate-400 flex-shrink-0" />
            <span>
              <strong className="uppercase text-[11px] text-slate-700">Diretório PSOL:</strong>{' '}
              Sem diretório municipal cadastrado no site do PSOL SC
            </span>
          </div>
          <a
            href="https://www.psol50sc.org/cidades"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] text-slate-500 hover:text-purple-800 hover:underline print:hidden"
          >
            psol50sc.org/cidades ↗
          </a>
        </div>
      );
    }

    const zap = linkWhatsAppPsol(dir.contato);
    return (
      <div className="px-4 py-2.5 border-b border-purple-200 bg-purple-50/60 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-extrabold uppercase text-[11px] text-purple-900">
            <span className="w-2.5 h-2.5 rounded-full bg-purple-900 border-2 border-amber-300 flex-shrink-0" />
            Diretório Municipal PSOL
          </span>
          <span className="text-slate-800">
            Responsável: <strong>{dir.responsavel}</strong>
          </span>
          {zap ? (
            <a
              href={zap}
              target="_blank"
              rel="noopener noreferrer"
              className="text-purple-900 font-bold hover:underline"
              title="Abrir contato no WhatsApp"
            >
              {dir.contato}
            </a>
          ) : (
            <span className="text-slate-700 font-semibold">{dir.contato}</span>
          )}
        </div>
        <a
          href="https://www.psol50sc.org/cidades"
          target="_blank"
          rel="noopener noreferrer"
          className="text-[11px] font-semibold text-purple-800/80 hover:underline print:hidden"
        >
          Fonte: PSOL SC ↗
        </a>
      </div>
    );
  }

  if (type === 'regiao' && eleitoral) {
    const kReg = norm(value);
    const munisReg = eleitoral.munis.filter((m) => norm(m.regiao) === kReg);
    const dirsReg = munisReg
      .map((m) => DIRETORIO_POR_NORM.get(m.norm))
      .filter(Boolean)
      .sort((a, b) => a.municipio.localeCompare(b.municipio, 'pt-BR'));

    return (
      <div className="px-4 py-2.5 border-b border-slate-200 bg-purple-50/40 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-slate-800">
            <span className="w-2.5 h-2.5 rounded-full bg-purple-900 border-2 border-amber-300 flex-shrink-0" />
            <span>
              <strong className="uppercase text-[11px] text-purple-900">Diretórios PSOL na região:</strong>{' '}
              <strong>{dirsReg.length}</strong> de {munisReg.length} municípios
            </span>
          </div>
          {dirsReg.length > 0 && (
            <button
              type="button"
              onClick={() => setExpandido((v) => !v)}
              className="text-[11px] font-bold text-purple-900 hover:underline print:hidden"
            >
              {expandido ? 'Ocultar lista ▲' : 'Ver responsáveis e telefones ▼'}
            </button>
          )}
        </div>

        {expandido && dirsReg.length > 0 && (
          <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {dirsReg.map((d) => {
              const zap = linkWhatsAppPsol(d.contato);
              return (
                <div key={d.norm} className="bg-white border border-purple-200 px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => openEntityFicha && openEntityFicha('municipio', d.municipio)}
                      className="font-bold text-teal-800 hover:underline block truncate text-left"
                    >
                      {d.municipio}
                    </button>
                    <span className="text-[11px] text-slate-600 block truncate">{d.responsavel}</span>
                  </div>
                  {zap ? (
                    <a href={zap} target="_blank" rel="noopener noreferrer" className="text-[11px] font-bold text-purple-900 hover:underline whitespace-nowrap">
                      {d.contato}
                    </a>
                  ) : (
                    <span className="text-[11px] text-slate-600 whitespace-nowrap">{d.contato}</span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return null;
}
