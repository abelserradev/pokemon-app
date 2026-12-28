import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../environments/environment';
import { authGuard } from './auth.guard';

@Component({ standalone: true, template: 'login' })
class LoginStub {}

@Component({ standalone: true, template: 'equipo' })
class TeamStub {}

@Component({ standalone: true, template: 'entrenamiento' })
class TrainingStub {}

@Component({ standalone: true, template: 'equipos' })
class TeamsStub {}

describe('authGuard S4 return to the requested route', () => {
  const originalBypass = environment.bypassAuth;

  beforeEach(async () => {
    // The default test env skips the guard; S4 only exists when the session is required.
    environment.bypassAuth = false;
    localStorage.removeItem('token');

    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'login', component: LoginStub },
          { path: 'equipo', component: TeamStub, canActivate: [authGuard] },
          { path: 'entrenamiento', component: TrainingStub, canActivate: [authGuard] },
          { path: 'equipos', component: TeamsStub, canActivate: [authGuard] }
        ])
      ]
    }).compileComponents();
  });

  afterEach(() => {
    environment.bypassAuth = originalBypass;
    localStorage.removeItem('token');
    TestBed.resetTestingModule();
  });

  it('S4a: /equipo without a session goes to login and keeps the requested route', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/equipo');
    const router = TestBed.inject(Router);

    expect(router.url).toContain('/login');
    expect(router.url).toContain('returnUrl=%2Fequipo');
  });

  it('S4b: /entrenamiento and /equipos without a session keep their own return route', async () => {
    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);

    await harness.navigateByUrl('/entrenamiento');
    expect(router.url).toContain('returnUrl=%2Fentrenamiento');

    await harness.navigateByUrl('/equipos');
    expect(router.url).toContain('/login');
    expect(router.url).toContain('returnUrl=%2Fequipos');
  });

  it('S4c: a stored session still opens the protected route', async () => {
    localStorage.setItem('token', 'session-token');
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/equipo');

    expect(TestBed.inject(Router).url).toBe('/equipo');
    expect(harness.routeNativeElement?.textContent).toContain('equipo');
  });

  it('S5j: /equipo?pokemon=pikachu without a session keeps the pokemon query on login', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/equipo?pokemon=pikachu');
    const router = TestBed.inject(Router);
    const decoded = decodeURIComponent(router.url);

    expect(router.url).toContain('/login');
    expect(decoded).toContain('/equipo');
    expect(decoded).toContain('pokemon=pikachu');
  });
});
