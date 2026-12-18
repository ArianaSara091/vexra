import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import initSqlJs from 'sql.js';

// Use an isolated temporary database. Never touch the developer's or production database.
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vexra-db-migration-'));
const databasePath = path.join(tempDir, 'vexra.db');
process.env.DB_PATH = databasePath;

const { db, initDatabase } = await import('../backend/db');

test('sessions.last_seen_at migration preserves existing sessions and is repeatable', async () => {
  try {
    await initDatabase();

    const now = new Date().toISOString();
    db.prepare(
      'INSERT INTO users (id, username, email, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run('migration-user', 'migration-user', 'migration@example.invalid', 'test-hash', now, now);
    db.prepare(
      'INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run('migration-session', 'migration-user', 'test-token-hash', new Date(Date.now() + 86400000).toISOString(), now);

    const before = db.prepare('SELECT id, user_id FROM sessions WHERE id = ?').get('migration-session');
    assert.ok(before, 'fixture session should exist before migration');

    // Simulate a database created by the previous application version.
    db.close();
    const SQL = await initSqlJs();
    const legacyDatabase = new SQL.Database(new Uint8Array(fs.readFileSync(databasePath)));
    legacyDatabase.exec('ALTER TABLE sessions DROP COLUMN last_seen_at;');
    legacyDatabase.exec('ALTER TABLE profiles DROP COLUMN avatar_decoration_url;');
    legacyDatabase.exec('ALTER TABLE avatar_decoration_catalog DROP COLUMN collection_name;');
    legacyDatabase.exec('ALTER TABLE avatar_decoration_catalog DROP COLUMN collection_description;');
    legacyDatabase.exec('ALTER TABLE avatar_decoration_catalog DROP COLUMN collection_badge;');
    legacyDatabase.exec('ALTER TABLE avatar_decoration_catalog DROP COLUMN collection_background;');
    legacyDatabase.exec('DROP TABLE IF EXISTS user_avatar_decorations;');
    legacyDatabase.exec('DROP TABLE IF EXISTS avatar_decoration_catalog;');
    fs.writeFileSync(databasePath, Buffer.from(legacyDatabase.export()));
    legacyDatabase.close();

    await initDatabase();
    const migrated = db.prepare(
      'SELECT id, user_id, last_seen_at FROM sessions WHERE id = ?'
    ).get('migration-session') as { id: string; user_id: string; last_seen_at: string } | undefined;

    assert.deepEqual(migrated, {
      id: 'migration-session',
      user_id: 'migration-user',
      last_seen_at: '',
    });

    // A second restart must not duplicate or damage the migrated column or session.
    db.close();
    await initDatabase();
    const repeated = db.prepare(
      'SELECT id, user_id, last_seen_at FROM sessions WHERE id = ?'
    ).get('migration-session') as { id: string; user_id: string; last_seen_at: string } | undefined;
    assert.deepEqual(repeated, migrated);
    const columns = db.prepare('PRAGMA table_info(sessions)').all() as Array<{ name: string }>;
    assert.equal(columns.filter((column) => column.name === 'last_seen_at').length, 1);

    const profileColumns = db.prepare('PRAGMA table_info(profiles)').all() as Array<{ name: string }>;
    assert.equal(profileColumns.filter((column) => column.name === 'avatar_decoration_url').length, 1);
    const decorationTables = db.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('avatar_decoration_catalog', 'user_avatar_decorations') ORDER BY name"
    ).all() as Array<{ name: string }>;
    assert.deepEqual(decorationTables.map((table) => table.name), ['avatar_decoration_catalog', 'user_avatar_decorations']);
    const collectionColumns = db.prepare('PRAGMA table_info(avatar_decoration_catalog)').all() as Array<{ name: string }>;
    for (const column of ['collection_name', 'collection_description', 'collection_badge', 'collection_background']) {
      assert.equal(collectionColumns.filter((item) => item.name === column).length, 1);
    }
  } finally {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
