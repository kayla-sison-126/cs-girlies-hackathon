
import { supabase } from './supabase';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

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
    .from('goal-proofs')
    .upload(filePath, imageData, {
      contentType: 'image/jpeg',
      cacheControl: '3600',
      upsert: false,
    });

  if (error) {
    throw new Error(error.message);
  }

  const { data } = supabase.storage
    .from('goal-proofs')
    .getPublicUrl(filePath);

  return data.publicUrl;
}
