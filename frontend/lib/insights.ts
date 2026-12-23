
import { supabase } from './supabase';
import { FunctionsHttpError } from '@supabase/supabase-js';

export interface WeeklyStats {
  goals_created: number;
  goals_completed: number;
  new_goals_completed: number;
  completion_rate: number | null;
  active_days: number;
  period_days: number;
}

export interface WeeklyInsightsResult {
  stats: WeeklyStats;
  insight: string | null;
  message?: string;
}

export async function getWeeklyInsights(
  friendshipId: string
): Promise<WeeklyInsightsResult> {
  const { data: { session }, error: sessionError } =
    await supabase.auth.getSession();

  if (sessionError || !session) {
    throw new Error('Please sign in first.');
  }

  const { data, error } = await supabase.functions.invoke(
    'weekly-insights',
    {
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
      body: { friendshipId },
    }
  );

  if (error) {
    if (error instanceof FunctionsHttpError) {
      const status = error.context.status;

      const details = await error.context
        .json()
        .catch(() => null);
      
        if (status === 429) {
          throw new Error(
            details?.error ||
            "AI usage limit reached. Please try again later."
          );
        }

      throw new Error(
        `HTTP ${status}: ${
          details?.error ||
          details?.message ||
          error.message
        }`
      );
    }

    throw new Error(error.message);
  }

  if (!data?.stats) {
    throw new Error('No weekly statistics received.');
  }

  return data as WeeklyInsightsResult;
}
