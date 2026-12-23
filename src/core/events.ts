/** Barramento de eventos tipado e síncrono. É por aqui que a simulação fala com o resto. */
export class EventBus<Events> {
  readonly #listeners = new Map<keyof Events, Set<(payload: never) => void>>();

  on<K extends keyof Events>(type: K, listener: (payload: Events[K]) => void): () => void {
    let set = this.#listeners.get(type);
    if (!set) this.#listeners.set(type, (set = new Set()));
    set.add(listener);
    return () => set.delete(listener);
  }

  emit<K extends keyof Events>(type: K, payload: Events[K]): void {
    this.#listeners.get(type)?.forEach((listener) => (listener as (p: Events[K]) => void)(payload));
  }
}
