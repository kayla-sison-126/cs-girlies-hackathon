
import { supabase } from './supabase';
import { uploadGoalProof } from './storage';

export async function submitGoalProof(
  goalId: string,
  photoUri: string
) {
  if (!goalId || !photoUri) {
    throw new Error('Goal or photo is missing.');
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error('Please sign in first.');
  }

  const { data: goal, error: goalError } =
    await supabase
      .from('goals')
      .select(`
        id,
        assigned_to,
        friendship_id,
        is_verifiable,
        completed_at,
        completed_by
      `)
      .eq('id', goalId)
      .single();

  if (goalError || !goal) {
    throw new Error('Goal could not be found.');
  }

  if (goal.assigned_to !== user.id) {
    throw new Error(
      'Only the assigned user can submit proof.'
    );
  }

  if (!goal.is_verifiable) {
    throw new Error(
      'This goal does not require photo verification.'
    );
  }

  if (goal.completed_at || goal.completed_by) {
    throw new Error(
      'This goal is already completed.'
    );
  }

  const { data: friendship, error: friendshipError } =
    await supabase
      .from('friendships')
      .select('user_a_id, user_b_id')
      .eq('id', goal.friendship_id)
      .single();

  if (friendshipError || !friendship) {
    throw new Error('Friendship could not be found.');
  }

  if (
    friendship.user_a_id !== user.id &&
    friendship.user_b_id !== user.id
  ) {
    throw new Error('Access denied.');
  }

  if (
    !friendship.user_a_id ||
    !friendship.user_b_id ||
    friendship.user_a_id === friendship.user_b_id
  ) {
    throw new Error('This goal needs a valid accountability partner.');
  }

  // Do not submit another photo while one
  // is already awaiting review.
  const { data: pendingProofs, error: pendingError } =
    await supabase
      .from('goal_proofs')
      .select('id')
      .eq('goal_id', goalId)
      .eq('status', 'pending')
      .limit(1);

  if (pendingError) {
    throw new Error(pendingError.message);
  }

  if (pendingProofs && pendingProofs.length > 0) {
    throw new Error(
      'A photo is already awaiting review.'
    );
  }

  const imageUrl = await uploadGoalProof(
    photoUri,
    user.id,
    goalId
  );

  const { data, error } = await supabase
    .from('goal_proofs')
    .insert({
      goal_id: goalId,
      submitted_by: user.id,
      image_url: imageUrl,
      status: 'pending',
    })
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data;
}

export async function getLatestGoalProof(
  goalId: string
) {
  const { data, error } = await supabase
    .from('goal_proofs')
    .select('*')
    .eq('goal_id', goalId)
    .order('submitted_at', {
      ascending: false,
    })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data;
}

export async function approveGoalProof(
  proofId: string
) {
  if (!proofId) {
    throw new Error('Proof ID is missing.');
  }

  const { data, error } = await supabase.rpc(
    'approve_goal_proof',
    {
      proof_id_input: proofId,
    }
  );

  if (error) {
    throw new Error(error.message);
  }

  if (!data?.success) {
    throw new Error('Could not approve proof.');
  }

  return data;
}

export async function declineGoalProof(
  proofId: string
) {
  if (!proofId) {
    throw new Error('Proof ID is missing.');
  }

  const { data, error } = await supabase.rpc(
    'decline_goal_proof',
    {
      proof_id_input: proofId,
    }
  );

  if (error) {
    throw new Error(error.message);
  }

  if (!data?.success) {
    throw new Error('Could not decline proof.');
  }

  return data;
}
