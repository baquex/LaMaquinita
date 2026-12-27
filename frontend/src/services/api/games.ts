import type { GameDto } from "../../types/api";
import { apiRequest } from "./client";

export const fetchGames = () => apiRequest<GameDto[]>("/games");
export const fetchGame = (slug: string) => apiRequest<GameDto>(`/games/${encodeURIComponent(slug)}`);
