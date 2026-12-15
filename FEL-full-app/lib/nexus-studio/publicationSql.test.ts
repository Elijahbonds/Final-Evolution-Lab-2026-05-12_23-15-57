// finish-p8: THE HARD LINE and the table. No schema change: StudioPublication is raw SQL, never a model in
// prisma/schema.prisma (a client regen is the deploy trap in CLAUDE.md). Until the owner approved it (2026-12-15, chat) it
// lived only in docs/PENDING-SQL.md §5; on approval it was saved verbatim as prisma/pending/2026-12-15-studio-publication.sql
// for the owner to apply with scripts/pending-sql/cli.ts. The SQL matches what the adapter reads and writes, the file equals the
// reviewed block statement for statement, and the registry line covers every person column the data-rights guard finds in it.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { personTables, scanPendingSql, stripSqlComments } from '@/tests/helpers/schemaScan';
import { PUBLICATION_COLUMNS, PUBLICATION_TABLE } from './publicationStore';

const ROOT = join(__dirname, '..', '..');
const DOC = readFileSync(join(ROOT, 'docs/PENDING-SQL.md'), 'utf8');
const section = DOC.slice(DOC.indexOf('## 5. `StudioPublication`'));
const PENDING_FILE = '2026-12-15-studio-publication.sql';
const stmtsOf = (sql: string) => stripSqlComments(sql).split(';').map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
const SQL = /```sql\n([\s\S]*?)```/.exec(section)?.[1] ?? '';

describe('no schema change', () => {
  it('the table is not in prisma/schema.prisma (raw SQL; no model, no client regen)', () => {
    expect(SQL.length).toBeGreaterThan(0);
    expect(readFileSync(join(ROOT, 'prisma/schema.prisma'), 'utf8')).not.toContain(PUBLICATION_TABLE);
  });
  it('the doc marks it approved-awaiting-apply, and exactly one pending file creates it: the reviewed block, statement for statement', () => {
    expect(section).toMatch(/^## 5\. `StudioPublication`[^\n]*APPROVED, AWAITING APPLY/);
    const makers = readdirSync(join(ROOT, 'prisma/pending')).filter((f) => f.endsWith('.sql') && readFileSync(join(ROOT, 'prisma/pending', f), 'utf8').includes(`CREATE TABLE "${PUBLICATION_TABLE}"`));
    expect(makers).toEqual([PENDING_FILE]);
    expect(stmtsOf(readFileSync(join(ROOT, 'prisma/pending', PENDING_FILE), 'utf8'))).toEqual(stmtsOf(SQL));
  });
  it('the adapter names no Prisma model for it (it compiles and runs with the table missing)', () => {
    const src = readFileSync(join(ROOT, 'lib/nexus-studio/publicationStore.ts'), 'utf8');
    expect(src).not.toMatch(/\.studioPublication\b/);
    expect(src).not.toMatch(/from '@\/lib\/generated\/prisma'/);
  });
});

describe('the proposed SQL (docs/PENDING-SQL.md §5.2)', () => {
  it('creates exactly the columns the adapter uses, additively', () => {
    expect(SQL).toContain('CREATE TABLE "StudioPublication"');
    const scan = scanPendingSql(SQL, 'proposed');
    expect([...scan.get(PUBLICATION_TABLE)!.columns]).toEqual([...PUBLICATION_COLUMNS]);
    // every statement creates something or adds a constraint to the new table: nothing existing is changed or dropped
    const stmts = stripSqlComments(SQL).split(';').map((x) => x.trim()).filter(Boolean);
    expect(stmts.length).toBe(6);
    for (const st of stmts) expect(st, st.slice(0, 60)).toMatch(/^(CREATE (UNIQUE )?(TABLE|INDEX) "StudioPublication|ALTER TABLE "StudioPublication" ADD CONSTRAINT "StudioPublication_\w+" FOREIGN KEY)/);
    // one live version per venue, held by the database itself
    expect(SQL).toMatch(/CREATE UNIQUE INDEX "StudioPublication_one_live_key" ON "StudioPublication"\("mode", "venueId"\) WHERE "status" = 'live'/);
  });
  it('the registry line (in the doc and in lib/data-rights/registry.ts) classifies every person column the data-rights guard will find', () => {
    const persons = personTables(scanPendingSql(SQL, 'proposed')).find((t) => t.table === PUBLICATION_TABLE);
    expect([...(persons?.personColumns ?? [])].sort()).toEqual(['changedBy', 'publishedBy']);
    const line = /`StudioPublication: \{ subjects: \[(.*)\] \},`/.exec(section)?.[1] ?? '';
    const cols = [...line.matchAll(/col: '(\w+)'/g)].map((m) => m[1]).sort();
    expect(cols).toEqual(['changedBy', 'publishedBy']);
    expect(line).toMatch(/erase: 'nullify'/);
    expect(readFileSync(join(ROOT, 'lib/data-rights/registry.ts'), 'utf8')).toContain(`StudioPublication: { subjects: [${line}] },`);
  });
});
