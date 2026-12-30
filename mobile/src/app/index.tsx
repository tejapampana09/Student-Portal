import { Redirect } from 'expo-router';
import { startRoute } from '@/features/navigation';
import { session } from '@/portal/client';
import { useStore } from '@/shared/lib/store';

export default function Index() {
  const signedIn = !!useStore(session.state).account;
  return <Redirect href={startRoute(signedIn)} />;
}
