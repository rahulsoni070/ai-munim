import { Navigate, Route, Routes } from 'react-router';
import { useAuth } from './auth.jsx';
import Layout from './components/Layout.jsx';
import { Loading } from './components/ui.jsx';
import { LoginPage, SignupPage } from './pages/AuthPages.jsx';
import SalePage from './pages/SalePage.jsx';

export default function App() {
  const { session } = useAuth();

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
      <Route element={<Layout tabs={[{ to: '/sale', label: 'Sale' }]} />}>
        <Route path="/sale" element={<SalePage />} />
        <Route path="*" element={<Navigate to="/sale" replace />} />
      </Route>
    </Routes>
  );
}
