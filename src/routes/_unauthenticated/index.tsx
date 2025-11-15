import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { Unauthenticated, useConvexAuth } from 'convex/react';
import { useState } from 'react';
import { useForm } from '@tanstack/react-form';
import { authClient } from '~/lib/auth-client';
import { getAuthErrorMessage } from '~/lib/error-utils';
import { Button } from '~/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '~/components/ui/card';
import { Input } from '~/components/ui/input';
import { Label } from '~/components/ui/label';
import { Alert, AlertDescription } from '~/components/ui/alert';
import { Logo } from '~/components/layout/logo';

export const Route = createFileRoute('/_unauthenticated/')({
  component: Home,
});

function Home() {
  const navigate = useNavigate();
  const { isLoading } = useConvexAuth();
  const [isSignUp, setIsSignUp] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useForm({
    defaultValues: {
      email: '',
      password: '',
      name: '',
    },
    onSubmit: async ({ value }) => {
      setError(null);

      try {
        let result;
        if (isSignUp) {
          result = await authClient.signUp.email({
            email: value.email,
            password: value.password,
            name: value.name,
          });
        } else {
          result = await authClient.signIn.email({
            email: value.email,
            password: value.password,
          });
        }

        // Check if the result contains an error (Better Auth may return errors in result object)
        // Better Auth can return errors in various formats: { error: ... } or throw errors
        const resultObj = result as
          | { error?: unknown; data?: unknown }
          | null
          | undefined;
        if (resultObj && 'error' in resultObj && resultObj.error) {
          setError(getAuthErrorMessage(resultObj.error));
          return;
        }

        // Only redirect if authentication was successful (no error in result)
        navigate({ to: '/dashboard' });
      } catch (err: unknown) {
        setError(getAuthErrorMessage(err));
      }
    },
  });

  if (isLoading) {
    return (
      <main className="min-h-screen p-8 flex items-center justify-center">
        <div className="text-center">Loading...</div>
      </main>
    );
  }

  return (
    <Unauthenticated>
      <main className="min-h-screen p-8 flex items-center justify-center">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <Logo className="h-16 sm:h-20 mx-auto mb-2 block" />
            <p className="text-gray-600 dark:text-gray-400">
              Your AI-powered recipe companion
            </p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>
                {isSignUp ? 'Create an account' : 'Sign in'}
              </CardTitle>
              <CardDescription>
                {isSignUp
                  ? 'Enter your information to create an account'
                  : 'Enter your email and password to sign in'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  form.handleSubmit();
                }}
                className="space-y-4"
              >
                {isSignUp && (
                  <form.Field
                    name="name"
                    validators={{
                      onChange: ({ value }) =>
                        !value.trim() ? 'Name is required' : undefined,
                    }}
                  >
                    {(field) => (
                      <div className="space-y-2">
                        <Label htmlFor={field.name}>Name</Label>
                        <Input
                          id={field.name}
                          type="text"
                          placeholder="John Doe"
                          value={field.state.value}
                          onChange={(e) => field.handleChange(e.target.value)}
                          onBlur={field.handleBlur}
                          required={isSignUp}
                        />
                        {field.state.meta.errors.length > 0 && (
                          <p className="text-sm text-destructive">
                            {field.state.meta.errors[0]}
                          </p>
                        )}
                      </div>
                    )}
                  </form.Field>
                )}
                <form.Field
                  name="email"
                  validators={{
                    onChange: ({ value }) =>
                      !value.trim()
                        ? 'Email is required'
                        : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
                          ? 'Please enter a valid email address'
                          : undefined,
                  }}
                >
                  {(field) => (
                    <div className="space-y-2">
                      <Label htmlFor={field.name}>Email</Label>
                      <Input
                        id={field.name}
                        type="email"
                        placeholder="you@example.com"
                        value={field.state.value}
                        onChange={(e) => field.handleChange(e.target.value)}
                        onBlur={field.handleBlur}
                        required
                      />
                      {field.state.meta.errors.length > 0 && (
                        <p className="text-sm text-destructive">
                          {field.state.meta.errors[0]}
                        </p>
                      )}
                    </div>
                  )}
                </form.Field>
                <form.Field
                  name="password"
                  validators={{
                    onChange: ({ value }) =>
                      !value.trim() ? 'Password is required' : undefined,
                  }}
                >
                  {(field) => (
                    <div className="space-y-2">
                      <Label htmlFor={field.name}>Password</Label>
                      <Input
                        id={field.name}
                        type="password"
                        placeholder="••••••••"
                        value={field.state.value}
                        onChange={(e) => field.handleChange(e.target.value)}
                        onBlur={field.handleBlur}
                        required
                      />
                      {field.state.meta.errors.length > 0 && (
                        <p className="text-sm text-destructive">
                          {field.state.meta.errors[0]}
                        </p>
                      )}
                    </div>
                  )}
                </form.Field>
                {error && (
                  <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}
                <Button
                  type="submit"
                  className="w-full"
                  disabled={form.state.isSubmitting}
                >
                  {form.state.isSubmitting
                    ? 'Please wait...'
                    : isSignUp
                      ? 'Sign up'
                      : 'Sign in'}
                </Button>
              </form>
              <div className="mt-4 text-center text-sm">
                <button
                  type="button"
                  onClick={() => {
                    setIsSignUp(!isSignUp);
                    setError(null);
                    form.reset();
                  }}
                  className="text-primary hover:underline"
                >
                  {isSignUp
                    ? 'Already have an account? Sign in'
                    : "Don't have an account? Sign up"}
                </button>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </Unauthenticated>
  );
}
