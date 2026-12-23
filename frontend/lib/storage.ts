import { supabase } from './supabase';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const PROOF_BUCKET = 'goal-proofs';
const SIGNED_URL_EXPIRY = 300;

export async function uploadGoalProof(
  photoUri: string,
  userId: string,
  goalId: string
) {
  if (!photoUri || !userId || !goalId) {
    throw new Error('Required upload information is missing.');
  }

  const response = await fetch(photoUri);

  if (!response.ok) {
    throw new Error('Could not read the captured photo.');
  }

  const imageData = await response.arrayBuffer();

  if (imageData.byteLength === 0) {
    throw new Error('Captured photo is empty.');
  }

  if (imageData.byteLength > MAX_IMAGE_BYTES) {
    throw new Error('Photo must be smaller than 5 MB.');
  }

  const filePath =
    `${userId}/${goalId}/${Date.now()}.jpg`;

  const { error } = await supabase.storage
    .from(PROOF_BUCKET)
    .upload(filePath, imageData, {
      contentType: 'image/jpeg',
      cacheControl: '60',
      upsert: false,
    });

  if (error) {
    throw new Error(error.message);
  }

  // Store the object path instead of a public URL.
  return filePath;
}

/**
 * Generates a temporary URL for an authorized user.
 * Storage RLS policies determine whether access is allowed.
 */
export async function getGoalProofSignedUrl(
  filePath: string
): Promise<string> {
  if (!filePath) {
    throw new Error('Photo path is missing.');
  }

  const { data, error } = await supabase.storage
    .from(PROOF_BUCKET)
    .createSignedUrl(filePath, SIGNED_URL_EXPIRY);

  if (error || !data?.signedUrl) {
    throw new Error(
      error?.message || 'Could not access this photo.'
    );
  }

  return data.signedUrl;
}