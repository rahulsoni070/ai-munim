import { useState } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { useAuth } from './auth.jsx';
import Layout from './components/Layout.jsx';
import { Loading } from './components/ui.jsx';
import AskPage from './pages/AskPage.jsx';
import { LoginPage, SignupPage } from './pages/AuthPages.jsx';
import HomePage from './pages/HomePage.jsx';
import ItemsPage from './pages/ItemsPage.jsx';
import SalePage from './pages/SalePage.jsx';
import StaffPage from './pages/StaffPage.jsx';
import { CustomerPage, UdhaarPage } from './pages/UdhaarPage.jsx';

// Staff see fewer tabs. Hiding a tab is only for comfort: the API checks the role again.
const STAFF_TABS = [
  { to: '/sale', icon: 'sale', label: 'Sale' },
  { to: '/udhaar', icon: 'udhaar', label: 'Udhaar' },
  { to: '/items', icon: 'items', label: 'Items' },
];
const OWNER_TABS = [
  { to: '/home', icon: 'home', label: 'Home' },
  { to: '/sale', icon: 'sale', label: 'Sale' },
  { to: '/ask', icon: 'ask', label: 'Ask' },
  { to: '/udhaar', icon: 'udhaar', label: 'Udhaar' },
  { to: '/items', icon: 'items', label: 'Items' },
  { to: '/staff', icon: 'staff', label: 'Staff' },
];

export default function App() {
  const { session, isOwner } = useAuth();

  if (session === undefined) return <Loading what="Opening your shop" />;

  if (session === null) {
    return (
      <Routes>
        <Route path="/signup" element={<SignupPage />} />
        <Route path="*" element={<LoginPage />} />
      </Routes>
    );
  }

  // The key makes a fresh Shop for every login, so one person never sees another person's chat.
  return <Shop key={session.userId} isOwner={isOwner} />;
}

function Shop({ isOwner }) {
  // The chat lives here and not in AskPage, so it is still there after a visit to another tab.
  const [turns, setTurns] = useState([]);

  return (
    <Routes>
      <Route element={<Layout tabs={isOwner ? OWNER_TABS : STAFF_TABS} />}>
        <Route path="/sale" element={<SalePage />} />
        <Route path="/udhaar" element={<UdhaarPage />} />
        <Route path="/udhaar/:id" element={<CustomerPage />} />
        <Route path="/items" element={<ItemsPage />} />
        {isOwner && <Route path="/home" element={<HomePage />} />}
        {isOwner && <Route path="/ask" element={<AskPage turns={turns} setTurns={setTurns} />} />}
        {isOwner && <Route path="/staff" element={<StaffPage />} />}
        <Route path="*" element={<Navigate to={isOwner ? '/home' : '/sale'} replace />} />
      </Route>
    </Routes>
  );
}
