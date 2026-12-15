import { changelog } from '@/data/changelog';
import { getAdminUser } from '@/lib/admin';
import { visibleChangelog } from '@/lib/changelog';
import { getIdentityMap } from '@/lib/identity-links';
import { ChangelogClient } from './changelog-client';

// Today in the community's time zone (YYYY-MM-DD), so an evening change isn't drawn on tomorrow.
const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Argentina/Buenos_Aires',
});

export default async function ChangelogPage() {
  const [profiles, admin] = await Promise.all([getIdentityMap('github'), getAdminUser()]);

  return (
    <ChangelogClient
      entries={visibleChangelog(changelog, !!admin, profiles)}
      isAdmin={!!admin}
      today={dayFormatter.format(new Date())}
    />
  );
}
