import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import AuthPanel from '@/components/AuthPanel/AuthPanel';
import Button from '@/components/Button/Button';
import Field from '@/components/Field/Field';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { useValidatedForm } from '@/hooks/useValidatedForm';
import { redirectIfLoggedIn, safeNextPath } from '@/lib/auth/pageAuth';
import { registerSchema } from '@/lib/validators/auth';
import styles from '@/styles/pages/AuthForm.module.css';

export async function getServerSideProps(context) {
  const { redirect } = await redirectIfLoggedIn(context);
  if (redirect) return { redirect };
  return { props: { sessionUser: null, next: safeNextPath(context.query.next) } };
}

export default function RegisterPage({ next }) {
  const router = useRouter();
  const { register } = useAuth();
  const { showToast } = useToast();
  const form = useValidatedForm({
    initialValues: { username: '', email: '', password: '' },
    schema: registerSchema,
    fieldSchemas: registerSchema.shape,
    onSubmit: async (details) => {
      const user = await register(details);
      showToast(`Account created. Welcome, ${user.username}.`);
      await router.replace(next);
    },
  });

  const loginHref = next === '/library' ? '/login' : `/login?next=${encodeURIComponent(next)}`;

  return (
    <>
      <Head>
        <title>Create an account | Gaming Atlas</title>
      </Head>
      <AuthPanel
        seed={34}
        title="Start your own map."
        caption="Create an account / free, and only your username is ever public"
        intro="Rate what you've played, write reviews, and keep track of what's next."
      >
        <form className={styles.form} onSubmit={form.handleSubmit} noValidate>
          {form.formError && (
            <p className={styles.formError} role="alert">
              {form.formError}
            </p>
          )}
          <Field
            label="Username"
            hint="Shown on your reviews and profile. 3-30 letters, numbers, or underscores."
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            {...form.fieldProps('username')}
          />
          <Field
            label="Email"
            hint="Used to log in. Never shown to anyone."
            type="email"
            autoComplete="email"
            {...form.fieldProps('email')}
          />
          <Field
            label="Password"
            hint="At least 8 characters."
            type="password"
            autoComplete="new-password"
            {...form.fieldProps('password')}
          />
          <Button
            type="submit"
            className={styles.submit}
            busy={form.submitting}
            busyLabel="Creating account"
          >
            Create account
          </Button>
        </form>
        <p className={styles.switch}>
          Already have an account? <Link href={loginHref}>Log in</Link>
        </p>
      </AuthPanel>
    </>
  );
}
