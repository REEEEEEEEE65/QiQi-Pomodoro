import React, { useState } from "react";
import { formatTime } from "../../../systems/pomodoro/formatTime";

export default function App() {
  const [seconds, setSeconds] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  // Temporary UI shell. The timer engine will replace this local prototype state.
  React.useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSeconds((value) => {
        if (value <= 1) {
          setRunning(false);
          return 0;
        }
        return value - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  return (
    <main className="app-shell">
      <div className="ambient-glow ambient-glow--one" />
      <div className="ambient-glow ambient-glow--two" />
      <header className="topbar">
        <div className="brand-mark">Q</div>
        <div>
          <div className="brand-title">QiQi Pomodoro</div>
          <div className="brand-subtitle">A little company for your focus time</div>
        </div>
        <div className="topbar-spacer" />
        <span className="status-pill"><span /> FOUNDATION BUILD</span>
      </header>

      <section className="welcome-panel">
        <div className="eyebrow">YOUR SPACE IS BEING PREPARED</div>
        <h1>Dein ruhiger Ort zum Lernen.</h1>
        <p className="intro">
          Das neue QiQi-Projekt ist eingerichtet. Als Nächstes verbinden wir deine Räume,
          Charakter-Assets und die eigenständigen Anwendungssysteme.
        </p>

        <div className="timer-card">
          <div className="timer-label">FOKUSZEIT</div>
          <div className="timer-value">{formatTime(seconds)}</div>
          <div className="timer-track"><div style={{ width: `${(seconds / 1500) * 100}%` }} /></div>
          <div className="timer-actions">
            <button className="primary-button" onClick={() => setRunning((value) => !value)}>
              {running ? "Pause" : "Start"}
            </button>
            <button className="secondary-button" onClick={() => { setRunning(false); setSeconds(25 * 60); }}>
              Zurücksetzen
            </button>
          </div>
          <div className="timer-note">Prototyp-Anzeige · Der produktive Pomodoro-Controller folgt als eigenes Modul.</div>
        </div>

        <div className="next-grid">
          <article className="mini-card">
            <span className="mini-icon">⌂</span>
            <div><strong>Deine Räume</strong><small>Warten auf deine ersten Hintergründe</small></div>
          </article>
          <article className="mini-card">
            <span className="mini-icon">♡</span>
            <div><strong>QiQi</strong><small>Charakterdarstellung wird vorbereitet</small></div>
          </article>
          <article className="mini-card">
            <span className="mini-icon">✧</span>
            <div><strong>Deine Lernziele</strong><small>Das Zielsystem folgt als separates Modul</small></div>
          </article>
        </div>
      </section>
      <footer>QI QI POMODORO <span>·</span> EARLY FOUNDATION</footer>
    </main>
  );
}

