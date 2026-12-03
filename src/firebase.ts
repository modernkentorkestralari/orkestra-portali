import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  User,
} from 'firebase/auth';
import {
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
] as const;

const app = initializeApp(firebaseConfig);
const firestoreDatabaseId = (
  firebaseConfig as { firestoreDatabaseId?: string }
).firestoreDatabaseId;

function createFirestoreInstance(): Firestore {
  try {
    const localCache = persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    });
    return firestoreDatabaseId
      ? initializeFirestore(
          app,
          { localCache, experimentalAutoDetectLongPolling: true },
          firestoreDatabaseId
        )
      : initializeFirestore(app, { localCache, experimentalAutoDetectLongPolling: true });
  } catch {
    try {
      return firestoreDatabaseId
        ? initializeFirestore(app, { experimentalAutoDetectLongPolling: true }, firestoreDatabaseId)
        : initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
    } catch {
      return firestoreDatabaseId ? getFirestore(app, firestoreDatabaseId) : getFirestore(app);
    }
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);

// 1) Yalnızca Yönetici Oturum Açma Sağlayıcısı (Drive kapsamı istemez — erişim engeline takılmaz)
export const adminGoogleProvider = new GoogleAuthProvider();
adminGoogleProvider.setCustomParameters({ prompt: 'select_account' });

// 2) Google Drive Yetkilendirme Sağlayıcısı
export const googleProvider = new GoogleAuthProvider();
WORKSPACE_SCOPES.forEach((scope) => googleProvider.addScope(scope));
googleProvider.setCustomParameters({
  prompt: 'consent select_account',
  include_granted_scopes: 'true',
});

// Erişim belirteci yalnızca bellekte tutulur (localStorage / sessionStorage kullanılmaz).
let cachedDriveAccessToken: string | null = null;
let isSigningIn = false;
const driveTokenListeners = new Set<(token: string | null) => void>();

function notifyDriveTokenListeners(): void {
  driveTokenListeners.forEach((listener) => listener(cachedDriveAccessToken));
}

export function getDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

export function setDriveAccessToken(token: string | null): void {
  cachedDriveAccessToken = token;
  notifyDriveTokenListeners();
}

export function subscribeDriveAccessToken(
  listener: (token: string | null) => void
): () => void {
  driveTokenListeners.add(listener);
  listener(cachedDriveAccessToken);
  return () => {
    driveTokenListeners.delete(listener);
  };
}

export function initWorkspaceAuth(): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (!user && !isSigningIn) {
      setDriveAccessToken(null);
    }
  });
}

function buildDriveAuthProvider(loginHint?: string | null): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  WORKSPACE_SCOPES.forEach((scope) => provider.addScope(scope));
  const params: Record<string, string> = {
    prompt: 'consent select_account',
    include_granted_scopes: 'true',
  };
  if (loginHint) {
    params.login_hint = loginHint;
  }
  provider.setCustomParameters(params);
  return provider;
}

function formatGoogleAuthError(error: unknown, isDriveFlow: boolean): Error {
  const code = (error as { code?: string })?.code || '';
  const rawMessage = error instanceof Error ? error.message : String(error);
  const lower = `${code} ${rawMessage}`.toLowerCase();

  if (lower.includes('popup-blocked')) {
    return new Error(
      'Tarayıcı açılır pencereyi (popup) engelledi. Lütfen adres çubuğundan açılır pencerelere izin verip yeniden deneyin.'
    );
  }
  if (lower.includes('popup-closed-by-user') || lower.includes('cancelled-popup-request')) {
    return new Error(
      'Google oturum penceresi tamamlanmadan kapatıldı. Lütfen açılan pencerede hesabınızı seçip onaylayın.'
    );
  }
  if (lower.includes('unauthorized-domain')) {
    return new Error(
      'Bu alan adı Firebase Yetkili Alan Adları listesinde tanımlı değil. Firebase Auth ayarlarından domain iznini kontrol edin.'
    );
  }
  if (
    lower.includes('access_denied') ||
    lower.includes('admin_policy') ||
    lower.includes('org_internal') ||
    lower.includes('disallowed_useragent') ||
    lower.includes('erişim') ||
    lower.includes('invalid_client') ||
    lower.includes('redirect_uri_mismatch')
  ) {
    return new Error(
      isDriveFlow
        ? 'Google "Erişim Engeli" verdi: OAuth onay ekranı Test modunda ise hesabınızı Google Cloud Console -> OAuth Consent Screen -> Test Users bölümüne ekleyin veya açılan pencerede "Gelişmiş -> Uygulamaya git" seçeneğini onaylayın. (Alternatif olarak Drive linklerinizi doğrulamasız doğrudan yapıştırarak da kullanabilirsiniz.)'
        : 'Google oturum açma isteği erişim engeline takıldı. Lütfen yetkili yönetici hesabınızla yeniden deneyin.'
    );
  }

  return error instanceof Error ? error : new Error(rawMessage || 'Google bağlantısı kurulamadı.');
}

async function tryGisDriveTokenFallback(loginHint?: string | null): Promise<string | null> {
  const clientId = (firebaseConfig as { oAuthClientId?: string }).oAuthClientId;
  if (!clientId || typeof window === 'undefined') return null;

  const ensureGisLoaded = () =>
    new Promise<boolean>((resolve) => {
      const w = window as unknown as {
        google?: { accounts?: { oauth2?: { initTokenClient?: unknown } } };
      };
      if (w.google?.accounts?.oauth2?.initTokenClient) {
        resolve(true);
        return;
      }
      const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
      if (existing) {
        existing.addEventListener('load', () => resolve(true), { once: true });
        existing.addEventListener('error', () => resolve(false), { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.head.appendChild(script);
    });

  const loaded = await ensureGisLoaded();
  if (!loaded) return null;

  return new Promise<string | null>((resolve) => {
    const w = window as unknown as {
      google?: {
        accounts?: {
          oauth2?: {
            initTokenClient: (cfg: {
              client_id: string;
              scope: string;
              hint?: string;
              prompt?: string;
              callback: (resp: { access_token?: string; error?: string }) => void;
              error_callback?: () => void;
            }) => { requestAccessToken: () => void };
          };
        };
      };
    };
    const initTokenClient = w.google?.accounts?.oauth2?.initTokenClient;
    if (!initTokenClient) {
      resolve(null);
      return;
    }
    try {
      const client = initTokenClient({
        client_id: clientId,
        scope: WORKSPACE_SCOPES.join(' '),
        hint: loginHint || undefined,
        prompt: 'consent',
        callback: (resp) => {
          resolve(resp.access_token || null);
        },
        error_callback: () => resolve(null),
      });
      client.requestAccessToken();
    } catch {
      resolve(null);
    }
  });
}

export async function signInAsAdmin(): Promise<{
  user: User;
  accessToken: string | null;
}> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, adminGoogleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken ?? null;
    if (accessToken) {
      setDriveAccessToken(accessToken);
    }
    return { user: result.user, accessToken };
  } catch (error) {
    throw formatGoogleAuthError(error, false);
  } finally {
    isSigningIn = false;
  }
}

export async function signInWithGoogleWorkspace(loginHint?: string | null): Promise<{
  user: User | null;
  accessToken: string | null;
}> {
  isSigningIn = true;
  try {
    const effectiveHint = loginHint ?? auth.currentUser?.email ?? null;
    const provider = buildDriveAuthProvider(effectiveHint);

    let result;
    if (auth.currentUser) {
      try {
        result = await reauthenticateWithPopup(auth.currentUser, provider);
      } catch (reauthErr) {
        const reauthCode = (reauthErr as { code?: string })?.code || '';
        if (reauthCode === 'auth/user-mismatch' || reauthCode === 'auth/operation-not-allowed') {
          result = await signInWithPopup(auth, provider);
        } else {
          throw reauthErr;
        }
      }
    } else {
      result = await signInWithPopup(auth, provider);
    }

    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken ?? null;
    if (accessToken) {
      setDriveAccessToken(accessToken);
      return { user: result.user, accessToken };
    }

    // Credential içinde token dönmezse GIS token istemcisi ile dene
    const gisToken = await tryGisDriveTokenFallback(effectiveHint);
    if (gisToken) {
      setDriveAccessToken(gisToken);
      return { user: result.user, accessToken: gisToken };
    }

    return { user: result.user, accessToken: null };
  } catch (error) {
    throw formatGoogleAuthError(error, true);
  } finally {
    isSigningIn = false;
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let quotaExceededState = false;
const quotaListeners = new Set<(exceeded: boolean) => void>();

export function isQuotaExceededError(error: unknown): boolean {
  const code = ((error as { code?: string })?.code || '').toLowerCase();
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    code === 'resource-exhausted' ||
    msg.includes('quota exceeded') ||
    msg.includes('resource_exhausted') ||
    msg.includes('free daily read units')
  );
}

export function reportFirestoreQuotaError(error: unknown): boolean {
  if (!isQuotaExceededError(error)) return false;
  if (!quotaExceededState) {
    quotaExceededState = true;
    quotaListeners.forEach((listener) => listener(true));
  }
  return true;
}

export function clearFirestoreQuotaError(): void {
  if (quotaExceededState) {
    quotaExceededState = false;
    quotaListeners.forEach((listener) => listener(false));
  }
}

export function subscribeFirestoreQuotaError(
  listener: (exceeded: boolean) => void
): () => void {
  quotaListeners.add(listener);
  listener(quotaExceededState);
  return () => {
    quotaListeners.delete(listener);
  };
}

let connectionChecked = false;
export async function testFirestoreConnection(): Promise<void> {
  if (connectionChecked) return;
  connectionChecked = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    clearFirestoreQuotaError();
  } catch (error) {
    if (reportFirestoreQuotaError(error)) {
      console.error(
        'Firestore günlük ücretsiz okuma kotası aşıldı. Kota ertesi gün yenilenir veya Firebase Console üzerinden yükseltilebilir.'
      );
      return;
    }
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firebase bağlantısı çevrimdışı görünüyor. Yapılandırmayı kontrol edin.');
    }
  }
}
