import { Stack } from 'expo-router';

export const unstable_settings = { anchor: 'login' };

export default function PublicLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#010F32' } }} />;
}