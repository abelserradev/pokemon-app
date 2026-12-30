export interface Interfaces {

}

export interface PokemonStats {
  hp: number;
  attack: number;
  defense: number;
  specialAttack: number;
  specialDefense: number;
  speed: number;
}

export interface TrainingSession {
  id?: number;
  pokemonId: number;
  pokemonName: string;
  pokemonSprite: string;
  pokemonTypes: string[];
  baseStats: PokemonStats;
  currentEVs: PokemonStats;
  maxEVs: PokemonStats;
  trainingPoints: number;
  isCompleted: boolean;
  completedAt?: Date;
}

export interface TrainingForm {
  hp: number;
  attack: number;
  defense: number;
  specialAttack: number;
  specialDefense: number;
  speed: number;
}

export interface TrainingValidation {
  isValid: boolean;
  errors: string[];
  totalPoints: number;
  remainingPoints: number;
}

// Interfaces actualizadas para equipos Pokémon según el backend
// El backend devuelve null en los campos opcionales vacíos.
export interface PokemonTeamMemberCreate {
  pokemon_id: number;
  pokemon_name: string;
  pokemon_sprite?: string | null;
  pokemon_artwork?: string | null;
  pokemon_types?: string[] | null;
  nickname?: string | null;
  level?: number;
  selected_ability?: string | null;
  position: number;  // 1-6
  move_1?: string | null;
  move_2?: string | null;
  move_3?: string | null;
  move_4?: string | null;
  held_item?: string | null;
  nature?: string | null;
  evs?: { [key: string]: number } | null;
  ivs?: { [key: string]: number } | null;
}

export interface PokemonTeamMemberResponse {
  id: number;
  team_id: number;
  pokemon_id: number;
  pokemon_name: string;
  pokemon_sprite?: string | null;
  pokemon_types?: string[] | null;
  pokemon_artwork?: string | null;
  /** Optional companion-backend fields — tolerate absence. */
  card_presentation?: {
    artwork_url?: string | null;
    foil_style?: string | null;
  } | null;
  nickname?: string | null;
  level: number;
  selected_ability?: string | null;
  position: number;
  move_1?: string | null;
  move_2?: string | null;
  move_3?: string | null;
  move_4?: string | null;
  held_item?: string | null;
  nature?: string | null;
  evs?: { [key: string]: number } | null;
  ivs?: { [key: string]: number } | null;
  added_at: string;
}

export interface PokemonTeam {
  id?: number;
  user_id?: number;
  team_name: string;
  description?: string;
  is_favorite: boolean;
  team_members: PokemonTeamMemberResponse[];
  created_at: string;
  updated_at?: string;
}

export interface PokemonTeamCreate {
  team_name: string;
  description?: string;
  is_favorite?: boolean;
  team_members: PokemonTeamMemberCreate[];
}

export interface PokemonTeamUpdate {
  team_name?: string;
  description?: string;
  is_favorite?: boolean;
  team_members?: PokemonTeamMemberCreate[];
}