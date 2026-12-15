import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import AuthPanel from '@/components/AuthPanel/AuthPanel';
import Button from '@/components/Button/Button';
import Field from '@/components/Field/Field';
import { useAuth } from '@/hooks/useAuth';
import { useValidatedForm } from '@/hooks/useValidatedForm';
import { redirectIfLoggedIn, safeNextPath } from '@/lib/auth/pageAuth';
import { loginSchema } from '@/lib/validators/auth';
import styles from '@/styles/pages/AuthForm.module.css';

export async function getServerSideProps(context) {
  const { redirect } = await redirectIfLoggedIn(context);
  if (redirect) return { redirect };
  return { props: { sessionUser: null, next: safeNextPath(context.query.next) } };
}

export default function LoginPage({ next }) {
  const router = useRouter();
  const { login } = useAuth();
  const form = useValidatedForm({
    initialValues: { email: '', password: '' },
    schema: loginSchema,
    fieldSchemas: loginSchema.shape,
    onSubmit: async (credentials) => {
      await login(credentials);
      await router.replace(next);
    },
  });

  // Carry the destination over if they switch to creating an account.
  const registerHref =
    next === '/library' ? '/register' : `/register?next=${encodeURIComponent(next)}`;

  return (
    <>
      <Head>
        <title>Log in | Gaming Atlas</title>
      </Head>
      <AuthPanel
        seed={21}
        title="Back to your map."
        caption="Log in / your lists, ratings, and reviews are where you left them"
      >
        <form className={styles.form} onSubmit={form.handleSubmit} noValidate>
          {form.formError && (
            <p className={styles.formError} role="alert">
              {form.formError}
            </p>
          )}
          <Field label="Email" type="email" autoComplete="email" {...form.fieldProps('email')} />
          <Field
            label="Password"
            type="password"
            autoComplete="current-password"
            {...form.fieldProps('password')}
          />
          <Button
            type="submit"
            className={styles.submit}
            busy={form.submitting}
            busyLabel="Logging in"
          >
            Log in
          </Button>
        </form>
        <p className={styles.switch}>
          New to Gaming Atlas? <Link href={registerHref}>Create an account</Link>
        </p>
      </AuthPanel>
    </>
  );
}
