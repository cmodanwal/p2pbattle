import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useNavigate, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { User, Phone, Lock, CreditCard, Loader2 } from "lucide-react";

const Register = () => {
  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    pin: "",
    confirmPin: "",
    upiId: "123456@upi",
  });
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === "phone") {
      setFormData((p) => ({ ...p, phone: value.replace(/\D/g, "").slice(0, 10) }));
    } else if (name === "pin" || name === "confirmPin") {
      setFormData((p) => ({ ...p, [name]: value.replace(/\D/g, "").slice(0, 6) }));
    } else {
      setFormData((p) => ({ ...p, [name]: value }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!formData.name.trim()) return setError("Full name is required");
    if (!/^\d{10}$/.test(formData.phone)) return setError("Phone number must be exactly 10 digits");
    if (!/^\d{6}$/.test(formData.pin)) return setError("PIN must be exactly 6 digits");
    if (formData.pin !== formData.confirmPin) return setError("PINs do not match");
    if (!/^[\w.\-]+@[\w]+$/.test(formData.upiId)) return setError("Invalid UPI ID format (e.g. name@upi or name@paytm)");

    setLoading(true);
    const res = await register({
      name: formData.name.trim(),
      phone: formData.phone,
      pin: formData.pin,
      upiId: formData.upiId.trim(),
    });
    setLoading(false);

    if (res.success) {
      setSuccess("✅ Registration successful! Redirecting to login...");
      setTimeout(() => navigate("/login"), 2000);
    } else {
      setError(res.message);
    }
  };

  const fields = [
    { name: "name", label: "Full Name", type: "text", icon: User, placeholder: "Enter your full name" },
    { name: "phone", label: "Phone Number", type: "tel", icon: Phone, placeholder: "10-digit mobile number", inputMode: "numeric", maxLength: 10 },
    { name: "pin", label: "6-Digit PIN", type: "password", icon: Lock, placeholder: "Set a 6-digit PIN", inputMode: "numeric", maxLength: 6 },
    { name: "confirmPin", label: "Confirm PIN", type: "password", icon: Lock, placeholder: "Re-enter your PIN", inputMode: "numeric", maxLength: 6 },
    // { name: "upiId", label: "UPI ID", type: "text", icon: CreditCard, placeholder: "e.g. name@paytm or phone@upi" },
  ];

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 p-4">
      {/* Background decoration */}
      <div className="absolute top-0 left-0 w-full h-40 bg-gradient-to-br from-orange-500 to-orange-400 rounded-b-[3rem]" />

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm z-10 relative"
      >
        {/* Logo */}
        <div className="text-center mb-6 mt-2">
          <div className="inline-flex items-center justify-center w-14 h-14 bg-white rounded-2xl shadow-lg mb-2">
            <span className="text-2xl">🏆</span>
          </div>
          <h1 className="text-xl font-bold text-orange-500">Create Account</h1>
          <p className="text-orange-100 text-sm mt-0.5">Join BATTLEMANIA today</p>
        </div>

        {/* Card */}
        <div className="bg-white rounded-3xl shadow-xl p-6">
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-red-50 border border-red-200 text-red-600 p-3 rounded-xl mb-4 text-center text-sm font-medium"
            >
              {error}
            </motion.div>
          )}
          {success && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-green-50 border border-green-200 text-green-600 p-3 rounded-xl mb-4 text-center text-sm font-medium"
            >
              {success}
            </motion.div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {fields.map(({ name, label, type, icon: Icon, placeholder, inputMode, maxLength }) => (
              <div key={name}>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider block mb-1.5">
                  {label}
                </label>
                <div className="relative">
                  <Icon size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type={type}
                    name={name}
                    value={formData[name]}
                    onChange={handleChange}
                    required
                    placeholder={placeholder}
                    inputMode={inputMode}
                    maxLength={maxLength}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl pl-10 pr-4 py-2.5 text-gray-900 placeholder-gray-400 focus:outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 transition-all text-sm"
                  />
                </div>
                {name === "upiId" && (
                  <p className="text-xs text-gray-400 mt-1">Used for withdrawal payments</p>
                )}
              </div>
            ))}

            <motion.button
              whileTap={{ scale: 0.98 }}
              type="submit"
              disabled={loading}
              className="w-full bg-orange-500 hover:bg-orange-600 text-white font-bold py-3.5 rounded-xl transition-colors flex items-center justify-center gap-2 mt-2 disabled:opacity-60"
            >
              {loading ? <><Loader2 size={18} className="animate-spin" /> Registering...</> : "Create Account"}
            </motion.button>
          </form>

          <p className="mt-4 text-center text-sm text-gray-500">
            Already have an account?{" "}
            <Link to="/login" className="text-orange-500 hover:text-orange-600 font-semibold transition-colors">
              Login
            </Link>
          </p>
        </div>
      </motion.div>
    </div>
  );
};

export default Register;
