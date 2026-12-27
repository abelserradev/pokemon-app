import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { PokemonStateService } from './pokemon-state.service';

describe('PokemonStateService', () => {
  let service: PokemonStateService;

  beforeEach(() => {
    localStorage.clear();
    spyOn(window, 'setInterval').and.returnValue(0 as unknown as number);

    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(PokemonStateService);
  });

  afterEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
