const API_BASE_URL = import.meta.env.VITE_API_URL || "";

let refreshPromise: Promise<boolean> | null = null;
let sessionExpired = false;

type FetchWithAuthOptions = Omit<RequestInit, "body"> & {
  body?: BodyInit | Record<string, unknown> | unknown[] | null;
  optionalAuth?: boolean;
};

async function refreshOnce(): Promise<boolean> {
  if (sessionExpired) return false;

  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE_URL}/auth/refresh`, {
      method: "POST",
      credentials: "include",
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
}

export function resetSessionExpiredFlag() {
  sessionExpired = false;
}

export async function fetchWithAuth<T>(
  path: string,
  options: FetchWithAuthOptions & { optionalAuth: true },
): Promise<T | null>;

export async function fetchWithAuth<T>(
  path: string,
  options?: FetchWithAuthOptions,
): Promise<T>;

export async function fetchWithAuth<T>(
  path: string,
  options: FetchWithAuthOptions = {},
): Promise<T | null> {
  const { optionalAuth = false, ...requestOptions } = options;

  if (sessionExpired) {
    if (optionalAuth) return null;

    throw new Error("Session expirée, veuillez vous reconnecter.");
  }

  const url = `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;

  const makeRequest = () => {
    const headers = new Headers(requestOptions.headers);
    let serializedBody: BodyInit | null | undefined;

    const body = requestOptions.body;

    const isPlainObject =
      body != null &&
      typeof body === "object" &&
      !(body instanceof FormData) &&
      !(body instanceof URLSearchParams) &&
      !(body instanceof Blob) &&
      !(body instanceof ArrayBuffer) &&
      !ArrayBuffer.isView(body) &&
      !(body instanceof ReadableStream);

    if (isPlainObject) {
      if (!headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }

      serializedBody = JSON.stringify(body);
    } else {
      serializedBody = body as BodyInit | null | undefined;
    }

    return fetch(url, {
      ...requestOptions,
      credentials: "include",
      headers,
      body: serializedBody,
    });
  };

  const handleExpiredSession = () => {
    if (optionalAuth) return null;

    sessionExpired = true;

    if (window.location.pathname !== "/login") {
      const returnTo = `${window.location.pathname}${window.location.search}${window.location.hash}`;

      window.location.replace(
        `/login?returnTo=${encodeURIComponent(returnTo)}`,
      );
    }

    throw new Error("Session expirée, veuillez vous reconnecter.");
  };

  let response = await makeRequest();

  if (response.status === 401) {
    const refreshed = await refreshOnce();

    if (!refreshed) {
      return handleExpiredSession();
    }

    response = await makeRequest();

    if (response.status === 401) {
      return handleExpiredSession();
    }
  }

  // Silently fail if the user does not have the required permissions.
  if (response.status === 403 && optionalAuth) {
    return null;
  }

  if (!response.ok) {
    const requestMethod =
      requestOptions.method?.toUpperCase() || "GET";

    let errorMessage = `Une erreur est survenue (${response.status}).`;

    const text = await response.text();

    try {
      const data = JSON.parse(text);
      errorMessage = data.error || data.message || errorMessage;
    } catch {
      if (text) {
        errorMessage = text;
      }
    }

    if (response.status === 403) {
      console.warn(
        `[fetchWithAuth] 403 Forbidden at ${requestMethod} ${url}`,
        {
          status: response.status,
          message: errorMessage,
        },
      );
    }

    if (response.status === 500) {
      errorMessage = "Erreur serveur, veuillez réessayer plus tard.";
    }

    throw new Error(errorMessage);
  }

  const contentType = response.headers.get("content-type");

  if (contentType?.includes("application/json")) {
    return response.json();
  }

  if (contentType?.includes("application/pdf")) {
    return response.blob() as Promise<T>;
  }

  return null as T;
}
