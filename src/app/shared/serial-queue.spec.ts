import { EMPTY, Subject } from 'rxjs';
import { Outcome, observe } from '../testing/active-team.fixtures';
import { SerialQueue } from './serial-queue';

const KEY = 'a';
const INITIAL = 'initial';

describe('SerialQueue', () => {
  let queue: SerialQueue<string, string>;
  let drained: jasmine.Spy<(key: string, confirmed: string) => void>;

  beforeEach(() => {
    drained = jasmine.createSpy('onDrained');
    queue = new SerialQueue(drained);
  });

  it('starts the write at once and relays its value', () => {
    const write = enqueue();
    expect(write.started).toHaveBeenCalledTimes(1);

    write.succeed('one');
    expect(write.outcome.values).toEqual(['one']);
    expect(write.outcome.completed).toBeTrue();
    expect(drained).toHaveBeenCalledOnceWith(KEY, 'one');
  });

  it('runs writes of one key in order and drains once', () => {
    const first = enqueue();
    const second = enqueue();
    expect(second.started).not.toHaveBeenCalled();

    first.succeed('one');
    expect(second.started).toHaveBeenCalledTimes(1);
    expect(drained).not.toHaveBeenCalled();

    second.succeed('two');
    expect(drained).toHaveBeenCalledOnceWith(KEY, 'two');
  });

  it('runs different keys in parallel', () => {
    enqueue();
    const other = enqueue('b');
    expect(other.started).toHaveBeenCalledTimes(1);
  });

  it('propagates a failure, continues and keeps the last confirmed value', () => {
    const first = enqueue();
    const second = enqueue();
    const third = enqueue();
    const failure = new Error('rejected');

    first.succeed('one');
    second.source.error(failure);
    expect(second.outcome.error).toBe(failure);

    third.source.error(failure);
    expect(drained).toHaveBeenCalledOnceWith(KEY, 'one');
  });

  it('falls back to the value that seeded the lane', () => {
    const first = enqueue();
    const second = enqueue(KEY, 'ignored');
    first.source.error(new Error('rejected'));
    second.source.error(new Error('rejected'));
    expect(drained).toHaveBeenCalledOnceWith(KEY, INITIAL);
  });

  it('keeps writing after the caller unsubscribes', () => {
    const write = enqueue();
    write.outcome.subscription.unsubscribe();
    write.succeed('one');
    expect(drained).toHaveBeenCalledOnceWith(KEY, 'one');
  });

  it('treats a write without a value as a failure', () => {
    const outcome = observe(queue.enqueue(KEY, INITIAL, 'one', () => EMPTY));
    expect(outcome.error).toBeDefined();
    expect(drained).toHaveBeenCalledOnceWith(KEY, INITIAL);
  });

  it('accepts a new write from the drained callback', () => {
    const reentrant: Array<ReturnType<typeof enqueue>> = [];
    drained.and.callFake(() => {
      if (reentrant.length === 0) {
        reentrant.push(enqueue());
      }
    });
    enqueue().succeed('one');
    expect(reentrant[0].started).toHaveBeenCalledTimes(1);
  });

  it('exposes the latest request of each busy key until it drains', () => {
    const first = enqueue();
    const second = enqueue(KEY, INITIAL, 'two');
    first.succeed('one');
    expect(queue.pendingRequests()).toEqual(new Map([[KEY, 'two']]));

    second.succeed('two');
    expect(queue.pendingRequests().size).toBe(0);
  });

  function enqueue(key = KEY, initial = INITIAL, requested = 'one') {
    const source = new Subject<string>();
    const started = jasmine.createSpy('write').and.returnValue(source);
    const outcome: Outcome<string> = observe(
      queue.enqueue(key, initial, requested, started),
    );
    return {
      source,
      started,
      outcome,
      succeed: (value: string) => source.next(value),
    };
  }
});
