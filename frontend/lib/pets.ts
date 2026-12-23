import { supabase } from './supabase';

// Retrieve the friendship's shared pet.
export async function getPet(friendshipId: string) {
  const { data, error } = await supabase
    .from('pets')
    .select('*')
    .eq('friendship_id', friendshipId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
}

// Securely equip an owned item.
export async function equipPetItem(
  friendshipId: string,
  itemName: string
) {
  if (!friendshipId || !itemName) {
    throw new Error('Friendship or item is missing.');
  }

  const { data, error } = await supabase.rpc(
    'set_pet_item',
    {
      friendship_id_input: friendshipId,
      item_name_input: itemName,
    }
  );

  if (error) {
    throw new Error(error.message);
  }

  return data;
}

// Securely unequip the current item.
export async function unequipPetItem(
  friendshipId: string
) {
  if (!friendshipId) {
    throw new Error('Friendship ID is missing.');
  }

  const { data, error } = await supabase.rpc(
    'set_pet_item',
    {
      friendship_id_input: friendshipId,
      item_name_input: null,
    }
  );

  if (error) {
    throw new Error(error.message);
  }

  return data;
}