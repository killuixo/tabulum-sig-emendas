// ============================================================================
// api/materiais.js — Proxy seguro da planilha de Materiais de Campanha 2026
//
// GET  : retorna pedidos (sem PII) + estoque/levas (público para o painel)
// POST : exige a mesma senha dos dados sensíveis de Leads (LEADS_ADMIN_PASSWORD)
//          { action: 'login', password }                        -> valida senha
//          { action: 'update_status', password, row, status }   -> altera STATUS (col N)
//
// Variáveis de ambiente na Vercel:
//   - MATERIAIS_SCRIPT_URL   (URL /exec do Web App da planilha de Materiais)
//   - MATERIAIS_SCRIPT_TOKEN (mesmo valor de SHARED_SECRET nas Propriedades do Script)
//   - LEADS_ADMIN_PASSWORD   (mesma senha já usada para destravar leads nominais)
// ============================================================================
import crypto from 'node:crypto';

function senhaIgual(a, b) {
  const ba = Buffer.from(String(a || ''), 'utf8');
  const bb = Buffer.from(String(b || ''), 'utf8');
  if (ba.length === 0 || ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

function normalizarData(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  const parte = s.split(' ')[0].trim();

  const mTypo = parte.match(/^(\d{4})-28-(\d{2})$/);
  if (mTypo) return `${mTypo[1]}-08-${mTypo[2]}`;

  const mIso = parte.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (mIso) return `${mIso[1]}-${mIso[2]}-${mIso[3]}`;

  const mBr = parte.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (mBr) return `${mBr[3]}-${mBr[2]}-${mBr[1]}`;

  return '';
}

function sanitizarDestino(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const idx = s.indexOf(' - ');
  if (idx !== -1) {
    const inicio = s.slice(0, idx).trim();
    const resto = s.slice(idx + 3).trim();
    if (/(?:\bcep\b|\bapto?\b|\bap\.\s*\d|\b(?:rua|av\.?|avenida|rodovia)\b.*\d)/i.test(resto)) {
      return inicio;
    }
  }
  return s;
}

export default async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const url = process.env.MATERIAIS_SCRIPT_URL;
  const token = process.env.MATERIAIS_SCRIPT_TOKEN;

  if (!url || !token) {
    return res.status(503).json({
      erro: 'Variáveis MATERIAIS_SCRIPT_URL ou MATERIAIS_SCRIPT_TOKEN não configuradas na Vercel.',
    });
  }

  // --------------------------------------------------------------------------
  // GET: leitura pública de pedidos (sem PII) e estoque
  // --------------------------------------------------------------------------
  if (req.method === 'GET') {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'tabulum_materiais_ler', token }),
        redirect: 'follow',
      });

      if (!resp.ok) {
        return res.status(502).json({ erro: `Servidor de materiais respondeu HTTP ${resp.status}.` });
      }

      const texto = await resp.text();
      let dados;
      try {
        dados = JSON.parse(texto);
      } catch (e) {
        return res.status(502).json({
          erro: 'Resposta inválida do Apps Script de materiais (confira se publicou como "Nova versão").',
        });
      }

      if (!dados || dados.status === 'error' || dados.erro || dados.error) {
        const msg = String(dados?.erro || dados?.error || dados?.message || 'Erro ao ler materiais.');
        const negado = /autoriz|negad/i.test(msg);
        return res.status(negado ? 401 : 502).json({
          erro: negado
            ? 'O script recusou o token (MATERIAIS_SCRIPT_TOKEN precisa ser igual ao SHARED_SECRET da planilha de Materiais).'
            : msg,
        });
      }

      if (!Array.isArray(dados.pedidos) || !Array.isArray(dados.estoque)) {
        return res.status(502).json({ erro: 'Formato inesperado retornado pela planilha de materiais.' });
      }

      const pedidos = dados.pedidos.map((p) => {
        const stRaw = String(p.status || 'PENDENTE').trim().toUpperCase();
        const status = stRaw === 'ENVIADO' ? 'ENVIADO' : 'PENDENTE';
        return {
          row: Number(p.row) || 0,
          dataPedido: normalizarData(p.dataPedido),
          dataAgendada: normalizarData(p.dataAgendada),
          articulador: String(p.articulador || '').trim(),
          lideranca: String(p.lideranca || '').trim(),
          materiais: String(p.materiais || '').trim(),
          quantidades: String(p.quantidades || '').trim(),
          quantidadesEnviadas: String(p.quantidadesEnviadas || '').trim(),
          modoRecebimento: String(p.modoRecebimento || '').trim(),
          destino: sanitizarDestino(p.destino),
          horarioRetirada: String(p.horarioRetirada || '').trim(),
          status,
          observacoes: String(p.observacoes || '').trim(),
        };
      });

      const levasHeaders = Array.isArray(dados.levasHeaders)
        ? dados.levasHeaders.map((h) => String(h || '').trim()).filter(Boolean)
        : [];

      const estoque = dados.estoque
        .map((item, idx) => {
          const levasLimpo = {};
          if (item.levas && typeof item.levas === 'object') {
            for (const [k, v] of Object.entries(item.levas)) {
              const key = String(k || '').trim();
              if (key) levasLimpo[key] = Math.max(0, Number(v) || 0);
            }
          }
          return {
            id: String(item.id || `item_${idx + 1}`),
            nome: String(item.nome || '').trim(),
            totalAdquirido: Math.max(0, Number(item.totalAdquirido) || 0),
            disponivel: Math.max(0, Number(item.disponivel) || 0),
            levas: levasLimpo,
          };
        })
        .filter((item) => item.nome);

      const totalEnviados = pedidos.filter((p) => p.status === 'ENVIADO').length;
      const totalPendentes = pedidos.length - totalEnviados;

      const semCache = req.query && req.query.teste === '1';
      res.setHeader(
        'Cache-Control',
        semCache ? 'no-store' : 'public, s-maxage=300, stale-while-revalidate=3600'
      );

      return res.status(200).json({
        atualizadoEm: dados.atualizadoEm || new Date().toISOString(),
        totalPedidos: pedidos.length,
        totalEnviados,
        totalPendentes,
        levasHeaders,
        estoque,
        pedidos,
      });
    } catch (err) {
      return res.status(502).json({ erro: `Falha ao consultar planilha de materiais: ${err.message}` });
    }
  }

  // --------------------------------------------------------------------------
  // POST: alteração de STATUS protegida por LEADS_ADMIN_PASSWORD
  // --------------------------------------------------------------------------
  if (req.method === 'POST') {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');

    const adminPass = process.env.LEADS_ADMIN_PASSWORD;
    if (!adminPass) {
      return res.status(500).json({
        erro: 'Variável LEADS_ADMIN_PASSWORD não configurada na Vercel.',
      });
    }

    let body;
    try {
      body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    } catch (e) {
      return res.status(400).json({ erro: 'Pedido inválido.' });
    }

    if (!senhaIgual(body.password, adminPass)) {
      await esperar(1000);
      return res.status(401).json({ erro: 'Senha incorreta.' });
    }

    // Ação 1: apenas conferir a senha para liberar o modo de edição de status
    if (body.action === 'login') {
      return res.status(200).json({ ok: true });
    }

    // Ação 2: alterar STATUS de um pedido na coluna N
    if (body.action === 'update_status') {
      const row = parseInt(body.row, 10);
      const status = String(body.status || '').trim().toUpperCase();

      if (!Number.isInteger(row) || row < 2) {
        return res.status(400).json({ erro: 'Número de linha do pedido inválido.' });
      }
      if (status !== 'ENVIADO' && status !== 'PENDENTE') {
        return res.status(400).json({ erro: 'Status inválido. Use ENVIADO ou PENDENTE.' });
      }

      try {
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'tabulum_materiais_status',
            token,
            row,
            status,
          }),
          redirect: 'follow',
        });

        if (!resp.ok) {
          return res.status(502).json({ erro: `Planilha respondeu HTTP ${resp.status} ao atualizar status.` });
        }

        const texto = await resp.text();
        let dados;
        try {
          dados = JSON.parse(texto);
        } catch (e) {
          return res.status(502).json({ erro: 'Resposta inválida do Apps Script ao gravar status.' });
        }

        if (!dados || dados.status !== 'success') {
          const msg = String(dados?.erro || dados?.message || 'Erro ao atualizar status na planilha.');
          return res.status(/autoriz|negad/i.test(msg) ? 401 : 502).json({ erro: msg });
        }

        return res.status(200).json({
          ok: true,
          row,
          status: dados.statusAtualizado || status,
        });
      } catch (err) {
        return res.status(502).json({ erro: `Falha ao atualizar status na planilha: ${err.message}` });
      }
    }

    return res.status(400).json({ erro: 'Ação não permitida.' });
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ erro: 'Método não permitido' });
}
