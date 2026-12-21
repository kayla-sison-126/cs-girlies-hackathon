
import { supabase } from './supabase';
import { generateGoals, type GoalSuggestion } from './ai';
import type { WeeklyStats } from './insights';

export type AvailableMinutes = 15 | 30 | 60;

export async function getAdaptiveProgress(
  friendshipId: string
): Promise<WeeklyStats> {
  const { data, error } = await supabase.rpc(
    'get_weekly_progress',
    {
      p_friendship_id: friendshipId,
    }
  );

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    throw new Error('Could not load recent progress.');
  }

  return data as WeeklyStats;
}

function normalizeTitle(title: string) {
  return title
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export async function generateAdaptiveGoals(
  friendshipId: string,
  focus: string,
  minutes: AvailableMinutes
): Promise<GoalSuggestion[]> {
  const cleanFocus = focus.trim();

  if (cleanFocus.length < 5 || cleanFocus.length > 180) {
    throw new Error(
      'Enter a focus between 5 and 180 characters.'
    );
  }

  if (![15, 30, 60].includes(minutes)) {
    throw new Error('Select a valid daily time budget.');
  }

  // Load actual recent progress.
  const stats = await getAdaptiveProgress(friendshipId);

  // Load existing goal titles.
  const { data: existingGoals, error } = await supabase
    .from('goals')
    .select('title')
    .eq('friendship_id', friendshipId);

  if (error) {
    throw new Error(error.message);
  }

  const rate =
    stats.completion_rate === null
      ? 'unknown'
      : `${stats.completion_rate}%`;

  // Construct a context-aware prompt without
  // sharing existing private goal descriptions.
  const prompt = [
    `Focus: ${cleanFocus}.`,
    `Shared 7-day progress: ${stats.goals_created} new goals,`,
    `${stats.new_goals_completed} completed,`,
    `rate ${rate}, ${stats.active_days} active days.`,
    `Time budget: ${minutes} min/day.`,
    'Suggest small tasks for the next week.',
    'Use shorter tasks if progress is low.',
    'Keep total daily effort within the budget.',
    'Avoid health or dieting advice.',
  ].join(' ');

  if (prompt.length > 500) {
    throw new Error('Please shorten your focus.');
  }

  // Reuse our existing Gemini Edge Function.
  const suggestions = await generateGoals(prompt);

  const existingTitles = new Set(
    (existingGoals || []).map((goal) =>
      normalizeTitle(goal.title)
    )
  );

  // Remove duplicate titles locally.
  const uniqueSuggestions = suggestions.filter((goal) => {
    const normalized = normalizeTitle(goal.title);

    if (!normalized || existingTitles.has(normalized)) {
      return false;
    }

    existingTitles.add(normalized);
    return true;
  });

  if (uniqueSuggestions.length === 0) {
    throw new Error(
      'All suggestions already exist. Try a different focus.'
    );
  }

  return uniqueSuggestions;
}
