import { requirePageUser } from '@/lib/auth/pageAuth';

// /profile is a shortcut to your own public profile.
export async function getServerSideProps(context) {
  const { user, redirect } = await requirePageUser(context);
  if (redirect) return { redirect };
  return {
    redirect: { destination: `/u/${encodeURIComponent(user.username)}`, permanent: false },
  };
}

export default function ProfileRedirect() {
  return null;
}
