import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import { errText } from "../api";

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ username: "", password: "" });
  const [show, setShow] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr(""); setBusy(true);
    try {
      const u = await login(f.username, f.password);
      nav(u.role === "teacher" ? "/teacher" : "/student");
    } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };

  return (
    <div className="auth-wrap">
      <div className="auth-head"><div className="logo">▣</div><h1>ProctorAI</h1><p className="muted">AI-Powered Exam Proctoring System</p></div>
      <form className="card auth-card" onSubmit={submit}>
        <h2>Sign in</h2>
        <label>Username<input required value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} placeholder="Enter your username" /></label>
        <label>Password
          <span className="pw">
            <input required type={show ? "text" : "password"} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} placeholder="Enter your password" />
            <button type="button" className="eye" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button>
          </span>
        </label>
        {err && <div className="err">{err}</div>}
        <button className="btn primary block" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        <p className="muted center">Don't have an account? <Link to="/register">Register</Link></p>
      </form>
    </div>
  );
}
