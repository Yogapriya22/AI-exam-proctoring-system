import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api, { errText } from "../api";
import Webcam from "../components/Webcam.jsx";

const FRAME_INTERVAL_MS = 3000; // frames are analysed at controlled intervals, not continuously
const pad = (n) => String(n).padStart(2, "0");
const clock = (s) => `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
const nice = (t) => ({ no_face: "No face detected", multiple_faces: "Multiple faces detected", looking_away: "Looking away from screen",
  phone_detected: "Mobile phone detected", book_detected: "Book / notes detected", face_mismatch: "Face does not match",
  tab_switch: "Student switched browser tab", window_blur: "Window focus lost", camera_off: "Camera turned off" }[t] || t);

export default function TakeExam() {
  const { id } = useParams();
  const nav = useNavigate();
  const cam = useRef();
  const [phase, setPhase] = useState("verify"); // verify | exam | done
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [exam, setExam] = useState(null);
  const [cur, setCur] = useState(0);
  const [answers, setAnswers] = useState({});
  const [left, setLeft] = useState(0);
  const [alerts, setAlerts] = useState([]);
  const [flag, setFlag] = useState("");
  const [result, setResult] = useState(null);
  const submitted = useRef(false);
  const attempt = exam?.attempt_id;

  // ---------- 1. face verification + start
  const start = async () => {
    setErr(""); setBusy(true);
    const frame = cam.current?.capture(0.85);
    if (!frame) { setBusy(false); return setErr("Camera is not ready yet. Wait a second and try again."); }
    try {
      const { data } = await api.post(`/exams/${id}/start/`, { frame });
      setExam(data); setAnswers(data.answers || {}); setLeft(data.remaining_seconds); setPhase("exam");
    } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };

  // ---------- submit
  const submit = useCallback(async (auto = false) => {
    if (submitted.current) return;
    if (!auto && !confirm("Submit your exam now? You cannot change answers afterwards.")) return;
    submitted.current = true;
    try {
      const { data } = await api.post(`/attempts/${attempt}/submit/`, { answers });
      setResult(data); setPhase("done");
    } catch (x) { submitted.current = false; setErr(errText(x)); }
  }, [attempt, answers]);

  // ---------- timer
  useEffect(() => {
    if (phase !== "exam") return;
    const t = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [phase]);
  useEffect(() => { if (phase === "exam" && left <= 0) submit(true); }, [left, phase, submit]);

  const pushAlert = (msg) => setAlerts((a) => [{ msg, at: new Date().toLocaleTimeString() }, ...a].slice(0, 30));

  const report = useCallback(async (type) => {
    if (!attempt || submitted.current) return;
    try { const { data } = await api.post(`/attempts/${attempt}/violation/`, { type }); pushAlert(data.violation.description); } catch {}
  }, [attempt]);

  // ---------- 2. AI monitoring loop (frame -> Base64 -> backend)
  useEffect(() => {
    if (phase !== "exam") return;
    let busyFlag = false;
    const tick = async () => {
      if (busyFlag || submitted.current) return;
      const frame = cam.current?.capture(0.6);
      if (!frame) return;
      busyFlag = true;
      try {
        const { data } = await api.post(`/attempts/${attempt}/analyze/`, { frame });
        setFlag(data.flags[0] || "");
        data.violations.forEach((v) => pushAlert(v.description || nice(v.type)));
      } catch {} finally { busyFlag = false; }
    };
    const t = setInterval(tick, FRAME_INTERVAL_MS);
    return () => clearInterval(t);
  }, [phase, attempt]);

  // ---------- 3. browser-level monitoring (tab switch, focus loss)
  useEffect(() => {
    if (phase !== "exam") return;
    const onVis = () => document.hidden && report("tab_switch");
    const onBlur = () => setTimeout(() => !document.hidden && !document.hasFocus() && report("window_blur"), 300);
    const onUnload = (e) => { e.preventDefault(); e.returnValue = ""; };
    const block = (e) => e.preventDefault();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", onBlur);
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("contextmenu", block);
    document.addEventListener("copy", block);
    document.addEventListener("paste", block);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("contextmenu", block);
      document.removeEventListener("copy", block);
      document.removeEventListener("paste", block);
    };
  }, [phase, report]);

  const choose = async (qid, opt) => {
    setAnswers((a) => ({ ...a, [qid]: opt }));
    try { await api.post(`/attempts/${attempt}/answer/`, { question: qid, selected: opt }); } catch {}
  };

  // =================================================================== views
  if (phase === "verify")
    return (
      <main className="page narrow center-col">
        <h1>Face verification</h1>
        <p className="muted">Look straight at the camera in good light. Your face must match the photo from registration.</p>
        <div className="card verify">
          <Webcam ref={cam} onError={setErr} />
          {err && <div className="err">{err}</div>}
          <div className="row end"><button className="btn ghost" onClick={() => nav("/student")}>Cancel</button>
            <button className="btn primary" disabled={busy} onClick={start}>{busy ? "Verifying…" : "Verify & start exam"}</button></div>
        </div>
      </main>
    );

  if (phase === "done")
    return (
      <main className="page narrow center-col">
        <div className="card verify center">
          <h1>Exam submitted</h1>
          <p className="big">{result?.score} / {result?.total}</p>
          <p className="muted">Your answers were evaluated automatically. Your teacher can also see the proctoring report.</p>
          <button className="btn primary" onClick={() => nav("/student")}>Back to dashboard</button>
        </div>
      </main>
    );

  const q = exam.questions[cur];
  const answered = Object.values(answers).filter(Boolean).length;
  return (
    <div className="exam-shell">
      <div className="exam-top">
        <div><b>{exam.title}</b><div className="muted small">{answered} / {exam.questions.length} answered</div></div>
        <div className={`timer ${left < 300 ? "low" : ""}`}>{clock(Math.max(left, 0))}</div>
        <div className="row"><span className="pill active">Proctored</span><button className="btn success" onClick={() => submit(false)}>Submit</button></div>
      </div>
      <div className="exam-grid">
        <section className="stack">
          <div className="card">
            <div className="qnav">{exam.questions.map((x, i) => (
              <button key={x.id} className={`${i === cur ? "cur" : answers[x.id] ? "ans" : ""}`} onClick={() => setCur(i)}>{i + 1}</button>))}</div>
            <div className="legend"><span className="cur">Current</span><span className="ans">Answered</span><span>Unanswered</span></div>
          </div>
          <div className="card">
            <div className="accent small">Question {cur + 1} of {exam.questions.length} · {q.marks} mark{q.marks > 1 ? "s" : ""}</div>
            <h2 className="qtext">{q.text}</h2>
            <div className="stack">{Object.entries(q.options).map(([k, v]) => (
              <button key={k} className={`opt ${answers[q.id] === k ? "sel" : ""}`} onClick={() => choose(q.id, k)}><i>{k}</i>{v}</button>))}</div>
            <div className="between mt">
              <button className="btn ghost" disabled={cur === 0} onClick={() => setCur(cur - 1)}>Previous</button>
              {cur < exam.questions.length - 1
                ? <button className="btn primary" onClick={() => setCur(cur + 1)}>Next</button>
                : <button className="btn success" onClick={() => submit(false)}>Submit exam</button>}
            </div>
            {err && <div className="err mt">{err}</div>}
          </div>
        </section>
        <aside className="stack">
          <div className="card">
            <div className="between"><b className="small">Live monitoring</b><span className="dot" /></div>
            <Webcam ref={cam} className="small-cam" onStop={() => report("camera_off")} onError={(m) => { setErr(m); report("camera_off"); }} />
            {flag && <div className="flag">Detecting: {flag}</div>}
          </div>
          <div className="card">
            <b className="small">Alerts ({alerts.length})</b>
            <div className="alerts">{alerts.length === 0 && <span className="muted small">No alerts. Keep going.</span>}
              {alerts.map((a, i) => <div className="alert" key={i}>{a.msg}<span>{a.at}</span></div>)}</div>
          </div>
          <div className="card muted small"><b>Being monitored for</b><ul><li>Face presence & count</li><li>Eye / gaze direction</li><li>Phone / device detection</li><li>Tab & window switching</li></ul></div>
        </aside>
      </div>
    </div>
  );
}
