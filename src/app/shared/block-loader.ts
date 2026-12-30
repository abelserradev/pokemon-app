import { Signal, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  Observable,
  Subject,
  catchError,
  defer,
  map,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import { BlockState } from '../models/pokeapi-extra.model';

export interface BlockMessages {
  /** Announced when a retry succeeds. */
  ready: string;
  empty: string;
}

export interface BlockLoader<T> {
  readonly state: Signal<BlockState<T>>;
  readonly emptyMessage: string;
  /** Outcome of the last retry, for a live region; empty otherwise. */
  readonly announcement: Signal<string>;
  /** Discards any load in flight and runs `load` again. */
  reload(): void;
  retry(focusTarget: HTMLElement): void;
}

export const emptyBlock = (message?: string): Observable<BlockState<never>> =>
  of({ status: 'empty', message });

export const readyBlock = <T>(data: T): BlockState<T> => ({
  status: 'ready',
  data,
});

/**
 * Independent lifecycle of one detail block. `load` must read the current
 * input; retries replay it and the service caches repeat only what failed.
 * Call from an injection context.
 */
export function createBlockLoader<T>(
  load: () => Observable<BlockState<T>>,
  messages: BlockMessages,
): BlockLoader<T> {
  const state = signal<BlockState<T>>({ status: 'loading' });
  const announcement = signal('');
  const requests = new Subject<boolean>();

  // Errors announce themselves through role="alert".
  const describe = (next: BlockState<T>): string => {
    if (next.status === 'ready') {
      return messages.ready;
    }
    return next.status === 'empty' ? (next.message ?? messages.empty) : '';
  };

  requests
    .pipe(
      switchMap((isRetry) =>
        defer(load).pipe(
          catchError(() => of<BlockState<T>>({ status: 'error' })),
          startWith<BlockState<T>>({ status: 'loading' }),
          map((next) => ({ next, isRetry })),
        ),
      ),
      takeUntilDestroyed(),
    )
    .subscribe(({ next, isRetry }) => {
      state.set(next);
      announcement.set(isRetry ? describe(next) : '');
    });

  return {
    state: state.asReadonly(),
    emptyMessage: messages.empty,
    announcement: announcement.asReadonly(),
    reload: () => requests.next(false),
    retry(focusTarget) {
      // The retry button disappears with the error, which would drop keyboard focus.
      focusTarget.focus({ preventScroll: true });
      requests.next(true);
    },
  };
}
