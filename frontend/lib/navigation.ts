import { router } from 'expo-router';

export function goBackSafely(
  friendshipId?: string | string[]
) {
  if (router.canGoBack()) {
    router.back();
    return;
  }

  if (
    typeof friendshipId === 'string' &&
    friendshipId.length > 0
  ) {
    router.replace({
      pathname: '/friendship/[id]',
      params: {
        id: friendshipId,
      },
    });

    return;
  }

  router.replace('/(tabs)');
}