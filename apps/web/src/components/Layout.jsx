import { NavLink, Outlet } from 'react-router';
import { useAuth } from '../auth.jsx';
import Icon from './Icons.jsx';

// On a phone the tabs sit at the bottom, near the thumb. On a laptop they move to the top.
export default function Layout({ tabs }) {
  const { session, logout } = useAuth();
  return (
    <div className="flex min-h-dvh flex-col pb-16 md:pb-0">
      <header className="border-b-4 border-thread bg-bahi text-white md:sticky md:top-0 md:z-10">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-lg leading-tight font-bold">{session.shopName}</p>
            <p className="truncate text-sm text-white/85">{session.name}, {session.role}</p>
          </div>
          <nav aria-label="Main" className="hidden gap-1 md:flex">
            {tabs.map((tab) => (
              <NavLink key={tab.to} to={tab.to} className={({ isActive }) =>
                `flex min-h-11 items-center gap-2 rounded-lg px-3 font-medium focus-visible:outline-white ${isActive ? 'bg-white text-bahi' : 'text-white hover:bg-bahi-dark'}`}>
                <Icon name={tab.icon} className="hidden h-5 w-5 lg:block" />{tab.label}
              </NavLink>
            ))}
          </nav>
          <button type="button" onClick={logout} className="min-h-11 shrink-0 rounded-lg px-3 font-medium text-white/90 hover:bg-bahi-dark hover:text-white focus-visible:outline-white">
            Log out
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-5"><Outlet /></main>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {tabs.map((tab) => (
          <NavLink key={tab.to} to={tab.to} className={({ isActive }) =>
            `flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-xs ${isActive ? 'font-bold text-bahi' : 'text-ink-soft'}`}>
            {({ isActive }) => (
              <>
                <span className={`rounded-full px-3.5 py-0.5 ${isActive ? 'bg-bahi-soft' : ''}`}><Icon name={tab.icon} /></span>
                {tab.label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
