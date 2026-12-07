import { useState } from "react";
import axios from "axios";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { LogOut, Wallet, Swords, User, ScrollText, Shield, Pencil, Check, X } from "lucide-react";

const API = import.meta.env.VITE_API_URL;

const NavItem = ({ icon: Icon, label, onClick, color = "text-zinc-400" }) => (
  <motion.button
    whileHover={{ scale: 1.02 }}
    whileTap={{ scale: 0.98 }}
    onClick={onClick}
    className="flex items-center gap-4 bg-zinc-900 border border-zinc-800 hover:border-zinc-600 rounded-xl p-5 text-left transition-all group w-full"
  >
    <div className={`text-2xl ${color}`}>
      <Icon size={26} />
    </div>
    <div>
      <p className={`font-semibold group-hover:text-white transition-colors ${color}`}>{label}</p>
    </div>
  </motion.button>
);

const StatCard = ({ label, value, color = "text-white", bg = "bg-zinc-900" }) => (
  <div className={`${bg} border border-zinc-800 rounded-xl p-4 text-center`}>
    <p className={`text-2xl font-bold ${color}`}>{value}</p>
    <p className="text-zinc-500 text-xs mt-1">{label}</p>
  </div>
);

const Dashboard = () => {
  const { user, logout, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [editingUpi, setEditingUpi] = useState(false);
  const [upiInput, setUpiInput] = useState(user?.upiId || "");
  const [savingUpi, setSavingUpi] = useState(false);
  const [upiMsg, setUpiMsg] = useState("");

  const handleSaveUpi = async (e) => {
    e.preventDefault();
    const cleanUpi = upiInput.trim();
    if (!/^[\w.\-]+@[\w]+$/.test(cleanUpi)) {
      return setUpiMsg("Invalid UPI ID format (e.g. name@upi)");
    }
    setSavingUpi(true);
    setUpiMsg("");
    try {
      await axios.patch(`${API}/auth/upi`, { upiId: cleanUpi });
      await refreshUser?.();
      setEditingUpi(false);
      setUpiMsg("Updated!");
    } catch (err) {
      setUpiMsg(err.response?.data?.message || "Failed to update UPI ID");
    } finally {
      setSavingUpi(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-white">
      {/* Header */}
      <div className="border-b border-zinc-800 px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-heading font-bold text-orange-400 tracking-widest">
            P2P BATTLEGROUND
          </h1>
        </div>
        <button
          onClick={handleLogout}
          className="flex items-center gap-2 text-zinc-400 hover:text-white text-sm transition-colors"
        >
          <LogOut size={16} />
          Logout
        </button>
      </div>

      <div className="max-w-5xl mx-auto px-4 py-8">
        {/* Welcome */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <h2 className="text-2xl font-heading font-bold text-white">
           YOUR DASHBOARD
          </h2>
          <p className="text-zinc-400 mt-1">
            Welcome back,{" "}
            <span className="text-orange-400 font-semibold">{user?.name}</span>
            {user?.status === "banned" && (
              <span className="ml-2 px-2 py-0.5 bg-red-500/20 text-red-400 text-xs rounded-full border border-red-500/30">
                BANNED
              </span>
            )}
          </p>
        </motion.div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <StatCard
            label="Wallet Balance"
            value={`₹${(user?.walletBalance ?? 0).toLocaleString("en-IN")}`}
            color="text-green-400"
          />
          <StatCard
            label="Phone"
            value={user?.phone || "—"}
            color="text-blue-400"
          />
          
          <div className="bg-zinc-800 border border-zinc-700 rounded-xl p-4 text-center">
            {editingUpi ? (
              <form onSubmit={handleSaveUpi} className="space-y-2">
                <input
                  type="text"
                  value={upiInput}
                  onChange={(e) => setUpiInput(e.target.value)}
                  placeholder="name@upi"
                  className="w-full bg-zinc-900 border border-zinc-600 rounded px-2 py-1 text-xs text-white font-mono"
                />
                <div className="flex justify-center gap-2">
                  <button
                    type="submit"
                    disabled={savingUpi}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-green-600 text-white text-xs"
                  >
                    <Check size={12} /> Save
                  </button>
                  <button
                    type="button"
                    onClick={() => { setEditingUpi(false); setUpiMsg(""); }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-zinc-700 text-zinc-300 text-xs"
                  >
                    <X size={12} /> Cancel
                  </button>
                </div>
                {upiMsg && <p className="text-[11px] text-red-400">{upiMsg}</p>}
              </form>
            ) : (
              <>
                <p className="text-sm font-bold text-purple-400 truncate">{user?.upiId || "—"}</p>
                <div className="flex items-center justify-center gap-2 mt-1">
                  <p className="text-zinc-500 text-xs">UPI ID</p>
                  <button
                    type="button"
                    onClick={() => { setUpiInput(user?.upiId || ""); setUpiMsg(""); setEditingUpi(true); }}
                    className="text-orange-400 hover:text-orange-300 text-xs inline-flex items-center gap-0.5"
                  >
                    <Pencil size={11} /> Edit
                  </button>
                </div>
                {upiMsg && <p className="text-[11px] text-green-400 mt-1">{upiMsg}</p>}
              </>
            )}
          </div>

          <StatCard
            label="Account Status"
            value={user?.status === "banned" ? "BANNED" : "ACTIVE"}
            color={user?.status === "banned" ? "text-red-400" : "text-green-400"}
          />
        </div>

        {/* Quick Actions */}
        <h3 className="text-sm font-medium text-zinc-500 uppercase tracking-widest mb-4">
          Quick Actions
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
          <NavItem
            icon={Wallet}
            label="My Wallet"
            onClick={() => navigate("/wallet")}
            color="text-green-400"
          />
          <NavItem
            icon={Swords}
            label="Browse Matches"
            onClick={() => navigate("/matches")}
            color="text-orange-400"
          />
          <NavItem
            icon={ScrollText}
            label="Transaction History"
            onClick={() => navigate("/transactions")}
            color="text-blue-400"
          />
          <NavItem
            icon={User}
            label="My Profile"
            onClick={() => navigate("/profile")}
            color="text-purple-400"
          />
          {user?.role === "admin" && (
            <NavItem
              icon={Shield}
              label="Admin Panel"
              onClick={() => navigate("/admin")}
              color="text-violet-400"
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
