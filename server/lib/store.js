import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { encrypt, decrypt, loadOrCreateKey } from './crypto.js';

const TABLES = [
  "PRAGMA journal_mode = WAL",
  "CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS provider_configs (id TEXT PRIMARY KEY, name TEXT NOT NULL, base_url TEXT NOT NULL, api_key TEXT DEFAULT '', model TEXT DEFAULT '', is_active INTEGER DEFAULT 0, created_at INTEGER)",
  "CREATE TABLE IF NOT EXISTS study_goals (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, domain TEXT, requirements TEXT, level TEXT, status TEXT DEFAULT 'active', created_at INTEGER)",
  "CREATE TABLE IF NOT EXISTS modules (id INTEGER PRIMARY KEY AUTOINCREMENT, goal_id INTEGER NOT NULL, parent_id INTEGER, title TEXT NOT NULL, description TEXT, difficulty TEXT, sort_order INTEGER DEFAULT 0, done INTEGER DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS study_plans (id INTEGER PRIMARY KEY AUTOINCREMENT, goal_id INTEGER NOT NULL, name TEXT, period_days INTEGER DEFAULT 30, daily_minutes INTEGER DEFAULT 60, sources TEXT DEFAULT '[]', start_date TEXT, status TEXT DEFAULT 'active', created_at INTEGER)",
  "CREATE TABLE IF NOT EXISTS plan_items (id INTEGER PRIMARY KEY AUTOINCREMENT, plan_id INTEGER NOT NULL, module_id INTEGER, date TEXT NOT NULL, title TEXT NOT NULL, detail TEXT, minutes INTEGER DEFAULT 60, status TEXT DEFAULT 'todo', sort_order INTEGER DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS resources (id INTEGER PRIMARY KEY AUTOINCREMENT, plan_item_id INTEGER, module_id INTEGER, source TEXT NOT NULL, title TEXT NOT NULL, url TEXT NOT NULL, summary TEXT, score REAL DEFAULT 0, signals TEXT DEFAULT '{}', need_login INTEGER DEFAULT 0, created_at INTEGER)",
  "CREATE TABLE IF NOT EXISTS checkins (id INTEGER PRIMARY KEY AUTOINCREMENT, plan_id INTEGER NOT NULL, date TEXT NOT NULL, time TEXT, note TEXT, created_at INTEGER, UNIQUE(plan_id, date))",
  "CREATE TABLE IF NOT EXISTS weekly_tests (id INTEGER PRIMARY KEY AUTOINCREMENT, plan_id INTEGER NOT NULL, week_index INTEGER NOT NULL, title TEXT, status TEXT DEFAULT 'draft', created_at INTEGER)",
  "CREATE TABLE IF NOT EXISTS test_questions (id INTEGER PRIMARY KEY AUTOINCREMENT, test_id INTEGER NOT NULL, qtype TEXT NOT NULL, stem TEXT NOT NULL, options TEXT DEFAULT '[]', answer TEXT, analysis TEXT, sort_order INTEGER DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS test_attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, test_id INTEGER NOT NULL, answers TEXT DEFAULT '{}', score REAL, feedback TEXT, created_at INTEGER)",
  "CREATE TABLE IF NOT EXISTS mistakes (id INTEGER PRIMARY KEY AUTOINCREMENT, question_id INTEGER NOT NULL, user_answer TEXT, reviewed INTEGER DEFAULT 0, created_at INTEGER)",
  "CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY AUTOINCREMENT, resource_id INTEGER, module_id INTEGER, content TEXT, summary TEXT, created_at INTEGER, updated_at INTEGER)",
  "CREATE TABLE IF NOT EXISTS knowledge_docs (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, source_url TEXT, file_path TEXT, content TEXT, created_at INTEGER)",
  "CREATE TABLE IF NOT EXISTS review_queue (id INTEGER PRIMARY KEY AUTOINCREMENT, module_id INTEGER, question_id INTEGER, item_type TEXT DEFAULT 'module', due_date TEXT NOT NULL, stability REAL DEFAULT 0, difficulty REAL DEFAULT 0, reps INTEGER DEFAULT 0, last_grade INTEGER DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS pomodoro_sessions (id INTEGER PRIMARY KEY AUTOINCREMENT, plan_item_id INTEGER, minutes INTEGER, started_at INTEGER, ended_at INTEGER)",
  "CREATE TABLE IF NOT EXISTS chat_sessions (id INTEGER PRIMARY KEY AUTOINCREMENT, session_type TEXT NOT NULL, goal_id INTEGER, module_id INTEGER, title TEXT, role TEXT DEFAULT '导师', domain TEXT, level TEXT, status TEXT DEFAULT 'active', created_at INTEGER)",
  "CREATE TABLE IF NOT EXISTS chat_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, session_id INTEGER NOT NULL, sender TEXT NOT NULL, content TEXT NOT NULL, created_at INTEGER)"
];

export class Store {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.dbPath = path.join(dataDir, 'study.db');
    this.db = new DatabaseSync(this.dbPath);
    this.db.exec(TABLES.join('; '));
    this.encKey = loadOrCreateKey(dataDir);
  }

  getSetting(key, fallback = null) {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    if (!row) return fallback;
    try { return JSON.parse(row.value); } catch { return row.value; }
  }
  setSetting(key, value) {
    this.db.prepare("INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .run(key, JSON.stringify(value));
  }

  all(sql, ...args) { return this.db.prepare(sql).all(...args); }
  get(sql, ...args) { return this.db.prepare(sql).get(...args); }
  run(sql, ...args) { return this.db.prepare(sql).run(...args); }

  listProviders() {
    return this.all("SELECT * FROM provider_configs ORDER BY is_active DESC, created_at DESC")
      .map(p => ({ ...p, hasKey: !!p.api_key, keyFingerprint: p.api_key ? String(p.api_key).slice(-4) : '', api_key: undefined }));
  }
  saveProvider({ id, name, baseUrl, apiKey, model, isActive }) {
    const existing = this.get("SELECT * FROM provider_configs WHERE id = ?", id);
    let keyStored = existing ? existing.api_key : '';
    if (apiKey !== undefined) keyStored = apiKey === '' ? '' : encrypt(apiKey, this.encKey);
    if (existing) {
      this.run("UPDATE provider_configs SET name=?, base_url=?, api_key=?, model=?, is_active=? WHERE id=?",
        name, baseUrl, keyStored, model ?? existing.model, isActive ?? existing.is_active, id);
    } else {
      this.run("INSERT INTO provider_configs(id, name, base_url, api_key, model, is_active, created_at) VALUES(?,?,?,?,?,?,?)",
        id, name, baseUrl, keyStored, model ?? '', isActive ?? 0, Date.now());
    }
    return this.get("SELECT id, name, base_url, model, is_active FROM provider_configs WHERE id=?", id);
  }
  deleteProvider(id) { this.run("DELETE FROM provider_configs WHERE id=?", id); }
  getProviderDecrypted(id) {
    const p = this.get("SELECT * FROM provider_configs WHERE id=?", id);
    if (!p) return null;
    return { ...p, api_key: decrypt(p.api_key, this.encKey) };
  }
  activeProvider() {
    const p = this.get("SELECT * FROM provider_configs WHERE is_active=1 LIMIT 1");
    if (!p) return null;
    return { ...p, api_key: decrypt(p.api_key, this.encKey) };
  }
  close() { this.db.close(); }
}
