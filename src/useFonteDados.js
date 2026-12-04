// ============================================================================
// useFonteDados.js — buscador de dados único para as bases do Tabulum
//
// Faz sempre a mesma sequência:
//   1) mostra na hora o que estiver guardado no cache do navegador (se houver)
//   2) busca a versão nova na API do servidor
//   3) se der certo, atualiza a tela e o cache
//   4) se der errado, mantém o cache e avisa o erro
//
// Estados possíveis (status):
//   'loading'     -> primeira busca, sem nada para mostrar
//   'atualizando' -> mostrando o cache enquanto busca a versão nova
//   'ok'          -> dados novos carregados
//   'ok-cache'    -> a busca falhou, mas há dados antigos do cache na tela
//   'erro'        -> a busca falhou e não há nada para mostrar
//
// Parâmetros:
//   url          endereço da API, ex.: '/api/eleitoral'
//   chaveCache   nome usado para guardar no navegador, ex.: 'tabulum_eleitoral_cache_v1'
//   validar      função(payload) -> true se a resposta veio no formato esperado
//   msgInvalida  mensagem mostrada quando validar() devolve false
// ============================================================================
import { useState, useEffect, useCallback, useRef } from 'react';

export function useFonteDados({ url, chaveCache, validar, msgInvalida = 'Resposta inesperada do servidor' }) {
  const [state, setState] = useState({ status: 'loading', payload: null, erro: '' });

  // Guardamos validar/msgInvalida numa "referência" para que mudar a função de lugar
  // a cada renderização NÃO dispare uma nova busca (evita loop infinito).
  const configRef = useRef({ validar, msgInvalida });
  configRef.current = { validar, msgInvalida };

  const carregar = useCallback(async () => {
    setState((s) => ({ ...s, status: s.payload ? 'atualizando' : 'loading', erro: '' }));
    try {
      const r = await fetch(url);
      if (!r.ok) {
        let msg = '';
        try { msg = (await r.json()).erro || ''; } catch (e) { /* sem corpo JSON */ }
        throw new Error(msg || `HTTP ${r.status}`);
      }
      const payload = await r.json();
      const { validar: ehValido, msgInvalida: msgErro } = configRef.current;
      if (!payload || !ehValido(payload)) throw new Error(msgErro);
      try { localStorage.setItem(chaveCache, JSON.stringify(payload)); } catch (e) { /* cache é opcional */ }
      setState({ status: 'ok', payload, erro: '' });
    } catch (e) {
      setState((s) => ({
        status: s.payload ? 'ok-cache' : 'erro',
        payload: s.payload,
        erro: String((e && e.message) || e),
      }));
    }
  }, [url, chaveCache]);

  useEffect(() => {
    try {
      const c = localStorage.getItem(chaveCache);
      if (c) setState({ status: 'atualizando', payload: JSON.parse(c), erro: '' });
    } catch (e) { /* ignora cache inválido */ }
    carregar();
  }, [carregar, chaveCache]);

  return { payload: state.payload, status: state.status, erro: state.erro, recarregar: carregar };
}
