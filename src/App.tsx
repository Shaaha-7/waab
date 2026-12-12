import { Navigate, Route, Routes } from 'react-router-dom';
import type { ReactElement } from 'react';
import { useStore } from './store';
import type { Role } from './types';
import { Shell } from './components/Shell';
import Landing from './pages/Landing';
import Auth from './pages/Auth';
import Explore from './pages/grower/Explore';
import SpaceDetail from './pages/grower/SpaceDetail';
import MyPlots from './pages/grower/MyPlots';
import Contracts from './pages/grower/Contracts';
import Guidance from './pages/grower/Guidance';
import OwnerDashboard from './pages/owner/Dashboard';
import OwnerSpaces from './pages/owner/Spaces';
import SpaceEditor from './pages/owner/SpaceEditor';
import OwnerRequests from './pages/owner/Requests';
import OwnerIncome from './pages/owner/Income';
import AdminOverview from './pages/admin/Overview';
import AdminListings from './pages/admin/Listings';
import AdminUsers from './pages/admin/Users';
import AdminBookings from './pages/admin/Bookings';
import AdminPayments from './pages/admin/Payments';
import AdminComplaints from './pages/admin/Complaints';
import AdminNotify from './pages/admin/Notify';
import AdminContent from './pages/admin/Content';

export const homeFor = (r: Role) => (r === 'grower' ? '/grow/explore' : r === 'owner' ? '/own' : '/admin');

function Guard({ role, children }: { role: Role; children: ReactElement }) {
  const { me } = useStore();
  if (!me) return <Navigate to="/auth" replace />;
  if (me.role !== role) return <Navigate to={homeFor(me.role)} replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/auth" element={<Auth />} />
      <Route path="/space/:id" element={<SpaceDetail standalone />} />
      <Route element={<Guard role="grower"><Shell /></Guard>}>
        <Route path="/grow/explore" element={<Explore />} />
        <Route path="/grow/space/:id" element={<SpaceDetail />} />
        <Route path="/grow/plots" element={<MyPlots />} />
        <Route path="/grow/contracts" element={<Contracts />} />
        <Route path="/grow/guidance" element={<Guidance />} />
      </Route>
      <Route element={<Guard role="owner"><Shell /></Guard>}>
        <Route path="/own" element={<OwnerDashboard />} />
        <Route path="/own/spaces" element={<OwnerSpaces />} />
        <Route path="/own/spaces/new" element={<SpaceEditor />} />
        <Route path="/own/spaces/:id" element={<SpaceEditor />} />
        <Route path="/own/requests" element={<OwnerRequests />} />
        <Route path="/own/income" element={<OwnerIncome />} />
      </Route>
      <Route element={<Guard role="admin"><Shell /></Guard>}>
        <Route path="/admin" element={<AdminOverview />} />
        <Route path="/admin/listings" element={<AdminListings />} />
        <Route path="/admin/users" element={<AdminUsers />} />
        <Route path="/admin/bookings" element={<AdminBookings />} />
        <Route path="/admin/payments" element={<AdminPayments />} />
        <Route path="/admin/complaints" element={<AdminComplaints />} />
        <Route path="/admin/notify" element={<AdminNotify />} />
        <Route path="/admin/content" element={<AdminContent />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
