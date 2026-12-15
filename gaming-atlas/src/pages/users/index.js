import Head from 'next/head';
import Link from 'next/link';
import Avatar from '@/components/Avatar/Avatar';
import Pagination from '@/components/Pagination/Pagination';
import Tag from '@/components/Tag/Tag';
import { requirePageUser } from '@/lib/auth/pageAuth';
import { formatMonthYear } from '@/lib/dates';
import { pluralize } from '@/lib/gameMeta';
import { toProps } from '@/lib/pageProps';
import { listUsers } from '@/lib/queries/users';
import { usersQuerySchema } from '@/lib/validators/users';
import styles from '@/styles/pages/Users.module.css';

const PAGE_SIZE = 30;

const SORTS = [
  { value: 'username', label: 'Username' },
  { value: 'reviews', label: 'Most reviews' },
  { value: 'newest', label: 'Newest members' },
];

const ROLE_LABELS = { editor: 'Editor', admin: 'Admin' };

export async function getServerSideProps(context) {
  const { user, redirect } = await requirePageUser(context);
  if (redirect) return { redirect };

  // A malformed link (?sort=nonsense) just shows the default view.
  const parsed = usersQuerySchema.safeParse(context.query);
  const { sort, page } = parsed.success ? parsed.data : { sort: 'username', page: 1 };
  const { items, total } = await listUsers({ sort, page, limit: PAGE_SIZE });
  return { props: toProps({ sessionUser: user, users: items, total, sort, page }) };
}

function usersHref(sort, page = 1) {
  const params = new URLSearchParams();
  if (sort !== 'username') params.set('sort', sort);
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return query ? `/users?${query}` : '/users';
}

export default function UsersPage({ users, total, sort, page }) {
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <Head>
        <title>Members | Gaming Atlas</title>
      </Head>
      <div className={styles.page}>
        <header className={styles.header}>
          <h1 className={styles.title}>Members</h1>
          <p className={styles.caption}>{pluralize(total, 'member')} charting games on the atlas</p>
        </header>

        <nav aria-label="Sort members" className={styles.sorts}>
          <span className={styles.sortLabel} aria-hidden="true">
            Sort
          </span>
          <ul className={styles.sortList}>
            {SORTS.map((option) => (
              <li key={option.value}>
                <Link
                  href={usersHref(option.value)}
                  className={styles.sortLink}
                  aria-current={sort === option.value ? 'page' : undefined}
                >
                  {option.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {users.length === 0 ? (
          <p className={styles.empty}>
            No members on this page. <Link href="/users">Back to the first page</Link>
          </p>
        ) : (
          <ul className={styles.list}>
            {users.map((member) => (
              <li key={member.username} className={styles.member}>
                <Avatar user={member} size={44} />
                <div className={styles.who}>
                  <Link href={`/u/${member.username}`} className={styles.username}>
                    {member.username}
                  </Link>
                  <p className={styles.joined}>
                    Joined{' '}
                    <time dateTime={member.memberSince}>{formatMonthYear(member.memberSince)}</time>
                  </p>
                </div>
                {ROLE_LABELS[member.role] && (
                  <Tag className={styles.role}>{ROLE_LABELS[member.role]}</Tag>
                )}
                <dl className={styles.counts}>
                  <div>
                    <dt>Reviews</dt>
                    <dd>{member.reviewCount.toLocaleString('en-US')}</dd>
                  </div>
                  <div>
                    <dt>Games</dt>
                    <dd>{member.libraryCount.toLocaleString('en-US')}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        )}

        <Pagination
          page={page}
          totalPages={totalPages}
          hrefFor={(n) => usersHref(sort, n)}
          label="Member pages"
        />
      </div>
    </>
  );
}
