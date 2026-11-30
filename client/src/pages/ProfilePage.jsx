import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import { User, Phone, CreditCard, Shield, LogOut, Wallet } from "lucide-react";
import { motion } from "framer-motion";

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
  const { user, logout } = useAuth();
  const navigate = useNavigate();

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
        <InfoRow icon={CreditCard} label="UPI ID" value={user?.upiId} color="text-purple-600" />
        <InfoRow icon={Shield} label="Role" value={user?.role?.toUpperCase()} color="text-orange-500" />
      </div>

      {/* Note */}
      <div className="bg-gray-50 border border-gray-100 rounded-xl p-4 mb-5">
        <p className="text-gray-400 text-xs">
          💡 To update your UPI ID or other account details, please contact support. Your wallet balance is managed by the platform and cannot be modified directly.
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
