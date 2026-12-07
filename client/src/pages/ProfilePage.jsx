import { useState } from "react";
import axios from "axios";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import { User, Phone, CreditCard, Shield, LogOut, Wallet, Pencil, Check, X } from "lucide-react";
import { motion } from "framer-motion";

const API = import.meta.env.VITE_API_URL;

const InfoRow = ({ icon: Icon, label, value, color = "text-gray-800" }) => (
  <div className="flex items-center gap-4 bg-white border border-gray-100 rounded-xl p-4 shadow-sm">
    <div className="p-2.5 bg-gray-50 rounded-lg">
      <Icon size={18} className={color} />
    </div>
    <div className="flex-1 min-w-0">
      <p className="text-xs text-gray-400 uppercase tracking-wider">{label}</p>
      <p className={`text-sm font-semibold mt-0.5 truncate ${color}`}>{value || "—"}</p>
    </div>
  </div>
);

export default function ProfilePage() {
  const { user, logout, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [editingUpi, setEditingUpi] = useState(false);
  const [upiInput, setUpiInput] = useState(user?.upiId || "");
  const [savingUpi, setSavingUpi] = useState(false);
  const [upiMsg, setUpiMsg] = useState({ type: "", text: "" });

  const startEditUpi = () => {
    setUpiInput(user?.upiId || "");
    setUpiMsg({ type: "", text: "" });
    setEditingUpi(true);
  };

  const handleSaveUpi = async (e) => {
    e.preventDefault();
    const cleanUpi = upiInput.trim();
    if (!/^[\w.\-]+@[\w]+$/.test(cleanUpi)) {
      return setUpiMsg({ type: "error", text: "Invalid UPI ID format (e.g. name@upi or name@paytm)" });
    }

    setSavingUpi(true);
    setUpiMsg({ type: "", text: "" });
    try {
      const res = await axios.patch(`${API}/auth/upi`, { upiId: cleanUpi });
      await refreshUser?.();
      setEditingUpi(false);
      setUpiMsg({ type: "success", text: res.data.message || "UPI ID updated successfully!" });
    } catch (err) {
      setUpiMsg({ type: "error", text: err.response?.data?.message || "Failed to update UPI ID" });
    } finally {
      setSavingUpi(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-5">
      {/* Avatar Card */}
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white border border-gray-100 rounded-2xl p-6 text-center mb-5 shadow-sm"
      >
        <div className="w-20 h-20 bg-gradient-to-br from-orange-400 to-orange-600 rounded-full flex items-center justify-center mx-auto mb-3 text-3xl font-bold text-white shadow-lg">
          {user?.name?.charAt(0)?.toUpperCase() || "P"}
        </div>
        <h2 className="text-xl font-bold text-gray-900">{user?.name}</h2>
        <p className="text-gray-400 text-sm mt-0.5">Player Account</p>
        <span
          className={`inline-flex items-center mt-3 px-3 py-1 rounded-full text-xs font-semibold border ${
            user?.status === "banned"
              ? "bg-red-50 text-red-500 border-red-200"
              : "bg-green-50 text-green-600 border-green-200"
          }`}
        >
          {user?.status === "banned" ? "⛔ Banned" : "✅ Active"}
        </span>
      </motion.div>

      {/* Wallet Balance */}
      <div className="bg-gradient-to-br from-green-500 to-green-600 rounded-2xl p-5 mb-5 relative overflow-hidden shadow-lg">
        <div className="absolute top-0 right-0 w-24 h-24 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/2" />
        <div className="flex items-center gap-2 mb-1 relative z-10">
          <Wallet size={15} className="text-green-200" />
          <p className="text-green-100 text-xs uppercase tracking-widest">Wallet Balance</p>
        </div>
        <p className="text-3xl font-bold text-white relative z-10">
          ₹{(user?.walletBalance ?? 0).toLocaleString("en-IN")}
        </p>
      </div>

      {/* Info Rows */}
      <div className="space-y-2.5 mb-5">
        <InfoRow icon={User} label="Full Name" value={user?.name} color="text-gray-900" />
        <InfoRow icon={Phone} label="Phone Number" value={user?.phone} color="text-blue-600" />

        {/* Editable UPI ID Row */}
        <div className="bg-white border border-gray-100 rounded-xl p-4 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="p-2.5 bg-gray-50 rounded-lg">
              <CreditCard size={18} className="text-purple-600" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs text-gray-400 uppercase tracking-wider">UPI ID (For Withdrawals)</p>
              {!editingUpi && (
                <p className="text-sm font-semibold mt-0.5 truncate text-purple-600">
                  {user?.upiId || "Not set"}
                </p>
              )}
            </div>
            {!editingUpi && (
              <button
                type="button"
                onClick={startEditUpi}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-orange-50 text-orange-600 hover:bg-orange-100 border border-orange-200 text-xs font-semibold transition-colors"
              >
                <Pencil size={12} /> {user?.upiId ? "Edit" : "Add"}
              </button>
            )}
          </div>

          {editingUpi && (
            <form onSubmit={handleSaveUpi} className="mt-3 space-y-2.5">
              <input
                type="text"
                value={upiInput}
                onChange={(e) => setUpiInput(e.target.value)}
                placeholder="e.g. yourname@ybl or phone@paytm"
                required
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm text-gray-900 font-mono placeholder-gray-400 focus:outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={savingUpi}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold transition-colors disabled:opacity-50"
                >
                  <Check size={14} /> {savingUpi ? "Saving..." : "Save UPI ID"}
                </button>
                <button
                  type="button"
                  onClick={() => { setEditingUpi(false); setUpiMsg({ type: "", text: "" }); }}
                  className="px-4 inline-flex items-center justify-center gap-1 py-2 rounded-xl border border-gray-200 text-gray-500 hover:bg-gray-50 text-xs font-semibold"
                >
                  <X size={14} /> Cancel
                </button>
              </div>
            </form>
          )}

          {upiMsg.text && (
            <p className={`text-xs font-medium mt-2 ${upiMsg.type === "success" ? "text-green-600" : "text-red-500"}`}>
              {upiMsg.text}
            </p>
          )}
        </div>

        <InfoRow icon={Shield} label="Role" value={user?.role?.toUpperCase()} color="text-orange-500" />
      </div>

      {/* Note */}
      <div className="bg-gray-50 border border-gray-100 rounded-xl p-4 mb-5">
        <p className="text-gray-400 text-xs">
          💡 Your UPI ID is used for withdrawal payouts and can be updated anytime above. Your wallet balance is managed by the platform and cannot be modified directly.
        </p>
      </div>

      {/* Logout */}
      <motion.button
        whileTap={{ scale: 0.97 }}
        onClick={() => { logout(); navigate("/login"); }}
        className="w-full py-3.5 rounded-2xl border-2 border-red-200 text-red-500 hover:bg-red-50 font-bold transition-colors flex items-center justify-center gap-2"
      >
        <LogOut size={18} /> Logout
      </motion.button>
    </div>
  );
}
