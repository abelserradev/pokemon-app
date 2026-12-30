import { Component, OnInit } from '@angular/core';
import { Auth, User } from '../../services/auth';
import { Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './header.html',
  styleUrl: './header.scss'
})
export class Header implements OnInit {
  currentUser: User | null = null;
  isMenuOpen = false;

  constructor(
    private authService: Auth,
    private router: Router
  ) {}

  ngOnInit() {
    this.authService.currentUser$.subscribe(user => {
      this.currentUser = user;
    });
  }

  logout() {
    this.authService.logout();
    this.router.navigate(['/login']);
    this.closeMenu();
  }

  toggleMenu() {
    this.isMenuOpen = !this.isMenuOpen;
  }

  closeMenu() {
    this.isMenuOpen = false;
  }

  closeMenuWithEscape(toggle: HTMLElement) {
    if (!this.isMenuOpen) return;
    this.closeMenu();
    toggle.focus();
  }

  closeMenuOnFocusLeave(event: FocusEvent) {
    const next = event.relatedTarget as Node | null;
    // A null target happens on taps in Safari; closing then would swallow the click.
    if (next && !(event.currentTarget as HTMLElement).contains(next)) {
      this.closeMenu();
    }
  }

  onNavigation() {
    this.closeMenu();
  }
}
