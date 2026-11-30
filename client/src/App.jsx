import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { AnimatePresence } from "framer-motion";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import LandingPage from "./pages/LandingPage";
import WalletPage from "./pages/WalletPage";
import AdminPanel from "./pages/AdminPanel";
import MatchesPage from "./pages/MatchesPage";
import ProfilePage from "./pages/ProfilePage";
import TransactionsPage from "./pages/TransactionsPage";
import { ProtectedRoute, AdminRoute } from "./components/ProtectedRoute";
import AppLayout from "./components/AppLayout";

const AnimatedRoutes = () => {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        {/* Public */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        {/* Player Protected – wrapped in AppLayout */}
        <Route element={<ProtectedRoute />}>
          <Route
            path="/matches"
            element={<AppLayout><MatchesPage /></AppLayout>}
          />
          <Route
            path="/wallet"
            element={<AppLayout><WalletPage /></AppLayout>}
          />
          <Route
            path="/profile"
            element={<AppLayout><ProfilePage /></AppLayout>}
          />
          <Route
            path="/transactions"
            element={<AppLayout><TransactionsPage /></AppLayout>}
          />
          {/* Dashboard redirects to matches */}
          <Route path="/dashboard" element={<Navigate to="/matches" replace />} />
        </Route>

        {/* Admin Protected – NO AppLayout */}
        <Route element={<AdminRoute />}>
          <Route path="/admin" element={<AdminPanel />} />
          <Route path="/admin/*" element={<AdminPanel />} />
        </Route>

        <Route path="*" element={<Navigate to="/matches" replace />} />
      </Routes>
    </AnimatePresence>
  );
};

function App() {
  return (
    <AuthProvider>
      <Router>
        <AnimatedRoutes />
      </Router>
    </AuthProvider>
  );
}

export default App;
