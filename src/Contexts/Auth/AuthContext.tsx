import {
    createContext,
    useContext,
    useEffect,
    useMemo,
    useState,
    type ReactNode,
} from "react";
import { resetSessionExpiredFlag } from "../../utils/fetchWithAuth";

export type Role = "admin" | "user" | "guest";

type AppAccess = {
    slug: string;
    role: Role;
};

type User = {
    id: number;
    username: string;
    email: string;
    full_name: string;
    name: string;
    surname: string;
    appAccess: AppAccess[];
};

type AuthContextType = {
    user: User | null;
    loading: boolean;
    authChecked: boolean;
    login: (username: string, password: string) => Promise<void>;
    logout: () => Promise<void>;
    refreshSession: () => Promise<boolean>;
    checkAuth: () => Promise<void>;
    changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
    changeUsername: (currentPassword: string, newUsername: string) => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const API_URL = import.meta.env.VITE_API_URL || "";

const getLogoutRedirect = () =>
    window.location.pathname === "/visiteurs" ||
    window.location.pathname.startsWith("/visiteurs/")
        ? "/visiteurs"
        : "/";

const getApiUrl = (path: string, cacheBust = false) => {
    const baseUrl = API_URL.endsWith("/") ? API_URL.slice(0, -1) : API_URL;
    const url = `${baseUrl}${path}`;

    if (!cacheBust) {
        return url;
    }

    const separator = url.includes("?") ? "&" : "?";
    return `${url}${separator}_=${Date.now()}`;
};

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const [authChecked, setAuthChecked] = useState(false);

    const fetchMe = async (): Promise<User | null> => {
        const res = await fetch(getApiUrl("/auth/me", true), {
            method: "GET",
            headers: {
                Accept: "application/json",
            },
            cache: "no-store",
            credentials: "include",
        });

        if (!res.ok) {
            return null;
        }

        const data = await res.json();
        return data.user ?? null;
    };

    const refreshSession = async (): Promise<boolean> => {
        try {
            const res = await fetch(`${API_URL}/auth/refresh`, {
                method: "POST",
                cache: "no-store",
                credentials: "include",
            });

            return res.ok;
        } catch {
            return false;
        }
    };

    const login = async (username: string, password: string) => {
        setLoading(true);

        try {
            const res = await fetch(`${API_URL}/auth/login`, {
                method: "POST",
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/json",
                },
                cache: "no-store",
                credentials: "include",
                body: JSON.stringify({ username, password }),
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.error || "Login failed");
            }

            const fullUser = await fetchMe();

            if (!fullUser) {
                throw new Error("Unable to load user profile after login");
            }

            resetSessionExpiredFlag();
            setUser(fullUser);
        } finally {
            setLoading(false);
            setAuthChecked(true);
        }
    };

    const logout = async () => {
        const redirectTo = getLogoutRedirect();

        try {
            await fetch(`${API_URL}/auth/logout`, {
                method: "POST",
                credentials: "include",
            });
        } finally {
            setUser(null);
            window.location.replace(redirectTo);
        }
    };

    const checkAuth = async () => {
        setLoading(true);

        try {
            let me = await fetchMe();

            if (!me) {
                const refreshed = await refreshSession();

                if (refreshed) {
                    me = await fetchMe();
                }
            }

            if (me) {
                resetSessionExpiredFlag();
            }

            setUser(me);
        } finally {
            setLoading(false);
            setAuthChecked(true);
        }
    };

    const changePassword = async (currentPassword: string, newPassword: string) => {
        let res = await fetch(`${API_URL}/auth/change-password`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            credentials: "include",
            body: JSON.stringify({ currentPassword, newPassword }),
        });

        if (res.status === 401) {
            const refreshed = await refreshSession();

            if (!refreshed) {
                throw new Error("Session expired");
            }

            res = await fetch(`${API_URL}/auth/change-password`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                credentials: "include",
                body: JSON.stringify({ currentPassword, newPassword }),
            });
        }

        const data = await res.json();

        if (!res.ok) {
            throw new Error(data.error || "Unable to change password");
        }
    };

    const changeUsername = async (currentPassword: string, newUsername: string) => {
        let res = await fetch(`${API_URL}/auth/change-username`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            credentials: "include",
            body: JSON.stringify({ currentPassword, newUsername }),
        });

        if (res.status === 401) {
            const refreshed = await refreshSession();

            if (!refreshed) {
                throw new Error("Session expired");
            }

            res = await fetch(`${API_URL}/auth/change-username`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                credentials: "include",
                body: JSON.stringify({ currentPassword, newUsername }),
            });
        }

        const data = await res.json();

        if (!res.ok) {
            throw new Error(data.error || "Unable to change username");
        }

        setUser((prev) =>
            prev
                ? {
                      ...prev,
                      username: data.username ?? newUsername.trim(),
                  }
                : prev
        );
    };

    useEffect(() => {
        checkAuth();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const value = useMemo(
        () => ({
            user,
            loading,
            authChecked,
            login,
            logout,
            refreshSession,
            checkAuth,
            changePassword,
            changeUsername,
        }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [user, loading, authChecked]
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
    const context = useContext(AuthContext);

    if (!context) {
        throw new Error("useAuth must be used inside an AuthProvider");
    }

    return context;
}
