import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { errText } from "../api";
import Webcam from "../components/Webcam.jsx";

const empty = { username: "", email: "", first_name: "", last_name: "", password: "", confirm_password: "", roll_number: "", department: "" };

export default function Register() {
  const nav = useNavigate();
  const cam = useRef();
  const [role, setRole] = useState("student");
  const [f, setF] = useState(empty);
  const [photo, setPhoto] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    if (role === "student" && !photo) return setErr("Capture your face before registering.");
    setBusy(true);
    try {
      await api.post("/auth/register/", { ...f, role, face_image: role === "student" ? photo : "" });
      nav("/login");
    } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };

  return (
    <div className="auth-wrap">
      <div className="auth-head"><h1>Create account</h1></div>
      <form className="card auth-card wide" onSubmit={submit}>
        <div className="seg">
          <button type="button" className={role === "student" ? "on" : ""} onClick={() => setRole("student")}>Student</button>
          <button type="button" className={role === "teacher" ? "on" : ""} onClick={() => setRole("teacher")}>Teacher</button>
        </div>

        {role === "student" && (
          <div className="face-box">
            {photo ? <img src={photo} alt="Captured face" className="cam" /> : <Webcam ref={cam} onError={setErr} />}
            <div className="row center">
              {photo
                ? <button type="button" className="btn ghost sm" onClick={() => setPhoto(null)}>Retake</button>
                : <button type="button" className="btn ghost sm" onClick={() => setPhoto(cam.current.capture(0.9))}>Capture face</button>}
            </div>
            <p className="muted small center">Your face is used to verify your identity before and during exams.</p>
          </div>
        )}

        <input required placeholder="Username" value={f.username} onChange={set("username")} />
        <input required type="email" placeholder="Email" value={f.email} onChange={set("email")} />
        <div className="two">
          <input required placeholder="First name" value={f.first_name} onChange={set("first_name")} />
          <input placeholder="Last name" value={f.last_name} onChange={set("last_name")} />
        </div>
        <div className="two">
          <input required type="password" minLength={6} placeholder="Password" value={f.password} onChange={set("password")} />
          <input required type="password" placeholder="Confirm password" value={f.confirm_password} onChange={set("confirm_password")} />
        </div>
        {role === "student" && (
          <div className="two">
            <input required placeholder="Roll number" value={f.roll_number} onChange={set("roll_number")} />
            <input required placeholder="Department" value={f.department} onChange={set("department")} />
          </div>
        )}
        {err && <div className="err">{err}</div>}
        <button className="btn primary" disabled={busy}>{busy ? "Registering…" : "Register"}</button>
        <p className="muted">Already have an account? <Link to="/login">Login</Link></p>
      </form>
    </div>
  );
}
