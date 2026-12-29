import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { DEPTS } from '../shared/types.ts';
import type { Dept, Project } from '../shared/types.ts';
import { api, AUTH_LOST, messageOf } from './api.ts';
import { Icon } from './components/Icon.tsx';
import type { IconName } from './components/Icon.tsx';
import { ProjectName } from './components/Name.tsx';
import { ProjectPicker } from './components/Picker.tsx';
import { PanelProvider, useOpenPanel } from './panels.tsx';
import { UiProvider, useWorkbook, WorkbookProvider } from './store.tsx';
import { BaoTri } from './sheets/BaoTri.tsx';
import { DuAn } from './sheets/DuAn.tsx';
import { LoaiMay } from './sheets/LoaiMay.tsx';
import { NhanVien } from './sheets/NhanVien.tsx';
import { NhatKy } from './sheets/NhatKy.tsx';
import { TheoThang } from './sheets/TheoThang.tsx';
import { TongHop } from './sheets/TongHop.tsx';
import { TrungBay } from './sheets/TrungBay.tsx';

interface Sheet {
  slug: string;
  label: string;
  icon: IconName;
  view: (props: { project?: Project }) => React.ReactNode;
  byProject: boolean;
}

const SHEETS: Sheet[] = [
  { slug: 'tong-hop', label: 'Tổng hợp', icon: 'layers', view: TongHop, byProject: true },
  { slug: 'nhat-ky', label: 'Nhật ký', icon: 'book', view: NhatKy, byProject: true },
  { slug: 'bao-tri', label: 'Bảo trì', icon: 'wrench', view: BaoTri, byProject: true },
  { slug: 'trung-bay-test', label: 'Trưng bày & Test', icon: 'store', view: TrungBay, byProject: true },
  { slug: 'theo-thang', label: 'Theo dõi tháng', icon: 'calendar', view: TheoThang, byProject: true },
  { slug: 'du-an', label: 'Dự án', icon: 'building', view: DuAn, byProject: false },
  { slug: 'loai-may', label: 'Loại máy', icon: 'machine', view: LoaiMay, byProject: false },
  { slug: 'nhan-vien', label: 'Nhân viên', icon: 'people', view: NhanVien, byProject: false },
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
      <div className="login-art" aria-hidden="true" />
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
        <img src="/logo.png" alt="" width="64" height="64" />
        <div>
          <h1>Quản lý máy Miyako Home</h1>
          <p className="muted">Nhập mật khẩu chung để mở sổ.</p>
        </div>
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
    document.title = 'Quản lý máy Miyako Home';
    void refresh();
  }, [refresh]);
  return (
    <main className="chooser">
      <header>
        <img src="/logo.png" alt="" width="40" height="40" />
        <span>Miyako Home</span>
        <LogoutButton />
      </header>
      <h1>Bạn muốn mở sổ phòng nào?</h1>
      <div className="chooser-doors">
        {DEPTS.map((dept) => {
          const s = summary.find((x) => x.dept === dept);
          return (
            <Link key={dept} to={`/${dept}/tong-hop`} className={`door ${dept}`}>
              <span className="door-name">{dept.toUpperCase()}</span>
              <span className="door-facts">
                {s?.projects ?? 0} dự án
                <br />
                {s?.machines ? `${s.machines} máy đang ở ngoài` : 'Chưa nhập số máy'}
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
      className="logout"
      onClick={() => void api('/logout', 'POST', {}).finally(() => window.location.assign('/'))}
    >
      <Icon name="exit" /> Đăng xuất
    </button>
  );
}

function DeptPage() {
  const { dept } = useParams();
  if (!DEPTS.includes(dept as Dept)) return <Navigate to="/" replace />;
  // key: đổi phòng là mở sổ khác, không giữ lại ô đang gõ của phòng cũ.
  return (
    <WorkbookProvider key={dept} dept={dept as Dept}>
      <PanelProvider>
        <WorkbookPage />
      </PanelProvider>
    </WorkbookProvider>
  );
}

/** 4 sheet dùng nhiều nhất nằm sẵn ở thanh dưới của điện thoại, còn lại trong "Thêm". */
const PHONE = ['tong-hop', 'nhat-ky', 'bao-tri', 'du-an'];

function WorkbookPage() {
  const { sheet: slug } = useParams();
  const { search } = useLocation();
  const navigate = useNavigate();
  const { dept, data, projects } = useWorkbook();
  const openPanel = useOpenPanel();
  const [more, setMore] = useState(false);
  const sheet = SHEETS.find((s) => s.slug === slug);
  const project = projects.get(Number(new URLSearchParams(search).get('da')));

  useEffect(() => {
    if (sheet) document.title = `${sheet.label} ${dept.toUpperCase()} | Miyako Home`;
    setMore(false);
  }, [sheet, dept]);

  // Hộp xác nhận nằm ngoài khung sổ nên màu phòng phải đặt ở gốc trang.
  useEffect(() => {
    document.documentElement.dataset.dept = dept;
    return () => void delete document.documentElement.dataset.dept;
  }, [dept]);

  if (!sheet) return <Navigate to={`/${dept}/tong-hop`} replace />;
  const View = sheet.view;
  const scoped = sheet.byProject ? project : undefined;
  const keep = project ? `?da=${project.id}` : '';
  const counts: Record<string, number> = { 'du-an': data.projects.length, 'loai-may': data.types.length, 'nhan-vien': data.staff.length };

  const deptSwitch = (
    <nav className="dept-switch" aria-label="Phòng kinh doanh">
      {DEPTS.map((d) => (
        <Link key={d} to={`/${d}/${sheet.slug}`} aria-current={d === dept ? 'page' : undefined}>
          {d.toUpperCase()}
        </Link>
      ))}
    </nav>
  );
  const sheetLink = (s: Sheet) => (
    <NavLink key={s.slug} to={`/${dept}/${s.slug}${keep}`} className={s.byProject ? '' : 'catalog'}>
      <Icon name={s.icon} />
      <span>{s.label}</span>
      {counts[s.slug] !== undefined && <small>{counts[s.slug]}</small>}
    </NavLink>
  );

  return (
    <div className="workbook">
      <aside className="rail">
        <Link to="/" className="brand" title="Về trang chọn phòng">
          <img src="/logo.png" alt="" width="34" height="34" />
          <span>Miyako Home</span>
        </Link>
        {deptSwitch}
        <nav className="rail-nav" aria-label="Sheet">
          {SHEETS.map(sheetLink)}
        </nav>
        <LogoutButton />
      </aside>

      <header className="bar">
        <ProjectPicker
          label="Mở một dự án"
          hideLabel
          searchIcon
          placeholder="Mở một dự án: gõ mã, tên hoặc địa chỉ"
          projects={data.projects}
          value={scoped?.id ?? null}
          onChange={(id) => navigate(id ? `/${dept}/${sheet.byProject ? sheet.slug : 'tong-hop'}?da=${id}` : `/${dept}/${sheet.slug}`)}
        />
        {deptSwitch}
        <button type="button" className="btn btn-main bar-add" onClick={() => openPanel({ kind: 'entry', start: { project_id: scoped?.id } })}>
          <Icon name="plus" /> <span>Ghi phát sinh</span>
        </button>
      </header>

      <main className="sheet" key={`${sheet.slug}-${scoped?.id ?? 0}`}>
        {scoped && (
          <div className="scope">
            <p>
              Đang xem riêng <b className="code">{scoped.code}</b> {sheet.slug !== 'tong-hop' && <ProjectName name={scoped.name} />}
            </p>
            <Link to={`/${dept}/${sheet.slug}`} className="btn">
              Xem tất cả dự án
            </Link>
          </div>
        )}
        <View project={scoped} />
      </main>

      <nav className="phone-nav" aria-label="Sheet">
        {SHEETS.filter((s) => PHONE.includes(s.slug)).map(sheetLink)}
        <button type="button" aria-expanded={more} className={PHONE.includes(sheet.slug) ? '' : 'active'} onClick={() => setMore(!more)}>
          <Icon name="more" />
          <span>Thêm</span>
        </button>
        {more && (
          <div className="phone-more">
            {SHEETS.filter((s) => !PHONE.includes(s.slug)).map(sheetLink)}
            <LogoutButton />
          </div>
        )}
      </nav>
    </div>
  );
}
