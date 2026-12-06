import { apiRequest } from "../auth/apiClient.ts";
import type { HomeData } from "./homeTypes.ts";

export type GoalRecord = {
  id: string;
  name: string;
  target_amount: string;
  target_date: string | null;
  created_at: string;
};

export type GoalInput = {
  name: string;
  target_amount: string;
  target_date: string | null;
};

type HomeEvolutionData = {
  initial_net_worth: string;
  points: {
    day: string;
    net_worth: string;
  }[];
};

export function loadHome(signal?: AbortSignal): Promise<HomeData> {
  return apiRequest<HomeData>("/home", { signal });
}

export function loadHomeEvolution(
  signal?: AbortSignal,
): Promise<HomeEvolutionData> {
  return apiRequest<HomeEvolutionData>("/evolution?period=12m", { signal });
}

export function loadGoals(): Promise<GoalRecord[]> {
  return apiRequest<GoalRecord[]>("/goals");
}

export function createGoal(body: GoalInput): Promise<GoalRecord> {
  return apiRequest<GoalRecord>("/goals", {
    method: "POST",
    body,
  });
}

export function updateGoal(
  goalId: string,
  body: GoalInput,
): Promise<GoalRecord> {
  return apiRequest<GoalRecord>(`/goals/${goalId}`, {
    method: "PUT",
    body,
  });
}

export function deleteGoal(goalId: string): Promise<void> {
  return apiRequest<void>(`/goals/${goalId}`, {
    method: "DELETE",
  });
}
