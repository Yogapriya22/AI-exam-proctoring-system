import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import api, { fmt } from "../api";

export const ExamActions = ({ id }) => {
  const nav = useNavigate();
  return (
    <span className="row">
      <button className="btn ghost sm" title="Assign students" onClick={() => nav(`/teacher/exams/${id}/assign`)}>Students</button>
      <button className="btn ghost sm" title="Results & proctoring report" onClick={() => nav(`/teacher/exams/${id}/reports`)}>Reports</button>
    </span>
  );
};

export default function TeacherDashboard() {
  const { user } = useAuth();
  const [d, setD] = useState(null);
  useEffect(() => { api.get("/teacher/dashboard/").then((r) => setD(r.data)); }, []);
  const h = new Date().getHours();
  const greet = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  const s = d?.stats || {};
  return (
    <main className="page">
      <div className="between">
        <div><h1>{greet}, {user.first_name || user.username}</h1><p className="muted small">Here's your exam overview for today</p></div>
        <Link className="btn primary" to="/teacher/exams/new">+ Create exam</Link>
      </div>
      <div className="stats">
        {[["Total exams", s.total], ["Active / scheduled", s.active_scheduled], ["Completed", s.completed], ["Drafts", s.drafts]].map(([l, v]) => (
          <div className="card stat" key={l}><b>{v ?? "–"}</b><span className="muted">{l}</span></div>
        ))}
      </div>
      <div className="card mt">
        <div className="between"><h2>Recent exams</h2><Link className="btn ghost sm" to="/teacher/exams">View all</Link></div>
        <div className="scroll">
          <table>
            <thead><tr><th>Title</th><th>Questions</th><th>Start time</th><th>End time</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {d?.recent.map((e) => (
                <tr key={e.id}><td>{e.title}</td><td>{e.questions}</td><td>{fmt(e.start_time)}</td><td>{fmt(e.end_time)}</td>
                  <td><span className={`pill ${e.status}`}>{e.status}</span></td><td><ExamActions id={e.id} /></td></tr>
              ))}
              {d && d.recent.length === 0 && <tr><td colSpan="6" className="muted">No exams yet. Create your first exam.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
