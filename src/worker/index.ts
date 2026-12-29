import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { signed, shortages } from '../shared/calc.ts';
import { cleanName, sameName } from '../shared/names.ts';
import { ACTION_NAMES, ACTIONS, API_VERSION, DEPTS, PAPER_KINDS, PAPER_STATES } from '../shared/types.ts';
import type { Action, Dept, DeptData, Entry, Paper, Staff, Visit } from '../shared/types.ts';
import { login, logout, requireLogin } from './auth.ts';
import type { AppContext, Env } from './auth.ts';

const app = new Hono<{ Bindings: Env }>();

const text = (max = 2000) => z.string().trim().max(max).default('');
const id = z.number().int().positive();
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày không hợp lệ.')
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
  }, 'Ngày không hợp lệ.');
const code = z.string().trim().min(1, 'Chưa nhập mã.').max(60);
const name = z.string().trim().min(1, 'Chưa nhập tên.').max(300);
const qty = z.number().int().min(1, 'Số lượng phải lớn hơn 0.').max(100000);

const projectBody = z.object({
  stt: z.number('STT phải là số.').int('STT phải là số nguyên.').min(1, 'STT phải từ 1 trở lên.').max(99999, 'STT quá lớn.').nullable().default(null),
  code,
  name,
  address: text(),
  contract_no: text(200),
  contract_date: text(200),
  end_date: text(200),
  manager: text(200),
  status: text(100),
  contract_machines: text(),
  doc_note: text(),
  note: text(),
  acct_note: text(),
});
const typeBody = z.object({ code, name, note: text() });
const papersField = z
  .array(z.object({ kind: z.enum(PAPER_KINDS), state: z.enum(PAPER_STATES), date: isoDate.or(z.literal('')), note: text() }))
  .refine((all) => new Set(all.map((p) => p.kind)).size === all.length, 'Mỗi loại giấy tờ chỉ ghi một lần.')
  .refine((all) => all.every((p) => p.state !== 'Đã nhận' || p.date), 'Chọn ngày nhận cho giấy tờ đã nhận.')
  // Ngày chỉ có nghĩa khi đã nhận; loại không ghi gì thì không lưu.
  .transform((all): Paper[] => all.map((p) => (p.state === 'Đã nhận' ? p : { ...p, date: '' })).filter((p) => p.state || p.note));
const entryFields = z.object({
  papers: papersField.default([]),
  date: isoDate,
  project_id: id.nullable(),
  place: text(200),
  person: text(200),
  note: text(),
  force: z.boolean().default(false),
});
const line = z.object({
  type_id: id,
  action: z.enum(ACTION_NAMES as [Action, ...Action[]]),
  qty,
  serial: text(200),
});
// Đổi máy có hai bộ giấy tờ khác nhau nên từng dòng có thể mang bộ riêng, không có thì dùng bộ chung.
const journalLine = line.extend({ papers: papersField.optional() });
const journalCreate = entryFields.extend({ lines: z.array(journalLine).min(1, 'Chưa chọn loại máy.').max(100) });
const journalUpdate = entryFields.extend(line.shape);
const amount = z.number().int().min(0).max(100000).nullable().default(null);
const staffBody = z
  .object({
    name: z.string().max(200).transform(cleanName).refine(Boolean, 'Chưa nhập tên.'),
    technician: z.boolean(),
    manager: z.boolean(),
  })
  .refine((s) => s.technician || s.manager, 'Chọn ít nhất một vai trò.');
const visitBody = z.object({
  date: isoDate,
  project_id: id,
  technician: text(200),
  ref: text(200),
  note: text(),
  lines: z
    .array(z.object({ type_id: id, counted: amount, done: amount }))
    .max(100)
    .default([])
    .transform((all) => all.filter((l) => l.counted !== null || l.done !== null)),
});
const visitsCreate = z.object({ visits: z.array(visitBody).min(1).max(300) });

const fail = (status: 400 | 404 | 409, message: string): never => {
  throw new HTTPException(status, { message });
};

async function body<S extends z.ZodType>(c: AppContext, schema: S): Promise<z.output<S>> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return fail(400, parsed.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.');
  return parsed.data;
}

const deptOf = (c: AppContext) => {
  const dept = c.req.param('dept') as Dept;
  return DEPTS.includes(dept) ? dept : fail(404, 'Không có phòng này.');
};
const idOf = (c: AppContext) => {
  const n = Number(c.req.param('id'));
  return Number.isInteger(n) && n > 0 ? n : fail(404, 'Không tìm thấy.');
};

app.onError((err, c) => {
  if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
  if (/UNIQUE constraint failed: (projects|machine_types)/.test(String(err.message))) {
    return c.json({ error: 'Mã này đã có rồi. Nhập mã khác.' }, 409);
  }
  console.error(err);
  return c.json({ error: 'Máy chủ gặp lỗi, chưa lưu được. Thử lại sau ít phút.' }, 500);
});

// Bắt buộc JSON cho mọi lệnh ghi: form từ trang khác không gửi được kiểu này.
app.use('/api/*', async (c, next) => {
  if (['POST', 'PUT'].includes(c.req.method) && !c.req.header('content-type')?.startsWith('application/json')) {
    return c.json({ error: 'Yêu cầu không hợp lệ.' }, 415);
  }
  c.header('Cache-Control', 'no-store');
  await next();
});

app.post('/api/login', async (c) => login(c, (await body(c, z.object({ password: z.string().max(500) }))).password));
app.post('/api/logout', (c) => logout(c));

app.use('/api/*', requireLogin);

app.use('/api/*', async (c, next) => {
  if (c.req.method !== 'GET' && c.req.header('x-ban') !== API_VERSION) {
    return c.json({ error: 'Chưa lưu được vì web vừa có bản mới. Đợi khoảng 1 phút, tải lại trang (F5) rồi ghi lại.' }, 409);
  }
  await next();
});

app.get('/api/summary', async (c) => {
  const [projects, journal] = await c.env.DB.batch([
    c.env.DB.prepare('SELECT dept, COUNT(*) AS n FROM projects WHERE deleted_at IS NULL GROUP BY dept'),
    c.env.DB.prepare(
      `SELECT j.dept, j.action, SUM(j.qty) AS qty FROM journal j LEFT JOIN projects p ON p.id = j.project_id
       WHERE p.deleted_at IS NULL GROUP BY j.dept, j.action`,
    ),
  ]);
  const rows = journal.results as { dept: Dept; action: Action; qty: number }[];
  return c.json(
    DEPTS.map((dept) => ({
      dept,
      projects: (projects.results as { dept: Dept; n: number }[]).find((r) => r.dept === dept)?.n ?? 0,
      machines: rows.filter((r) => r.dept === dept).reduce((a, r) => a + signed(r), 0),
    })),
  );
});

app.get('/api/:dept/data', async (c) => {
  const dept = deptOf(c);
  const q = (sql: string) => c.env.DB.prepare(sql).bind(dept);
  const [projects, deleted, types, journal, visits, lines, staff, papers] = await c.env.DB.batch([
    q(`SELECT id, stt, code, name, address, contract_no, contract_date, end_date, manager, status, contract_machines,
       doc_note, note, acct_note FROM projects WHERE dept = ? AND deleted_at IS NULL ORDER BY stt IS NULL, stt, sort, id`),
    q('SELECT id, code, name, deleted_at FROM projects WHERE dept = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC'),
    q('SELECT id, code, name, note FROM machine_types WHERE dept = ? ORDER BY sort, id'),
    q(`SELECT j.id, j.date, j.project_id, j.place, j.type_id, j.action, j.qty, j.serial, j.person, j.note, j.swap_id, j.slip_group
       FROM journal j LEFT JOIN projects p ON p.id = j.project_id
       WHERE j.dept = ? AND p.deleted_at IS NULL ORDER BY j.date DESC, j.id DESC`),
    q(`SELECT v.id, v.date, v.project_id, v.technician, v.ref, v.note FROM visits v JOIN projects p ON p.id = v.project_id
       WHERE v.dept = ? AND p.deleted_at IS NULL ORDER BY v.date DESC, v.id DESC`),
    q('SELECT l.visit_id, l.type_id, l.counted, l.done FROM visit_lines l JOIN visits v ON v.id = l.visit_id WHERE v.dept = ? ORDER BY l.id'),
    c.env.DB.prepare('SELECT id, name, technician, manager FROM staff'),
    q('SELECT slip_group, kind, state, date, note FROM papers WHERE slip_group IN (SELECT slip_group FROM journal WHERE dept = ?)'),
  ]);
  const byVisit = new Map<number, Visit['lines']>();
  for (const { visit_id, ...l } of lines.results as ({ visit_id: number } & Visit['lines'][number])[]) {
    byVisit.set(visit_id, [...(byVisit.get(visit_id) ?? []), l]);
  }
  const byGroup = new Map<string, Paper[]>();
  for (const { slip_group, ...p } of papers.results as ({ slip_group: string } & Paper)[]) {
    byGroup.set(slip_group, [...(byGroup.get(slip_group) ?? []), p]);
  }
  const data: DeptData = {
    projects: projects.results as unknown as DeptData['projects'],
    deletedProjects: deleted.results as unknown as DeptData['deletedProjects'],
    types: types.results as unknown as DeptData['types'],
    journal: (journal.results as unknown as Entry[]).map((e) => ({ ...e, papers: byGroup.get(e.slip_group ?? '') ?? [] })),
    visits: (visits.results as unknown as Visit[]).map((v) => ({ ...v, lines: byVisit.get(v.id) ?? [] })),
    staff: (staff.results as { id: number; name: string; technician: number; manager: number }[])
      .map((s): Staff => ({ ...s, technician: !!s.technician, manager: !!s.manager }))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi')),
  };
  return c.json(data);
});

/* Dự án và loại máy */

const sorted = (table: string) => `(SELECT COALESCE(MAX(sort), 0) + 1 FROM ${table})`;

app.post('/api/:dept/projects', async (c) => {
  const dept = deptOf(c);
  const p = await body(c, projectBody);
  const cols = Object.keys(p) as (keyof typeof p)[];
  const row = await c.env.DB.prepare(
    `INSERT INTO projects (dept, sort, ${cols.join(', ')}) VALUES (?, ${sorted('projects')}, ${cols.map(() => '?').join(', ')}) RETURNING id`,
  )
    .bind(dept, ...cols.map((k) => p[k]))
    .first<{ id: number }>();
  return c.json({ id: row?.id });
});

app.put('/api/:dept/projects/:id', async (c) => {
  const p = await body(c, projectBody);
  const cols = Object.keys(p) as (keyof typeof p)[];
  const r = await c.env.DB.prepare(
    `UPDATE projects SET ${cols.map((k) => `${k} = ?`).join(', ')} WHERE id = ? AND dept = ? AND deleted_at IS NULL`,
  )
    .bind(...cols.map((k) => p[k]), idOf(c), deptOf(c))
    .run();
  if (!r.meta.changes) fail(404, 'Dự án này không còn nữa. Tải lại trang.');
  return c.json({ ok: true });
});

app.delete('/api/:dept/projects/:id', async (c) => {
  await c.env.DB.prepare("UPDATE projects SET deleted_at = datetime('now') WHERE id = ? AND dept = ? AND deleted_at IS NULL")
    .bind(idOf(c), deptOf(c))
    .run();
  return c.json({ ok: true });
});

app.post('/api/:dept/projects/:id/restore', async (c) => {
  await c.env.DB.prepare('UPDATE projects SET deleted_at = NULL WHERE id = ? AND dept = ?').bind(idOf(c), deptOf(c)).run();
  return c.json({ ok: true });
});

app.post('/api/:dept/types', async (c) => {
  const dept = deptOf(c);
  const t = await body(c, typeBody);
  await c.env.DB.prepare(`INSERT INTO machine_types (dept, sort, code, name, note) VALUES (?, ${sorted('machine_types')}, ?, ?, ?)`)
    .bind(dept, t.code, t.name, t.note)
    .run();
  return c.json({ ok: true });
});

app.put('/api/:dept/types/:id', async (c) => {
  const t = await body(c, typeBody);
  const r = await c.env.DB.prepare('UPDATE machine_types SET code = ?, name = ?, note = ? WHERE id = ? AND dept = ?')
    .bind(t.code, t.name, t.note, idOf(c), deptOf(c))
    .run();
  if (!r.meta.changes) fail(404, 'Loại máy này không còn nữa. Tải lại trang.');
  return c.json({ ok: true });
});

app.delete('/api/:dept/types/:id', async (c) => {
  const typeId = idOf(c);
  const used = await c.env.DB.prepare(
    'SELECT (SELECT COUNT(*) FROM journal WHERE type_id = ?1) + (SELECT COUNT(*) FROM visit_lines WHERE type_id = ?1) AS n',
  )
    .bind(typeId)
    .first<{ n: number }>();
  if (used?.n) fail(409, `Loại máy này đang có trong ${used.n} dòng nhật ký hoặc bảo trì nên không xóa được.`);
  await c.env.DB.prepare('DELETE FROM machine_types WHERE id = ? AND dept = ?').bind(typeId, deptOf(c)).run();
  return c.json({ ok: true });
});

/* Nhân viên: một danh sách chung cho hai phòng */

async function checkStaffName(c: AppContext, newName: string, except = 0) {
  const { results } = await c.env.DB.prepare('SELECT id, name FROM staff').all<{ id: number; name: string }>();
  if (results.some((s) => s.id !== except && sameName(s.name, newName))) fail(409, 'Tên này đã có trong danh sách.');
}

app.post('/api/:dept/staff', async (c) => {
  deptOf(c);
  const s = await body(c, staffBody);
  await checkStaffName(c, s.name);
  await c.env.DB.prepare('INSERT INTO staff (name, technician, manager) VALUES (?, ?, ?)').bind(s.name, +s.technician, +s.manager).run();
  return c.json({ ok: true });
});

app.put('/api/:dept/staff/:id', async (c) => {
  deptOf(c);
  const staffId = idOf(c);
  const s = await body(c, staffBody);
  const old =
    (await c.env.DB.prepare('SELECT name FROM staff WHERE id = ?').bind(staffId).first<{ name: string }>()) ??
    fail(404, 'Nhân viên này không còn trong danh sách. Tải lại trang.');
  await checkStaffName(c, s.name, staffId);
  // Sửa tên thì các dòng đã ghi tên cũ cũng đổi theo, để sổ không có hai cách viết của một người.
  const rename = (sql: string) => c.env.DB.prepare(sql).bind(s.name, old.name);
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE staff SET name = ?, technician = ?, manager = ? WHERE id = ?').bind(s.name, +s.technician, +s.manager, staffId),
    ...(s.name === old.name
      ? []
      : [
          rename('UPDATE projects SET manager = ? WHERE manager = ?'),
          rename('UPDATE visits SET technician = ? WHERE technician = ?'),
          rename('UPDATE journal SET person = ? WHERE person = ?'),
        ]),
  ]);
  return c.json({ ok: true });
});

app.delete('/api/:dept/staff/:id', async (c) => {
  deptOf(c);
  await c.env.DB.prepare('DELETE FROM staff WHERE id = ?').bind(idOf(c)).run();
  return c.json({ ok: true });
});

/* Nhật ký */

const insertPapers = (c: AppContext, group: string, papers: Paper[]) =>
  papers.map((p) =>
    c.env.DB.prepare('INSERT INTO papers (slip_group, kind, state, date, note) VALUES (?, ?, ?, ?, ?)').bind(group, p.kind, p.state, p.date, p.note),
  );

type Location = { project_id: number | null; place: string };

const location = (b: Location): Location =>
  b.project_id !== null
    ? { project_id: b.project_id, place: '' }
    : b.place
      ? { project_id: null, place: b.place }
      : fail(400, 'Chưa chọn dự án hoặc nơi đặt máy.');

async function checkRefs(c: AppContext, dept: Dept, projectIds: (number | null)[], typeIds: number[]) {
  const [projects, types] = await c.env.DB.batch([
    c.env.DB.prepare('SELECT id FROM projects WHERE dept = ? AND deleted_at IS NULL').bind(dept),
    c.env.DB.prepare('SELECT id, code FROM machine_types WHERE dept = ?').bind(dept),
  ]);
  const known = new Set((projects.results as { id: number }[]).map((p) => p.id));
  const codes = new Map((types.results as { id: number; code: string }[]).map((t) => [t.id, t.code]));
  if (projectIds.some((p) => p !== null && !known.has(p))) fail(400, 'Dự án đã chọn không còn nữa. Tải lại trang.');
  if (typeIds.some((t) => !codes.has(t))) fail(400, 'Loại máy đã chọn không còn nữa. Tải lại trang.');
  return codes;
}

type Row = Pick<Entry, 'id' | 'project_id' | 'place' | 'type_id' | 'action' | 'qty'>;

async function rowsAt(c: AppContext, dept: Dept, loc: Location) {
  const where = loc.project_id !== null ? 'project_id = ?' : 'project_id IS NULL AND place = ?';
  const r = await c.env.DB.prepare(
    `SELECT id, project_id, place, type_id, action, qty FROM journal WHERE dept = ? AND ${where}`,
  )
    .bind(dept, loc.project_id ?? loc.place)
    .all<Row>();
  return r.results;
}

/** Thông báo nếu thay đổi làm số máy bị âm (và trước đó chưa âm tới mức ấy). */
function shortageMessage(before: Omit<Row, 'id'>[], after: Omit<Row, 'id'>[], codes: Map<number, string>) {
  const old = new Map(shortages(before).map((s) => [`${s.type_id}|${s.purpose}`, s.left]));
  const worse = shortages(after).filter((s) => s.left < (old.get(`${s.type_id}|${s.purpose}`) ?? 0));
  if (!worse.length) return null;
  const list = worse.map((s) => `${codes.get(s.type_id)} (${s.purpose.toLowerCase()}): ${s.left}`).join(', ');
  return `Số máy tại đây sẽ bị âm. ${list}.`;
}

app.post('/api/:dept/journal', async (c) => {
  const dept = deptOf(c);
  const b = await body(c, journalCreate);
  const loc = location(b);
  const codes = await checkRefs(c, dept, [loc.project_id], b.lines.map((l) => l.type_id));
  if (loc.project_id === null && b.lines.some((l) => ACTIONS[l.action].purpose === 'Đang lắp')) {
    fail(400, 'Máy đang lắp phải thuộc một dự án.');
  }
  if (!b.force) {
    const before = await rowsAt(c, dept, loc);
    const message = shortageMessage(before, [...before, ...b.lines.map((l) => ({ ...l, ...loc }))], codes);
    if (message) return c.json({ error: message, code: 'negative' }, 409);
  }
  const swapId = b.lines.some((l) => l.action.startsWith('Đổi')) ? crypto.randomUUID() : null;
  const groups = new Map<string, { id: string; papers: Paper[] }>();
  const groupOf = (l: (typeof b.lines)[number]) => {
    const key = l.papers ? l.action : '';
    if (!groups.has(key)) groups.set(key, { id: crypto.randomUUID(), papers: l.papers ?? b.papers });
    return groups.get(key)!.id;
  };
  const stmt = c.env.DB.prepare(
    `INSERT INTO journal (dept, date, project_id, place, type_id, action, qty, serial, person, note, swap_id, slip_group)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const rows = b.lines.map((l) =>
    stmt.bind(dept, b.date, loc.project_id, loc.place, l.type_id, l.action, l.qty, l.serial, b.person, b.note, swapId, groupOf(l)),
  );
  await c.env.DB.batch([...rows, ...[...groups.values()].flatMap((g) => insertPapers(c, g.id, g.papers))]);
  return c.json({ ok: true });
});

const entryRow = (c: AppContext, dept: Dept, entryId: number) =>
  c.env.DB.prepare('SELECT id, project_id, place, type_id, action, qty, slip_group FROM journal WHERE id = ? AND dept = ?')
    .bind(entryId, dept)
    .first<Row & { slip_group: string | null }>();

/** Ghi lại bộ giấy tờ của một dòng. Dòng nào ghi cùng lúc thì dùng chung bộ này nên cũng đổi theo. */
function replacePapers(c: AppContext, row: { id: number; slip_group: string | null }, papers: Paper[]) {
  const group = row.slip_group ?? crypto.randomUUID();
  return [
    c.env.DB.prepare('UPDATE journal SET slip_group = ? WHERE id = ?').bind(group, row.id),
    c.env.DB.prepare('DELETE FROM papers WHERE slip_group = ?').bind(group),
    ...insertPapers(c, group, papers),
  ];
}

app.put('/api/:dept/journal/:id', async (c) => {
  const dept = deptOf(c);
  const entryId = idOf(c);
  const b = await body(c, journalUpdate);
  const loc = location(b);
  const old = (await entryRow(c, dept, entryId)) ?? fail(404, 'Dòng nhật ký này không còn nữa. Tải lại trang.');
  const codes = await checkRefs(c, dept, [loc.project_id], [b.type_id]);
  if (loc.project_id === null && ACTIONS[b.action].purpose === 'Đang lắp') fail(400, 'Máy đang lắp phải thuộc một dự án.');
  if (!b.force) {
    const next = { ...loc, type_id: b.type_id, action: b.action, qty: b.qty };
    const target = await rowsAt(c, dept, loc);
    const moved = old.project_id !== loc.project_id || old.place !== loc.place;
    const source = moved ? await rowsAt(c, dept, old) : [];
    const message =
      shortageMessage(target, [...target.filter((r) => r.id !== entryId), next], codes) ??
      shortageMessage(source, source.filter((r) => r.id !== entryId), codes);
    if (message) return c.json({ error: message, code: 'negative' }, 409);
  }
  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE journal SET date = ?, project_id = ?, place = ?, type_id = ?, action = ?, qty = ?, serial = ?, person = ?, note = ?
       WHERE id = ? AND dept = ?`,
    ).bind(b.date, loc.project_id, loc.place, b.type_id, b.action, b.qty, b.serial, b.person, b.note, entryId, dept),
    ...replacePapers(c, old, b.papers),
  ]);
  return c.json({ ok: true });
});

app.put('/api/:dept/journal/:id/papers', async (c) => {
  const dept = deptOf(c);
  const { papers } = await body(c, z.object({ papers: papersField }));
  const row = (await entryRow(c, dept, idOf(c))) ?? fail(404, 'Dòng nhật ký này không còn nữa. Tải lại trang.');
  await c.env.DB.batch(replacePapers(c, row, papers));
  return c.json({ ok: true });
});

app.delete('/api/:dept/journal/:id', async (c) => {
  const dept = deptOf(c);
  const old = (await entryRow(c, dept, idOf(c))) ?? fail(404, 'Dòng nhật ký này không còn nữa. Tải lại trang.');
  if (c.req.query('force') !== '1') {
    const codes = await checkRefs(c, dept, [], []);
    const before = await rowsAt(c, dept, old);
    const message = shortageMessage(before, before.filter((r) => r.id !== old.id), codes);
    if (message) return c.json({ error: message, code: 'negative' }, 409);
  }
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM journal WHERE id = ? AND dept = ?').bind(old.id, dept),
    c.env.DB.prepare('DELETE FROM papers WHERE slip_group = ?1 AND NOT EXISTS (SELECT 1 FROM journal WHERE slip_group = ?1)').bind(old.slip_group),
  ]);
  return c.json({ ok: true });
});

/* Bảo trì */

app.post('/api/:dept/visits', async (c) => {
  const dept = deptOf(c);
  const { visits } = await body(c, visitsCreate);
  await checkRefs(c, dept, visits.map((v) => v.project_id), visits.flatMap((v) => v.lines.map((l) => l.type_id)));
  const visit = c.env.DB.prepare(
    'INSERT INTO visits (dept, date, project_id, technician, ref, note) VALUES (?, ?, ?, ?, ?, ?)',
  );
  const lineStmt = c.env.DB.prepare('INSERT INTO visit_lines (visit_id, type_id, counted, done) VALUES ((SELECT MAX(id) FROM visits), ?, ?, ?)');
  await c.env.DB.batch(
    visits.flatMap((v) => [
      visit.bind(dept, v.date, v.project_id, v.technician, v.ref, v.note),
      ...v.lines.map((l) => lineStmt.bind(l.type_id, l.counted, l.done)),
    ]),
  );
  return c.json({ ok: true });
});

app.put('/api/:dept/visits/:id', async (c) => {
  const dept = deptOf(c);
  const visitId = idOf(c);
  const v = await body(c, visitBody);
  await checkRefs(c, dept, [v.project_id], v.lines.map((l) => l.type_id));
  const found = await c.env.DB.prepare('SELECT id FROM visits WHERE id = ? AND dept = ?').bind(visitId, dept).first();
  if (!found) fail(404, 'Lần bảo trì này không còn nữa. Tải lại trang.');
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE visits SET date = ?, project_id = ?, technician = ?, ref = ?, note = ? WHERE id = ?').bind(
      v.date, v.project_id, v.technician, v.ref, v.note, visitId,
    ),
    c.env.DB.prepare('DELETE FROM visit_lines WHERE visit_id = ?').bind(visitId),
    ...v.lines.map((l) =>
      c.env.DB.prepare('INSERT INTO visit_lines (visit_id, type_id, counted, done) VALUES (?, ?, ?, ?)').bind(visitId, l.type_id, l.counted, l.done),
    ),
  ]);
  return c.json({ ok: true });
});

app.delete('/api/:dept/visits/:id', async (c) => {
  const visitId = idOf(c);
  const dept = deptOf(c);
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM visit_lines WHERE visit_id IN (SELECT id FROM visits WHERE id = ? AND dept = ?)').bind(visitId, dept),
    c.env.DB.prepare('DELETE FROM visits WHERE id = ? AND dept = ?').bind(visitId, dept),
  ]);
  return c.json({ ok: true });
});

app.all('/api/*', (c) => c.json({ error: 'Không tìm thấy.' }, 404));

// Giao diện nằm ở Page. Link workers.dev cũ vẫn dùng được: đưa về đúng trang đó bên Page.
app.get('*', (c) => {
  const { pathname, search } = new URL(c.req.url);
  return c.redirect(c.env.WEB_URL + pathname + search);
});

export default app;
