import {
  createUserWithEmailAndPassword,
  deleteUser,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import {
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
    case "permission-denied":
      return new Error(
        "Firestore permission denied while saving profile in users collection. Deploy firestore.rules or enable Firestore in Firebase Console."
      );
    default:
      return error instanceof Error ? error : new Error(fallback);
  }
}

async function syncFirebaseSessionWithBackend(
  idToken: string,
  profile: AuthenticatedUser
): Promise<AuthenticatedUser> {
  try {
    const signal =
      typeof AbortSignal !== "undefined" && "timeout" in AbortSignal
        ? AbortSignal.timeout(3000)
        : undefined;
    const res = await apiFetch("/api/v1/auth/firebase/session", {
      method: "POST",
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
  const fbDb = getFirebaseDb();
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

  try {
    await updateProfile(credential.user, { displayName: fullName });

    const profileDoc: Record<string, unknown> = {
      uid: credential.user.uid,
      role,
      full_name: fullName,
      email,
      is_active: true,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    };
    if (role === "teacher") {
      profileDoc.department = input.department?.trim() || null;
    } else {
      profileDoc.roll_number = input.roll_number?.trim() || null;
    }

    await setDoc(doc(fbDb, "users", credential.user.uid), profileDoc, {
      merge: true,
    });
  } catch (error) {
    // Roll back Auth account creation if writing the Firestore profile fails
    await deleteUser(credential.user).catch(() => {});
    throw formatFirebaseError(
      error,
      "Account created, but saving profile to Firestore users collection failed."
    );
  }

  const idToken = await credential.user.getIdToken();
  const baseUser: AuthenticatedUser = {
    id: credential.user.uid,
    uid: credential.user.uid,
    role,
    full_name: fullName,
    email,
    department: role === "teacher" ? input.department?.trim() || null : null,
    roll_number: role === "student" ? input.roll_number?.trim() || null : null,
  };
  const syncedUser = await syncFirebaseSessionWithBackend(idToken, baseUser);

  return {
    access_token: idToken,
    token_type: "bearer",
    user: syncedUser,
  };
}

async function loginWithFirebase(
  expectedRole: UserRole,
  payload: LoginPayload
): Promise<AuthTokenResponse> {
  const fbAuth = getFirebaseAuth();
  const fbDb = getFirebaseDb();
  const email = payload.email.trim().toLowerCase();

  let credential;
  try {
    credential = await signInWithEmailAndPassword(
      fbAuth,
      email,
      payload.password
    );
  } catch (error) {
    throw formatFirebaseError(error, "Invalid email or password.");
  }

  let snap;
  let idToken: string;
  try {
    [snap, idToken] = await Promise.all([
      getDoc(doc(fbDb, "users", credential.user.uid)),
      credential.user.getIdToken(),
    ]);
  } catch (error) {
    await signOut(fbAuth).catch(() => {});
    throw formatFirebaseError(
      error,
      "Unable to read user profile from Firestore."
    );
  }

  if (!snap.exists()) {
    await signOut(fbAuth).catch(() => {});
    throw new Error(
      "User profile not found in Firestore (users collection). Please register first."
    );
  }

  const data = snap.data() as {
    role?: UserRole;
    full_name?: string;
    email?: string;
    department?: string | null;
    roll_number?: string | null;
    is_active?: boolean;
  };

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
  const syncedUser = await syncFirebaseSessionWithBackend(idToken, profile);

  return {
    access_token: idToken,
    token_type: "bearer",
    user: syncedUser,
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

      const fbDb = getFirebaseDb();
      const snap = await getDoc(doc(fbDb, "users", fbAuth.currentUser.uid));
      if (!snap.exists()) {
        throw new Error("User profile not found in Firestore.");
      }
      const data = snap.data() as {
        role: UserRole;
        full_name?: string;
        email?: string;
        department?: string | null;
        roll_number?: string | null;
      };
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
      return syncFirebaseSessionWithBackend(idToken, profile);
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
