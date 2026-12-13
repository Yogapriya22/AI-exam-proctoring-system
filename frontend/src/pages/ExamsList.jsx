import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { fmt } from "../api";
import { ExamActions } from "./TeacherDashboard.jsx";

export default function ExamsList() {
  const nav = useNavigate();
  const [exams, setExams] = useState(null);
  const load = () => api.get("/exams/").then((r) => setExams(r.data));
  useEffect(() => { load(); }, []);
  const del = async (e) => {
    if (!confirm(`Delete "${e.title}" and all its results?`)) return;
    await api.delete(`/exams/${e.id}/`); load();
  };
  return (
    <main className="page">
      <div className="between"><h1>All exams</h1><Link className="btn primary" to="/teacher/exams/new">+ Create exam</Link></div>
      <div className="card mt scroll">
        <table>
          <thead><tr><th>Title</th><th>Questions</th><th>Duration</th><th>Window</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {exams?.map((e) => (
              <tr key={e.id}><td>{e.title}</td><td>{e.question_count}</td><td>{e.duration} min</td>
                <td>{fmt(e.start_time)} → {fmt(e.end_time)}</td><td><span className={`pill ${e.live_status}`}>{e.live_status}</span></td>
                <td><span className="row"><ExamActions id={e.id} />
                  <button className="btn ghost sm" onClick={() => nav(`/teacher/exams/${e.id}/edit`)}>Edit</button>
                  <button className="btn danger sm" onClick={() => del(e)}>Delete</button></span></td></tr>
            ))}
            {exams?.length === 0 && <tr><td colSpan="6" className="muted">No exams yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </main>
  );
}
