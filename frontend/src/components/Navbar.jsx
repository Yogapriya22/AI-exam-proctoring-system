import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../auth.jsx";

export default function Navbar() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const home = user.role === "teacher" ? "/teacher" : "/student";
  return (
    <header className="nav">
      <div className="nav-left">
        <span className="brand">ProctorAI</span>
        <NavLink to={home} end>Dashboard</NavLink>
        {user.role === "teacher" && <NavLink to="/teacher/exams">Exams</NavLink>}
      </div>
      <div className="nav-right">
        <div className="who"><b>{user.name}</b><span>{user.role}</span></div>
        <button className="btn ghost sm" onClick={async () => { await logout(); nav("/login"); }}>Logout</button>
      </div>
    </header>
  );
}
