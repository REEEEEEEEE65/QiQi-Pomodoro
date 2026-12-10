
import { useEffect, useState } from "react";
import "./styles.css";

type Phase = "focus" | "shortBreak" | "longBreak";

const DURATIONS: Record<Phase, number> = {
  focus: 25 * 60,
  shortBreak: 5 * 60,
  longBreak: 15 * 60,
};

const PHASE_LABELS: Record<Phase, string> = {
  focus: "Fokuszeit",
  shortBreak: "Kurze Pause",
  longBreak: "Lange Pause",
};

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(
    remainingSeconds
  ).padStart(2, "0")}`;
}

function App() {
  const [phase, setPhase] = useState<Phase>("focus");
  const [remaining, setRemaining] = useState(DURATIONS.focus);
  const [isRunning, setIsRunning] = useState(false);
  const [completedSessions, setCompletedSessions] = useState(0);
  const [goal, setGoal] = useState("Mein nächstes Lernziel");
  const [goalDetails, setGoalDetails] = useState("");

  const duration = DURATIONS[phase];
  const progress = ((duration - remaining) / duration) * 100;

  useEffect(() => {
    if (!isRunning) return;

    const interval = window.setInterval(() => {
      setRemaining((current) => Math.max(0, current - 1));
    }, 1000);

    return () => window.clearInterval(interval);
  }, [isRunning]);

  useEffect(() => {
    if (!isRunning || remaining !== 0) return;

    setIsRunning(false);

    if (phase === "focus") {
      const completed = completedSessions + 1;
      setCompletedSessions(completed);

      const nextPhase: Phase =
        completed % 4 === 0 ? "longBreak" : "shortBreak";

      setPhase(nextPhase);
      setRemaining(DURATIONS[nextPhase]);
    } else {
      setPhase("focus");
      setRemaining(DURATIONS.focus);
    }
  }, [remaining, isRunning, phase, completedSessions]);

  function selectPhase(nextPhase: Phase) {
    setIsRunning(false);
    setPhase(nextPhase);
    setRemaining(DURATIONS[nextPhase]);
  }

  function toggleTimer() {
    setIsRunning((running) => !running);
  }

  function resetTimer() {
    setIsRunning(false);
    setRemaining(DURATIONS[phase]);
  }

  return (
    <main className="app">
      <div className="room-background">
        <div className="room-light room-light-one" />
        <div className="room-light room-light-two" />
      </div>

      <header className="top-bar">
        <div className="brand">
          <div className="brand-symbol">Q</div>
          <div>
            <div className="brand-name">QiQi Pomodoro</div>
            <div className="brand-subtitle">Your little focus companion</div>
          </div>
        </div>

        <div className="room-label">
          <span className="status-dot" />
          Raumansicht · Platzhalter
        </div>
      </header>

      <section className="main-layout">
        <div className="left-column">
          <div className="welcome-text">
            <span className="eyebrow">SCHÖN, DASS DU DA BIST</span>
            <h1>Auf geht's!</h1>
            <p>
              Mach es dir gemütlich und konzentriere dich auf das,
              was du heute erreichen möchtest.
            </p>
          </div>

          <section className="goal-panel glass-panel">
            <div className="panel-heading">
              <span className="panel-icon">✦</span>
              <span>Mein Lernziel</span>
            </div>

            <label className="field-label" htmlFor="goal">
              Aktuelles Ziel
            </label>
            <input
              id="goal"
              className="goal-input"
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
              placeholder="Was möchtest du lernen?"
            />

            <label className="field-label" htmlFor="goal-details">
              Notizen
            </label>
            <textarea
              id="goal-details"
              className="goal-textarea"
              value={goalDetails}
              onChange={(event) => setGoalDetails(event.target.value)}
              placeholder="Zum Beispiel: Kapitel 1 bis 3 wiederholen ..."
              rows={3}
            />
          </section>

          <section className="companion-panel glass-panel">
            <div className="companion-avatar">♡</div>
            <div className="companion-copy">
              <span className="companion-name">QiQi</span>
              <span className="companion-message">
                {isRunning
                  ? "Ich passe auf deine Fokuszeit auf!"
                  : "Ich bin bereit, wenn du es bist."}
              </span>
            </div>
            <span className="mood-indicator">✧</span>
          </section>
        </div>

        <div className="right-column">
          <section className="timer-panel glass-panel">
            <div className="timer-heading">
              <span className="eyebrow">DEINE ZEIT</span>
              <span className="phase-label">{PHASE_LABELS[phase]}</span>
            </div>

            <div className="phase-selector">
              <button
                className={phase === "focus" ? "phase-button active" : "phase-button"}
                onClick={() => selectPhase("focus")}
              >
                Fokus
              </button>
              <button
                className={
                  phase === "shortBreak"
                    ? "phase-button active"
                    : "phase-button"
                }
                onClick={() => selectPhase("shortBreak")}
              >
                Kurzpause
              </button>
              <button
                className={
                  phase === "longBreak"
                    ? "phase-button active"
                    : "phase-button"
                }
                onClick={() => selectPhase("longBreak")}
              >
                Langpause
              </button>
            </div>

            <div
              className="timer-display"
              aria-live="off"
              aria-label={`Verbleibende Zeit: ${formatTime(remaining)}`}
            >
              {formatTime(remaining)}
            </div>

            <div className="timer-progress">
              <div
                className="timer-progress-fill"
                style={{ width: `${progress}%` }}
              />
            </div>

            <div className="timer-caption">
              {isRunning ? "Du bist gerade fokussiert." : "Jeder kleine Schritt zählt."}
            </div>

            <div className="timer-controls">
              <button className="start-button" onClick={toggleTimer}>
                {isRunning ? "Ⅱ  Pause" : "▶  Start"}
              </button>
              <button
                className="reset-button"
                onClick={resetTimer}
                aria-label="Timer zurücksetzen"
                title="Timer zurücksetzen"
              >
                ↺
              </button>
            </div>
          </section>

          <section className="session-panel glass-panel">
            <div>
              <span className="eyebrow">DEIN FORTSCHRITT</span>
              <div className="session-count">
                {completedSessions}
                <span> abgeschlossene Fokus-Sessions</span>
              </div>
            </div>

            <div className="session-dots">
              {[0, 1, 2, 3].map((number) => (
                <span
                  key={number}
                  className={
                    completedSessions % 4 > number
                      ? "session-dot completed"
                      : "session-dot"
                  }
                />
              ))}
            </div>
          </section>
        </div>
      </section>

      <footer className="bottom-bar">
        <span>QiQi Pomodoro</span>
        <span>Ein Schritt nach dem anderen ♡</span>
      </footer>
    </main>
  );
}

export default App;

