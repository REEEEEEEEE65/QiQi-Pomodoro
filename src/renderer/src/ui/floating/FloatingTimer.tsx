import { useEffect, useState } from "react";
import "./floating-timer.css";
import type { FloatingTimerState } from "../../../../systems/floating-timer/types";

const INITIAL_STATE: FloatingTimerState = {
  time: "00:00",
  phase: "focus",
};

export function FloatingTimer() {
  const [timerState, setTimerState] = useState<FloatingTimerState>(INITIAL_STATE);

  useEffect(() => {
    // Das Floating-Fenster zeigt nur die Daten an, die der Pomodoro-Timer liefert.
    const unsubscribe = window.qiqi?.floatingTimer?.onState((nextState) => {
      setTimerState(nextState);
    });

    return () => unsubscribe?.();
  }, []);

  return (
    <main className="floating-timer-root" aria-label="QiQi Pomodoro Desktop-Timer">
      <div className="floating-timer-glass">
        <span className="floating-timer-value" aria-live="off">
          {timerState.time}
        </span>
      </div>
    </main>
  );
}
