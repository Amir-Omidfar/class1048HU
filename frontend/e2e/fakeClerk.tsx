import { ReactNode, useEffect, useState } from "react";

// Stands in for @clerk/nextjs in browser tests. Who is signed in comes from localStorage, see fixtures.ts.
const read = () => JSON.parse(localStorage.getItem("e2e-user") || "null") as { user: string; token: string } | null;
const getToken = async () => read()?.token ?? null;

export function useAuth() {
  const [state, setState] = useState<{ isLoaded: boolean; isSignedIn?: boolean; userId?: string | null }>({ isLoaded: false });
  useEffect(() => {
    const update = () => {
      const user = read();
      setState({ isLoaded: true, isSignedIn: !!user, userId: user?.user ?? null });
    };
    update();
    window.addEventListener("e2e-user", update);
    return () => window.removeEventListener("e2e-user", update);
  }, []);
  return { ...state, getToken };
}

export const ClerkProvider = ({ children }: { children: ReactNode }) => <>{children}</>;
export const SignedIn = ({ children }: { children: ReactNode }) => (useAuth().isSignedIn ? <>{children}</> : null);
export function SignedOut({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  return isLoaded && !isSignedIn ? <>{children}</> : null;
}
export const UserButton = () => <span data-testid="user-button" />;
export const SignIn = () => <p>Sign-in form</p>;
export const SignUp = () => <p>Sign-up form</p>;
