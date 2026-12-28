import { Auth } from './../../services/auth';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { protectedReturnUrl } from '../../guards/auth-return';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { CustomValidators } from '../../shared/validators/custom-validators';
import { CommonModule } from '@angular/common';


@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, CommonModule, RouterLink],
  templateUrl: './login.html',
  styleUrl: './login.scss'
})
export class Login implements OnInit {
  loginForm!: FormGroup;
  errorMessage: string = '';
  showPassword: boolean = false;
  needsLoginNotice = false;
  private returnUrl: string | null = null;
  private readonly destroyRef = inject(DestroyRef);
  
  constructor(
    private authService: Auth,
    private router: Router,
    private route: ActivatedRoute,
    private fb: FormBuilder
  ) {}

  ngOnInit(): void {
    // Angular reuses Login when only the query string changes, so a later
    // guard bounce from /login to /equipo would miss the notice if we only
    // read the first snapshot.
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.returnUrl = protectedReturnUrl(params.get('returnUrl'));
      this.needsLoginNotice = this.returnUrl !== null;
    });

    this.loginForm = this.fb.group({
      email: [
        '',
        [
          Validators.required,
          CustomValidators.emailDomain(),
          CustomValidators.noScriptTags()
        ]
      ],
      password: [
        '',
        [
          Validators.required,
          CustomValidators.noScriptTags()
        ]
      ]
    });
  }

  onSubmit(): void {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.errorMessage = '';
    const user = this.loginForm.value;

    this.authService.login(user).subscribe({
      next: () => {
        // returnUrl may carry ?pokemon=; navigate() would treat that as a path segment.
        void this.router.navigateByUrl(this.returnUrl || '/home');
      },
      error: (error: any) => {
        this.errorMessage = error.error?.detail || error.message || 'Error en el login';
      }
    });
  }

  togglePasswordVisibility(): void {
    this.showPassword = !this.showPassword;
  }

  getEmailError(): string {
    const control = this.loginForm.get('email');
    if (control?.hasError('required')) {
      return 'El email es requerido';
    }
    if (control?.hasError('invalidEmail')) {
      return 'Formato de email inválido';
    }
    if (control?.hasError('invalidDomain')) {
      return 'Dominio de email no permitido. Usa gmail, hotmail, outlook, etc.';
    }
    if (control?.hasError('containsHtml')) {
      return 'El email contiene caracteres no permitidos';
    }
    return '';
  }

  getPasswordError(): string {
    const control = this.loginForm.get('password');
    if (control?.hasError('required')) {
      return 'La contraseña es requerida';
    }
    if (control?.hasError('containsHtml')) {
      return 'La contraseña contiene caracteres no permitidos';
    }
    return '';
  }
}