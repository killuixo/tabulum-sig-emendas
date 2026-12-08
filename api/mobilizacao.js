// ============================================================================
// Proxy seguro da planilha de Mobilização (Florianópolis + Interior/Articuladores)
// Variáveis de ambiente na Vercel:
//   - MOBILIZACAO_SCRIPT_URL   (URL /exec do Web App da planilha de Mobilização)
//   - MOBILIZACAO_SCRIPT_TOKEN (mesmo valor de SHARED_SECRET nas Propriedades do Script)
// ============================================================================

const normChave = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

export default async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET') {
    return res.status(405).json({ erro: 'Método não permitido' });
  }

  const url = process.env.MOBILIZACAO_SCRIPT_URL;
  const token = process.env.MOBILIZACAO_SCRIPT_TOKEN;

  if (!url || !token) {
    return res.status(500).json({
      erro: 'Variáveis MOBILIZACAO_SCRIPT_URL ou MOBILIZACAO_SCRIPT_TOKEN não configuradas na Vercel.',
    });
  }

  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
      redirect: 'follow',
    });

    if (!resp.ok) {
      return res.status(502).json({ erro: `Servidor de mobilização respondeu HTTP ${resp.status}` });
    }

    const texto = await resp.text();
    let dados;
    try {
      dados = JSON.parse(texto);
    } catch (e) {
      return res.status(502).json({
        erro: 'Resposta inválida do Apps Script (confira se publicou como "Qualquer pessoa").',
      });
    }

    if (dados && (dados.erro || dados.error)) {
      const msg = dados.erro || dados.error;
      return res.status(msg === 'Não autorizado' ? 401 : 502).json({ erro: msg });
    }

    if (!dados || !Array.isArray(dados.acoes)) {
      return res.status(502).json({ erro: 'Formato inesperado retornado pela planilha de mobilização.' });
    }

    const semCache = req.query && req.query.teste === '1';
    res.setHeader('Cache-Control', semCache ? 'no-store' : 's-maxage=300, stale-while-revalidate=3600');

    const sanitizarLista = (arr) =>
      Array.isArray(arr) ? arr.map((x) => String(x || '').trim()).filter(Boolean) : [];

    const acoes = dados.acoes.map((a) => ({
      id: Number(a.id) || 0,
      data: String(a.data || ''),
      dia: String(a.dia || ''),
      equipe: String(a.equipe || ''),
      acao: String(a.acao || ''),
      status: String(a.status || 'Realizado'),
      cancelado: Boolean(a.cancelado),
      bairro: String(a.bairro || ''),
      bairros: sanitizarLista(a.bairros),
      distrito: String(a.distrito || ''),
      distritos: sanitizarLista(a.distritos),
      regiao: String(a.regiao || ''),
      regioes: sanitizarLista(a.regioes),
    }));

    const bairrosOficiais = Array.isArray(dados.bairrosOficiais)
      ? dados.bairrosOficiais
          .map((b) => ({
            bairro: String(b.bairro || '').trim(),
            regiao: String(b.regiao || '').trim(),
            distrito: String(b.distrito || '').trim(),
          }))
          .filter((b) => b.bairro)
      : [];

    const ativacoesMunicipios = Array.isArray(dados.ativacoesMunicipios)
      ? dados.ativacoesMunicipios
          .map((item) => {
            const bairros = sanitizarLista(item.bairros);
            const ativacoes = Math.max(0, Math.round(Number(item.ativacoes) || 0));
            const formaPresenca = String(item.formaPresenca || '').trim();
            const observacao = String(item.observacao || '').trim();
            return {
              id: String(item.id || '').trim(),
              aba: String(item.aba || '').trim(),
              articulador: String(item.articulador || '').trim(),
              municipio: String(item.municipio || '').trim(),
              ativacoes,
              bairros,
              bairrosTexto: String(item.bairrosTexto || bairros.join(', ')).trim(),
              formaPresenca: formaPresenca || (ativacoes > 0 ? 'Ativações de campanha' : ''),
              observacao,
            };
          })
          .filter(
            (item) =>
              item.municipio &&
              (item.ativacoes > 0 || item.bairros.length > 0 || item.formaPresenca || item.observacao)
          )
      : [];

    const munisSet = new Set();
    const bairrosSet = new Set();
    let totalAtivacoesInterior = 0;

    ativacoesMunicipios.forEach((item) => {
      totalAtivacoesInterior += item.ativacoes;
      const km = normChave(item.municipio);
      if (km) munisSet.add(km);
      item.bairros.forEach((b) => {
        const kb = normChave(b);
        if (km && kb) bairrosSet.add(`${km}|${kb}`);
      });
    });

    return res.status(200).json({
      atualizadoEm: dados.atualizadoEm || new Date().toISOString(),
      totalAcoes: acoes.length,
      totalRealizadas: acoes.filter((a) => !a.cancelado).length,
      acoes,
      bairrosOficiais,
      totalAtivacoesInterior: Number(dados.totalAtivacoesInterior) || totalAtivacoesInterior,
      totalMunicipiosInterior: Number(dados.totalMunicipiosInterior) || munisSet.size,
      totalBairrosInterior: Number(dados.totalBairrosInterior) || bairrosSet.size,
      ativacoesMunicipios,
    });
  } catch (err) {
    return res.status(502).json({ erro: `Falha ao consultar planilha de mobilização: ${err.message}` });
  }
}
