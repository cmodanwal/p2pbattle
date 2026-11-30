import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import axios from "axios";
import { useAuth } from "../context/AuthContext";
import {
  Plus,
  Trophy,
  Clock,
  Zap,
  XCircle,
  RefreshCw,
  Swords,
  Copy,
  CheckCircle,
  KeyRound,
  Upload,
  Play,
} from "lucide-react";

const API = import.meta.env.VITE_API_URL;
const PRESET_AMOUNTS = [50, 100, 150, 200];

function formatTimeLeft(expiresAt, nowMs) {
  const diff = Math.max(0, new Date(expiresAt).getTime() - nowMs);
  const totalSec = Math.floor(diff / 1000);
  const mins = String(Math.floor(totalSec / 60)).padStart(2, "0");
  const secs = String(totalSec % 60).padStart(2, "0");
  return { text: `${mins}:${secs}`, expired: diff <= 0 };
}

const LUDO_STATUS_BADGE = {
  OPEN: "bg-green-50 text-green-600 border-green-200",
  MATCHED: "bg-orange-50 text-orange-600 border-orange-200",
  IN_PROGRESS: "bg-blue-50 text-blue-600 border-blue-200",
  COMPLETED: "bg-emerald-50 text-emerald-600 border-emerald-200",
  EXPIRED: "bg-gray-100 text-gray-500 border-gray-200",
  CANCELLED: "bg-red-50 text-red-500 border-red-200",
};

const RESULT_STATUS_BADGE = {
  PENDING: "bg-yellow-50 text-yellow-700 border-yellow-200",
  APPROVED: "bg-green-50 text-green-700 border-green-200",
  REJECTED: "bg-red-50 text-red-600 border-red-200",
};

export default function LudoMatchmaking() {
  const { user, refreshUser } = useAuth();
  const [amount, setAmount] = useState("50");
  const [openMatches, setOpenMatches] = useState([]);
  const [myMatches, setMyMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [joiningId, setJoiningId] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [nowMs, setNowMs] = useState(Date.now());

  // Room creation state per matchId: { [matchId]: { roomId, roomPassword } }
  const [roomInputs, setRoomInputs] = useState({});
  const [startingMatchId, setStartingMatchId] = useState(null);
  const [copiedKey, setCopiedKey] = useState("");

  // Result upload state
  const [activeUploadMatchId, setActiveUploadMatchId] = useState(null);
  const [resultFiles, setResultFiles] = useState({});
  const [uploadingMatchId, setUploadingMatchId] = useState(null);

  const fetchLudoMatches = useCallback(async () => {
    try {
      const res = await axios.get(`${API}/ludo/matches`);
      setOpenMatches(res.data.openMatches || []);
      setMyMatches(res.data.myMatches || []);
    } catch (err) {
      console.error("Failed to fetch Ludo matches:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLudoMatches();
    const pollTimer = setInterval(fetchLudoMatches, 10000);
    return () => clearInterval(pollTimer);
  }, [fetchLudoMatches]);

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  const handleCopy = async (text, key) => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(""), 2000);
  };

  const handleCreateMatch = async (e) => {
    e.preventDefault();
    setFeedback(null);
    const numAmount = Number(amount);

    if (!Number.isFinite(numAmount) || !Number.isInteger(numAmount) || numAmount < 50) {
      return setFeedback({ type: "error", text: "Minimum entry amount is ₹50 (whole rupees)." });
    }

    setCreating(true);
    try {
      const res = await axios.post(`${API}/ludo/matches`, { amount: numAmount });
      setFeedback({ type: "success", text: res.data.message });
      await Promise.all([fetchLudoMatches(), refreshUser?.()]);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err.response?.data?.message || "Failed to create Ludo match",
      });
    } finally {
      setCreating(false);
    }
  };

  const handleJoinMatch = async (match) => {
    setFeedback(null);
    if (!window.confirm(`Join ${match.creatorId?.name || "player"}'s Ludo match for ₹${match.entryFee}?`)) {
      return;
    }

    setJoiningId(match._id);
    try {
      const res = await axios.post(`${API}/ludo/matches/${match._id}/join`);
      setFeedback({ type: "success", text: res.data.message });
      await Promise.all([fetchLudoMatches(), refreshUser?.()]);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err.response?.data?.message || "Failed to join match",
      });
      fetchLudoMatches();
    } finally {
      setJoiningId(null);
    }
  };

  const handleCancelMatch = async (matchId) => {
    setFeedback(null);
    if (!window.confirm("Cancel this match and refund the entry fee to your wallet?")) return;

    setCancellingId(matchId);
    try {
      const res = await axios.post(`${API}/ludo/matches/${matchId}/cancel`);
      setFeedback({ type: "success", text: res.data.message });
      await Promise.all([fetchLudoMatches(), refreshUser?.()]);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err.response?.data?.message || "Failed to cancel match",
      });
    } finally {
      setCancellingId(null);
    }
  };

  const handleStartMatch = async (e, matchId) => {
    e.preventDefault();
    setFeedback(null);
    const input = roomInputs[matchId] || {};
    if (!input.roomId?.trim() || !input.roomPassword?.trim()) {
      return setFeedback({ type: "error", text: "Please enter both Room ID and Password." });
    }

    setStartingMatchId(matchId);
    try {
      const res = await axios.post(`${API}/ludo/matches/${matchId}/room`, {
        roomId: input.roomId.trim(),
        roomPassword: input.roomPassword.trim(),
      });
      setFeedback({ type: "success", text: res.data.message });
      await fetchLudoMatches();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err.response?.data?.message || "Failed to submit room details",
      });
    } finally {
      setStartingMatchId(null);
    }
  };

  const handleResultSubmit = async (e, matchId) => {
    e.preventDefault();
    setFeedback(null);
    const file = resultFiles[matchId];
    if (!file) {
      return setFeedback({ type: "error", text: "Please select a JPG, JPEG, or PNG screenshot." });
    }

    setUploadingMatchId(matchId);
    try {
      const formData = new FormData();
      formData.append("screenshot", file);

      const res = await axios.post(`${API}/ludo/matches/${matchId}/result`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setFeedback({ type: "success", text: res.data.message });
      setActiveUploadMatchId(null);
      setResultFiles((prev) => ({ ...prev, [matchId]: null }));
      await fetchLudoMatches();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err.response?.data?.message || "Failed to upload screenshot",
      });
    } finally {
      setUploadingMatchId(null);
    }
  };

  const currentUserId = String(user?._id || user?.id || "");
  const visibleOpenMatches = openMatches.filter((m) => !formatTimeLeft(m.expiresAt, nowMs).expired);

  return (
    <div className="space-y-6">
      {/* Create Ludo Match Card */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="text-xl">🎲</span>
            <div>
              <h3 className="text-sm font-bold text-gray-900">Create Ludo Challenge</h3>
              <p className="text-xs text-gray-400">Min ₹50 • Auto-refunds in 10 mins if unjoined</p>
            </div>
          </div>
          <span className="text-xs font-semibold text-green-600 bg-green-50 border border-green-200 px-2.5 py-1 rounded-full">
            Win ₹{Number(amount) >= 50 ? (Number(amount) * 2).toLocaleString("en-IN") : 100}
          </span>
        </div>

        {/* Preset Amount Pills */}
        <div className="grid grid-cols-4 gap-2 mb-3">
          {PRESET_AMOUNTS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setAmount(String(preset))}
              className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                Number(amount) === preset
                  ? "bg-orange-500 text-white border-orange-500 shadow-sm"
                  : "bg-gray-50 text-gray-700 border-gray-200 hover:border-orange-300 hover:text-orange-500"
              }`}
            >
              ₹{preset}
            </button>
          ))}
        </div>

        {/* Custom Amount + Create */}
        <form onSubmit={handleCreateMatch} className="flex gap-2">
          <div className="relative flex-1">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-sm">₹</span>
            <input
              type="number"
              min="50"
              step="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Enter amount (min ₹50)"
              required
              className="w-full bg-gray-50 border border-gray-200 rounded-xl pl-8 pr-3 py-2.5 text-sm font-semibold text-gray-900 placeholder-gray-400 focus:outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100"
            />
          </div>
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="submit"
            disabled={creating}
            className="px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold text-sm flex items-center gap-1.5 transition-colors disabled:opacity-50 shrink-0"
          >
            <Plus size={16} />
            {creating ? "Creating..." : "Set Match"}
          </motion.button>
        </form>

        {feedback && (
          <div
            className={`mt-3 p-3 rounded-xl text-xs font-medium border ${
              feedback.type === "success"
                ? "bg-green-50 text-green-700 border-green-200"
                : "bg-red-50 text-red-600 border-red-200"
            }`}
          >
            {feedback.text}
          </div>
        )}
      </div>

      {/* Open Ludo Matches List */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wide">
            Open Ludo Matches ({visibleOpenMatches.length})
          </h3>
          <button
            type="button"
            onClick={fetchLudoMatches}
            className="text-xs text-gray-400 hover:text-orange-500 flex items-center gap-1 transition-colors"
          >
            <RefreshCw size={12} /> Refresh
          </button>
        </div>

        {loading ? (
          <div className="space-y-2.5">
            {[1, 2].map((i) => (
              <div key={i} className="bg-white rounded-2xl p-4 border border-gray-100 animate-pulse h-24" />
            ))}
          </div>
        ) : visibleOpenMatches.length === 0 ? (
          <div className="text-center py-10 bg-white rounded-2xl border border-gray-100">
            <p className="text-3xl mb-2">🎲</p>
            <p className="text-gray-500 text-sm font-medium">No open Ludo challenges right now</p>
            <p className="text-gray-400 text-xs mt-1">Create one above to challenge other players!</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleOpenMatches.map((match) => {
              const isCreator = String(match.creatorId?._id || match.creatorId) === currentUserId;
              const timer = formatTimeLeft(match.expiresAt, nowMs);

              return (
                <motion.div
                  key={match._id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 bg-orange-50 rounded-full flex items-center justify-center text-lg shrink-0">
                        🎲
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-gray-900 text-sm truncate">
                          {match.creatorId?.name || "Player"}
                          {isCreator && <span className="ml-1.5 text-[11px] text-orange-500 font-semibold">(You)</span>}
                        </p>
                        <div className="flex items-center gap-3 text-xs text-gray-400 mt-0.5">
                          <span className="font-semibold text-orange-500">Entry: ₹{match.entryFee}</span>
                          <span className="font-semibold text-green-600 flex items-center gap-0.5">
                            <Trophy size={11} /> Win: ₹{match.prizePool}
                          </span>
                          <span className="flex items-center gap-0.5">
                            <Clock size={11} /> {timer.text}
                          </span>
                        </div>
                      </div>
                    </div>

                    {isCreator ? (
                      <button
                        type="button"
                        onClick={() => handleCancelMatch(match._id)}
                        disabled={cancellingId === match._id}
                        className="px-3.5 py-2 rounded-xl border border-red-200 text-red-500 hover:bg-red-50 text-xs font-bold flex items-center gap-1 shrink-0 disabled:opacity-50"
                      >
                        <XCircle size={14} />
                        {cancellingId === match._id ? "..." : "Cancel"}
                      </button>
                    ) : (
                      <motion.button
                        whileTap={{ scale: 0.96 }}
                        type="button"
                        onClick={() => handleJoinMatch(match)}
                        disabled={joiningId === match._id}
                        className="px-4 py-2 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold flex items-center gap-1 shrink-0 disabled:opacity-50"
                      >
                        <Zap size={13} />
                        {joiningId === match._id ? "Joining..." : "JOIN"}
                      </motion.button>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* My Ludo Matches */}
      {myMatches.length > 0 && (
        <div>
          <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wide mb-3">
            My Ludo Matches
          </h3>
          <div className="space-y-3">
            {myMatches.map((m) => {
              const isCreator = String(m.creatorId?._id || m.creatorId) === currentUserId;
              const myResult = m.myResult;
              const canSubmitResult =
                ["MATCHED", "IN_PROGRESS"].includes(m.status) &&
                m.payoutStatus !== "PAID" &&
                (!myResult || myResult.status === "REJECTED");

              return (
                <div
                  key={m._id}
                  className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm space-y-3"
                >
                  {/* Top Summary */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-gray-900">
                        <Swords size={14} className="text-orange-500 shrink-0" />
                        <span className="truncate">
                          {m.creatorId?.name || "Player"} vs {m.opponentId?.name || "Waiting..."}
                        </span>
                      </div>
                      <p className="text-xs text-gray-400 mt-0.5">
                        Entry: ₹{m.entryFee} • Prize: ₹{m.prizePool}
                        {m.refundStatus === "REFUNDED" && " • Refunded"}
                        {m.winnerId && ` • Winner: ${m.winnerId.name}`}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0 ${
                        LUDO_STATUS_BADGE[m.status] || "bg-gray-100 text-gray-500 border-gray-200"
                      }`}
                    >
                      {m.status.replace("_", " ")}
                    </span>
                  </div>

                  {/* Player 1: Enter Room ID & Password when MATCHED */}
                  {m.status === "MATCHED" && isCreator && (
                    <form
                      onSubmit={(e) => handleStartMatch(e, m._id)}
                      className="bg-orange-50 border border-orange-200 rounded-xl p-3 space-y-2.5"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold text-orange-700">
                        <KeyRound size={14} />
                        Create a private room in Ludo King & enter details:
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder="Room ID"
                          value={roomInputs[m._id]?.roomId || ""}
                          onChange={(e) =>
                            setRoomInputs((p) => ({
                              ...p,
                              [m._id]: { ...p[m._id], roomId: e.target.value },
                            }))
                          }
                          required
                          className="bg-white border border-orange-200 rounded-lg px-3 py-2 text-xs font-semibold text-gray-900 focus:outline-none focus:border-orange-500"
                        />
                        <input
                          type="text"
                          placeholder="Password"
                          value={roomInputs[m._id]?.roomPassword || ""}
                          onChange={(e) =>
                            setRoomInputs((p) => ({
                              ...p,
                              [m._id]: { ...p[m._id], roomPassword: e.target.value },
                            }))
                          }
                          required
                          className="bg-white border border-orange-200 rounded-lg px-3 py-2 text-xs font-semibold text-gray-900 focus:outline-none focus:border-orange-500"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={startingMatchId === m._id}
                        className="w-full py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        <Play size={13} />
                        {startingMatchId === m._id ? "Starting..." : "START MATCH"}
                      </button>
                    </form>
                  )}

                  {/* Player 2 waiting for Room ID */}
                  {m.status === "MATCHED" && !isCreator && (
                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 text-xs text-gray-600">
                      ⏳ Waiting for <span className="font-semibold">{m.creatorId?.name}</span> to create a Ludo King room and share Room ID & Password...
                    </div>
                  )}

                  {/* Room Credentials (visible to both participants once IN_PROGRESS or COMPLETED) */}
                  {["IN_PROGRESS", "COMPLETED"].includes(m.status) && m.roomId && (
                    <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 space-y-2">
                      <p className="text-[11px] font-bold text-blue-700 uppercase tracking-wide flex items-center gap-1">
                        <KeyRound size={12} /> Ludo King Room Details
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="bg-white rounded-lg px-2.5 py-2 border border-blue-100 flex items-center justify-between gap-1">
                          <div className="min-w-0">
                            <p className="text-[10px] text-gray-400">Room ID</p>
                            <p className="text-xs font-mono font-bold text-gray-900 truncate">{m.roomId}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopy(m.roomId, `${m._id}-id`)}
                            className="text-blue-600 hover:text-blue-800 p-1 shrink-0"
                            title="Copy Room ID"
                          >
                            {copiedKey === `${m._id}-id` ? <CheckCircle size={14} className="text-green-600" /> : <Copy size={14} />}
                          </button>
                        </div>
                        <div className="bg-white rounded-lg px-2.5 py-2 border border-blue-100 flex items-center justify-between gap-1">
                          <div className="min-w-0">
                            <p className="text-[10px] text-gray-400">Password</p>
                            <p className="text-xs font-mono font-bold text-gray-900 truncate">{m.roomPassword}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopy(m.roomPassword, `${m._id}-pw`)}
                            className="text-blue-600 hover:text-blue-800 p-1 shrink-0"
                            title="Copy Password"
                          >
                            {copiedKey === `${m._id}-pw` ? <CheckCircle size={14} className="text-green-600" /> : <Copy size={14} />}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Submission Status Badge */}
                  {myResult && (
                    <div className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs">
                      <div>
                        <span className="text-gray-500">Your Result: </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                            RESULT_STATUS_BADGE[myResult.status] || ""
                          }`}
                        >
                          {myResult.status}
                        </span>
                        {myResult.status === "REJECTED" && myResult.rejectionReason && (
                          <p className="text-[11px] text-red-500 mt-1">Reason: {myResult.rejectionReason}</p>
                        )}
                      </div>
                      <a
                        href={myResult.screenshotUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-orange-500 hover:underline font-semibold"
                      >
                        View Screenshot
                      </a>
                    </div>
                  )}

                  {/* Submit Result Button & Form */}
                  {canSubmitResult && (
                    <div>
                      {activeUploadMatchId === m._id ? (
                        <form
                          onSubmit={(e) => handleResultSubmit(e, m._id)}
                          className="bg-green-50 border border-green-200 rounded-xl p-3 space-y-2.5"
                        >
                          <p className="text-xs font-bold text-green-800">
                            Upload Ludo King Winning Screenshot (JPG, JPEG, PNG)
                          </p>
                          <input
                            type="file"
                            accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                            onChange={(e) =>
                              setResultFiles((p) => ({ ...p, [m._id]: e.target.files?.[0] || null }))
                            }
                            required
                            className="block w-full text-xs text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-green-600 file:text-white hover:file:bg-green-700"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setActiveUploadMatchId(null)}
                              className="flex-1 py-2 rounded-lg border border-gray-300 text-gray-600 text-xs font-semibold bg-white"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={uploadingMatchId === m._id}
                              className="flex-1 py-2 rounded-lg bg-green-600 hover:bg-green-700 text-white text-xs font-bold disabled:opacity-50"
                            >
                              {uploadingMatchId === m._id ? "Uploading..." : "Submit Screenshot"}
                            </button>
                          </div>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActiveUploadMatchId(m._id)}
                          className="w-full py-2.5 rounded-xl bg-green-500 hover:bg-green-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Upload size={14} />
                          SUBMIT RESULT
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
