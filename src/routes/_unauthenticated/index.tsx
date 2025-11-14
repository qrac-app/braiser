import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { Unauthenticated, useConvexAuth } from 'convex/react';
import { useState } from 'react';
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
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      let result;
      if (isSignUp) {
        result = await authClient.signUp.email({
          email,
          password,
          name,
        });
      } else {
        result = await authClient.signIn.email({
          email,
          password,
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
        setIsSubmitting(false);
        return;
      }

      // Only redirect if authentication was successful (no error in result)
      navigate({ to: '/dashboard' });
    } catch (err: unknown) {
      setError(getAuthErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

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
              <form onSubmit={handleSubmit} className="space-y-4">
                {isSignUp && (
                  <div className="space-y-2">
                    <Label htmlFor="name">Name</Label>
                    <Input
                      id="name"
                      type="text"
                      placeholder="John Doe"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required={isSignUp}
                    />
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
                {error && (
                  <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}
                <Button
                  type="submit"
                  className="w-full"
                  disabled={isSubmitting}
                >
                  {isSubmitting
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
