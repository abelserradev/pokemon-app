import {
  AfterViewChecked,
  Component,
  ElementRef,
  HostListener,
  Input,
  OnChanges,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import { CommonModule, TitleCasePipe } from '@angular/common';

export type HoloCardSize = 'sm' | 'md' | 'lg';

@Component({
  selector: 'app-holo-pokemon-card',
  standalone: true,
  imports: [CommonModule, TitleCasePipe],
  templateUrl: './holo-pokemon-card.html',
  styleUrl: './holo-pokemon-card.scss'
})
export class HoloPokemonCardComponent implements OnChanges, AfterViewChecked {
  /** Display name — always exposed as real text for a11y. */
  @Input({ required: true }) name!: string;
  @Input() types: string[] = [];
  @Input() artworkUrl: string | null = null;
  /** Fallback when artwork fails or is empty. */
  @Input() spriteUrl: string | null = null;
  @Input() size: HoloCardSize = 'md';
  @Input() pokemonId: number | null = null;

  @ViewChild('cardFace') cardFace?: ElementRef<HTMLElement>;

  loadState: 'loading' | 'ready' | 'error' | 'empty' = 'loading';
  errorMessage = '';
  // Local copy so a failed artwork can swap to the sprite without Angular rewriting [src].
  shownUrl = '';
  private loadCheckQueued = false;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['artworkUrl'] || changes['spriteUrl']) {
      this.syncImageState();
    }
  }

  ngAfterViewChecked(): void {
    if (this.loadState !== 'loading' || this.loadCheckQueued) {
      return;
    }
    // Cached artwork can finish before Angular attaches (load), which would leave the spinner up.
    this.loadCheckQueued = true;
    // setTimeout keeps the check inside Angular's zone so the overlay actually leaves the view.
    setTimeout(() => {
      this.loadCheckQueued = false;
      const img = this.cardFace?.nativeElement.querySelector('img');
      if (img?.complete && img.naturalWidth > 0 && this.loadState === 'loading') {
        this.onArtworkLoad();
      }
    });
  }

  get resolvedImageUrl(): string {
    return (this.artworkUrl || this.spriteUrl || '').trim();
  }

  get fallbackImageUrl(): string {
    return this.shownUrl || this.resolvedImageUrl;
  }

  get sizeClass(): string {
    return `holo-card--${this.size}`;
  }

  get typeLabel(): string {
    return this.types.map((type) => type.toUpperCase()).join(' · ');
  }

  onArtworkLoad(): void {
    this.loadState = 'ready';
    this.errorMessage = '';
  }

  onFallbackError(event: Event): void {
    const img = event.target as HTMLImageElement;
    const sprite = (this.spriteUrl || '').trim();
    if (sprite && img.getAttribute('src') !== sprite) {
      this.shownUrl = sprite;
      img.src = sprite;
      this.loadState = 'loading';
      return;
    }
    this.loadState = 'error';
    this.errorMessage = 'No se pudo mostrar la carta';
  }

  onPointerMove(event: PointerEvent): void {
    const face = this.cardFace?.nativeElement;
    if (!face || this.prefersReducedMotion()) {
      return;
    }
    const rect = face.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return;
    }
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    // Cap at ±14deg so the Pokemon stays readable while the card tilts.
    const rx = (py - 0.5) * -28;
    const ry = (px - 0.5) * 28;
    this.paintPointer(face, rx, ry, px, py, 1);
  }

  onPointerLeave(): void {
    const face = this.cardFace?.nativeElement;
    if (!face) {
      return;
    }
    this.paintPointer(face, 0, 0, 0.5, 0.5, 0);
  }

  @HostListener('window:blur')
  onWindowBlur(): void {
    this.onPointerLeave();
  }

  private syncImageState(): void {
    this.shownUrl = this.resolvedImageUrl;
    if (!this.shownUrl) {
      this.loadState = 'empty';
      this.errorMessage = 'Sin imagen del Pokémon';
      return;
    }
    this.loadState = 'loading';
    this.errorMessage = '';
  }

  private paintPointer(
    face: HTMLElement,
    rx: number,
    ry: number,
    px: number,
    py: number,
    opacity: number,
  ): void {
    face.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
    face.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
    // Unitless so the artwork parallax can multiply by pixels.
    face.style.setProperty('--tilt-x', rx.toFixed(2));
    face.style.setProperty('--tilt-y', ry.toFixed(2));
    face.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    face.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
    face.style.setProperty('--bg-x', `${(px * 100).toFixed(1)}%`);
    face.style.setProperty('--bg-y', `${(py * 100).toFixed(1)}%`);
    face.style.setProperty('--opacity', String(opacity));
  }

  private prefersReducedMotion(): boolean {
    if (typeof window === 'undefined' || !window.matchMedia) {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
}
