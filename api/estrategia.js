// ============================================================================
// Proxy seguro da planilha DADOS GERAIS (Círculos Territoriais, Diárias e Estratégia)
// Variáveis de ambiente na Vercel:
//   - ESTRATEGIA_SCRIPT_URL   (URL /exec do Web App da planilha DADOS GERAIS)
//   - ESTRATEGIA_SCRIPT_TOKEN (mesmo valor de SHARED_SECRET nas Propriedades do Script)
// ============================================================================

export default async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET') {
    return res.status(405).json({ erro: 'Método não permitido' });
  }

  const url = process.env.ESTRATEGIA_SCRIPT_URL;
  const token = process.env.ESTRATEGIA_SCRIPT_TOKEN;

  if (!url || !token) {
    return res.status(500).json({
      erro: 'Variáveis ESTRATEGIA_SCRIPT_URL ou ESTRATEGIA_SCRIPT_TOKEN não configuradas na Vercel.',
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
      return res.status(502).json({ erro: `Servidor de estratégia respondeu HTTP ${resp.status}` });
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

    if (!dados || !Array.isArray(dados.municipios)) {
      return res.status(502).json({ erro: 'Formato inesperado retornado pela planilha de estratégia.' });
    }

    const semCache = req.query && req.query.teste === '1';
    res.setHeader('Cache-Control', semCache ? 'no-store' : 's-maxage=300, stale-while-revalidate=3600');

    return res.status(200).json({
      atualizadoEm: dados.atualizadoEm || new Date().toISOString(),
      total: dados.municipios.length,
      municipios: dados.municipios.map((m) => ({
        cidade: String(m.cidade || ''),
        circulo: String(m.circulo || ''),
        circuloLead: String(m.circuloLead || ''),
        diariasPlanilha: Number(m.diariasPlanilha) || 0,
        estrategia: String(m.estrategia || ''),
        agendaPrevista: String(m.agendaPrevista || ''),
      })),
    });
  } catch (err) {
    return res.status(502).json({ erro: `Falha ao consultar planilha de estratégia: ${err.message}` });
  }
}
