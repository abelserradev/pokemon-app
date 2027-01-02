import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HoloPokemonCardComponent } from './holo-pokemon-card';

describe('HoloPokemonCardComponent', () => {
  let fixture: ComponentFixture<HoloPokemonCardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HoloPokemonCardComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(HoloPokemonCardComponent);
  });

  function mountCard(): HTMLElement {
    const card = fixture.componentInstance;
    card.name = 'pikachu';
    card.pokemonId = 25;
    card.types = ['electric'];
    card.artworkUrl = 'https://example.test/pikachu-art.png';
    card.spriteUrl = 'https://example.test/pikachu-sprite.png';
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('H2: the fallback shows official artwork before the tiny sprite', async () => {
    const card = fixture.componentInstance;
    card.name = 'charizard';
    card.artworkUrl = 'https://example.test/charizard-art.png';
    card.spriteUrl = 'https://example.test/charizard-sprite.png';
    fixture.detectChanges();
    await fixture.whenStable();
    card.loadState = 'error';
    card.errorMessage = 'No se pudo mostrar la carta';
    fixture.detectChanges();

    const img = fixture.nativeElement.querySelector('.holo-card__fallback-img') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe('https://example.test/charizard-art.png');
  });

  it('H2: a failed artwork falls back to the sprite', () => {
    const card = fixture.componentInstance;
    card.name = 'charizard';
    card.artworkUrl = 'https://example.test/missing-art.png';
    card.spriteUrl = 'https://example.test/charizard-sprite.png';
    const img = document.createElement('img');
    img.setAttribute('src', card.artworkUrl);
    card.onFallbackError({ target: img } as unknown as Event);
    expect(img.getAttribute('src')).toBe('https://example.test/charizard-sprite.png');
    expect(card.fallbackImageUrl).toBe('https://example.test/charizard-sprite.png');
  });

  it('keeps the foil behind the Pokemon artwork', () => {
    const root = mountCard();
    const layers = Array.from(
      root.querySelectorAll('.holo-card__foil, .holo-card__artwork, .holo-card__glare'),
    ).map((node) => node.className);
    expect(layers).toEqual([
      'holo-card__foil',
      'holo-card__artwork',
      'holo-card__glare',
    ]);
  });

  it('prints the real name, types and id without invented HP copy', () => {
    const root = mountCard();
    const text = root.textContent || '';
    expect(text).toContain('Pikachu');
    expect(text).toContain('ELECTRIC');
    expect(text).toContain('#25');
    expect(text).not.toContain('HP');
    expect(text).not.toContain('EX');
  });

  it('clears the loading overlay when the artwork is already cached', async () => {
    const card = fixture.componentInstance;
    card.name = 'pikachu';
    card.artworkUrl =
      'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 20));
    fixture.detectChanges();
    expect(card.loadState).toBe('ready');
    expect(fixture.nativeElement.querySelector('.holo-card__status')).toBeNull();
  });

  it('tilts the card from the pointer and resets on leave', () => {
    const root = mountCard();
    const face = root.querySelector('.holo-card__stage') as HTMLElement;
    spyOn(face, 'getBoundingClientRect').and.returnValue({
      left: 0,
      top: 0,
      width: 200,
      height: 280,
      right: 200,
      bottom: 280,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    fixture.componentInstance.onPointerMove({
      clientX: 200,
      clientY: 0,
    } as PointerEvent);

    expect(face.style.getPropertyValue('--rx')).toBe('14.00deg');
    expect(face.style.getPropertyValue('--ry')).toBe('14.00deg');
    expect(face.style.getPropertyValue('--opacity')).toBe('1');

    fixture.componentInstance.onPointerLeave();
    expect(face.style.getPropertyValue('--rx')).toBe('0.00deg');
    expect(face.style.getPropertyValue('--ry')).toBe('0.00deg');
    expect(face.style.getPropertyValue('--opacity')).toBe('0');
  });
});
