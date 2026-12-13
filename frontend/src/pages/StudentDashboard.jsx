import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import api, { fmt } from "../api";

const left = (s) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h}h ${m}m left` : `${m}m left`; };

export default function StudentDashboard() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [exams, setExams] = useState(null);
  const [results, setResults] = useState([]);

  useEffect(() => {
    api.get("/student/exams/").then((r) => setExams(r.data));
    api.get("/student/results/").then((r) => setResults(r.data));
  }, []);

  return (
    <main className="page">
      <h1>Hello, {user.first_name || user.username}</h1>
      <p className="muted small">Roll No: <b>{user.roll_number}</b> · {user.department}</p>

      <h2 className="mt">Available exams</h2>
      <div className="stack">
        {exams === null && <p className="muted">Loading…</p>}
        {exams?.length === 0 && <div className="card empty">No exams are open for you right now. Check back when your teacher assigns one.</div>}
        {exams?.map((e) => (
          <div className="card exam-row" key={e.id}>
            <div>
              <b>{e.title}</b>
              <div className="meta">
                <span>{e.duration} min</span><span>{fmt(e.start_time)}</span>
                <span className="warn">{e.can_start ? left(e.seconds_left) : `starts in ${left(e.seconds_to_start).replace(" left", "")}`}</span>
                <span>{e.questions} questions</span>
              </div>
            </div>
            <button className="btn primary" disabled={!e.can_start} onClick={() => nav(`/exam/${e.id}`)}>{e.can_start ? "Start exam" : "Not open yet"}</button>
          </div>
        ))}
      </div>

      <div className="card notice mt">
        <b>Before you start an exam</b>
        <ul>
          <li>Make sure your webcam is working and the room is well lit</li>
          <li>Stay in front of the camera throughout the exam</li>
          <li>Do not switch browser tabs — violations are logged</li>
          <li>Keep mobile phones away from your desk</li>
          <li>Face verification is required before the exam begins</li>
        </ul>
      </div>

      {results.length > 0 && (
        <>
          <h2 className="mt">My results</h2>
          <div className="card"><table><thead><tr><th>Exam</th><th>Score</th><th>Percentage</th><th>Submitted</th></tr></thead>
            <tbody>{results.map((r, i) => <tr key={i}><td>{r.exam}</td><td>{r.score}/{r.total}</td><td>{r.percentage}%</td><td>{fmt(r.submitted_at)}</td></tr>)}</tbody></table></div>
        </>
      )}
    </main>
  );
}
