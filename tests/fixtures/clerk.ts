// Loaded only by the browser test server. No Clerk account or token is used.
export const ClerkProvider = ({ children }: { children: unknown }) => children;
export const useAuth = () => ({ isLoaded: true, isSignedIn: true, getToken: async () => null });
export const useUser = () => ({ user: null });
export const Show = ({ when, children }: { when: string; children: unknown }) =>
  when === "signed-in" ? children : null;
export const SignIn = () => null;
export const SignUp = () => null;
export const UserButton = () => null;
