import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useParams, useSearchParams } from 'react-router-dom';
import { DEPTS } from '../shared/types.ts';
import type { Dept } from '../shared/types.ts';
import { api, AUTH_LOST, messageOf } from './api.ts';
import { ProjectPicker } from './components/Picker.tsx';
import { UiProvider, useWorkbook, WorkbookProvider } from './store.tsx';
import { BaoTri } from './sheets/BaoTri.tsx';
import { DuAn } from './sheets/DuAn.tsx';
import { LoaiMay } from './sheets/LoaiMay.tsx';
import { NhatKy } from './sheets/NhatKy.tsx';
import { TheoThang } from './sheets/TheoThang.tsx';
import { TongHop } from './sheets/TongHop.tsx';
import { TrungBay } from './sheets/TrungBay.tsx';

const SHEETS = [
  { slug: 'tong-hop', label: 'Tổng hợp', view: TongHop, byProject: true },
  { slug: 'nhat-ky', label: 'Nhật ký', view: NhatKy, byProject: true },
  { slug: 'bao-tri', label: 'Bảo trì', view: BaoTri, byProject: true },
  { slug: 'trung-bay-test', label: 'Trưng bày & Test', view: TrungBay, byProject: true },
  { slug: 'theo-thang', label: 'Theo dõi tháng', view: TheoThang, byProject: true },
  { slug: 'du-an', label: 'Dự án', view: DuAn, byProject: false },
  { slug: 'loai-may', label: 'Loại máy', view: LoaiMay, byProject: false },
];

interface Summary {
  dept: Dept;
  projects: number;
  machines: number;
}

export function App() {
  const [state, setState] = useState<'checking' | 'out' | 'in'>('checking');
  const [summary, setSummary] = useState<Summary[]>([]);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      setSummary(await api<Summary[]>('/summary'));
      setState('in');
      setError('');
    } catch (e) {
      setError(messageOf(e));
    }
  }, []);

  useEffect(() => {
    const out = () => setState('out');
    window.addEventListener(AUTH_LOST, out);
    void refresh();
    return () => window.removeEventListener(AUTH_LOST, out);
  }, [refresh]);

  if (state === 'out') return <Login onDone={refresh} />;
  if (state === 'checking') return <div className="center-note">{error || 'Đang mở…'}</div>;

  return (
    <UiProvider>
      <Routes>
        <Route path="/" element={<Chooser summary={summary} refresh={refresh} />} />
        <Route path="/:dept/:sheet" element={<DeptPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </UiProvider>
  );
}

function Login({ onDone }: { onDone: () => Promise<void> }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <main className="login">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          try {
            await api('/login', 'POST', { password });
            await onDone();
          } catch (err) {
            setError(messageOf(err));
            setBusy(false);
          }
        }}
      >
        <img src="/logo.png" alt="" width="72" height="72" />
        <h1>Quản lý máy Miyako Home</h1>
        <label className="field">
          <span>Mật khẩu</span>
          <input
            type="password"
            autoComplete="current-password"
            autoFocus
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-main" disabled={busy}>
          {busy ? 'Đang vào…' : 'Đăng nhập'}
        </button>
      </form>
    </main>
  );
}

function Chooser({ summary, refresh }: { summary: Summary[]; refresh: () => Promise<void> }) {
  useEffect(() => {
    void refresh();
  }, [refresh]);
  return (
    <main className="chooser">
      <header>
        <img src="/logo.png" alt="" width="44" height="44" />
        <h1>Bạn muốn xem máy của phòng nào?</h1>
        <LogoutButton />
      </header>
      <div className="chooser-doors">
        {DEPTS.map((dept) => {
          const s = summary.find((x) => x.dept === dept);
          return (
            <Link key={dept} to={`/${dept}/tong-hop`} className={`door ${dept}`}>
              <span className="door-name">{dept.toUpperCase()}</span>
              <span className="door-facts">
                {s?.projects ?? 0} dự án, {s?.machines ?? 0} máy đang ở ngoài
              </span>
            </Link>
          );
        })}
      </div>
    </main>
  );
}

function LogoutButton() {
  return (
    <button
      type="button"
      className="btn-text logout"
      onClick={() => void api('/logout', 'POST', {}).finally(() => window.location.assign('/'))}
    >
      Đăng xuất
    </button>
  );
}

function DeptPage() {
  const { dept } = useParams();
  if (!DEPTS.includes(dept as Dept)) return <Navigate to="/" replace />;
  // key: đổi phòng là mở sổ khác, không giữ lại ô đang gõ của phòng cũ.
  return (
    <WorkbookProvider key={dept} dept={dept as Dept}>
      <WorkbookPage />
    </WorkbookProvider>
  );
}

function WorkbookPage() {
  const { sheet: slug } = useParams();
  const [params, setParams] = useSearchParams();
  const { dept, data, projects } = useWorkbook();
  const sheet = SHEETS.find((s) => s.slug === slug);
  const project = projects.get(Number(params.get('da')));

  useEffect(() => {
    if (sheet) document.title = `${sheet.label} ${dept.toUpperCase()} | Miyako Home`;
  }, [sheet, dept]);

  if (!sheet) return <Navigate to={`/${dept}/tong-hop`} replace />;
  const View = sheet.view;
  const keep = project ? `?da=${project.id}` : '';

  return (
    <div className={`workbook ${dept}`}>
      <header className="topbar">
        <Link to="/" className="brand" aria-label="Về trang chọn phòng">
          <img src="/logo.png" alt="" width="30" height="30" />
        </Link>
        <nav className="dept-switch" aria-label="Phòng kinh doanh">
          {DEPTS.map((d) => (
            <Link key={d} to={`/${d}/${sheet.slug}`} aria-current={d === dept ? 'page' : undefined}>
              {d.toUpperCase()}
            </Link>
          ))}
        </nav>
        <LogoutButton />
      </header>

      {sheet.byProject && (
        <div className="namebar">
          <ProjectPicker
            label="Mã dự án"
            projects={data.projects}
            value={project?.id ?? null}
            onChange={(id) => setParams(id ? { da: String(id) } : {})}
          />
          <p className="namebar-text">
            {project ? (
              <>
                <strong>{project.name}</strong> {project.address && <span>{project.address}</span>}
              </>
            ) : (
              <span>Chọn một mã để xem riêng dự án đó. Đang xem tất cả {data.projects.length} dự án.</span>
            )}
          </p>
        </div>
      )}

      <main className="sheet" key={`${sheet.slug}-${project?.id ?? 0}`}>
        <View project={sheet.byProject ? project : undefined} />
      </main>

      <nav className="tabs" aria-label="Sheet">
        {SHEETS.map((s) => (
          <NavLink key={s.slug} to={`/${dept}/${s.slug}${keep}`}>
            {s.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
