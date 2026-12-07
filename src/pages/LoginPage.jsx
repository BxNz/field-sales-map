import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { isFirebaseConfigured } from "../lib/firebase";

const ERRORS = {
  "auth/invalid-credential": "ອີເມວ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ",
  "auth/invalid-email": "ຮູບແບບອີເມວບໍ່ຖືກຕ້ອງ",
  "auth/user-disabled": "ບັນຊີນີ້ຖືກລະງັບ ກະລຸນາຕິດຕໍ່ຜູ້ດູແລລະບົບ",
  "auth/too-many-requests": "ພະຍາຍາມຫຼາຍຄັ້ງເກີນໄປ ກະລຸນາລໍຖ້າຈັກໜ້ອຍ ແລ້ວລອງໃໝ່",
  "auth/network-request-failed": "ບໍ່ສາມາດເຊື່ອມຕໍ່ອິນເຕີເນັດ ກະລຸນາກວດສັນຍານ ແລ້ວລອງອີກຄັ້ງ",
};

export default function LoginPage() {
  const { user, loading, login, resetPassword } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  if (!loading && user) return <Navigate to={from} replace />;

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setInfo("");
    setBusy(true);
    try {
      await login(email, password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(ERRORS[err.code] || "ເຂົ້າລະບົບບໍ່ສຳເລັດ ກະລຸນາລອງອີກຄັ້ງ");
    } finally {
      setBusy(false);
    }
  }

  async function onReset() {
    setError("");
    setInfo("");
    if (!email.trim()) {
      setError("ກະລຸນາປ້ອນອີເມວກ່ອນ ແລ້ວກົດລືມລະຫັດຜ່ານອີກຄັ້ງ");
      return;
    }
    try {
      await resetPassword(email);
      setInfo("ສົ່ງລິ້ງຕັ້ງລະຫັດຜ່ານໃໝ່ໄປທີ່ອີເມວແລ້ວ");
    } catch (err) {
      setError(ERRORS[err.code] || "ສົ່ງອີເມວບໍ່ສຳເລັດ ກະລຸນາລອງອີກຄັ້ງ");
    }
  }

  return (
    <main className="login">
      <aside className="login__art" aria-hidden="true">
        <svg viewBox="0 0 400 520" preserveAspectRatio="xMidYMid slice">
          <g fill="none" stroke="currentColor" strokeWidth="1.2" opacity=".35">
            <path d="M-20 420 C 80 380, 120 300, 220 310 S 380 250, 430 160" />
            <path d="M-20 450 C 90 410, 140 340, 230 350 S 390 290, 430 210" />
            <path d="M-20 480 C 100 440, 160 380, 240 390 S 400 330, 430 260" />
            <path d="M-20 390 C 70 350, 100 260, 210 270 S 370 210, 430 110" />
          </g>
          <g fill="#F2A900">
            <circle cx="120" cy="150" r="7" />
            <circle cx="205" cy="205" r="7" />
            <circle cx="290" cy="130" r="7" />
            <circle cx="170" cy="290" r="7" />
            <circle cx="320" cy="260" r="7" />
            <circle cx="90" cy="250" r="7" />
          </g>
          <g fill="none" stroke="#F2A900" strokeWidth="1.5" opacity=".6">
            <circle cx="205" cy="205" r="22" />
            <circle cx="290" cy="130" r="22" />
          </g>
        </svg>
        <p className="login__tagline">
          ທຸກຮ້ານທີ່ຢູ່ໃນແຜນທີ່
          <br />
          ທຸກສາຍຮູ້ວ່າໄປໃສຕໍ່
        </p>
      </aside>

      <section className="login__panel">
        <form className="login__form" onSubmit={onSubmit} noValidate>
          <h1>ເຂົ້າສູ່ລະບົບ</h1>
          <p className="muted">ໃຊ້ບັນຊີທີ່ຜູ້ດູແລະລະບົບສ້າງໃຫ້</p>

          {!isFirebaseConfigured && (
            <p className="alert alert--warn" role="alert">
              ຍັງບໍ່ໄດ້ຕັ້ງຄ່າ Firebase — ຄັດລອກ <code>.env.example</code> ເປັນ{" "}
              <code>.env.local</code> ແລ້ວໃສ່ຄ່າຈາກ Firebase Console
            </p>
          )}

          <label>
            ອີເມວ
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>

          <label>
            ລະຫັດຜ່ານ
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>

          {error && (
            <p className="alert alert--error" role="alert">
              {error}
            </p>
          )}
          {info && <p className="alert alert--ok">{info}</p>}

          <button className="btn" type="submit" disabled={busy || !email || !password}>
            {busy ? "ກຳລັງເຂົ້າສູ່ລະບົບ…" : "ເຂົ້າສູ່ລະບົບ"}
          </button>
          <button className="link" type="button" onClick={onReset}>
            ລືມລະຫັດຜ່ານ?
          </button>
        </form>
      </section>
    </main>
  );
}
