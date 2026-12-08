import { useEffect, useState, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import {
  clearSession,
  getSession,
  verifyAndSaveBackendSession,
} from "../../services/authService";
import type { AuthSession, UserRole } from "../../types/auth";
import { LoadingState } from "../common/LoadingState";

interface ProtectedRouteProps {
  allowedRole: UserRole;
  children: ReactNode;
}

export function ProtectedRoute({ allowedRole, children }: ProtectedRouteProps) {
  const storedSession = getSession();
  const [verifiedSession, setVerifiedSession] = useState<AuthSession | null>(null);
  const [checking, setChecking] = useState(Boolean(storedSession));

  useEffect(() => {
    let cancelled = false;

    if (!storedSession) {
      setChecking(false);
      return () => {
        cancelled = true;
      };
    }

    void verifyAndSaveBackendSession()
      .then((session) => {
        if (!cancelled) setVerifiedSession(session);
      })
      .catch(() => {
        clearSession();
        if (!cancelled) setVerifiedSession(null);
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (!storedSession) {
    return <Navigate to="/login" replace />;
  }

  if (checking) {
    return <LoadingState message="Verifying your backend session…" />;
  }

  if (!verifiedSession) {
    return <Navigate to="/login" replace />;
  }

  if (verifiedSession.role !== allowedRole) {
    return (
      <Navigate
        to={verifiedSession.role === "admin" ? "/admin" : "/user"}
        replace
      />
    );
  }

  return children;
}
