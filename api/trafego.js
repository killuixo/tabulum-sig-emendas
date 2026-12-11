/* ==========================================================================
   TABULUM — Proxy Seguro para Planilha de Tráfego Online (/api/trafego)
   Somente-leitura. URL e Token ficam protegidos nas variáveis da Vercel.
   ========================================================================== */

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Método não permitido. Use apenas GET.' });
  }

  const sheetUrl = process.env.TRAFEGO_SHEET_URL;
  const apiToken = process.env.TRAFEGO_API_TOKEN || '';

  if (!sheetUrl) {
    return res.status(500).json({
      ok: false,
      error: 'Variável TRAFEGO_SHEET_URL não configurada na Vercel.',
    });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 20000);

  try {
    const url = new URL(sheetUrl);
    if (apiToken) {
      url.searchParams.set('token', apiToken);
    }

    const response = await fetch(url.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    const texto = await response.text();
    let dados;

    try {
      dados = JSON.parse(texto);
    } catch (parseErr) {
      return res.status(502).json({
        ok: false,
        error:
          'O Google Apps Script não retornou JSON válido. Verifique se a implantação está publicada para "Qualquer pessoa" e se a URL termina em /exec.',
      });
    }

    if (!response.ok || dados.ok === false) {
      const statusErro = dados?.error && String(dados.error).toLowerCase().includes('token') ? 401 : 502;
      return res.status(statusErro).json({
        ok: false,
        error: dados?.error || `Falha ao consultar a planilha (HTTP ${response.status}).`,
      });
    }

    const forcarAtualizacao = req.query && (req.query.fresh === '1' || req.query.fresh === 'true');
    res.setHeader(
      'Cache-Control',
      forcarAtualizacao ? 'no-store' : 's-maxage=300, stale-while-revalidate=600'
    );

    return res.status(200).json(dados);
  } catch (err) {
    const ehTimeout = err && err.name === 'AbortError';
    return res.status(ehTimeout ? 504 : 500).json({
      ok: false,
      error: ehTimeout
        ? 'Tempo limite excedido ao consultar a planilha de tráfego.'
        : 'Erro ao conectar com a planilha de tráfego: ' + String(err?.message || err),
    });
  } finally {
    clearTimeout(timeoutId);
  }
}
