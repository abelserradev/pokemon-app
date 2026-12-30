import { Observable, Subject, defer, first } from 'rxjs';

interface Lane<V> {
  confirmed: V;
  requested: V;
  readonly waiting: Array<() => void>;
}

/**
 * Serializes the writes of each key (FIFO) and tracks its last confirmed
 * value. Different keys run in parallel.
 */
export class SerialQueue<K, V> {
  private readonly lanes = new Map<K, Lane<V>>();

  /** `onDrained` gets the confirmed value once a key has no writes left. */
  constructor(private readonly onDrained: (key: K, confirmed: V) => void) {}

  /**
   * Enqueues immediately. The queue owns the write, so unsubscribing from
   * the result does not cancel it. `initial` only seeds an idle key.
   */
  enqueue(
    key: K,
    initial: V,
    requested: V,
    write: () => Observable<V>,
  ): Observable<V> {
    const outcome = new Subject<V>();
    const busyLane = this.lanes.get(key);
    const lane: Lane<V> = busyLane ?? {
      confirmed: initial,
      requested,
      waiting: [],
    };
    lane.requested = requested;

    const start = (): void => {
      defer(write)
        .pipe(first())
        .subscribe({
          next: (value) => {
            lane.confirmed = value;
            this.settle(key, lane, () => {
              outcome.next(value);
              outcome.complete();
            });
          },
          error: (error: unknown) =>
            this.settle(key, lane, () => outcome.error(error)),
        });
    };

    if (busyLane) {
      lane.waiting.push(start);
    } else {
      this.lanes.set(key, lane);
      start();
    }
    return outcome.asObservable();
  }

  /** Latest requested value of every key that still has writes. */
  pendingRequests(): Map<K, V> {
    return new Map(
      Array.from(this.lanes, ([key, lane]) => [key, lane.requested]),
    );
  }

  private settle(key: K, lane: Lane<V>, notify: () => void): void {
    const next = lane.waiting.shift();
    if (next) {
      notify();
      next();
      return;
    }
    // Released before notifying, so a reentrant write opens a fresh lane.
    this.lanes.delete(key);
    this.onDrained(key, lane.confirmed);
    notify();
  }
}
