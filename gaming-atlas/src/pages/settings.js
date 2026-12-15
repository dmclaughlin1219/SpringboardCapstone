import Head from 'next/head';
import Link from 'next/link';
import { useState } from 'react';
import AvatarIcon from '@/components/Avatar/AvatarIcon';
import Button from '@/components/Button/Button';
import Field from '@/components/Field/Field';
import PlatformChecklist from '@/components/PlatformChecklist/PlatformChecklist';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { useValidatedForm } from '@/hooks/useValidatedForm';
import { ApiRequestError, apiRequest } from '@/lib/apiClient';
import { requirePageUser } from '@/lib/auth/pageAuth';
import { toProps } from '@/lib/pageProps';
import { listPlatforms } from '@/lib/queries/games';
import { getPublicProfile } from '@/lib/queries/users';
import { AVATAR_ICONS } from '@/lib/avatars';
import { MAX_BIO_LENGTH, profileFormSchema } from '@/lib/validators/users';
import styles from '@/styles/pages/Settings.module.css';

export async function getServerSideProps(context) {
  const { user, redirect } = await requirePageUser(context);
  if (redirect) return { redirect };
  const [profile, platforms] = await Promise.all([
    getPublicProfile(user.username),
    listPlatforms(),
  ]);
  return {
    props: toProps({
      sessionUser: user,
      profile: { bio: profile.bio, avatarIcon: profile.avatarIcon },
      platforms,
    }),
  };
}

// The initial plus the adventure icons. The value '' is the initial; the form schema
// turns it into null before it is saved.
const AVATAR_CHOICES = [{ key: '', label: 'Your initial' }, ...AVATAR_ICONS];

function AvatarPicker({ username, value, onChange, onBlur, error }) {
  return (
    <fieldset className={`${styles.picker} ${error ? styles.pickerInvalid : ''}`}>
      <legend className={styles.pickerLegend}>Avatar</legend>
      <p id="avatar-hint" className={styles.pickerHint}>
        Shown beside your name. Pick an icon, or keep your initial.
      </p>
      <div className={styles.pickerGrid}>
        {AVATAR_CHOICES.map((choice) => (
          <label key={choice.key || 'initial'} className={styles.choice}>
            <input
              type="radio"
              name="avatarIcon"
              value={choice.key}
              checked={value === choice.key}
              onChange={onChange}
              onBlur={onBlur}
              aria-describedby={error ? 'avatar-hint avatar-error' : 'avatar-hint'}
              className={styles.choiceInput}
            />
            <span className={styles.seal} aria-hidden="true">
              {choice.key ? (
                <AvatarIcon icon={choice.key} size={28} />
              ) : (
                <span className={styles.initial}>{username.charAt(0).toUpperCase()}</span>
              )}
            </span>
            <span className="visually-hidden">{choice.label}</span>
          </label>
        ))}
      </div>
      {error && (
        <p id="avatar-error" className={styles.pickerError} role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}

function ProfileForm({ profile }) {
  const { user, updateUser } = useAuth();
  const { showToast } = useToast();
  const { values, formError, submitting, fieldProps, handleSubmit } = useValidatedForm({
    initialValues: { bio: profile.bio ?? '', avatarIcon: profile.avatarIcon ?? '' },
    schema: profileFormSchema,
    fieldSchemas: profileFormSchema.shape,
    stayOnPage: true,
    onSubmit: async (data) => {
      await apiRequest('/api/me', { method: 'PATCH', body: data });
      updateUser({ avatarIcon: data.avatarIcon });
      showToast('Profile saved.');
    },
  });

  const avatar = fieldProps('avatarIcon');
  const bioLength = [...values.bio.trim()].length;

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      {formError && (
        <p className={styles.formError} role="alert">
          {formError}
        </p>
      )}
      <Field
        as="textarea"
        label="Bio"
        hint="A line or two about what you play. Shown on your profile."
        rows={4}
        {...fieldProps('bio')}
      />
      <p className={`${styles.counter} ${bioLength > MAX_BIO_LENGTH ? styles.over : ''}`}>
        {bioLength} / {MAX_BIO_LENGTH} <span className="visually-hidden">characters used</span>
      </p>
      <AvatarPicker
        username={user.username}
        value={values.avatarIcon}
        onChange={avatar.onChange}
        onBlur={avatar.onBlur}
        error={avatar.error}
      />
      <Button type="submit" busy={submitting} busyLabel="Saving" className={styles.submit}>
        Save profile
      </Button>
    </form>
  );
}

function PlatformsForm({ platforms }) {
  const { user, updateUser } = useAuth();
  const { showToast } = useToast();
  const [selected, setSelected] = useState(() => new Set(user.platforms.map((p) => p.id)));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const saved = new Set(user.platforms.map((p) => p.id));
  const changed = selected.size !== saved.size || [...selected].some((id) => !saved.has(id));

  function toggle(platform) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(platform.id)) next.delete(platform.id);
      else next.add(platform.id);
      return next;
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const data = await apiRequest('/api/me/platforms', {
        method: 'PUT',
        body: { platformIds: [...selected] },
      });
      updateUser({ platforms: data.platforms });
      showToast('Platforms saved.');
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Something went wrong.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      {error && (
        <p className={styles.formError} role="alert">
          {error}
        </p>
      )}
      <PlatformChecklist
        platforms={platforms}
        isChecked={(p) => selected.has(p.id)}
        onToggle={toggle}
        legend="I play on"
        className={styles.checklist}
      />
      <div className={styles.saveRow}>
        <Button type="submit" busy={saving} busyLabel="Saving" disabled={!changed}>
          Save platforms
        </Button>
        <p className={styles.selection} role="status">
          {selected.size === 0
            ? 'None chosen'
            : `${selected.size} chosen${changed ? ', not saved yet' : ''}`}
        </p>
      </div>
    </form>
  );
}

export default function SettingsPage({ profile, platforms }) {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <>
      <Head>
        <title>Settings | Gaming Atlas</title>
      </Head>
      <div className={styles.page}>
        <header className={styles.header}>
          <h1 className={styles.title}>Settings</h1>
          <p className={styles.caption}>
            Signed in as {user.username} /{' '}
            <Link href={`/u/${user.username}`}>view your profile</Link>
          </p>
        </header>

        <div className={styles.sections}>
          <section className={styles.section} aria-labelledby="profile-title">
            <div className={styles.sectionHead}>
              <h2 id="profile-title" className={styles.sectionTitle}>
                Profile
              </h2>
              <p className={styles.sectionHint}>What other members see on your profile page.</p>
            </div>
            <ProfileForm profile={profile} />
          </section>

          <section className={styles.section} aria-labelledby="platforms-title">
            <div className={styles.sectionHead}>
              <h2 id="platforms-title" className={styles.sectionTitle}>
                Your platforms
              </h2>
              <p className={styles.sectionHint}>
                When you sort a game&rsquo;s reviews by &ldquo;Most relevant to you&rdquo;, reviews
                from players on these platforms come first. Your review form lists them first too.
              </p>
            </div>
            <PlatformsForm platforms={platforms} />
          </section>
        </div>
      </div>
    </>
  );
}
