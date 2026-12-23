import { supabase } from './supabase';

export type PetItem = {
  id: string;
  name: string;
  emoji: string;
  cost: number;
  created_at?: string;
};

export type OwnedPetItem = {
  id: string;
  item_id: string;
  purchased_at: string | null;
  pet_items: PetItem[] | null;
};

export type PurchaseResult = {
  purchasedItem: {
    id: string;
    user_id: string;
    item_id: string;
    purchased_at: string | null;
  };
  item: PetItem;
  remainingCoins: number;
};

async function getCurrentUser() {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new Error('You must be logged in.');
  }

  return user;
}

// Read available shop items.
export async function getShopItems(): Promise<PetItem[]> {
  const { data, error } = await supabase
    .from('pet_items')
    .select('*')
    .order('cost', { ascending: true });

  if (error) {
    throw error;
  }

  return (data || []) as PetItem[];
}

// Read the current user's coin balance.
export async function getUserCoins(): Promise<number> {
  const user = await getCurrentUser();

  const { data, error } = await supabase
    .from('user_stats')
    .select('points')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data?.points ?? 0;
}

// Read the user's inventory.
export async function getOwnedPetItems(): Promise<
  OwnedPetItem[]
> {
  const user = await getCurrentUser();

  const { data, error } = await supabase
    .from('user_pet_items')
    .select(`
      id,
      item_id,
      purchased_at,
      pet_items (
        id,
        name,
        emoji,
        cost
      )
    `)
    .eq('user_id', user.id);

  if (error) {
    throw error;
  }

  return (data || []) as unknown as OwnedPetItem[];
}

// Check item ownership.
export async function ownsPetItem(
  itemId: string
): Promise<boolean> {
  const user = await getCurrentUser();

  const { data, error } = await supabase
    .from('user_pet_items')
    .select('id')
    .eq('user_id', user.id)
    .eq('item_id', itemId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return !!data;
}

// Purchase through an atomic database transaction.
export async function purchasePetItem(
  itemId: string
): Promise<PurchaseResult> {
  if (!itemId) {
    throw new Error('Item ID is missing.');
  }

  const { data, error } = await supabase.rpc(
    'purchase_pet_item',
    {
      item_id_input: itemId,
    }
  );

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    throw new Error('Purchase could not be completed.');
  }

  return data as PurchaseResult;
}