import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { signed, shortages } from '../shared/calc.ts';
import { ACTION_NAMES, ACTIONS, DEPTS } from '../shared/types.ts';
import type { Action, Dept, DeptData, Entry, Visit } from '../shared/types.ts';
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
const entryFields = z.object({
  date: isoDate,
  project_id: id.nullable(),
  place: text(200),
  person: text(200),
  ref: text(200),
  note: text(),
  force: z.boolean().default(false),
});
const line = z.object({
  type_id: id,
  action: z.enum(ACTION_NAMES as [Action, ...Action[]]),
  qty,
  serial: text(200),
});
const journalCreate = entryFields.extend({ lines: z.array(line).min(1, 'Chưa chọn loại máy.').max(100) });
const journalUpdate = entryFields.extend(line.shape);
const visitBody = z.object({
  date: isoDate,
  project_id: id,
  technician: text(200),
  ref: text(200),
  note: text(),
  lines: z
    .array(z.object({ type_id: id, counted: z.number().int().min(0).max(100000) }))
    .max(100)
    .default([]),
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
  const [projects, deleted, types, journal, visits, lines] = await c.env.DB.batch([
    q(`SELECT id, code, name, address, contract_no, contract_date, end_date, manager, status, contract_machines,
       doc_note, note, acct_note FROM projects WHERE dept = ? AND deleted_at IS NULL ORDER BY sort, id`),
    q('SELECT id, code, name, deleted_at FROM projects WHERE dept = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC'),
    q('SELECT id, code, name, note FROM machine_types WHERE dept = ? ORDER BY sort, id'),
    q(`SELECT j.id, j.date, j.project_id, j.place, j.type_id, j.action, j.qty, j.serial, j.person, j.ref, j.note, j.swap_id
       FROM journal j LEFT JOIN projects p ON p.id = j.project_id
       WHERE j.dept = ? AND p.deleted_at IS NULL ORDER BY j.date DESC, j.id DESC`),
    q(`SELECT v.id, v.date, v.project_id, v.technician, v.ref, v.note FROM visits v JOIN projects p ON p.id = v.project_id
       WHERE v.dept = ? AND p.deleted_at IS NULL ORDER BY v.date DESC, v.id DESC`),
    q('SELECT l.visit_id, l.type_id, l.counted FROM visit_lines l JOIN visits v ON v.id = l.visit_id WHERE v.dept = ?'),
  ]);
  const byVisit = new Map<number, Visit['lines']>();
  for (const l of lines.results as { visit_id: number; type_id: number; counted: number }[]) {
    byVisit.set(l.visit_id, [...(byVisit.get(l.visit_id) ?? []), { type_id: l.type_id, counted: l.counted }]);
  }
  const data: DeptData = {
    projects: projects.results as unknown as DeptData['projects'],
    deletedProjects: deleted.results as unknown as DeptData['deletedProjects'],
    types: types.results as unknown as DeptData['types'],
    journal: journal.results as unknown as Entry[],
    visits: (visits.results as unknown as Visit[]).map((v) => ({ ...v, lines: byVisit.get(v.id) ?? [] })),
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

/* Nhật ký */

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
  if (loc.project_id === null && b.lines.some((l) => ACTIONS[l.action].purpose === 'Hợp đồng')) {
    fail(400, 'Máy hợp đồng phải thuộc một dự án.');
  }
  if (!b.force) {
    const before = await rowsAt(c, dept, loc);
    const message = shortageMessage(before, [...before, ...b.lines.map((l) => ({ ...l, ...loc }))], codes);
    if (message) return c.json({ error: message, code: 'negative' }, 409);
  }
  const swapId = b.lines.some((l) => l.action.startsWith('Đổi')) ? crypto.randomUUID() : null;
  const stmt = c.env.DB.prepare(
    `INSERT INTO journal (dept, date, project_id, place, type_id, action, qty, serial, person, ref, note, swap_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  await c.env.DB.batch(
    b.lines.map((l) =>
      stmt.bind(dept, b.date, loc.project_id, loc.place, l.type_id, l.action, l.qty, l.serial, b.person, b.ref, b.note, swapId),
    ),
  );
  return c.json({ ok: true });
});

const entryRow = (c: AppContext, dept: Dept, entryId: number) =>
  c.env.DB.prepare('SELECT id, project_id, place, type_id, action, qty, swap_id FROM journal WHERE id = ? AND dept = ?')
    .bind(entryId, dept)
    .first<Row & { swap_id: string | null }>();

app.put('/api/:dept/journal/:id', async (c) => {
  const dept = deptOf(c);
  const entryId = idOf(c);
  const b = await body(c, journalUpdate);
  const loc = location(b);
  const old = (await entryRow(c, dept, entryId)) ?? fail(404, 'Dòng nhật ký này không còn nữa. Tải lại trang.');
  const codes = await checkRefs(c, dept, [loc.project_id], [b.type_id]);
  if (loc.project_id === null && ACTIONS[b.action].purpose === 'Hợp đồng') fail(400, 'Máy hợp đồng phải thuộc một dự án.');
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
  await c.env.DB.prepare(
    `UPDATE journal SET date = ?, project_id = ?, place = ?, type_id = ?, action = ?, qty = ?, serial = ?, person = ?, ref = ?, note = ?
     WHERE id = ? AND dept = ?`,
  )
    .bind(b.date, loc.project_id, loc.place, b.type_id, b.action, b.qty, b.serial, b.person, b.ref, b.note, entryId, dept)
    .run();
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
  await c.env.DB.prepare('DELETE FROM journal WHERE id = ? AND dept = ?').bind(old.id, dept).run();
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
  const lineStmt = c.env.DB.prepare('INSERT INTO visit_lines (visit_id, type_id, counted) VALUES ((SELECT MAX(id) FROM visits), ?, ?)');
  await c.env.DB.batch(
    visits.flatMap((v) => [
      visit.bind(dept, v.date, v.project_id, v.technician, v.ref, v.note),
      ...v.lines.map((l) => lineStmt.bind(l.type_id, l.counted)),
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
      c.env.DB.prepare('INSERT INTO visit_lines (visit_id, type_id, counted) VALUES (?, ?, ?)').bind(visitId, l.type_id, l.counted),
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
