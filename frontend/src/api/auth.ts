import {
  createUserWithEmailAndPassword,
  deleteUser,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import {
  firebaseConfig,
  getFirebaseAuth,
  getFirebaseDb,
  isFirebaseConfigured,
} from "../firebase";
import { apiFetch, extractApiError } from "./client";
import type {
  AuthenticatedUser,
  AuthTokenResponse,
  LoginPayload,
  StudentRegisterPayload,
  TeacherRegisterPayload,
  UserRole,
} from "../types/auth";

function formatFirebaseError(error: unknown, fallback: string): Error {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code)
      : "";

  switch (code) {
    case "auth/email-already-in-use":
      return new Error("An account with this email already exists.");
    case "auth/invalid-email":
      return new Error("Please enter a valid email address.");
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return new Error("Invalid email or password.");
    case "auth/weak-password":
      return new Error("Password is too weak. Use at least 8 characters.");
    case "auth/operation-not-allowed":
      return new Error(
        "Email/Password sign-in is disabled. Enable it in Firebase Console -> Authentication -> Sign-in method."
      );
    case "auth/too-many-requests":
      return new Error("Too many attempts. Please wait a moment and try again.");
    case "auth/network-request-failed":
      return new Error(
        "Unable to reach Firebase Authentication. Check your internet connection (or disable VPN/ad-blockers blocking googleapis.com) and try again."
      );
    case "permission-denied":
      return new Error(
        "Firestore permission denied while saving profile in users collection. Deploy firestore.rules or enable Firestore in Firebase Console."
      );
    default:
      return error instanceof Error ? error : new Error(fallback);
  }
}

interface FirestoreUserRecord {
  uid?: string;
  role?: UserRole;
  full_name?: string;
  email?: string;
  department?: string | null;
  roll_number?: string | null;
  is_active?: boolean;
}

function decodeFirestoreRestValue(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if ("stringValue" in obj) return obj.stringValue;
  if ("booleanValue" in obj) return obj.booleanValue;
  if ("integerValue" in obj) return Number(obj.integerValue);
  if ("doubleValue" in obj) return Number(obj.doubleValue);
  if ("nullValue" in obj) return null;
  if ("timestampValue" in obj) return obj.timestampValue;
  return null;
}

function encodeFirestoreRestValue(value: unknown): Record<string, unknown> {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") {
    return Number.isInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  }
  return { stringValue: String(value) };
}

function parseFirestoreRestDoc(payload: unknown): FirestoreUserRecord {
  if (!payload || typeof payload !== "object") return {};
  const fields = (payload as { fields?: Record<string, unknown> }).fields;
  if (!fields || typeof fields !== "object") return {};
  const parsed: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(fields)) {
    parsed[key] = decodeFirestoreRestValue(val);
  }
  return parsed as FirestoreUserRecord;
}

async function fetchFirestoreUserProfileFast(
  uid: string,
  idToken: string
): Promise<FirestoreUserRecord | null> {
  const projectId = (firebaseConfig.projectId || "").trim();
  if (projectId && idToken) {
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/users/${encodeURIComponent(uid)}`;
      const signal =
        typeof AbortSignal !== "undefined" && "timeout" in AbortSignal
          ? AbortSignal.timeout(3000)
          : undefined;
      const res = await fetch(url, {
        method: "GET",
        headers: { Authorization: `Bearer ${idToken}` },
        signal,
      });
      if (res.status === 404) {
        return null;
      }
      if (res.status === 403) {
        throw formatFirebaseError(
          { code: "permission-denied" },
          "Unable to read user profile from Firestore."
        );
      }
      if (res.ok) {
        return parseFirestoreRestDoc(await res.json());
      }
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.includes("Firestore permission denied")
      ) {
        throw error;
      }
      // Fall back to Firestore Web SDK on transient REST timeout/network issue
    }
  }

  const fbDb = getFirebaseDb();
  const snap = await getDoc(doc(fbDb, "users", uid));
  return snap.exists() ? (snap.data() as FirestoreUserRecord) : null;
}

async function saveFirestoreUserProfileFast(
  uid: string,
  idToken: string,
  profileDoc: Record<string, unknown>
): Promise<void> {
  const projectId = (firebaseConfig.projectId || "").trim();
  if (projectId && idToken) {
    try {
      const nowIso = new Date().toISOString();
      const restFields: Record<string, unknown> = {};
      const params = new URLSearchParams();
      for (const [key, val] of Object.entries(profileDoc)) {
        if (val === undefined) continue;
        restFields[key] = encodeFirestoreRestValue(val);
        params.append("updateMask.fieldPaths", key);
      }
      restFields.created_at = { timestampValue: nowIso };
      restFields.updated_at = { timestampValue: nowIso };
      params.append("updateMask.fieldPaths", "created_at");
      params.append("updateMask.fieldPaths", "updated_at");

      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/users/${encodeURIComponent(uid)}?${params.toString()}`;
      const signal =
        typeof AbortSignal !== "undefined" && "timeout" in AbortSignal
          ? AbortSignal.timeout(3000)
          : undefined;
      const res = await fetch(url, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ fields: restFields }),
        signal,
      });
      if (res.status === 403) {
        throw { code: "permission-denied" };
      }
      if (res.ok) {
        return;
      }
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: unknown }).code === "permission-denied"
      ) {
        throw error;
      }
      // Fall back to Firestore Web SDK if REST patch encounters a transient error
    }
  }

  const fbDb = getFirebaseDb();
  await setDoc(
    doc(fbDb, "users", uid),
    {
      ...profileDoc,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    },
    { merge: true }
  );
}

async function syncFirebaseSessionWithBackend(
  idToken: string,
  profile: AuthenticatedUser
): Promise<AuthenticatedUser> {
  try {
    const signal =
      typeof AbortSignal !== "undefined" && "timeout" in AbortSignal
        ? AbortSignal.timeout(4000)
        : undefined;
    const res = await apiFetch("/api/v1/auth/firebase/session", {
      method: "POST",
      keepalive: true,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        role: profile.role,
        full_name: profile.full_name,
        email: profile.email,
        department: profile.department ?? null,
        roll_number: profile.roll_number ?? null,
      }),
      signal,
    });
    if (res.ok) {
      return (await res.json()) as AuthenticatedUser;
    }
  } catch {
    // Allow frontend Firebase Auth + Firestore to succeed even if backend DB/service account isn't configured yet
  }
  return profile;
}

async function registerWithFirebase(
  role: UserRole,
  input: {
    full_name: string;
    email: string;
    password: string;
    department?: string;
    roll_number?: string;
  }
): Promise<AuthTokenResponse> {
  const fbAuth = getFirebaseAuth();
  const email = input.email.trim().toLowerCase();
  const fullName = input.full_name.trim();

  let credential;
  try {
    credential = await createUserWithEmailAndPassword(
      fbAuth,
      email,
      input.password
    );
  } catch (error) {
    throw formatFirebaseError(error, `${role} registration failed.`);
  }

  const idToken = await credential.user.getIdToken();

  try {
    const profileDoc: Record<string, unknown> = {
      uid: credential.user.uid,
      role,
      full_name: fullName,
      email,
      is_active: true,
    };
    if (role === "teacher") {
      profileDoc.department = input.department?.trim() || null;
    } else {
      profileDoc.roll_number = input.roll_number?.trim() || null;
    }

    await Promise.all([
      updateProfile(credential.user, { displayName: fullName }),
      saveFirestoreUserProfileFast(credential.user.uid, idToken, profileDoc),
    ]);
  } catch (error) {
    // Roll back Auth account creation if writing the Firestore profile fails
    await deleteUser(credential.user).catch(() => {});
    throw formatFirebaseError(
      error,
      "Account created, but saving profile to Firestore users collection failed."
    );
  }

  const baseUser: AuthenticatedUser = {
    id: credential.user.uid,
    uid: credential.user.uid,
    role,
    full_name: fullName,
    email,
    department: role === "teacher" ? input.department?.trim() || null : null,
    roll_number: role === "student" ? input.roll_number?.trim() || null : null,
  };
  void syncFirebaseSessionWithBackend(idToken, baseUser);

  return {
    access_token: idToken,
    token_type: "bearer",
    user: baseUser,
  };
}

async function loginWithFirebase(
  expectedRole: UserRole,
  payload: LoginPayload
): Promise<AuthTokenResponse> {
  const fbAuth = getFirebaseAuth();
  const email = payload.email.trim().toLowerCase();

  let credential;
  try {
    credential = await signInWithEmailAndPassword(
      fbAuth,
      email,
      payload.password
    );
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    if (code === "auth/network-request-failed") {
      await new Promise((resolve) => setTimeout(resolve, 350));
      try {
        credential = await signInWithEmailAndPassword(
          fbAuth,
          email,
          payload.password
        );
      } catch (retryError) {
        throw formatFirebaseError(retryError, "Invalid email or password.");
      }
    } else {
      throw formatFirebaseError(error, "Invalid email or password.");
    }
  }

  const idToken = await credential.user.getIdToken();

  let data: FirestoreUserRecord | null;
  try {
    data = await fetchFirestoreUserProfileFast(credential.user.uid, idToken);
  } catch (error) {
    await signOut(fbAuth).catch(() => {});
    throw formatFirebaseError(
      error,
      "Unable to read user profile from Firestore."
    );
  }

  if (!data) {
    await signOut(fbAuth).catch(() => {});
    throw new Error(
      "User profile not found in Firestore (users collection). Please register first."
    );
  }

  if (data.is_active === false) {
    await signOut(fbAuth).catch(() => {});
    throw new Error("This account has been deactivated.");
  }

  if (data.role !== expectedRole) {
    await signOut(fbAuth).catch(() => {});
    const targetPortal =
      data.role === "teacher" ? "Teacher Portal" : "Student Portal";
    throw new Error(
      `This account is registered as a ${data.role ?? "different role"}. Please use the ${targetPortal}.`
    );
  }

  const profile: AuthenticatedUser = {
    id: credential.user.uid,
    uid: credential.user.uid,
    role: expectedRole,
    full_name:
      data.full_name || credential.user.displayName || email.split("@")[0],
    email: data.email || credential.user.email || email,
    department: data.department ?? null,
    roll_number: data.roll_number ?? null,
  };
  void syncFirebaseSessionWithBackend(idToken, profile);

  return {
    access_token: idToken,
    token_type: "bearer",
    user: profile,
  };
}

export async function registerTeacher(
  payload: TeacherRegisterPayload
): Promise<AuthTokenResponse> {
  if (isFirebaseConfigured()) {
    return registerWithFirebase("teacher", payload);
  }

  const res = await apiFetch("/api/v1/auth/teacher/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(
      await extractApiError(res, "Teacher registration failed")
    );
  }
  return (await res.json()) as AuthTokenResponse;
}

export async function loginTeacher(
  payload: LoginPayload
): Promise<AuthTokenResponse> {
  if (isFirebaseConfigured()) {
    return loginWithFirebase("teacher", payload);
  }

  const res = await apiFetch("/api/v1/auth/teacher/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await extractApiError(res, "Teacher login failed"));
  }
  return (await res.json()) as AuthTokenResponse;
}

export async function registerStudent(
  payload: StudentRegisterPayload
): Promise<AuthTokenResponse> {
  if (isFirebaseConfigured()) {
    return registerWithFirebase("student", payload);
  }

  const res = await apiFetch("/api/v1/auth/student/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(
      await extractApiError(res, "Student registration failed")
    );
  }
  return (await res.json()) as AuthTokenResponse;
}

export async function loginStudent(
  payload: LoginPayload
): Promise<AuthTokenResponse> {
  if (isFirebaseConfigured()) {
    return loginWithFirebase("student", payload);
  }

  const res = await apiFetch("/api/v1/auth/student/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await extractApiError(res, "Student login failed"));
  }
  return (await res.json()) as AuthTokenResponse;
}

export async function fetchCurrentUser(
  signal?: AbortSignal
): Promise<AuthenticatedUser> {
  if (isFirebaseConfigured()) {
    const fbAuth = getFirebaseAuth();
    await fbAuth.authStateReady();

    if (fbAuth.currentUser) {
      const idToken = await fbAuth.currentUser.getIdToken();
      try {
        const fastRes = await apiFetch("/api/v1/auth/me", {
          method: "GET",
          headers: { Authorization: `Bearer ${idToken}` },
          signal,
        });
        if (fastRes.ok) {
          return (await fastRes.json()) as AuthenticatedUser;
        }
        if (fastRes.status !== 401) {
          throw new Error(
            await extractApiError(fastRes, "Session verification failed")
          );
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          throw err;
        }
      }

      const data = await fetchFirestoreUserProfileFast(
        fbAuth.currentUser.uid,
        idToken
      );
      if (!data || !data.role) {
        throw new Error("User profile not found in Firestore.");
      }
      const profile: AuthenticatedUser = {
        id: fbAuth.currentUser.uid,
        uid: fbAuth.currentUser.uid,
        role: data.role,
        full_name:
          data.full_name ||
          fbAuth.currentUser.displayName ||
          fbAuth.currentUser.email ||
          "User",
        email: data.email || fbAuth.currentUser.email || "",
        department: data.department ?? null,
        roll_number: data.roll_number ?? null,
      };
      void syncFirebaseSessionWithBackend(idToken, profile);
      return profile;
    }
  }

  const res = await apiFetch("/api/v1/auth/me", { method: "GET", signal });
  if (!res.ok) {
    throw new Error(await extractApiError(res, "Session verification failed"));
  }
  return (await res.json()) as AuthenticatedUser;
}

export async function logoutFirebaseUser(): Promise<void> {
  if (!isFirebaseConfigured()) return;
  await signOut(getFirebaseAuth());
}
