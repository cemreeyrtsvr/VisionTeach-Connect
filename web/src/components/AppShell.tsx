// App frame: skip link, banner (brand, main menu, child switcher / account), <main id="main"> with the routed page.
// ≤1023px the banner is a top bar and the menu a fixed bottom bar; ≥1024px the banner is a full-height side bar
// in reading order: brand → menu → "Konuşarak git" (Alt+K) → account at the bottom.
import { Suspense, type MouseEvent } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { Button as AriaButton, Menu, MenuItem, MenuTrigger, Popover } from 'react-aria-components';
import { ChevronDown, LogOut, Plus } from 'lucide-react';
import { useSession } from '@/auth/session';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { NAV } from '@/routes/nav';
import { PATHS } from '@/routes/paths';
import { ErrorBoundary } from './ErrorBoundary';
import { Loading } from './AsyncView';
import { VoiceNav } from './VoiceNav';

export function AppShell() {
  const { role, gate, status } = useSession();
  const { pathname } = useLocation();
  const items = role && status === 'ready' && !gate ? NAV[role] : null;
  const skip = (e: MouseEvent) => { e.preventDefault(); document.getElementById('main')?.focus(); };
  return (
    <div className={'shell' + (items ? ' has-nav' : '')}>
      <a className="skip" href="#main" onClick={skip}>İçeriğe geç</a>
      <header className="appbar">
        <Link className="brand" to={PATHS.home} aria-label="VisionTeach Connect, ana sayfa">
          <img className="brand-mark" src="/icon.svg" alt="" width="36" height="36" />
          <span className="brand-name">VisionTeach Connect</span>
        </Link>
        {items && (
          <nav className="nav" aria-label="Ana menü">
            {items.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to}><Icon aria-hidden="true" /><span>{label}</span></NavLink>
            ))}
          </nav>
        )}
        <div className="appbar-end">{items && (role === 'parent' || role === 'student') && <VoiceNav role={role} />}<Who /></div>
      </header>
      <main id="main" tabIndex={-1}>
        <ErrorBoundary resetKey={pathname}>
          <Suspense fallback={<Loading />}><Outlet /></Suspense>
        </ErrorBoundary>
      </main>
    </div>
  );
}

function Who() {
  const { me, child, setChild, logout, gate } = useSession();
  const announce = useAnnounce();
  if (!me) return null;
  if (me.role === 'student') return <span className="who"><span aria-hidden="true">{me.student.avatar}</span> {me.student.name}</span>;
  if (me.role === 'teacher') {
    return (
      <MenuTrigger>
        <AriaButton className="who who-btn" aria-label={`Hesap: ${me.teacher.name}`}>{me.teacher.name}<ChevronDown aria-hidden="true" /></AriaButton>
        <Popover className="popover" placement="bottom end">
          <Menu className="menu" aria-label="Hesap" onAction={() => void logout()}>
            <MenuItem id="logout" className="menu-item"><LogOut aria-hidden="true" /> Çıkış yap</MenuItem>
          </Menu>
        </Popover>
      </MenuTrigger>
    );
  }
  if (!child) return null;
  if (me.children.length < 2 || gate) return <span className="who"><span aria-hidden="true">{child.avatar}</span> {child.name}</span>;
  return (
    <MenuTrigger>
      <AriaButton className="who who-btn" aria-label={`Seçili çocuk: ${child.name}. Değiştir`}>
        <span aria-hidden="true">{child.avatar}</span> {child.name}<ChevronDown aria-hidden="true" />
      </AriaButton>
      <Popover className="popover" placement="bottom end">
        <Menu className="menu" aria-label="Çocuk seç" selectionMode="single" selectedKeys={[String(child.id)]}
          onAction={key => {
            const c = me.children.find(x => String(x.id) === key);
            if (c) { setChild(c.id); announce(c.name + ' seçildi.'); }
          }}>
          {me.children.map(c => (
            <MenuItem key={c.id} id={String(c.id)} className="menu-item" textValue={c.name}>
              <span aria-hidden="true">{c.avatar}</span> {c.name} <span className="muted small">{c.class}</span>
            </MenuItem>
          ))}
          <MenuItem id="add" className="menu-item" href={PATHS.setupChild}><Plus aria-hidden="true" /> Çocuk ekle</MenuItem>
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}
