
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from './supabase';

export type GoalSuggestion = {
  title: string;
  description: string;
};

export async function generateGoals(
  goal: string
): Promise<GoalSuggestion[]> {
  const input = goal.trim();

  if (input.length < 5 || input.length > 500) {
    throw new Error('Enter a goal between 5 and 500 characters.');
  }

  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (sessionError || !session) {
    throw new Error('Please sign in first.');
  }

  const { data, error } = await supabase.functions.invoke(
    'generate-goals',
    {
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
      body: { goal: input },
    }
  );

  if (error) {
    if (error instanceof FunctionsHttpError) {
      const body = await error.context.json().catch(() => null);

      throw new Error(
        body?.error || 'Could not generate goals.'
      );
    }

    throw new Error(
      'Could not connect to the AI service. Please try again.'
    );
  }

  if (
    !Array.isArray(data?.goals) ||
    data.goals.length === 0
  ) {
    throw new Error('No goal suggestions were returned.');
  }

  return data.goals;
}
