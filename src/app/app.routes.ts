import { Routes } from '@angular/router';
import { PokemonComponent } from './pages/pokemon/pokemon.component';
import { Home } from './pages/home/home';
import { Team } from './pages/team/team';
import { Training } from './pages/training/training';
import { Register } from './pages/register/register';
import { Login } from './pages/login/login';
import { authGuard } from './guards/auth.guard';
import { PokemonTeams } from './pages/pokemon-teams/pokemon-teams';
import { PokemonDetail } from './pages/pokemon-detail/pokemon-detail';


const pageTitle = (page: string): string => `${page} | Battle Pokemon`;

export const routes: Routes = [
  { path: '', redirectTo: '/home', pathMatch: 'full' },
  { path: 'home', component: Home, title: pageTitle('Inicio') },
  { path: 'pokemon', component: PokemonComponent, title: pageTitle('Pokédex') },
  { path: 'pokemon/:id', component: PokemonDetail, title: pageTitle('Detalle de Pokémon') },
  {
    path: 'equipo',
    component: Team,
    title: pageTitle('Mi equipo'),
    canActivate: [authGuard]
  },
  {
    path: 'entrenamiento',
    component: Training,
    title: pageTitle('Entrenamiento'),
    canActivate: [authGuard]
  },
  { path: 'register', component: Register, title: pageTitle('Crear cuenta') },
  { path: 'login', component: Login, title: pageTitle('Iniciar sesión') },
  {
    path: 'equipos',
    component: PokemonTeams,
    title: pageTitle('Mis equipos'),
    canActivate: [authGuard]
  },
];
