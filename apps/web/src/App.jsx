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
  { to: '/sale', label: 'Sale' },
  { to: '/udhaar', label: 'Udhaar' },
  { to: '/items', label: 'Items' },
];
const OWNER_TABS = [
  { to: '/home', label: 'Home' },
  { to: '/sale', label: 'Sale' },
  { to: '/ask', label: 'Ask' },
  { to: '/udhaar', label: 'Udhaar' },
  { to: '/items', label: 'Items' },
  { to: '/staff', label: 'Staff' },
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

  return (
    <Routes>
      <Route element={<Layout tabs={isOwner ? OWNER_TABS : STAFF_TABS} />}>
        <Route path="/sale" element={<SalePage />} />
        <Route path="/udhaar" element={<UdhaarPage />} />
        <Route path="/udhaar/:id" element={<CustomerPage />} />
        <Route path="/items" element={<ItemsPage />} />
        {isOwner && <Route path="/home" element={<HomePage />} />}
        {isOwner && <Route path="/ask" element={<AskPage />} />}
        {isOwner && <Route path="/staff" element={<StaffPage />} />}
        <Route path="*" element={<Navigate to={isOwner ? '/home' : '/sale'} replace />} />
      </Route>
    </Routes>
  );
}
