// ============================================================================
// api/emendas.js — Proxy seguro da planilha de Emendas
//
// GET  : devolve as emendas (como antes)
// POST : exige a senha de administrador, verificada AQUI no servidor
//          { action: 'login',  password }          -> confere a senha
//          { action: 'update', password, data }    -> grava uma emenda
//
// Variáveis de ambiente na Vercel:
//   - GOOGLE_SCRIPT_URL          (já existe)
//   - EMENDAS_ADMIN_PASSWORD     (NOVA — a senha de administrador)
//   - EMENDAS_SCRIPT_TOKEN       (opcional — se o Apps Script passar a exigir token)
// ============================================================================
import crypto from 'node:crypto';

function senhaIgual(a, b) {
  const ba = Buffer.from(String(a || ''), 'utf8');
  const bb = Buffer.from(String(b || ''), 'utf8');
  if (ba.length === 0 || ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

export default async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const SCRIPT_URL = process.env.GOOGLE_SCRIPT_URL;
  const ADMIN_PASS = process.env.EMENDAS_ADMIN_PASSWORD;
  const SCRIPT_TOKEN = process.env.EMENDAS_SCRIPT_TOKEN;

  if (!SCRIPT_URL) {
    return res.status(500).json({ error: 'Configuração de backend ausente' });
  }

  // --------------------------------------------------------------------------
  // GET — leitura (comportamento igual ao anterior)
  // --------------------------------------------------------------------------
  if (req.method === 'GET') {
    try {
      const response = await fetch(SCRIPT_URL, { method: 'GET', redirect: 'follow' });
      if (!response.ok) {
        return res.status(502).json({ error: 'A planilha respondeu com erro' });
      }
      const data = await response.json();
      return res.status(200).json(data);
    } catch (error) {
      return res.status(502).json({ error: 'Erro de comunicação com a planilha' });
    }
  }

  // --------------------------------------------------------------------------
  // POST — só com senha de administrador
  // --------------------------------------------------------------------------
  if (req.method === 'POST') {
    res.setHeader('Cache-Control', 'no-store');

    if (!ADMIN_PASS) {
      return res.status(500).json({
        error: 'Variável EMENDAS_ADMIN_PASSWORD não configurada na Vercel.',
      });
    }

    let body;
    try {
      body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    } catch (e) {
      return res.status(400).json({ error: 'Pedido inválido.' });
    }

    // Confere a senha. Se errar, espera um pouco (dificulta adivinhar por tentativa).
    if (!senhaIgual(body.password, ADMIN_PASS)) {
      await esperar(1000);
      return res.status(401).json({ error: 'Senha incorreta.' });
    }

    // Ação 1: só conferir a senha (usada na tela de login)
    if (body.action === 'login') {
      return res.status(200).json({ ok: true });
    }

    // Ação 2: gravar uma emenda
    if (body.action === 'update') {
      const emenda = body.data;
      const valido =
        emenda &&
        typeof emenda === 'object' &&
        !Array.isArray(emenda) &&
        emenda['NÚMERO DA EMENDA'] &&
        JSON.stringify(emenda).length < 50000;

      if (!valido) {
        return res.status(400).json({ error: 'Dados da emenda inválidos.' });
      }

      try {
        const payload = { action: 'update', data: emenda };
        if (SCRIPT_TOKEN) payload.token = SCRIPT_TOKEN;

        const response = await fetch(SCRIPT_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          redirect: 'follow',
        });
        if (!response.ok) {
          return res.status(502).json({ error: 'A planilha respondeu com erro ao gravar' });
        }
        const data = await response.json();
        return res.status(200).json(data);
      } catch (error) {
        return res.status(502).json({ error: 'Erro de comunicação com a planilha' });
      }
    }

    // Qualquer outra ação é recusada
    return res.status(400).json({ error: 'Ação não permitida.' });
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'Método não permitido' });
}
