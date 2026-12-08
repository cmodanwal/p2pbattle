import { useLocation, useNavigate } from "react-router-dom";
import { Home, Wallet, Share2, HelpCircle, User } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const NAV_ITEMS = [
  { label: "Home", icon: Home, path: "/matches" },
  { label: "Wallet", icon: Wallet, path: "/wallet" },
  {  label: "Refer",  icon: Share2,  path: null  },
  {  label: "Support",  icon: HelpCircle,  path: null},
  { label: "Profile", icon: User, path: "/profile" },
];

export default function AppLayout({ children }) {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleNav = (item) => {
  if (item.label === "Refer") {
    // const link = window.location.href;
    const link = "https://p2pbattle.vercel.app/matches";
    const message = `Check this out! ${link}`;

    window.open(
      `https://wa.me/?text=${encodeURIComponent(message)}`,
      "_blank"
    );
    return;
  }

  if (item.label === "Support") {
    window.open(
      "https://t.me/p2pbattle",
      "_blank"
    );
    return;
  }

  if (item.path) {
    navigate(item.path);
  }
};

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-white border-b border-gray-100 shadow-sm">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          {/* Logo */}
          <div className="flex items-center gap-2">
            <span className="text-2xl">🏆</span>
            <span className="font-bold text-gray-900 text-lg tracking-tight">
              P2P<span className="text-orange-500">Battle</span>
            </span>
          </div>

          {/* Wallet Balance */}
          {user && (
            <button
              onClick={() => navigate("/wallet")}
              className="flex items-center gap-1.5 bg-green-50 border border-green-200 rounded-full px-3 py-1.5 hover:bg-green-100 transition-colors"
            >
              <Wallet size={14} className="text-green-600" />
              <span className="text-green-700 font-bold text-sm">
                ₹{(user.walletBalance ?? 0).toLocaleString("en-IN")}
              </span>
            </button>
          )}
        </div>
      </header>

      {/* Page Content */}
      <main className="flex-1 pb-20">
        {children}
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-100 shadow-[0_-1px_8px_rgba(0,0,0,0.06)]">
        <div className="max-w-2xl mx-auto flex items-center justify-around h-16">
          {NAV_ITEMS.map((item) => {
            const isActive = item.path && location.pathname === item.path;
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                onClick={() => handleNav(item)}
                className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl transition-colors min-w-[56px] ${
                  isActive
                    ? "text-orange-500"
                    : "text-gray-400 hover:text-gray-600"
                }`}
              >
                <Icon size={22} strokeWidth={isActive ? 2.5 : 1.8} />
                <span className={`text-[10px] font-medium ${isActive ? "text-orange-500" : ""}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
