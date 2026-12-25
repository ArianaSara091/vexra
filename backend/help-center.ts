import crypto from 'crypto';
import { Router, Request, Response, NextFunction } from 'express';
import { db } from './db';
import { config } from './config';
import { hashOpaqueToken, verifySessionJwt } from './security';

type HelpRequest = Request & { helpAdmin?: { id: string; username: string } };

function cookies(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  for (const part of (header || '').split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    try { result[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim()); }
    catch { result[part.slice(0, index).trim()] = part.slice(index + 1).trim(); }
  }
  return result;
}

function requireHelpAdmin(req: HelpRequest, res: Response, next: NextFunction) {
  const bearer = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7).trim() : '';
  if (!bearer && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('x-requested-with') !== 'vexra-client') {\n    res.status(403).json({ error: 'Origin verification failed.' }); return;\n  }\n  const token = bearer || cookies(req.headers.cookie).vexra_session || '';
  const payload = token ? verifySessionJwt(token) : null;
  if (!payload) { res.status(401).json({ error: 'Authentication required.' }); return; }
  const session = db.prepare(
    `SELECT u.id, u.username FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id = ? AND s.token_hash = ? AND s.expires_at > ? AND u.account_status = 'active'`
  ).get(payload.sid, hashOpaqueToken(token), new Date().toISOString()) as { id: string; username: string } | undefined;
  if (!session || !config.ownerUserIds.includes(session.id) ||
      !db.prepare("SELECT 1 FROM user_badges WHERE user_id = ? AND badge_id = 'owner' LIMIT 1").get(session.id)) {
    res.status(403).json({ error: 'VEXRA Owner access required.' }); return;
  }
  req.helpAdmin = session;
  next();
}

function safeArticle(row: any) {
  return {
    id: row.id, slug: row.slug, title: row.title, summary: row.summary,
    category: row.category, content: row.content, featured: Boolean(row.featured),
    published: Boolean(row.published), updatedAt: row.updated_at,
  };
}

export function createHelpCenterRouter() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS help_articles (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE COLLATE NOCASE,
      title TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Getting started',
      content TEXT NOT NULL DEFAULT '',
      featured INTEGER NOT NULL DEFAULT 0,
      published INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_help_articles_public ON help_articles(published, featured, updated_at DESC);
  `);

  const router = Router();
  router.get('/articles', (_req, res) => {
    const rows = db.prepare(
      'SELECT * FROM help_articles WHERE published = 1 ORDER BY featured DESC, category ASC, title ASC'
    ).all();
    res.json({ articles: rows.map(safeArticle) });
  });
  router.get('/articles/:slug', (req, res) => {
    const row = db.prepare('SELECT * FROM help_articles WHERE slug = ? AND published = 1').get(req.params.slug);
    if (!row) { res.status(404).json({ error: 'Article not found.' }); return; }
    res.json({ article: safeArticle(row) });
  });
  router.get('/admin/articles', requireHelpAdmin, (_req, res) => {
    const rows = db.prepare('SELECT * FROM help_articles ORDER BY updated_at DESC').all();
    res.json({ articles: rows.map(safeArticle) });
  });
  router.post('/admin/articles', requireHelpAdmin, (req: HelpRequest, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const slug = typeof req.body?.slug === 'string' ? req.body.slug.trim().toLowerCase() : '';
    const summary = typeof req.body?.summary === 'string' ? req.body.summary.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'Getting started';
    const content = typeof req.body?.content === 'string' ? req.body.content : '';
    const featured = req.body?.featured === true;
    const published = req.body?.published === true;
    if (title.length < 3 || title.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
        summary.length > 240 || category.length < 2 || category.length > 60 || content.length > 30000) {
      res.status(400).json({ error: 'Check the title, slug, summary, category and article length.' }); return;
    }
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    try {
      db.prepare(`INSERT INTO help_articles (id, slug, title, summary, category, content, featured, published, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(id, slug, title, summary, category, content, featured, published, now, now);
      const row = db.prepare('SELECT * FROM help_articles WHERE id = ?').get(id);
      res.status(201).json({ article: safeArticle(row) });
    } catch (error) {
      res.status(409).json({ error: 'That article slug already exists.' });
    }
  });
  router.put('/admin/articles/:id', requireHelpAdmin, (req, res) => {
    const existing = db.prepare('SELECT id FROM help_articles WHERE id = ?').get(req.params.id);
    if (!existing) { res.status(404).json({ error: 'Article not found.' }); return; }
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const slug = typeof req.body?.slug === 'string' ? req.body.slug.trim().toLowerCase() : '';
    const summary = typeof req.body?.summary === 'string' ? req.body.summary.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'Getting started';
    const content = typeof req.body?.content === 'string' ? req.body.content : '';
    if (title.length < 3 || title.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
        summary.length > 240 || category.length < 2 || category.length > 60 || content.length > 30000) {
      res.status(400).json({ error: 'Check the title, slug, summary, category and article length.' }); return;
    }
    try {
      db.prepare(`UPDATE help_articles SET slug = ?, title = ?, summary = ?, category = ?, content = ?,
        featured = ?, published = ?, updated_at = ? WHERE id = ?`)
        .run(slug, title, summary, category, content, req.body?.featured === true, req.body?.published === true, new Date().toISOString(), req.params.id);
      const row = db.prepare('SELECT * FROM help_articles WHERE id = ?').get(req.params.id);
      res.json({ article: safeArticle(row) });
    } catch {
      res.status(409).json({ error: 'That article slug already exists.' });
    }
  });
  router.delete('/admin/articles/:id', requireHelpAdmin, (req, res) => {
    const result = db.prepare('DELETE FROM help_articles WHERE id = ?').run(req.params.id);
    if (!result.changes) { res.status(404).json({ error: 'Article not found.' }); return; }
    res.json({ success: true });
  });
  return router;
}
