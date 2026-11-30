import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import axios from "axios";

const API = import.meta.env.VITE_API_URL;

const typeEmoji = {
  deposit: "💰",
  withdraw: "🏧",
  match_entry: "🎮",
  match_refund: "↩",
  prize_credit: "🏆",
  admin_credit: "⬆️",
  admin_debit: "⬇️",
};

const creditTypes = new Set(["deposit", "admin_credit", "prize_credit", "match_refund"]);

const StatusBadge = ({ status }) => {
  const configs = {
    pending: "bg-yellow-50 text-yellow-600 border-yellow-200",
    approved: "bg-green-50 text-green-600 border-green-200",
    rejected: "bg-red-50 text-red-500 border-red-200",
    completed: "bg-blue-50 text-blue-600 border-blue-200",
    paid: "bg-green-50 text-green-600 border-green-200",
    failed: "bg-red-50 text-red-500 border-red-200",
    refunded: "bg-purple-50 text-purple-600 border-purple-200",
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${configs[status] || "bg-gray-100 text-gray-500 border-gray-200"}`}>
      {status}
    </span>
  );
};

const typeFilters = ["all", "deposit", "withdraw", "match_entry", "match_refund", "prize_credit", "admin_credit", "admin_debit"];

export default function TransactionsPage() {
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    axios.get(`${API}/wallet/transactions`)
      .then((res) => setTransactions(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const filtered = filter === "all" ? transactions : transactions.filter((t) => t.type === filter);

  return (
    <div className="max-w-2xl mx-auto px-4 py-5">
      <h1 className="text-lg font-bold text-gray-900 mb-4">Transaction History</h1>

      {/* Filter chips */}
      <div className="flex gap-2 flex-wrap mb-5">
        {typeFilters.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all border capitalize ${
              filter === f
                ? "bg-orange-500 text-white border-orange-500"
                : "bg-white text-gray-500 border-gray-200 hover:border-orange-300 hover:text-orange-500"
            }`}
          >
            {f.replace(/_/g, " ")}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white rounded-xl border border-gray-100 p-4 animate-pulse flex items-center gap-3">
              <div className="w-9 h-9 bg-gray-100 rounded-full" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 bg-gray-100 rounded w-1/3" />
                <div className="h-3 bg-gray-50 rounded w-1/4" />
              </div>
              <div className="h-5 w-16 bg-gray-100 rounded" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-gray-100">
          <p className="text-3xl mb-2">📋</p>
          <p className="text-gray-500 text-sm">No transactions found</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((t, i) => (
            <motion.div
              key={t._id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03 }}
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
                  {t.description && <p className="text-xs text-gray-400 max-w-[180px] truncate">{t.description}</p>}
                </div>
              </div>
              <div className="flex flex-col items-end gap-1.5">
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
  );
}
