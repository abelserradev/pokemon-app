import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { BlockState } from '../models/pokeapi-extra.model';
import { BlockLoader, createBlockLoader, readyBlock } from './block-loader';

describe('createBlockLoader', () => {
  let source: Subject<BlockState<number>>;
  let loader: BlockLoader<number>;
  let heading: HTMLElement;

  beforeEach(() => {
    source = new Subject();
    heading = document.createElement('h2');
    heading.tabIndex = -1;
    document.body.appendChild(heading);
    loader = TestBed.runInInjectionContext(() =>
      createBlockLoader(() => source, { ready: 'Listo', empty: 'Vacío' }),
    );
    loader.reload();
  });

  afterEach(() => heading.remove());

  function failAndRetry(): void {
    source.error(new Error('boom'));
    expect(loader.state().status).toBe('error');
    source = new Subject();
    loader.retry(heading);
  }

  it('C.2: the first load is not announced', () => {
    expect(loader.state().status).toBe('loading');
    source.next(readyBlock(1));
    expect(loader.state()).toEqual({ status: 'ready', data: 1 });
    expect(loader.announcement()).toBe('');
  });

  it('C.2: a successful retry is announced and a reload clears it', () => {
    failAndRetry();
    expect(document.activeElement).toBe(heading);
    expect(loader.announcement()).toBe('');
    source.next(readyBlock(1));
    expect(loader.announcement()).toBe('Listo');

    loader.reload();
    source.next(readyBlock(2));
    expect(loader.announcement()).toBe('');
  });

  it('C.2: an empty retry announces its own or the default message', () => {
    failAndRetry();
    source.next({ status: 'empty' });
    expect(loader.announcement()).toBe('Vacío');
    failAndRetry();
    source.next({ status: 'empty', message: 'Otro' });
    expect(loader.announcement()).toBe('Otro');
  });

  it('C.2: a failed retry leaves the announcement to the alert', () => {
    failAndRetry();
    source.error(new Error('again'));
    expect(loader.state().status).toBe('error');
    expect(loader.announcement()).toBe('');
  });
});
