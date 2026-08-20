import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ADMIN_COOKIE, readSession, type AdminClaims } from './session';

export const requireAdmin = async (): Promise<AdminClaims> => {
  const store = await cookies();
  const claims = readSession(store.get(ADMIN_COOKIE)?.value);

  if (!claims) {
    redirect('/admin/sign-in');
  }

  return claims;
};
