import { Fragment, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api, { fmt } from "../api";

const label = (t) => t.replace(/_/g, " ");

export default function Reports() {
  const { id } = useParams();
  const nav = useNavigate();
  const [tab, setTab] = useState("results");
  const [res, setRes] = useState(null);
  const [pr, setPr] = useState(null);
  const [open, setOpen] = useState(null);
  const [detail, setDetail] = useState([]);

  useEffect(() => {
    api.get(`/exams/${id}/results/`).then((r) => setRes(r.data));
    api.get(`/exams/${id}/proctoring-report/`).then((r) => setPr(r.data));
  }, [id]);

  const toggle = async (aid) => {
    if (open === aid) return setOpen(null);
    setOpen(aid); setDetail([]);
    setDetail((await api.get(`/attempts/${aid}/violations/`)).data);
  };

  return (
    <main className="page">
      <button className="btn ghost sm" onClick={() => nav(-1)}>← Back</button>
      <h1 className="mt">Reports</h1>
      <p className="muted small">Exam: <b>{res?.exam}</b> · {res?.assigned} students assigned</p>
      <div className="tabs">
        <button className={tab === "results" ? "on" : ""} onClick={() => setTab("results")}>Exam results</button>
        <button className={tab === "proctor" ? "on" : ""} onClick={() => setTab("proctor")}>Proctoring report</button>
      </div>

      <div className="card scroll">
        {tab === "results" ? (
          <table>
            <thead><tr><th>Student</th><th>Roll no.</th><th>Score</th><th>Percentage</th><th>Submitted</th></tr></thead>
            <tbody>
              {res?.results.map((r) => <tr key={r.attempt_id}><td>{r.student}</td><td>{r.roll_number}</td><td>{r.score}/{r.total}</td><td>{r.percentage}%</td><td>{r.submitted ? fmt(r.submitted_at) : <span className="warn">In progress</span>}</td></tr>)}
              {res?.results.length === 0 && <tr><td colSpan="5" className="muted">No student has attempted this exam yet.</td></tr>}
            </tbody>
          </table>
        ) : (
          <table>
            <thead><tr><th>Student</th><th>Roll no.</th><th>Face verified</th><th>Violations</th><th>Breakdown</th><th>Score</th><th></th></tr></thead>
            <tbody>
              {pr?.report.map((r) => (
                <Fragment key={r.attempt_id}>
                  <tr>
                    <td>{r.student}</td><td>{r.roll_number}</td>
                    <td><span className={`pill ${r.face_verified ? "active" : "draft"}`}>{r.face_verified ? "Yes" : "No"}</span></td>
                    <td className={r.total_violations ? "bad" : ""}><b>{r.total_violations}</b>{r.high_severity > 0 && <span className="muted small"> ({r.high_severity} high)</span>}</td>
                    <td className="chips">{Object.entries(r.breakdown).map(([k, v]) => <span key={k} className="chip">{label(k)}: {v}</span>)}{!r.total_violations && <span className="muted">Clean</span>}</td>
                    <td><b>{r.percentage}%</b></td>
                    <td>{r.total_violations > 0 && <button className="btn ghost sm" onClick={() => toggle(r.attempt_id)}>{open === r.attempt_id ? "Hide" : "Evidence"}</button>}</td>
                  </tr>
                  {open === r.attempt_id && (
                    <tr><td colSpan="7"><div className="evidence">
                      {detail.map((v) => (
                        <div className="ev" key={v.id}>
                          {v.screenshot ? <a href={v.screenshot} target="_blank" rel="noreferrer"><img src={v.screenshot} alt={v.type} /></a> : <div className="noimg">No screenshot</div>}
                          <b>{label(v.type)}</b><span className={`sev ${v.severity}`}>{v.severity}</span>
                          <span className="muted small">{v.description}</span><span className="muted small">{new Date(v.timestamp).toLocaleTimeString()}</span>
                        </div>
                      ))}
                    </div></td></tr>
                  )}
                </Fragment>
              ))}
              {pr?.report.length === 0 && <tr><td colSpan="7" className="muted">No proctoring data yet.</td></tr>}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
