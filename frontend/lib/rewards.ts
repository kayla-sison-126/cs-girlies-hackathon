
import { supabase } from './supabase';

export async function completeGoalWithRewards(
  goalId: string,
  completedByUserId?: string
) {
  if (!goalId) {
    throw new Error('Goal ID is missing.');
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error('Please sign in first.');
  }

  if (
    completedByUserId &&
    completedByUserId !== user.id
  ) {
    throw new Error(
      'You cannot complete another user’s goal.'
    );
  }

  const { data, error } = await supabase.rpc(
    'complete_checkoff_goal',
    {
      goal_id_input: goalId,
    }
  );

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    throw new Error('Could not complete the goal.');
  }

  return data;
}
