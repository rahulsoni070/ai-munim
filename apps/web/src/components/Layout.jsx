import { NavLink, Outlet } from 'react-router';
import { useAuth } from '../auth.jsx';

// On a phone the tabs sit at the bottom, near the thumb. On a laptop they move to the top.
export default function Layout({ tabs }) {
  const { session, logout } = useAuth();
  return (
    <div className="min-h-dvh pb-20 md:pb-8">
      <header className="border-b-4 border-thread bg-bahi text-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-lg leading-tight font-bold">{session.shopName}</p>
            <p className="truncate text-sm text-white/80">{session.name} · {session.role}</p>
          </div>
          <nav aria-label="Main" className="hidden gap-1 md:flex">
            {tabs.map((tab) => (
              <NavLink key={tab.to} to={tab.to} className={({ isActive }) =>
                `rounded-lg px-3 py-2 font-medium ${isActive ? 'bg-white text-bahi' : 'text-white hover:bg-bahi-dark'}`}>
                {tab.label}
              </NavLink>
            ))}
          </nav>
          <button type="button" onClick={logout} className="min-h-11 shrink-0 px-2 font-medium underline underline-offset-2 focus-visible:outline-white">
            Log out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-5"><Outlet /></main>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 flex border-t border-line bg-white md:hidden">
        {tabs.map((tab) => (
          <NavLink key={tab.to} to={tab.to} className={({ isActive }) =>
            `flex min-h-14 flex-1 items-center justify-center border-t-4 text-sm ${isActive ? 'border-bahi font-bold text-bahi' : 'border-transparent text-ink-soft'}`}>
            {tab.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
