import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { authGuard } from '../../guards/auth.guard';
import { Auth } from '../../services/auth';
import { Login } from './login';

@Component({ standalone: true, template: 'home' })
class HomeStub {}

@Component({ standalone: true, template: 'equipo' })
class TeamStub {}

describe('Login S4 explanation and return route', () => {
  let auth: { login: jasmine.Spy };

  beforeEach(async () => {
    auth = {
      login: jasmine.createSpy('login').and.returnValue(of({
        access_token: 'token',
        token_type: 'bearer',
        user: { id: 1, email: 'qa@gmail.com', created_at: '', is_active: true }
      }))
    };

    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'login', component: Login },
          { path: 'home', component: HomeStub },
          { path: 'equipo', component: TeamStub },
          { path: 'entrenamiento', component: TeamStub },
          { path: 'equipos', component: TeamStub }
        ]),
        { provide: Auth, useValue: auth }
      ]
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  async function openLogin(url: string): Promise<RouterTestingHarness> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    harness.detectChanges();
    return harness;
  }

  function fillAndSubmit(harness: RouterTestingHarness): void {
    const root = harness.routeNativeElement as HTMLElement;
    const email = root.querySelector('#email') as HTMLInputElement;
    const password = root.querySelector('#password') as HTMLInputElement;
    email.value = 'qa@gmail.com';
    email.dispatchEvent(new Event('input'));
    password.value = 'Secret1!';
    password.dispatchEvent(new Event('input'));
    harness.detectChanges();
    (root.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    harness.detectChanges();
  }

  it('S4d: login opened from a protected route explains that the user must sign in', async () => {
    const harness = await openLogin('/login?returnUrl=%2Fequipo');
    const text = (harness.routeNativeElement as HTMLElement).textContent || '';

    expect(text).toContain('Debes iniciar sesión para entrar.');
  });

  it('S4e: a plain login visit does not show the protected-route explanation', async () => {
    const harness = await openLogin('/login');
    const text = (harness.routeNativeElement as HTMLElement).textContent || '';

    expect(text).not.toContain('Debes iniciar sesión para entrar.');
  });

  it('S4f: after login, the user returns to the requested protected route', async () => {
    const harness = await openLogin('/login?returnUrl=%2Fentrenamiento');
    fillAndSubmit(harness);
    await harness.fixture.whenStable();

    expect(auth.login).toHaveBeenCalled();
    expect(TestBed.inject(Router).url).toBe('/entrenamiento');
  });

  it('S4g: login without a return route still lands on home', async () => {
    const harness = await openLogin('/login');
    fillAndSubmit(harness);
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/home');
  });

  it('S4h: an external returnUrl is ignored and login goes home', async () => {
    const harness = await openLogin('/login?returnUrl=https://evil.example/equipo');
    fillAndSubmit(harness);
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/home');
  });
});

describe('Login S4 reused component follows the current returnUrl', () => {
  const originalBypass = environment.bypassAuth;
  let signedIn = false;
  let auth: { login: jasmine.Spy; isAuthenticated: () => boolean };

  beforeEach(async () => {
    // Default tests skip the guard; reuse only happens when a protected route bounces back.
    environment.bypassAuth = false;
    signedIn = false;
    auth = {
      isAuthenticated: () => signedIn,
      login: jasmine.createSpy('login').and.callFake(() => {
        signedIn = true;
        return of({
          access_token: 'token',
          token_type: 'bearer',
          user: { id: 1, email: 'qa@gmail.com', created_at: '', is_active: true }
        });
      })
    };

    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'login', component: Login },
          { path: 'home', component: HomeStub },
          { path: 'equipo', component: TeamStub, canActivate: [authGuard] }
        ]),
        { provide: Auth, useValue: auth }
      ]
    }).compileComponents();
  });

  afterEach(() => {
    environment.bypassAuth = originalBypass;
    TestBed.resetTestingModule();
  });

  function fillAndSubmit(harness: RouterTestingHarness): void {
    const root = harness.routeNativeElement as HTMLElement;
    const email = root.querySelector('#email') as HTMLInputElement;
    const password = root.querySelector('#password') as HTMLInputElement;
    email.value = 'qa@gmail.com';
    email.dispatchEvent(new Event('input'));
    password.value = 'Secret1!';
    password.dispatchEvent(new Event('input'));
    harness.detectChanges();
    (root.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    harness.detectChanges();
  }

  it('S4i: starting on plain login then hitting a protected route shows the notice and returns there', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/login');
    harness.detectChanges();

    await harness.navigateByUrl('/equipo');
    harness.detectChanges();

    const reusedLogin = harness.routeNativeElement as HTMLElement;
    expect(TestBed.inject(Router).url).toContain('/login');
    expect(TestBed.inject(Router).url).toContain('returnUrl=%2Fequipo');
    expect(reusedLogin.textContent || '').toContain('Debes iniciar sesión para entrar.');

    fillAndSubmit(harness);
    await harness.fixture.whenStable();

    expect(auth.login).toHaveBeenCalled();
    expect(TestBed.inject(Router).url).toBe('/equipo');
  });

  it('S4j: leaving a returnUrl login for plain login clears the stale destination', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/login?returnUrl=%2Fequipo');
    harness.detectChanges();
    expect((harness.routeNativeElement as HTMLElement).textContent || '').toContain(
      'Debes iniciar sesión para entrar.'
    );

    await harness.navigateByUrl('/login');
    harness.detectChanges();

    expect((harness.routeNativeElement as HTMLElement).textContent || '').not.toContain(
      'Debes iniciar sesión para entrar.'
    );

    fillAndSubmit(harness);
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/home');
  });
});
