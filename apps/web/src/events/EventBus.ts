// A minimal event emitter with the same on/off/emit shape as Phaser's
// Events.EventEmitter (including the optional `context` argument used for
// `this`-binding). EventBus is used well outside the game canvas (e.g.
// socket.ts), so importing Phaser here would pull the entire engine into
// every page's bundle instead of just the /game route's.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- matches Phaser's own permissive EventEmitter signature
type Listener = { fn: (...args: any[]) => void; context?: unknown };

class TinyEmitter {
  private listeners = new Map<string, Listener[]>();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- matches Phaser's own permissive EventEmitter signature
  on(event: string, fn: (...args: any[]) => void, context?: unknown) {
    const list = this.listeners.get(event) ?? [];
    list.push({ fn, context });
    this.listeners.set(event, list);
    return this;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- matches Phaser's own permissive EventEmitter signature
  off(event: string, fn: (...args: any[]) => void, context?: unknown) {
    const list = this.listeners.get(event);
    if (!list) return this;
    this.listeners.set(
      event,
      list.filter((l) => l.fn !== fn || l.context !== context),
    );
    return this;
  }

  emit(event: string, ...args: unknown[]) {
    for (const { fn, context } of this.listeners.get(event) ?? []) {
      fn.apply(context, args);
    }
    return this;
  }
}

export const EventBus = new TinyEmitter();
