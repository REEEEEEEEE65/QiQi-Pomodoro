/** Gemeinsame Datenstruktur für die Anzeige des bestehenden Pomodoro-Timers. */
export type TimerPhase = "focus" | "shortBreak" | "longBreak";

/** Der Floating Timer bekommt nur den formatierten Wert und die aktuelle Phase. */
export type FloatingTimerState = {
  time: string;
  phase: TimerPhase;
};

/** Zentral definierte IPC-Kanäle verhindern abweichende Schreibweisen. */
export const FLOATING_TIMER_UPDATE_CHANNEL = "floating-timer:update";
export const FLOATING_TIMER_STATE_CHANNEL = "floating-timer:state";

/** IPC-Kanal zum Aktivieren oder Deaktivieren des Desktop-Timers. */
export const FLOATING_TIMER_ENABLED_CHANNEL = "floating-timer:set-enabled";
