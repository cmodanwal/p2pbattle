import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Plus, ArrowDownToLine } from "lucide-react";

const API = import.meta.env.VITE_API_URL;

const Modal = ({ open, onClose, title, children }) => (
  <AnimatePresence>
    {open && (
      <motion.div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm p-0 sm:p-4"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      >
        <motion.div
          className="bg-white rounded-t-3xl sm:rounded-2xl p-6 w-full sm:max-w-md shadow-2xl max-h-[90vh] overflow-y-auto"
          initial={{ y: "100%", opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: "100%", opacity: 0 }}
          transition={{ type: "spring", damping: 25, stiffness: 300 }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto mb-4 sm:hidden" />
          <h2 className="text-lg font-bold text-gray-900 mb-5">{title}</h2>
          {children}
        </motion.div>
      </motion.div>
    )}
  </AnimatePresence>
);

const StatusBadge = ({ status }) => {
  const configs = {
    pending: { bg: "bg-yellow-50", text: "text-yellow-600", border: "border-yellow-200", label: "⏳ Pending" },
    approved: { bg: "bg-green-50", text: "text-green-600", border: "border-green-200", label: "✅ Approved" },
    rejected: { bg: "bg-red-50", text: "text-red-500", border: "border-red-200", label: "❌ Rejected" },
    completed: { bg: "bg-blue-50", text: "text-blue-600", border: "border-blue-200", label: "✔ Completed" },
    paid: { bg: "bg-green-50", text: "text-green-600", border: "border-green-200", label: "💸 Paid" },
    failed: { bg: "bg-red-50", text: "text-red-500", border: "border-red-200", label: "✗ Failed" },
    refunded: { bg: "bg-purple-50", text: "text-purple-600", border: "border-purple-200", label: "↩ Refunded" },
  };
  const cfg = configs[status] || { bg: "bg-gray-100", text: "text-gray-500", border: "border-gray-200", label: status };
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${cfg.bg} ${cfg.text} border ${cfg.border}`}>
      {cfg.label}
    </span>
  );
};

const typeEmoji = { deposit: "💰", withdraw: "🏧", match_entry: "🎮", match_refund: "↩", prize_credit: "🏆", admin_credit: "⬆️", admin_debit: "⬇️" };
const creditTypes = new Set(["deposit", "admin_credit", "prize_credit", "match_refund"]);

export default function WalletPage() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [balance, setBalance] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [loadingBalance, setLoadingBalance] = useState(true);
  const [settings, setSettings] = useState({});

  const [depositOpen, setDepositOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);

  const [depositAmount, setDepositAmount] = useState("");
  const [depositUtr, setDepositUtr] = useState("");
  const [depositLoading, setDepositLoading] = useState(false);
  const [depositMsg, setDepositMsg] = useState("");

  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawLoading, setWithdrawLoading] = useState(false);
  const [withdrawMsg, setWithdrawMsg] = useState("");

  const fetchData = async () => {
    try {
      const [balRes, txRes, settingsRes] = await Promise.all([
        axios.get(`${API}/wallet/balance`),
        axios.get(`${API}/wallet/transactions`),
        axios.get(`${API}/settings/public`),
      ]);
      setBalance(balRes.data.walletBalance);
      setTransactions(txRes.data);
      setSettings(settingsRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingBalance(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const handleDeposit = async (e) => {
    e.preventDefault();
    const parsedAmt = Number(depositAmount);
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      return setDepositMsg("Please enter a valid amount greater than ₹0");
    }
    const cleanUtr = depositUtr.trim();
    if (!cleanUtr || cleanUtr.length < 6) {
      return setDepositMsg("UTR number is compulsory (minimum 6 characters)");
    }
    setDepositLoading(true);
    setDepositMsg("");
    try {
      await axios.post(`${API}/wallet/deposit-request`, {
        amount: parsedAmt,
        utr: cleanUtr,
      });
      setDepositMsg("✅ Deposit request submitted! Awaiting admin approval. Balance will update after approval.");
      setDepositAmount("");
      setDepositUtr("");
      fetchData();
    } catch (err) {
      setDepositMsg(err.response?.data?.message || "Failed to submit deposit");
    } finally {
      setDepositLoading(false);
    }
  };

  const handleWithdraw = async (e) => {
    e.preventDefault();
    setWithdrawLoading(true);
    setWithdrawMsg("");
    try {
      await axios.post(`${API}/wallet/withdraw-request`, { amount: withdrawAmount });
      setWithdrawMsg("✅ Withdrawal request submitted! Awaiting admin approval.");
      setWithdrawAmount("");
      fetchData();
      refreshUser?.();
    } catch (err) {
      setWithdrawMsg(err.response?.data?.message || "Failed to submit withdrawal");
    } finally {
      setWithdrawLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-5">
      {/* Balance Card */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative bg-gradient-to-br from-green-500 to-green-600 rounded-2xl p-6 mb-5 overflow-hidden shadow-lg"
      >
        <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/2" />
        <div className="absolute bottom-0 left-0 w-20 h-20 bg-white/10 rounded-full translate-y-1/2 -translate-x-1/2" />
        <p className="text-green-100 text-xs uppercase tracking-widest mb-1 relative z-10">Available Balance</p>
        {loadingBalance ? (
          <div className="h-10 w-36 bg-white/20 animate-pulse rounded-lg" />
        ) : (
          <p className="text-4xl font-bold text-white relative z-10">
            ₹<span className="tabular-nums">{balance?.toLocaleString("en-IN") ?? "0"}</span>
          </p>
        )}
        <p className="text-green-200 text-xs mt-2 relative z-10">Balance updates after admin approval only</p>
      </motion.div>

      {/* Action Buttons */}
      <div className="grid grid-cols-2 gap-3 mb-6">
        <motion.button
          whileTap={{ scale: 0.97 }}
          onClick={() => { setDepositOpen(true); setDepositMsg(""); }}
          className="flex items-center justify-center gap-2 bg-green-500 hover:bg-green-600 text-white rounded-2xl py-4 font-bold shadow-sm transition-colors"
        >
          <Plus size={18} /> Add Money
        </motion.button>
        <motion.button
          whileTap={{ scale: 0.97 }}
          onClick={() => { setWithdrawOpen(true); setWithdrawMsg(""); }}
          className="flex items-center justify-center gap-2 bg-orange-500 hover:bg-orange-600 text-white rounded-2xl py-4 font-bold shadow-sm transition-colors"
        >
          <ArrowDownToLine size={18} /> Withdraw
        </motion.button>
      </div>

      {/* Transaction History */}
      <div>
        <h2 className="text-sm font-bold text-gray-700 uppercase tracking-wide mb-3">Transaction History</h2>
        {transactions.length === 0 ? (
          <div className="text-center text-gray-400 py-12 bg-white rounded-2xl border border-gray-100">
            <p className="text-3xl mb-2">📋</p>
            <p className="text-sm">No transactions yet</p>
          </div>
        ) : (
          <div className="space-y-2">
            {transactions.map((t) => (
              <motion.div
                key={t._id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                className="flex items-center justify-between bg-white border border-gray-100 rounded-xl px-4 py-3 shadow-sm"
              >
                <div className="flex items-center gap-3">
                  <span className="text-xl">{typeEmoji[t.type] || "💫"}</span>
                  <div>
                    <p className="text-sm font-semibold text-gray-800 capitalize">{t.type?.replace(/_/g, " ")}</p>
                    <p className="text-xs text-gray-400">
                      {new Date(t.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                    </p>
                    {t.utr && <p className="text-xs text-gray-300 font-mono">UTR: {t.utr}</p>}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <p className={`font-bold text-sm ${creditTypes.has(t.type) ? "text-green-600" : "text-orange-500"}`}>
                    {creditTypes.has(t.type) ? "+" : "-"}₹{t.amount?.toLocaleString("en-IN")}
                  </p>
                  <StatusBadge status={t.status} />
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>

      {/* Deposit Modal */}
      <Modal open={depositOpen} onClose={() => setDepositOpen(false)} title="📱 Add Money via PhonePe QR">
        {settings.depositsEnabled === false ? (
          <div className="text-center py-6">
            <p className="text-red-500 font-medium">Deposits are temporarily disabled. Please check back later.</p>
          </div>
        ) : !settings.paymentQrActive || !settings.paymentQrUrl ? (
          <div className="text-center py-8 space-y-3">
            <p className="text-4xl">⚠️</p>
            <p className="text-gray-800 font-semibold text-sm">
              No active payment QR code is available right now.
            </p>
            <p className="text-gray-500 text-xs">
              Please try again later or contact support.
            </p>
            <button
              type="button"
              onClick={() => setDepositOpen(false)}
              className="mt-2 px-6 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50"
            >
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={handleDeposit} className="space-y-4">
            {/* Active QR Code */}
            <div className="bg-orange-50 border border-orange-200 rounded-2xl p-4 text-center">
              <p className="text-xs font-bold text-orange-700 uppercase tracking-wider mb-3">
                Scan & Pay using PhonePe
              </p>
              <div className="bg-white p-3 rounded-xl inline-block shadow-sm border border-orange-100">
                <img
                  src={settings.paymentQrUrl}
                  alt="PhonePe Payment QR"
                  className="w-48 h-48 object-contain mx-auto"
                />
              </div>
              {depositAmount && Number(depositAmount) > 0 && (
                <p className="mt-2.5 text-sm font-bold text-green-700">
                  Amount to Pay: ₹{Number(depositAmount).toLocaleString("en-IN")}
                </p>
              )}
            </div>

            <div className="bg-blue-50 border border-blue-200 rounded-xl p-3">
              <p className="text-xs text-blue-600 font-medium mb-1">📋 Payment Instructions</p>
              <pre className="text-xs text-gray-600 whitespace-pre-wrap font-sans">
                {settings.depositInstructions ||
                  "1. Open PhonePe and scan the QR code above.\n2. Pay the exact amount you enter below.\n3. Copy the 12-digit UTR / Reference number from PhonePe History and submit it below."}
              </pre>
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1">Amount (₹) *</label>
              <input
                type="number" min="1" value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                placeholder="Enter amount paid" required
                className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 text-gray-900 placeholder-gray-400 focus:outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 transition-all"
              />
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1">
                UTR Number * <span className="text-red-500 text-xs">(compulsory)</span>
              </label>
              <input
                type="text" value={depositUtr}
                onChange={(e) => setDepositUtr(e.target.value)}
                placeholder="Enter 12-digit PhonePe UTR number"
                required minLength={6}
                className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 text-gray-900 placeholder-gray-400 focus:outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 transition-all"
              />
              <p className="text-xs text-gray-400 mt-1">Find UTR no. in PhonePe → History → Transaction Details</p>
            </div>

            {depositMsg && (
              <p className={`text-sm font-medium ${depositMsg.startsWith("✅") ? "text-green-600" : "text-red-500"}`}>{depositMsg}</p>
            )}

            <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-3">
              <p className="text-xs text-yellow-700">⚠️ Your balance will NOT increase automatically. Admin will verify your UTR and approve your deposit.</p>
            </div>

            <div className="flex gap-3 pt-1">
              <button type="button" onClick={() => setDepositOpen(false)} className="flex-1 py-3 rounded-xl border border-gray-200 text-gray-500 hover:bg-gray-50 font-medium transition-colors">
                Cancel
              </button>
              <button type="submit" disabled={depositLoading} className="flex-1 py-3 rounded-xl bg-green-500 hover:bg-green-600 text-white font-bold text-xs sm:text-sm transition-colors disabled:opacity-50">
                {depositLoading ? "Submitting..." : "SUBMIT PAYMENT REQUEST"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Withdraw Modal */}
      <Modal open={withdrawOpen} onClose={() => setWithdrawOpen(false)} title="🏧 Withdraw Money">
        <form onSubmit={handleWithdraw} className="space-y-4">
          <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 flex items-center justify-between gap-2">
            <div className="space-y-2">
              <p className="text-xs text-gray-500 mb-1">Withdrawal UPI ID</p>
              <p className="text-gray-900 font-mono font-semibold">{user?.upiId || "Not set"}</p>
              <span className="text-xs font-semibold text-orange-500">Payment withdrawal takes atleast 30 min</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setWithdrawOpen(false);
                navigate("/profile");
              }}
              className="text-xs font-semibold text-orange-500 hover:text-orange-600 underline shrink-0"
            >
              {user?.upiId ? "Edit" : "Set UPI"}
            </button>
          </div>
          <div className="bg-green-50 border border-green-200 rounded-xl p-3">
            <p className="text-xs text-gray-500 mb-1">Available Balance</p>
            <p className="text-green-600 font-bold text-lg">₹{balance?.toLocaleString("en-IN") ?? 0}</p>
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700 block mb-1">Amount (₹)</label>
            <input
              type="number" min={settings.minWithdrawal || 100} max={balance || 0}
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(e.target.value)}
              placeholder={`Min ₹${settings.minWithdrawal || 100}`}
              required
              className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 text-gray-900 placeholder-gray-400 focus:outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 transition-all"
            />
          </div>
          {withdrawMsg && (
            <p className={`text-sm font-medium ${withdrawMsg.startsWith("✅") ? "text-green-600" : "text-red-500"}`}>{withdrawMsg}</p>
          )}
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-3">
            <p className="text-xs text-blue-600">💡 Admin will process your withdrawal manually and mark it as paid after transfer. Minimum: ₹{settings.minWithdrawal || 100}</p>
          </div>
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={() => setWithdrawOpen(false)} className="flex-1 py-3 rounded-xl border border-gray-200 text-gray-500 hover:bg-gray-50 font-medium transition-colors">
              Cancel
            </button>
            <button type="submit" disabled={withdrawLoading} className="flex-1 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold transition-colors disabled:opacity-50">
              {withdrawLoading ? "Submitting..." : "Submit Request"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
