import * as SecureStore from 'expo-secure-store';

export type UserRole = 'operator' | 'super_admin';

export type AuthUser = {
  id: number;
  name: string;
  email: string;
  role: UserRole;
};

export type AuthResponse = {
  message: string;
  token: string;
  token_type: 'Bearer';
  user: AuthUser;
};

type ApiResponse = Partial<AuthResponse> & {
  message?: string;
  errors?: Record<string, string[]>;
};

const apiBaseUrl = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');
const authTokenKey = 'evcharging.auth-token';
let currentSessionToken: string | null = null;
let currentUserRole: UserRole | null = null;

export function getDashboardRoute(): '/dashboard/operator' | '/dashboard/super-admin' {
  return currentUserRole === 'super_admin' ? '/dashboard/super-admin' : '/dashboard/operator';
}

export async function getStoredAuthToken(): Promise<string | null> {
  return currentSessionToken ?? SecureStore.getItemAsync(authTokenKey);
}

async function saveSessionToken(token: string, rememberMe: boolean): Promise<void> {
  currentSessionToken = token;
  if (rememberMe) {
    await SecureStore.setItemAsync(authTokenKey, token);
  } else {
    await SecureStore.deleteItemAsync(authTokenKey);
  }
}

export async function restoreRememberedUser(): Promise<AuthUser | null> {
  if (!apiBaseUrl) {
    return null;
  }

  const token = await SecureStore.getItemAsync(authTokenKey);
  if (!token) {
    return null;
  }

  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}/user`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    });
  } catch {
    return null;
  }

  if (!response.ok) {
    await SecureStore.deleteItemAsync(authTokenKey);
    return null;
  }

  const payload = (await response.json().catch(() => null)) as { user?: AuthUser } | null;
  if (!payload?.user || !['operator', 'super_admin'].includes(payload.user.role)) {
    await SecureStore.deleteItemAsync(authTokenKey);
    return null;
  }

  currentSessionToken = token;
  currentUserRole = payload.user.role;
  return payload.user;
}

export async function signOut(): Promise<void> {
  const token = await getStoredAuthToken();
  currentSessionToken = null;
  currentUserRole = null;
  await SecureStore.deleteItemAsync(authTokenKey);

  if (token && apiBaseUrl) {
    void fetch(`${apiBaseUrl}/logout`, {
      method: 'POST',
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    }).catch(() => undefined);
  }
}

async function postJson(path: string, body: Record<string, string>, rememberMe: boolean): Promise<AuthResponse> {
  if (!apiBaseUrl) {
    throw new Error('Set EXPO_PUBLIC_API_URL in EVChargingApp/.env.local first.');
  }

  let response: Response;

  try {
    response = await fetch(`${apiBaseUrl}/${path}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Could not reach Laravel. Start the backend server and check the API address.');
  }

  const payload = (await response.json().catch(() => null)) as ApiResponse | null;

  if (!response.ok) {
    const firstValidationError = payload?.errors
      ? Object.values(payload.errors).flat()[0]
      : undefined;

    throw new Error(firstValidationError ?? payload?.message ?? 'The request could not be completed.');
  }

  if (!payload?.token || !payload.user) {
    throw new Error('Laravel returned an incomplete sign-in response.');
  }

  await saveSessionToken(payload.token, rememberMe);
  currentUserRole = payload.user.role;

  return payload as AuthResponse;
}

export function signIn(email: string, password: string, rememberMe: boolean): Promise<AuthResponse> {
  return postJson('login', { email: email.trim(), password }, rememberMe);
}

export function signUp(
  name: string,
  email: string,
  password: string,
  passwordConfirmation: string,
): Promise<AuthResponse> {
  return postJson('register', {
    name: name.trim(),
    email: email.trim(),
    password,
    password_confirmation: passwordConfirmation,
  }, true);
}
