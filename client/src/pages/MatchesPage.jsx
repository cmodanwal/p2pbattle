import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import axios from "axios";
import { Users, Trophy, Zap, Clock } from "lucide-react";
import LudoMatchmaking from "../components/LudoMatchmaking";

const API = import.meta.env.VITE_API_URL;

const GAMES = [
  // { key: "all", label: "All", emoji: "🎮" },
  { key: "LUDO", label: "Ludo", emoji: "🎲" },
  { key: "BGMI", label: "BGMI", emoji: "🎯" },
];

const STATUS_CONFIG = {
  upcoming: { bg: "bg-blue-50", text: "text-blue-600", border: "border-blue-200", label: "Upcoming" },
  open: { bg: "bg-green-50", text: "text-green-600", border: "border-green-200", label: "Open" },
  full: { bg: "bg-red-50", text: "text-red-500", border: "border-red-200", label: "Full" },
  live: { bg: "bg-orange-50", text: "text-orange-600", border: "border-orange-200", label: "🔴 Live" },
  completed: { bg: "bg-gray-100", text: "text-gray-500", border: "border-gray-200", label: "Completed" },
  cancelled: { bg: "bg-red-50", text: "text-red-500", border: "border-red-200", label: "Cancelled" },
};

const StatusBadge = ({ status }) => {
  const cfg = STATUS_CONFIG[status] || { bg: "bg-gray-100", text: "text-gray-500", border: "border-gray-200", label: status };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${cfg.bg} ${cfg.text} ${cfg.border}`}>
      {cfg.label}
    </span>
  );
};

export default function MatchesPage() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [registering, setRegistering] = useState(null);
  const [messages, setMessages] = useState({});
  const [activeGame, setActiveGame] = useState("LUDO");

  const fetchMatches = async () => {
    try {
      const res = await axios.get(`${API}/matches`);
      setMatches(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchMatches(); }, []);

  const handleRegister = async (matchId) => {
    if (!window.confirm("Confirm registration? Entry fee will be deducted from your wallet.")) return;
    setRegistering(matchId);
    setMessages((p) => ({ ...p, [matchId]: "" }));
    try {
      const res = await axios.post(`${API}/matches/${matchId}/register`);
      setMessages((p) => ({ ...p, [matchId]: { type: "success", text: res.data.message } }));
      fetchMatches();
    } catch (err) {
      setMessages((p) => ({ ...p, [matchId]: { type: "error", text: err.response?.data?.message || "Registration failed" } }));
    } finally {
      setRegistering(null);
    }
  };

  const filtered = activeGame === "LUDO"
    ? matches
    : matches.filter((m) => m.game?.toUpperCase() === activeGame);

  return (
    <div className="max-w-2xl mx-auto px-4 py-5">
      {/* Game Filter Tabs */}
      <div className="flex gap-2 mb-5 overflow-x-auto pb-1 scrollbar-hide">
        {GAMES.map((g) => (
          <button
            key={g.key}
            onClick={() => setActiveGame(g.key)}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap transition-all border ${
              activeGame === g.key
                ? "bg-orange-500 text-white border-orange-500 shadow-sm"
                : "bg-white text-gray-600 border-gray-200 hover:border-orange-300 hover:text-orange-500"
            }`}
          >
            <span>{g.emoji}</span>
            {g.label}
          </button>
        ))}
      </div>

      {activeGame === "LUDO" ? (
        <LudoMatchmaking />
      ) : (
        <>
          {/* Section Title */}
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-gray-800">
              {activeGame === "all" ? "Available Matches" : `${activeGame} Matches`}
            </h2>
            {!loading && (
              <span className="text-xs text-gray-400">{filtered.length} match{filtered.length !== 1 ? "es" : ""}</span>
            )}
          </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-2xl p-4 border border-gray-100 animate-pulse">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 bg-gray-200 rounded-full" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 bg-gray-200 rounded w-1/2" />
                  <div className="h-3 bg-gray-100 rounded w-1/4" />
                </div>
              </div>
              <div className="h-10 bg-gray-100 rounded-xl" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-gray-100">
          <p className="text-5xl mb-3">🎮</p>
          <p className="text-gray-500 font-medium">No matches available</p>
          <p className="text-gray-400 text-sm mt-1">Check back soon!</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((match, idx) => (
            <motion.div
              key={match._id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.04 }}
              className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden"
            >
              {/* Match Header */}
              <div className="flex items-center justify-between px-4 pt-4 pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-orange-50 rounded-full flex items-center justify-center text-xl">
                    {match.game?.toUpperCase() === "LUDO" ? "🎲" : match.game?.toUpperCase() === "BGMI" ? "🎯" : "🎮"}
                  </div>
                  <div>
                    <p className="font-bold text-gray-900 text-sm leading-tight">{match.name}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{match.game}</p>
                  </div>
                </div>
                <StatusBadge status={match.status} />
              </div>

              {/* Stats Row */}
              <div className="grid grid-cols-3 gap-0 border-t border-b border-gray-50 mx-4">
                <div className="py-2.5 text-center border-r border-gray-50">
                  <p className="text-xs text-gray-400 mb-0.5">Entry</p>
                  <p className="text-sm font-bold text-orange-500">
                    {match.entryFee === 0 ? "FREE" : `₹${match.entryFee}`}
                  </p>
                </div>
                <div className="py-2.5 text-center border-r border-gray-50">
                  <p className="text-xs text-gray-400 mb-0.5">Prize</p>
                  <p className="text-sm font-bold text-green-600 flex items-center justify-center gap-0.5">
                    <Trophy size={12} />₹{match.prizePool?.toLocaleString("en-IN")}
                  </p>
                </div>
                <div className="py-2.5 text-center">
                  <p className="text-xs text-gray-400 mb-0.5">Players</p>
                  <p className="text-sm font-bold text-gray-700 flex items-center justify-center gap-0.5">
                    <Users size={12} />
                    {match.totalSlots - match.availableSlots}/{match.totalSlots}
                  </p>
                </div>
              </div>

              {/* Slots Progress */}
              <div className="px-4 pt-2 pb-1">
                <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-orange-400 rounded-full transition-all"
                    style={{ width: `${((match.totalSlots - match.availableSlots) / match.totalSlots) * 100}%` }}
                  />
                </div>
                <div className="flex items-center justify-between mt-1">
                  <span className="text-xs text-gray-400">
                    <Clock size={10} className="inline mr-0.5" />
                    {new Date(match.matchDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}{" "}
                    {new Date(match.matchDate).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                  </span>
                  <span className="text-xs text-gray-400">{match.availableSlots} slots left</span>
                </div>
              </div>

              {/* Message */}
              {messages[match._id] && (
                <p className={`text-xs px-4 pb-1 ${messages[match._id].type === "success" ? "text-green-600" : "text-red-500"}`}>
                  {messages[match._id].text}
                </p>
              )}

              {/* Action Button */}
              <div className="px-4 pb-4 pt-2">
                {match.isRegistered ? (
                  <div className="w-full py-2.5 rounded-xl bg-green-50 border border-green-200 text-green-600 text-center text-sm font-semibold">
                    ✅ Registered
                  </div>
                ) : ["open", "upcoming"].includes(match.status) && match.availableSlots > 0 ? (
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    onClick={() => handleRegister(match._id)}
                    disabled={registering === match._id}
                    className="w-full py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white font-bold text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    <Zap size={15} />
                    {registering === match._id ? "Joining..." : `Join — ${match.entryFee === 0 ? "FREE" : `₹${match.entryFee}`}`}
                  </motion.button>
                ) : (
                  <div className="w-full py-2.5 rounded-xl bg-gray-100 text-gray-400 text-center text-sm font-medium">
                    {match.status === "full" ? "Match Full" : match.status === "cancelled" ? "Cancelled" : "Registration Closed"}
                  </div>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      )}
        </>
      )}
    </div>
  );
}
