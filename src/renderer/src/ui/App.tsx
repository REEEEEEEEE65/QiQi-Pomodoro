import { useEffect, useRef, useState, type WheelEvent } from "react";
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

// Der Wheel Picker zeigt fünf Zeilen. Die mittlere Zeile ist ausgewählt.
const WHEEL_ITEM_HEIGHT = 36;
const HOUR_VALUES = [0, 1, 2, 3, 4];
const MINUTE_VALUES = Array.from({ length: 60 }, (_, index) => index);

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

// Begrenzt eine Dauer auf den unterstützten Bereich von 1 bis 240 Minuten.
function normalizeMinutes(value: number): number {
  if (!Number.isFinite(value)) {
    return 1;
  }

  return Math.min(240, Math.max(1, Math.round(value)));
}

// Wandelt die interne Minutenzahl in Stunden und Minuten für die Räder um.
function splitDuration(totalMinutes: number) {
  return {
    hours: Math.floor(totalMinutes / 60),
    minutes: totalMinutes % 60,
  };
}

// Eine einzelne scrollbare Spalte des Zeitwählers.
type TimeWheelColumnProps = {
  label: string;
  values: number[];
  value: number;
  suffix: string;
  onChange: (value: number) => void;
};

function TimeWheelColumn({
  label,
  values,
  value,
  suffix,
  onChange,
}: TimeWheelColumnProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const wheelLockRef = useRef(false);
  const wheelLockTimerRef = useRef<number | null>(null);
  const programmaticScrollTimerRef = useRef<number | null>(null);
  const currentValueRef = useRef(value);
  const isProgrammaticScrollRef = useRef(false);
  const isInitialPositionSetRef = useRef(false);

  // Die Startposition wird einmalig auf den aktuell gespeicherten Wert gesetzt.
  // Externe Änderungen werden ebenfalls übernommen, eigene Scrollbewegungen
  // dagegen nicht durch ein React-Update unterbrochen.
  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;

    currentValueRef.current = value;

    if (!isInitialPositionSetRef.current) {
      const selectedIndex = values.indexOf(value);
      if (selectedIndex >= 0) {
        element.scrollTop = selectedIndex * WHEEL_ITEM_HEIGHT;
        isInitialPositionSetRef.current = true;
      }
      return;
    }

    const currentIndex = values.indexOf(currentValueRef.current);
    const targetIndex = values.indexOf(value);

    if (targetIndex >= 0 && currentIndex !== targetIndex) {
      currentValueRef.current = value;
      isProgrammaticScrollRef.current = true;
      element.scrollTo({
        top: targetIndex * WHEEL_ITEM_HEIGHT,
        behavior: "smooth",
      });

      if (programmaticScrollTimerRef.current !== null) {
        window.clearTimeout(programmaticScrollTimerRef.current);
      }

      programmaticScrollTimerRef.current = window.setTimeout(() => {
        isProgrammaticScrollRef.current = false;
      }, 260);
    }
  }, [value, values]);

  // Ein einzelnes Mausrad-Raster wählt exakt den direkt benachbarten Wert.
  // deltaY wird nur für die Richtung genutzt, niemals als Pixelstrecke.
  // So kann ein großer deltaY-Wert nicht mehrere Zahlen überspringen.
  function handleWheel(event: WheelEvent<HTMLDivElement>) {
    event.preventDefault();

    if (event.deltaY === 0 || wheelLockRef.current) {
      return;
    }

    const currentIndex = values.indexOf(currentValueRef.current);
    const safeCurrentIndex = currentIndex >= 0 ? currentIndex : 0;
    const direction = event.deltaY > 0 ? 1 : -1;
    const nextIndex = Math.min(
      values.length - 1,
      Math.max(0, safeCurrentIndex + direction)
    );
    const nextValue = values[nextIndex];

    if (nextValue === undefined || nextIndex === safeCurrentIndex) {
      return;
    }

    // Sofortige Aktualisierung der Referenz verhindert, dass mehrere schnelle
    // Events denselben alten React-State lesen und dadurch Werte verlieren.
    currentValueRef.current = nextValue;
    onChange(nextValue);

    const element = scrollRef.current;
    if (element) {
      isProgrammaticScrollRef.current = true;
      element.scrollTo({
        top: nextIndex * WHEEL_ITEM_HEIGHT,
        behavior: "smooth",
      });
    }

    // Manche Mausrad-Treiber senden mehrere Events für ein einziges Raster.
    // Die kurze Sperre fasst diesen Event-Strom zu genau einem Schritt zusammen.
    wheelLockRef.current = true;

    if (wheelLockTimerRef.current !== null) {
      window.clearTimeout(wheelLockTimerRef.current);
    }

    wheelLockTimerRef.current = window.setTimeout(() => {
      wheelLockRef.current = false;
      wheelLockTimerRef.current = null;
    }, 120);

    if (programmaticScrollTimerRef.current !== null) {
      window.clearTimeout(programmaticScrollTimerRef.current);
    }

    programmaticScrollTimerRef.current = window.setTimeout(() => {
      isProgrammaticScrollRef.current = false;
    }, 280);
  }

  // Touch- oder Trackpad-Bewegungen werden nach dem Loslassen auf die
  // nächstgelegene Zeile eingerastet. Mausrad-Animationen werden ignoriert.
  function handleScroll() {
    if (isProgrammaticScrollRef.current) return;

    if (programmaticScrollTimerRef.current !== null) {
      window.clearTimeout(programmaticScrollTimerRef.current);
    }

    programmaticScrollTimerRef.current = window.setTimeout(() => {
      const element = scrollRef.current;
      if (!element) return;

      const selectedIndex = Math.min(
        values.length - 1,
        Math.max(0, Math.round(element.scrollTop / WHEEL_ITEM_HEIGHT))
      );
      const nextValue = values[selectedIndex];

      if (nextValue === undefined) return;

      currentValueRef.current = nextValue;
      onChange(nextValue);

      element.scrollTo({
        top: selectedIndex * WHEEL_ITEM_HEIGHT,
        behavior: "smooth",
      });
    }, 120);
  }

  useEffect(() => {
    return () => {
      if (wheelLockTimerRef.current !== null) {
        window.clearTimeout(wheelLockTimerRef.current);
      }
      if (programmaticScrollTimerRef.current !== null) {
        window.clearTimeout(programmaticScrollTimerRef.current);
      }
    };
  }, []);

  return (
    <div className="time-wheel-column">
      <span className="time-wheel-label">{label}</span>

      <div className="time-wheel-frame">
        <div className="time-wheel-selection" aria-hidden="true" />

        <div
          ref={scrollRef}
          className="time-wheel-scroll"
          onScroll={handleScroll}
          onWheel={handleWheel}
          role="listbox"
          aria-label={label}
          aria-activedescendant={`${label}-${value}`}
          tabIndex={0}
        >
          {/* Leerraum hält auch den ersten und letzten Wert mittig. */}
          <div className="time-wheel-spacer" aria-hidden="true" />

          {values.map((item) => (
            <button
              key={item}
              id={`${label}-${item}`}
              type="button"
              role="option"
              aria-selected={item === value}
              className={
                item === value
                  ? "time-wheel-item selected"
                  : "time-wheel-item"
              }
              onClick={() => {
                currentValueRef.current = item;
                onChange(item);

                const element = scrollRef.current;
                const index = values.indexOf(item);

                if (element && index >= 0) {
                  isProgrammaticScrollRef.current = true;
                  element.scrollTo({
                    top: index * WHEEL_ITEM_HEIGHT,
                    behavior: "smooth",
                  });

                  if (programmaticScrollTimerRef.current !== null) {
                    window.clearTimeout(programmaticScrollTimerRef.current);
                  }

                  programmaticScrollTimerRef.current = window.setTimeout(() => {
                    isProgrammaticScrollRef.current = false;
                  }, 280);
                }
              }}
            >
              <span>{item}</span>
              <span className="time-wheel-suffix">{suffix}</span>
            </button>
          ))}

          <div className="time-wheel-spacer" aria-hidden="true" />
        </div>

        <div className="time-wheel-fade time-wheel-fade-top" aria-hidden="true" />
        <div className="time-wheel-fade time-wheel-fade-bottom" aria-hidden="true" />
      </div>
    </div>
  );
}

// Zusammengesetzter Apple-artiger Zeitwähler für Stunden und Minuten.
type TimeWheelPickerProps = {
  value: number;
  onChange: (minutes: number) => void;
};

function TimeWheelPicker({ value, onChange }: TimeWheelPickerProps) {
  const { hours, minutes } = splitDuration(value);

  function updateHours(nextHours: number) {
    onChange(normalizeMinutes(nextHours * 60 + minutes));
  }

  function updateMinutes(nextMinutes: number) {
    onChange(normalizeMinutes(hours * 60 + nextMinutes));
  }

  return (
    <div className="time-picker">
      <div className="time-picker-heading">
        <span className="field-label">Dauer einstellen</span>
        <span className="time-picker-current">
          {hours} Std. {String(minutes).padStart(2, "0")} Min.
        </span>
      </div>

      <div className="time-wheel-group">
        <TimeWheelColumn
          label="Stunden"
          values={HOUR_VALUES}
          value={hours}
          suffix="hours"
          onChange={updateHours}
        />

        <TimeWheelColumn
          label="Minuten"
          values={MINUTE_VALUES}
          value={minutes}
          suffix="min"
          onChange={updateMinutes}
        />
      </div>
    </div>
  );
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

  // Das Element bleibt nach dem ersten Erscheinen im DOM,
  // damit auch das Ausblenden weich animiert werden kann.
  const [reminderVisible, setReminderVisible] = useState(false);
  const [reminderDismissed, setReminderDismissed] = useState(false);
  const [reminderCooldownFinished, setReminderCooldownFinished] =
    useState(false);

  const focusDurationSeconds = durations.focus * 60;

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
      setGoalReached(true);
      setCompletedSessions((current) => current + 1);

      setReminderVisible(true);
      setReminderDismissed(false);
      setReminderCooldownFinished(false);
    }
  }, [focusElapsed, focusDurationSeconds, phase, goalReached]);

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

    const cooldownTimer = window.setTimeout(() => {
      setReminderCooldownFinished(true);
    }, REMINDER_COOLDOWN_MS);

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

  function updateDuration(nextPhase: Phase, minutes: number) {
    const normalizedMinutes = normalizeMinutes(minutes);

    setDurations((current) => ({
      ...current,
      [nextPhase]: normalizedMinutes,
    }));

    // Bei einer ausgewählten, pausierten Pause wird auch die Restzeit
    // an die neu gewählte Dauer angepasst.
    if (
      phase === nextPhase &&
      nextPhase !== "focus" &&
      !isRunning
    ) {
      setBreakRemaining(normalizedMinutes * 60);
    }
  }

  function selectPhase(nextPhase: Phase) {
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
    setReminderVisible(false);
    setReminderDismissed(true);
    setReminderCooldownFinished(false);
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
                <h1>Auf geht&apos;s!</h1>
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

                <TimeWheelPicker
                  value={durations[phase]}
                  onChange={(minutes) => updateDuration(phase, minutes)}
                />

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

      {/* FOKUSANSICHT: Die spätere Auto-Ausblendung wird separat ergänzt. */}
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
              <div className="timer-heading">
                <span className="eyebrow">DEINE ZEIT</span>
                <span className="phase-label">{PHASE_LABELS[phase]}</span>
              </div>

              <div className="timer-display" aria-live="off">
                {formatTime(
                  phase === "focus" ? focusElapsed : breakRemaining
                )}
              </div>

              <div className="timer-caption">
                {phase === "focus"
                  ? goalReached
                    ? "Dein Lernziel ist erreicht. Du kannst weiterlernen."
                    : "Jeder kleine Schritt zählt."
                  : "Gönn dir einen Moment zum Durchatmen."}
              </div>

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

          {/* Das Popup bleibt für die CSS-Ein-/Ausblendanimation im DOM. */}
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
                {(
                  [
                    ["focus", "Fokuszeit"],
                    ["shortBreak", "Kurze Pause"],
                    ["longBreak", "Lange Pause"],
                  ] as [Phase, string][]
                ).map(([durationPhase, label]) => (
                  <label className="settings-duration-row" key={durationPhase}>
                    <span>{label}</span>
                    <span className="settings-number">
                      <input
                        type="number"
                        min="1"
                        max="240"
                        value={durations[durationPhase]}
                        onChange={(event) =>
                          updateDuration(
                            durationPhase,
                            Number(event.target.value)
                          )
                        }
                      />
                      Min.
                    </span>
                  </label>
                ))}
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
