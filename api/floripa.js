// ============================================================================
// api/floripa.js — Proxy seguro dos dados eleitorais e malha de Florianópolis
// Reutiliza ELEITORAL_SCRIPT_URL e ELEITORAL_SCRIPT_TOKEN já configurados na Vercel.
//
// Rotas:
//   GET /api/floripa          -> votos das 6 eleições nos 56 bairros REPLAN + 181 colégios
//   GET /api/floripa?malha=1  -> contorno oficial de Florianópolis (IBGE 4205407) em GeoJSON
// ============================================================================

const SCRIPT_URL = process.env.ELEITORAL_SCRIPT_URL;
const SCRIPT_TOKEN = process.env.ELEITORAL_SCRIPT_TOKEN;
const IBGE_FLN_URL =
  'https://servicodados.ibge.gov.br/api/v3/malhas/municipios/4205407?formato=application/vnd.geo+json&qualidade=maxima';

export default async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ erro: 'Método não permitido' });
  }

  // Modo 1: contorno geográfico oficial de Florianópolis (Ilha + Continente)
  if (req.query && req.query.malha === '1') {
    try {
      const resp = await fetch(IBGE_FLN_URL, {
        headers: { Accept: 'application/vnd.geo+json, application/json' },
      });
      if (!resp.ok) {
        return res.status(502).json({ erro: `IBGE respondeu HTTP ${resp.status}` });
      }
      const geo = await resp.json();
      res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
      return res.status(200).json(geo);
    } catch (err) {
      return res.status(502).json({ erro: `Falha ao buscar contorno no IBGE: ${err.message}` });
    }
  }

  // Modo 2: dados eleitorais de Florianópolis (56 bairros REPLAN + colégios)
  if (!SCRIPT_URL || !SCRIPT_TOKEN) {
    return res.status(503).json({
      erro: 'Variáveis ELEITORAL_SCRIPT_URL ou ELEITORAL_SCRIPT_TOKEN não configuradas na Vercel.',
    });
  }

  try {
    const resp = await fetch(SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'floripa', token: SCRIPT_TOKEN }),
      redirect: 'follow',
    });

    if (!resp.ok) {
      return res.status(502).json({ erro: `Script eleitoral respondeu HTTP ${resp.status}` });
    }

    const texto = await resp.text();
    let dados;
    try {
      dados = JSON.parse(texto);
    } catch (e) {
      return res.status(502).json({
        erro: 'Resposta inválida do Apps Script (confira se publicou como "Nova versão").',
      });
    }

    if (!dados || dados.status !== 'sucesso') {
      const msg = (dados && dados.mensagem) || 'Erro ao ler dados de Florianópolis';
      return res.status(/negado/i.test(msg) ? 401 : 502).json({ erro: msg });
    }

    if (!Array.isArray(dados.bairros)) {
      return res.status(502).json({ erro: 'Formato inesperado retornado pelo Apps Script.' });
    }

    const semCache = req.query && req.query.teste === '1';
    res.setHeader('Cache-Control', semCache ? 'no-store' : 'public, s-maxage=300, stale-while-revalidate=3600');

    return res.status(200).json({
      atualizadoEm: dados.atualizadoEm || new Date().toISOString(),
      eleicoes: Array.isArray(dados.eleicoes) ? dados.eleicoes : [],
      bairros: dados.bairros,
      colegios: Array.isArray(dados.colegios) ? dados.colegios : [],
    });
  } catch (err) {
    return res.status(502).json({ erro: `Falha ao consultar dados de Florianópolis: ${err.message}` });
  }
}
