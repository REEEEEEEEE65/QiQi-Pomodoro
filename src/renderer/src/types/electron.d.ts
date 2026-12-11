import type { FloatingTimerState } from "../../../systems/floating-timer/types";

export {};

declare global {
  interface Window {
    qiqi?: {
      appVersion?: () => string;
      floatingTimer?: {
        update: (state: FloatingTimerState) => void;
        onState: (callback: (state: FloatingTimerState) => void) => () => void;
      };
    };
  }
}
