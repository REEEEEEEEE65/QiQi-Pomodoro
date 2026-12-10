export type AppEventMap = {
  "focus:started": { startedAt: number };
  "focus:paused": { pausedAt: number };
  "focus:completed": { completedAt: number };
  "break:started": { kind: "short" | "long"; startedAt: number };
  "goal:updated": { goalId: string };
  "character:action-requested": { action: string; reason: string };
};

type EventName = keyof AppEventMap;
type Handler<T> = (payload: T) => void;

/** Small typed event bus. Systems communicate through events instead of importing each other. */
class EventBus {
  private listeners = new Map<EventName, Set<Handler<never>>>();

  on<K extends EventName>(event: K, handler: Handler<AppEventMap[K]>): () => void {
    const handlers = this.listeners.get(event) ?? new Set<Handler<never>>();
    handlers.add(handler as Handler<never>);
    this.listeners.set(event, handlers);
    return () => handlers.delete(handler as Handler<never>);
  }

  emit<K extends EventName>(event: K, payload: AppEventMap[K]): void {
    this.listeners.get(event)?.forEach((handler) => handler(payload as never));
  }
}

export const eventBus = new EventBus();
