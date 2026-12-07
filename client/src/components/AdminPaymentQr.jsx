import { useState, useEffect, useRef } from "react";
import axios from "axios";

const API = import.meta.env.VITE_API_URL;

export default function AdminPaymentQr({ showMsg }) {
  const [currentQrUrl, setCurrentQrUrl] = useState(null);
  const [savedIsActive, setSavedIsActive] = useState(false);
  const [isActive, setIsActive] = useState(false);
  const [instructions, setInstructions] = useState("");
  const [storageType, setStorageType] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef(null);

  const fetchQr = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API}/admin/payment-qr`);
      const active = Boolean(res.data.isActive);
      setCurrentQrUrl(res.data.qrImageUrl || null);
      setSavedIsActive(active);
      setIsActive(active);
      setInstructions(res.data.instructions || "");
      setStorageType(res.data.storageType || null);
    } catch (err) {
      showMsg?.("error", err.response?.data?.message || "Failed to load payment QR settings");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQr();
  }, []);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    const reader = new FileReader();
    reader.onload = () => setPreviewUrl(reader.result);
    reader.readAsDataURL(file);
  };

  const clearSelectedFile = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (isActive && !selectedFile && !currentQrUrl) {
      return showMsg?.("error", "Please upload a QR code image before activating.");
    }

    setSaving(true);
    try {
      const formData = new FormData();
      if (selectedFile) formData.append("qrImage", selectedFile);
      formData.append("isActive", String(isActive));
      formData.append("instructions", instructions);

      const res = await axios.put(`${API}/admin/payment-qr`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      const nextActive = Boolean(res.data.isActive);
      setCurrentQrUrl(res.data.qrImageUrl);
      setSavedIsActive(nextActive);
      setIsActive(nextActive);
      setInstructions(res.data.instructions || "");
      setStorageType(res.data.storageType || storageType);
      clearSelectedFile();
      showMsg?.("success", res.data.message || "Payment QR saved!");
    } catch (err) {
      showMsg?.("error", err.response?.data?.message || "Failed to save payment QR");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="text-center py-16 text-zinc-500">Loading Payment QR settings...</div>;
  }

  const displayedQr = previewUrl || currentQrUrl;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold tracking-wide">PAYMENT QR MANAGEMENT</h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Upload and manage the PhonePe / UPI QR code shown to players on Add Money
          </p>
        </div>
        <span
          className={`px-3 py-1 rounded-full text-xs font-bold border ${
            savedIsActive && currentQrUrl
              ? "bg-green-500/20 text-green-400 border-green-500/30"
              : "bg-zinc-800 text-zinc-400 border-zinc-700"
          }`}
        >
          {savedIsActive && currentQrUrl ? "🟢 Active" : "⚪ Inactive"}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Current / Preview QR Card */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 flex flex-col items-center justify-center text-center">
          <p className="text-xs text-zinc-400 uppercase tracking-widest mb-4">
            {previewUrl ? "New QR Preview (Unsaved)" : "Currently Active QR Code"}
          </p>
          {displayedQr ? (
            <div className="bg-white p-4 rounded-2xl shadow-lg mb-3">
              <img
                src={displayedQr}
                alt="Payment QR Code"
                className="w-56 h-56 object-contain mx-auto"
              />
            </div>
          ) : (
            <div className="w-56 h-56 rounded-2xl border-2 border-dashed border-zinc-700 flex flex-col items-center justify-center text-zinc-500 mb-3">
              <span className="text-4xl mb-2">📱</span>
              <span className="text-xs">No QR code uploaded</span>
            </div>
          )}
          {previewUrl && (
            <button
              type="button"
              onClick={clearSelectedFile}
              className="text-xs text-red-400 hover:text-red-300 underline mb-2"
            >
              Cancel new image selection
            </button>
          )}
          {storageType && (
            <p className="text-[11px] text-zinc-500">
              Storage: <span className="font-mono text-zinc-400">{storageType}</span>
            </p>
          )}
        </div>

        {/* Upload & Controls Form */}
        <form onSubmit={handleSave} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-5">
          <div>
            <label className="text-xs text-zinc-400 block mb-2">
              {currentQrUrl ? "Replace QR Code Image (JPG, PNG, WEBP)" : "Upload QR Code Image (JPG, PNG, WEBP)"}
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="block w-full text-xs text-zinc-400 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-violet-600 file:text-white hover:file:bg-violet-500 cursor-pointer"
            />
            {selectedFile && (
              <p className="text-xs text-green-400 mt-1.5">Selected: {selectedFile.name}</p>
            )}
          </div>

          <div className="flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded-xl p-4">
            <div>
              <p className="text-sm font-semibold text-white">Activate QR Code</p>
              <p className="text-xs text-zinc-500">Allow players to scan & submit deposit requests</p>
            </div>
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-5 h-5 accent-violet-500 cursor-pointer"
            />
          </div>

          <div>
            <label className="text-xs text-zinc-400 block mb-1.5">
              Player Payment Instructions
            </label>
            <textarea
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              rows={4}
              placeholder="e.g. Scan this QR code in PhonePe, pay the exact amount, and enter your 12-digit UTR number below."
              className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-3 py-2.5 text-white text-sm placeholder-zinc-500 focus:outline-none focus:border-violet-500 resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-semibold text-sm transition-colors disabled:opacity-50"
          >
            {saving ? "Saving..." : "💾 Save Changes"}
          </button>
        </form>
      </div>
    </div>
  );
}
