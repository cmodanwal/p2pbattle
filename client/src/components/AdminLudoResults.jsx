import { useState, useEffect } from "react";
import axios from "axios";

const API = import.meta.env.VITE_API_URL;
const SERVER_ORIGIN = API ? API.replace(/\/api\/?$/, "") : "";

function resolveScreenshotUrl(url) {
  if (!url) return "";
  if (url.startsWith("http")) return url;
  return `${SERVER_ORIGIN}${url}`;
}

export default function AdminLudoResults({ showMsg }) {
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedWinners, setSelectedWinners] = useState({});
  const [rejectionReasons, setRejectionReasons] = useState({});
  const [processingId, setProcessingId] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);

  const fetchResults = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API}/admin/ludo-results`);
      setResults(res.data || []);
    } catch (err) {
      showMsg?.("error", err.response?.data?.message || "Failed to load Ludo results");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchResults();
  }, []);

  const handleApprove = async (r) => {
    const winnerId = selectedWinners[r._id];
    if (!winnerId) {
      return showMsg?.("error", "Please select the official winner before approving.");
    }
    if (
      !window.confirm(
        `Approve result and credit ₹${r.matchId?.prizePool} to the selected winner? This action cannot be undone.`
      )
    ) {
      return;
    }

    setProcessingId(r._id);
    try {
      const res = await axios.patch(`${API}/admin/ludo-results/${r._id}/approve`, { winnerId });
      showMsg?.("success", res.data.message);
      await fetchResults();
    } catch (err) {
      showMsg?.("error", err.response?.data?.message || "Failed to approve result");
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (r) => {
    const reason = (rejectionReasons[r._id] || "").trim();
    if (!window.confirm("Reject this result submission?")) return;

    setProcessingId(r._id);
    try {
      const res = await axios.patch(`${API}/admin/ludo-results/${r._id}/reject`, { reason });
      showMsg?.("success", res.data.message);
      await fetchResults();
    } catch (err) {
      showMsg?.("error", err.response?.data?.message || "Failed to reject result");
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold">Ludo Result Verification ({results.length})</h2>
        <button
          onClick={fetchResults}
          className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-medium"
        >
          ↻ Refresh
        </button>
      </div>

      {loading ? (
        <div className="text-center py-16 text-zinc-500">Loading Ludo results...</div>
      ) : results.length === 0 ? (
        <div className="text-center py-16 border border-zinc-800 rounded-2xl text-zinc-500">
          No Ludo result screenshots submitted yet.
        </div>
      ) : (
        <div className="space-y-4">
          {results.map((r) => {
            const match = r.matchId;
            const p1 = match?.creatorId;
            const p2 = match?.opponentId;
            const imgSrc = resolveScreenshotUrl(r.screenshotUrl);
            const isPending = r.status === "PENDING";
            const alreadySettled = match?.payoutStatus === "PAID";

            return (
              <div
                key={r._id}
                className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 flex flex-col lg:flex-row gap-5"
              >
                {/* Screenshot Thumbnail */}
                <div className="w-full lg:w-56 shrink-0">
                  <img
                    src={imgSrc}
                    alt="Ludo Result Screenshot"
                    onClick={() => setPreviewUrl(imgSrc)}
                    className="w-full h-44 object-cover rounded-xl border border-zinc-700 cursor-pointer hover:opacity-90 transition-opacity bg-zinc-950"
                  />
                  <button
                    type="button"
                    onClick={() => setPreviewUrl(imgSrc)}
                    className="mt-2 w-full py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-300 font-medium"
                  >
                    🔍 View Full Screenshot
                  </button>
                </div>

                {/* Details & Actions */}
                <div className="flex-1 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs text-zinc-500 font-mono">
                        Match ID: {match?._id || "—"}
                      </p>
                      <p className="text-sm font-bold text-white mt-0.5">
                        {p1?.name || "Player 1"} ({p1?.phone || "—"}) vs{" "}
                        {p2?.name || "Player 2"} ({p2?.phone || "—"})
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                        r.status === "APPROVED"
                          ? "bg-green-500/20 text-green-400 border-green-500/30"
                          : r.status === "REJECTED"
                          ? "bg-red-500/20 text-red-400 border-red-500/30"
                          : "bg-yellow-500/20 text-yellow-400 border-yellow-500/30"
                      }`}
                    >
                      {r.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="bg-zinc-800 rounded-lg p-2.5">
                      <p className="text-zinc-500">Entry Fee</p>
                      <p className="text-orange-400 font-bold text-sm">₹{match?.entryFee ?? "—"}</p>
                    </div>
                    <div className="bg-zinc-800 rounded-lg p-2.5">
                      <p className="text-zinc-500">Winning Prize</p>
                      <p className="text-green-400 font-bold text-sm">₹{match?.prizePool ?? "—"}</p>
                    </div>
                    <div className="bg-zinc-800 rounded-lg p-2.5">
                      <p className="text-zinc-500">Uploaded By</p>
                      <p className="text-white font-semibold truncate">{r.uploadedBy?.name || "—"}</p>
                    </div>
                    <div className="bg-zinc-800 rounded-lg p-2.5">
                      <p className="text-zinc-500">Submitted At</p>
                      <p className="text-zinc-300">{new Date(r.createdAt).toLocaleString("en-IN")}</p>
                    </div>
                  </div>

                  {isPending && !alreadySettled ? (
                    <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs text-zinc-400 block mb-1">
                            Select Official Winner *
                          </label>
                          <select
                            value={selectedWinners[r._id] || ""}
                            onChange={(e) =>
                              setSelectedWinners((prev) => ({ ...prev, [r._id]: e.target.value }))
                            }
                            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-xs focus:outline-none focus:border-violet-500"
                          >
                            <option value="">— Choose Winner —</option>
                            {p1 && (
                              <option value={p1._id}>
                                Player 1: {p1.name} ({p1.phone})
                              </option>
                            )}
                            {p2 && (
                              <option value={p2._id}>
                                Player 2: {p2.name} ({p2.phone})
                              </option>
                            )}
                          </select>
                        </div>

                        <div>
                          <label className="text-xs text-zinc-400 block mb-1">
                            Rejection Reason (optional)
                          </label>
                          <input
                            type="text"
                            placeholder="Reason if rejecting..."
                            value={rejectionReasons[r._id] || ""}
                            onChange={(e) =>
                              setRejectionReasons((prev) => ({ ...prev, [r._id]: e.target.value }))
                            }
                            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-xs placeholder-zinc-500 focus:outline-none focus:border-red-500"
                          />
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleApprove(r)}
                          disabled={processingId === r._id}
                          className="flex-1 py-2 rounded-lg bg-green-600 hover:bg-green-500 text-white text-xs font-bold disabled:opacity-50"
                        >
                          {processingId === r._id ? "Processing..." : `✅ Approve & Credit ₹${match?.prizePool}`}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReject(r)}
                          disabled={processingId === r._id}
                          className="px-4 py-2 rounded-lg bg-red-600/20 border border-red-500/40 text-red-400 hover:bg-red-600/30 text-xs font-bold disabled:opacity-50"
                        >
                          ❌ Reject
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-zinc-400 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5">
                      {r.status === "APPROVED" && (
                        <span className="text-green-400 font-semibold">
                          ✅ Approved • Winner: {r.selectedWinnerId?.name || match?.winnerId?.name || "—"} • Prize Paid
                        </span>
                      )}
                      {r.status === "REJECTED" && (
                        <span className="text-red-400">
                          ❌ Rejected {r.rejectionReason ? `• Reason: ${r.rejectionReason}` : ""}
                        </span>
                      )}
                      {isPending && alreadySettled && (
                        <span className="text-yellow-400">
                          ⚠️ Match already settled (Winner: {match?.winnerId?.name || "—"})
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Fullscreen Image Preview Modal */}
      {previewUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setPreviewUrl(null)}
        >
          <div className="max-w-3xl w-full text-center" onClick={(e) => e.stopPropagation()}>
            <img
              src={previewUrl}
              alt="Full Ludo Screenshot"
              className="max-h-[85vh] mx-auto rounded-xl border border-zinc-700"
            />
            <button
              type="button"
              onClick={() => setPreviewUrl(null)}
              className="mt-4 px-5 py-2 rounded-lg bg-zinc-800 text-white text-sm font-semibold hover:bg-zinc-700"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
