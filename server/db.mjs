import {DatabaseSync} from 'node:sqlite'
import {mkdirSync} from 'node:fs'
import {dirname,resolve} from 'node:path'

export const defaultPath=()=>resolve(process.env.RF_DB_PATH||'.local/rockfield.sqlite')
export const now=()=>new Date().toISOString()
export class ApiError extends Error {
  constructor(status,message){super(message);this.status=status}
}
export function check(value,status=422,message) {
  if(!value) throw new ApiError(status,message||({
    400:'Chybná žádost',401:'Neplatné přihlášení nebo kód',403:'Akce nepovolena',
    404:'Nenalezeno',409:'Verze se změnila nebo záznam již existuje',
    413:'Příliš velká data',422:'Neplatné údaje',429:'Příliš mnoho pokusů'
  })[status])
}
export const text=(x,max=2000)=>typeof x==='string' && x.length<=max && !!x.trim()
export const object=x=>x!==null && typeof x==='object' && !Array.isArray(x)
export function openDB(path=defaultPath()) {
  mkdirSync(dirname(path),{recursive:true})
  const sql=new DatabaseSync(path,{timeout:3000})
  sql.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA secure_delete=ON;
    CREATE TABLE IF NOT EXISTS accounts (
      username TEXT PRIMARY KEY, role TEXT NOT NULL, areaId TEXT, salt TEXT, hash BLOB,
      otpHash BLOB, otpUntil INTEGER
    );
    CREATE TABLE IF NOT EXISTS definitions (
      id TEXT NOT NULL, revision INTEGER NOT NULL, data TEXT, PRIMARY KEY(id,revision)
    );
    CREATE TABLE IF NOT EXISTS definition_delegates (
      username TEXT PRIMARY KEY REFERENCES accounts ON DELETE CASCADE, areaId TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS field_previews (
      username TEXT PRIMARY KEY REFERENCES accounts ON DELETE CASCADE,
      stamp TEXT NOT NULL, fingerprint TEXT NOT NULL, expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS conversion_batches (
      stamp TEXT PRIMARY KEY, username TEXT NOT NULL REFERENCES accounts ON DELETE CASCADE,
      fingerprint TEXT NOT NULL, expires INTEGER NOT NULL, confirmed TEXT, ids TEXT
    );
    CREATE TRIGGER IF NOT EXISTS revoke_batch_preview AFTER UPDATE OF role,areaId ON accounts
      BEGIN DELETE FROM conversion_batches WHERE username=OLD.username AND ids IS NULL; END;
    CREATE TRIGGER IF NOT EXISTS revoke_field_preview AFTER UPDATE OF role,areaId ON accounts
      BEGIN DELETE FROM field_previews WHERE username=OLD.username; END;
    CREATE TRIGGER IF NOT EXISTS revoke_field_delegation AFTER UPDATE OF role,areaId ON accounts
      BEGIN DELETE FROM definition_delegates WHERE username=OLD.username; END;
    CREATE TABLE IF NOT EXISTS field_access (
      username TEXT PRIMARY KEY REFERENCES accounts ON DELETE CASCADE,
      role TEXT NOT NULL, areaId TEXT NOT NULL, revision INTEGER NOT NULL, policy TEXT
    );
    CREATE TABLE IF NOT EXISTS role_limits (
      username TEXT PRIMARY KEY REFERENCES accounts ON DELETE CASCADE,
      expiresAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS authenticators (
      username TEXT PRIMARY KEY REFERENCES accounts ON DELETE CASCADE,
      secret BLOB NOT NULL, used INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id BLOB PRIMARY KEY, username TEXT REFERENCES accounts ON DELETE CASCADE,
      idle INTEGER, expires INTEGER
    );
    CREATE TABLE IF NOT EXISTS journals (
      username TEXT PRIMARY KEY REFERENCES accounts ON DELETE CASCADE,
      version INTEGER NOT NULL, entries TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS polls (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS report_owners (
      id TEXT PRIMARY KEY REFERENCES reports ON DELETE CASCADE,
      username TEXT NOT NULL REFERENCES accounts ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS report_subjects (
      username TEXT PRIMARY KEY REFERENCES accounts ON DELETE CASCADE, subject TEXT NOT NULL UNIQUE
    );
    CREATE TABLE IF NOT EXISTS report_photo_uses (
      subject TEXT REFERENCES report_subjects(subject) ON DELETE CASCADE,
      reference BLOB NOT NULL, PRIMARY KEY(subject,reference)
    );
    CREATE TABLE IF NOT EXISTS report_photos (
      id TEXT PRIMARY KEY REFERENCES report_owners ON DELETE CASCADE, width INTEGER NOT NULL,
      height INTEGER NOT NULL, pixels BLOB NOT NULL, proof TEXT NOT NULL, expires INTEGER NOT NULL,
      consentAt TEXT NOT NULL, reader TEXT
    );
    CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, data TEXT NOT NULL, archived INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS drafts (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS changes (version INTEGER, id TEXT, PRIMARY KEY(version,id));
    CREATE TABLE IF NOT EXISTS release (singleton INTEGER PRIMARY KEY CHECK(singleton=1),version INTEGER);
    CREATE TABLE IF NOT EXISTS distribution (
      singleton INTEGER PRIMARY KEY CHECK(singleton=1), paused INTEGER NOT NULL, revoked INTEGER NOT NULL
    );
    INSERT OR IGNORE INTO distribution VALUES(1,0,0);
    CREATE TABLE IF NOT EXISTS package_holds (start INTEGER PRIMARY KEY,end INTEGER);
    CREATE TABLE IF NOT EXISTS merge_cases (
      id TEXT PRIMARY KEY, version INTEGER NOT NULL, source TEXT NOT NULL, target TEXT NOT NULL,
      revision INTEGER NOT NULL, status TEXT NOT NULL, author TEXT NOT NULL, reviewer TEXT,
      fingerprint TEXT NOT NULL, grantHash TEXT, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS collection_revisions (
      id INTEGER NOT NULL, revision INTEGER NOT NULL, version INTEGER NOT NULL,
      selection TEXT, ids TEXT NOT NULL, approvalHash TEXT, PRIMARY KEY(id,revision)
    );
    CREATE TABLE IF NOT EXISTS regional_packages (
      id TEXT PRIMARY KEY, version INTEGER NOT NULL, selection TEXT NOT NULL,
      prepared TEXT NOT NULL, hash TEXT NOT NULL, approvalHash TEXT NOT NULL,
      reviewAt TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('prepared','issued','revoked'))
    );
    CREATE TABLE IF NOT EXISTS imports (batch TEXT PRIMARY KEY, fingerprint TEXT, ids TEXT);
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY,at TEXT,actor TEXT,action TEXT,target TEXT,reason TEXT
    );
  `)
  return {
    one:(s,...p)=>sql.prepare(s).get(...p),
    all:(s,...p)=>sql.prepare(s).all(...p),
    run:(s,...p)=>sql.prepare(s).run(...p),
    audit:(actor,action,target='',reason='')=>sql.prepare('INSERT INTO events(at,actor,action,target,reason) VALUES(?,?,?,?,?)').run(now(),actor,action,target,reason),
    tx(fn) {
      sql.exec('BEGIN IMMEDIATE')
      try {const value=fn(); sql.exec('COMMIT'); return value}
      catch(e){sql.exec('ROLLBACK');throw e}
    },
    close:()=>sql.close()
  }
}
