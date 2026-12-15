// finish-p8: THE HARD LINE and the proposed table. No schema change: the StudioPublication table is a PROPOSAL in
// docs/PENDING-SQL.md §5, not in prisma/schema.prisma and not a file in prisma/pending/ (which `cli.ts apply` and db-guard
// would apply). The proposed SQL matches what the adapter reads and writes, and the registry line the owner's PR adds covers
// every person column the data-rights guard will find in it.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { personTables, scanPendingSql, stripSqlComments } from '@/tests/helpers/schemaScan';
import { PUBLICATION_COLUMNS, PUBLICATION_TABLE } from './publicationStore';

const ROOT = join(__dirname, '..', '..');
const DOC = readFileSync(join(ROOT, 'docs/PENDING-SQL.md'), 'utf8');
const section = DOC.slice(DOC.indexOf('## 5. Proposed: `StudioPublication`'));
const SQL = /```sql\n([\s\S]*?)```/.exec(section)?.[1] ?? '';

describe('no schema change', () => {
  it('the table is in neither prisma/schema.prisma nor prisma/pending/ (creating it is the owner’s call)', () => {
    expect(readFileSync(join(ROOT, 'prisma/schema.prisma'), 'utf8')).not.toContain(PUBLICATION_TABLE);
    for (const f of readdirSync(join(ROOT, 'prisma/pending'))) {
      expect(readFileSync(join(ROOT, 'prisma/pending', f), 'utf8'), f).not.toContain(PUBLICATION_TABLE);
    }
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
  it('the registry line the owner’s PR adds classifies every person column the data-rights guard will find', () => {
    const persons = personTables(scanPendingSql(SQL, 'proposed')).find((t) => t.table === PUBLICATION_TABLE);
    expect([...(persons?.personColumns ?? [])].sort()).toEqual(['changedBy', 'publishedBy']);
    const line = /`StudioPublication: \{ subjects: \[(.*)\] \},`/.exec(section)?.[1] ?? '';
    const cols = [...line.matchAll(/col: '(\w+)'/g)].map((m) => m[1]).sort();
    expect(cols).toEqual(['changedBy', 'publishedBy']);
    expect(line).toMatch(/erase: 'nullify'/);
  });
});
