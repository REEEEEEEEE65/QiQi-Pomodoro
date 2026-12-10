
import { useEffect, useState } from "react";
import "./styles.css";

// Die App unterscheidet zwischen Lernzeit und zwei Pausenarten.
type Phase = "focus" | "shortBreak" | "longBreak";

// Die Ansichten werden unabhängig vom Timerzustand verwaltet.
type Screen = "home" | "focus" | "settings";

// Alle Zeitangaben werden intern in Minuten gespeichert.
type Durations = Record<Phase, number>;

const DEFAULT_DURATIONS: Durations = {
  focus: 25,
  shortBreak: 5,
  longBreak: 15,
};

const PHASE_LABELS: Record<Phase, string> = {
  focus: "Fokuszeit",
  shortBreak: "Kurze Pause",
  longBreak: "Lange Pause",
};

// Nach dem Schließen der Erinnerung wird diese Zeit abgewartet,
// bevor eine Mausbewegung die Erinnerung erneut anzeigen darf.
const REMINDER_COOLDOWN_MS = 3000;

// Wandelt Sekunden in das Format MM:SS um.
function formatTime(totalSeconds: number): string {
  const safeSeconds = Math.max(0, totalSeconds);
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(
    2,
    "0"
  )}`;
}

// Verhindert unrealistische oder ungültige Timerwerte.
function normalizeMinutes(value: string): number {
  const parsedValue = Number(value);

  if (!Number.isFinite(parsedValue)) {
    return 1;
  }

  return Math.min(240, Math.max(1, Math.floor(parsedValue)));
}

function App() {
  // ---------------------------------------------------------
  // Ansichts- und Timerzustand
  // ---------------------------------------------------------

  const [screen, setScreen] = useState<Screen>("home");
  const [previousScreen, setPreviousScreen] = useState<Screen>("home");

  const [phase, setPhase] = useState<Phase>("focus");
  const [durations, setDurations] =
    useState<Durations>(DEFAULT_DURATIONS);

  const [isRunning, setIsRunning] = useState(false);

  // Die Lernzeit zählt aufwärts.
  const [focusElapsed, setFocusElapsed] = useState(0);

  // Die Pausenzeit zählt ab der eingestellten Dauer herunter.
  const [breakRemaining, setBreakRemaining] = useState(
    DEFAULT_DURATIONS.shortBreak * 60
  );

  const [completedSessions, setCompletedSessions] = useState(0);

  // ---------------------------------------------------------
  // Lernziel und QiQi-Platzhalter
  // ---------------------------------------------------------

  const [goal, setGoal] = useState("Mein nächstes Lernziel");
  const [goalDetails, setGoalDetails] = useState("");

  // ---------------------------------------------------------
  // Zustand der Pausenerinnerung
  // ---------------------------------------------------------

  // goalReached verhindert, dass dieselbe Fokusphase mehrfach
  // als abgeschlossene Lerneinheit gezählt wird.
  const [goalReached, setGoalReached] = useState(false);

  // reminderVisible steuert die sichtbare Darstellung.
  // Das Element bleibt nach dem ersten Erscheinen im DOM,
  // damit auch das Ausblenden weich animiert werden kann.
  const [reminderVisible, setReminderVisible] = useState(false);

  // reminderDismissed merkt sich, dass der Nutzer den Hinweis
  // bewusst geschlossen hat.
  const [reminderDismissed, setReminderDismissed] = useState(false);

  // Erst nach Ablauf dieser Sperrzeit darf eine Mausbewegung
  // die geschlossene Erinnerung wieder einblenden.
  const [reminderCooldownFinished, setReminderCooldownFinished] =
    useState(false);

  const focusDurationSeconds = durations.focus * 60;
  const breakDurationSeconds = durations[phase] * 60;

  // Der Timer zeigt je nach Phase eine andere Zeit an.
  const displayedSeconds =
    phase === "focus" ? focusElapsed : breakRemaining;

  // ---------------------------------------------------------
  // Timer-Intervall
  // ---------------------------------------------------------

  useEffect(() => {
    if (!isRunning) {
      return;
    }

    const interval = window.setInterval(() => {
      if (phase === "focus") {
        // Lernzeit: Jede Sekunde wird hinzugefügt.
        setFocusElapsed((current) => current + 1);
      } else {
        // Pause: Jede Sekunde wird abgezogen.
        setBreakRemaining((current) => Math.max(0, current - 1));
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [isRunning, phase]);

  // ---------------------------------------------------------
  // Lernzeit erreicht
  // ---------------------------------------------------------

  useEffect(() => {
    if (phase !== "focus" || goalReached) {
      return;
    }

    if (focusElapsed >= focusDurationSeconds) {
      // Das Lernziel wird pro Fokusphase nur einmal registriert.
      setGoalReached(true);
      setCompletedSessions((current) => current + 1);

      // Die Erinnerung wird beim ersten Erreichen eingeblendet.
      setReminderVisible(true);
      setReminderDismissed(false);
      setReminderCooldownFinished(false);
    }
  }, [
    focusElapsed,
    focusDurationSeconds,
    phase,
    goalReached,
  ]);

  // ---------------------------------------------------------
  // Sperrzeit nach dem Schließen der Erinnerung
  // ---------------------------------------------------------

  useEffect(() => {
    if (
      phase !== "focus" ||
      !goalReached ||
      !reminderDismissed
    ) {
      return;
    }

    // Der Timer startet erst nach dem Schließen des Popups.
    // Während dieser drei Sekunden werden Mausbewegungen ignoriert.
    const cooldownTimer = window.setTimeout(() => {
      setReminderCooldownFinished(true);
    }, REMINDER_COOLDOWN_MS);

    // Wird die Fokusphase vorher beendet, wird die Sperrzeit
    // abgebrochen und kein veralteter Zustand mehr gesetzt.
    return () => window.clearTimeout(cooldownTimer);
  }, [phase, goalReached, reminderDismissed]);

  // ---------------------------------------------------------
  // Erneutes Einblenden nach der Sperrzeit
  // ---------------------------------------------------------

  useEffect(() => {
    if (
      phase !== "focus" ||
      !goalReached ||
      !reminderDismissed ||
      !reminderCooldownFinished
    ) {
      return;
    }

    function handleMouseMove() {
      // Eine Mausbewegung nach Ablauf der Sperrzeit zeigt
      // die Erinnerung wieder an.
      setReminderVisible(true);
      setReminderDismissed(false);
      setReminderCooldownFinished(false);
    }

    window.addEventListener("mousemove", handleMouseMove);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
    };
  }, [
    phase,
    goalReached,
    reminderDismissed,
    reminderCooldownFinished,
  ]);

  // ---------------------------------------------------------
  // Pausenende
  // ---------------------------------------------------------

  useEffect(() => {
    if (phase === "focus" || breakRemaining > 0 || !isRunning) {
      return;
    }

    // Nach Ablauf der Pause kehrt die App zum Home-Screen zurück.
    setIsRunning(false);
    setPhase("focus");
    setFocusElapsed(0);
    setGoalReached(false);
    setReminderVisible(false);
    setReminderDismissed(false);
    setReminderCooldownFinished(false);
    setScreen("home");
  }, [breakRemaining, isRunning, phase]);

  // ---------------------------------------------------------
  // Timersteuerung
  // ---------------------------------------------------------

  function updateDuration(nextPhase: Phase, value: string) {
    const minutes = normalizeMinutes(value);

    setDurations((current) => ({
      ...current,
      [nextPhase]: minutes,
    }));

    // Wenn gerade eine Pause ausgewählt ist, wird auch deren
    // angezeigte Restzeit an die neue Dauer angepasst.
    if (phase === nextPhase && nextPhase !== "focus" && !isRunning) {
      setBreakRemaining(minutes * 60);
    }
  }

  function selectPhase(nextPhase: Phase) {
    // Die Phasenauswahl ist nur auf dem Home-Screen möglich.
    setIsRunning(false);
    setPhase(nextPhase);

    if (nextPhase === "focus") {
      setFocusElapsed(0);
      setGoalReached(false);
      setReminderVisible(false);
      setReminderDismissed(false);
      setReminderCooldownFinished(false);
    } else {
      setBreakRemaining(durations[nextPhase] * 60);
    }
  }

  function startFromHome() {
    // Beim Start einer neuen Lernphase beginnen wir bei 00:00.
    if (phase === "focus") {
      setFocusElapsed(0);
      setGoalReached(false);
      setReminderVisible(false);
      setReminderDismissed(false);
      setReminderCooldownFinished(false);
    } else {
      setBreakRemaining(durations[phase] * 60);
    }

    setIsRunning(true);
    setScreen("focus");
  }

  function toggleTimer() {
    setIsRunning((current) => !current);
  }

  function startBreak() {
    // Nach jeweils vier erreichten Lernzielen folgt eine lange Pause.
    const nextBreak: Phase =
      completedSessions > 0 && completedSessions % 4 === 0
        ? "longBreak"
        : "shortBreak";

    setPhase(nextBreak);
    setBreakRemaining(durations[nextBreak] * 60);

    // Beim Start der Pause wird die Erinnerung vollständig beendet.
    setReminderVisible(false);
    setReminderDismissed(false);
    setReminderCooldownFinished(false);

    setIsRunning(true);
  }

  function resetTimer() {
    setIsRunning(false);
    setPhase("focus");
    setFocusElapsed(0);
    setBreakRemaining(durations.shortBreak * 60);
    setGoalReached(false);
    setReminderVisible(false);
    setReminderDismissed(false);
    setReminderCooldownFinished(false);
    setScreen("home");
  }

  // ---------------------------------------------------------
  // Ansichtssteuerung
  // ---------------------------------------------------------

  function openSettings() {
    setPreviousScreen(screen);
    setScreen("settings");
  }

  function closeSettings() {
    setScreen(previousScreen);
  }

  function dismissReminder() {
    // Das Popup wird ausgeblendet, bleibt aber im DOM.
    // Dadurch kann die CSS-Transition vollständig ablaufen.
    setReminderVisible(false);
    setReminderDismissed(true);

    // Die Sperrzeit beginnt erst durch diesen Klick.
    setReminderCooldownFinished(false);
  }

  // ---------------------------------------------------------
  // Gemeinsame Timerdarstellung
  // ---------------------------------------------------------

  function renderTimer() {
    return (
      <>
        <div className="timer-heading">
          <span className="eyebrow">DEINE ZEIT</span>
          <span className="phase-label">{PHASE_LABELS[phase]}</span>
        </div>

        <div className="timer-display" aria-live="off">
          {formatTime(displayedSeconds)}
        </div>

        <div className="timer-caption">
          {phase === "focus"
            ? goalReached
              ? "Dein Lernziel ist erreicht. Du kannst weiterlernen."
              : "Jeder kleine Schritt zählt."
            : "Gönn dir einen Moment zum Durchatmen."}
        </div>
      </>
    );
  }

  // ---------------------------------------------------------
  // Benutzeroberfläche
  // ---------------------------------------------------------

  return (
    <main className="app">
      {/* Der Raumhintergrund bleibt in allen Ansichten erhalten. */}
      <div className="room-background">
        <div className="room-light room-light-one" />
        <div className="room-light room-light-two" />
      </div>

      {/* HOME-SCREEN */}
      {screen === "home" && (
        <>
          <header className="top-bar">
            <div className="room-label">
              <span className="status-dot" />
              Raumansicht · Platzhalter
            </div>

            <button
              className="icon-button"
              onClick={openSettings}
              aria-label="Einstellungen öffnen"
              title="Einstellungen"
            >
              ⚙
            </button>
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
                    Ich bin bereit, wenn du es bist.
                  </span>
                </div>
                <span className="mood-indicator">✧</span>
              </section>
            </div>

            <div className="right-column">
              <section className="timer-panel glass-panel">
                <div className="timer-heading">
                  <span className="eyebrow">DEINE ZEIT</span>
                  <span className="phase-label">
                    {PHASE_LABELS[phase]}
                  </span>
                </div>

                <div className="phase-selector">
                  {(["focus", "shortBreak", "longBreak"] as Phase[]).map(
                    (item) => (
                      <button
                        key={item}
                        className={
                          phase === item
                            ? "phase-button active"
                            : "phase-button"
                        }
                        onClick={() => selectPhase(item)}
                      >
                        {item === "focus"
                          ? "Fokus"
                          : item === "shortBreak"
                            ? "Kurzpause"
                            : "Langpause"}
                      </button>
                    )
                  )}
                </div>

                <div className="duration-editor">
                  <label htmlFor="home-duration">
                    Dauer in Minuten
                  </label>
                  <input
                    id="home-duration"
                    type="number"
                    min="1"
                    max="240"
                    value={durations[phase]}
                    onChange={(event) =>
                      updateDuration(phase, event.target.value)
                    }
                    disabled={isRunning}
                  />
                </div>

                <div className="timer-display" aria-live="off">
                  {phase === "focus"
                    ? formatTime(focusElapsed)
                    : formatTime(breakRemaining)}
                </div>

                <div className="timer-caption">
                  {phase === "focus"
                    ? "Die Lernzeit zählt aufwärts."
                    : "Die Pausenzeit zählt herunter."}
                </div>

                <div className="timer-controls">
                  <button
                    className="start-button"
                    onClick={startFromHome}
                  >
                    ▶ Start
                  </button>
                </div>
              </section>

              <section className="session-panel glass-panel">
                <div>
                  <span className="eyebrow">DEIN FORTSCHRITT</span>
                  <div className="session-count">
                    {completedSessions}
                    <span> erreichte Lernziele</span>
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
            <span>Ein Schritt nach dem anderen ♡</span>
          </footer>
        </>
      )}

      {/* FOKUSANSICHT: Nur Timer, QiQi und wenige Bedienelemente. */}
      {screen === "focus" && (
        <section className="focus-screen">
          <button
            className="icon-button focus-settings-button"
            onClick={openSettings}
            aria-label="Einstellungen öffnen"
            title="Einstellungen"
          >
            ⚙
          </button>

          <div className="focus-content">
            <div className="focus-companion">
              <div className="focus-avatar">♡</div>
              <span className="companion-name">QiQi</span>
              <span className="companion-message">
                {phase === "focus"
                  ? isRunning
                    ? "Ich passe auf deine Fokuszeit auf!"
                    : "Ich warte hier auf dich."
                  : "Erhol dich ein bisschen. ♡"}
              </span>
            </div>

            <section className="timer-panel focus-timer-panel glass-panel">
              {renderTimer()}

              <div className="timer-controls">
                <button className="start-button" onClick={toggleTimer}>
                  {isRunning ? "Ⅱ  Pause" : "▶  Weiter"}
                </button>

                {phase === "focus" && (
                  <button
                    className="secondary-button"
                    onClick={startBreak}
                  >
                    Pause starten
                  </button>
                )}

                <button
                  className="reset-button"
                  onClick={resetTimer}
                  aria-label="Zurück zum Home-Screen"
                  title="Zurück zum Home-Screen"
                >
                  ↺
                </button>
              </div>
            </section>
          </div>

          {/* Die Erinnerung bleibt im DOM, damit das Ausblenden
              nicht durch ein sofortiges Entfernen unterbrochen wird. */}
          {phase === "focus" && goalReached && (
            <div
              className={
                reminderVisible
                  ? "break-reminder is-visible"
                  : "break-reminder is-hidden"
              }
              role="status"
              aria-hidden={!reminderVisible}
            >
              <button
                className="reminder-close"
                onClick={dismissReminder}
                aria-label="Hinweis schließen"
                title="Schließen"
                tabIndex={reminderVisible ? 0 : -1}
              >
                ×
              </button>

              <span className="reminder-icon">♡</span>
              <div>
                <strong>Zeit für eine Pause!</strong>
                <p>
                  Du hast deine eingestellte Lernzeit erreicht.
                  Gönn dir einen Moment zum Durchatmen.
                </p>
              </div>
            </div>
          )}
        </section>
      )}

      {/* SETTINGS: Der Raum bleibt hinter dem Einstellungsfenster sichtbar. */}
      {screen === "settings" && (
        <section className="settings-screen">
          <div className="settings-panel glass-panel">
            <div className="settings-heading">
              <div>
                <span className="eyebrow">QI QI POMODORO</span>
                <h1>Einstellungen</h1>
              </div>

              <button
                className="icon-button"
                onClick={closeSettings}
                aria-label="Einstellungen schließen"
                title="Zurück"
              >
                ×
              </button>
            </div>

            <div className="settings-section">
              <h2>Timer-Dauern</h2>
              <p>
                Lege fest, wie lange deine Lern- und Pausenphasen dauern.
              </p>

              <div className="settings-duration-list">
                <label className="settings-duration-row">
                  <span>Fokuszeit</span>
                  <span className="settings-number">
                    <input
                      type="number"
                      min="1"
                      max="240"
                      value={durations.focus}
                      onChange={(event) =>
                        updateDuration("focus", event.target.value)
                      }
                    />
                    Min.
                  </span>
                </label>

                <label className="settings-duration-row">
                  <span>Kurze Pause</span>
                  <span className="settings-number">
                    <input
                      type="number"
                      min="1"
                      max="240"
                      value={durations.shortBreak}
                      onChange={(event) =>
                        updateDuration("shortBreak", event.target.value)
                      }
                    />
                    Min.
                  </span>
                </label>

                <label className="settings-duration-row">
                  <span>Lange Pause</span>
                  <span className="settings-number">
                    <input
                      type="number"
                      min="1"
                      max="240"
                      value={durations.longBreak}
                      onChange={(event) =>
                        updateDuration("longBreak", event.target.value)
                      }
                    />
                    Min.
                  </span>
                </label>
              </div>
            </div>

            <div className="settings-note">
              Weitere Einstellungen für QiQi, Räume und Verhalten
              ergänzen wir in späteren Entwicklungsschritten.
            </div>

            <button
              className="start-button settings-done"
              onClick={closeSettings}
            >
              Fertig
            </button>
          </div>
        </section>
      )}
    </main>
  );
}

export default App;
