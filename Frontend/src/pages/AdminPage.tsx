import {
  LogOut,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Zap,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useNavigate } from "react-router-dom";
import { AdminBollardCard } from "../components/admin/AdminBollardCard";
import { AdminManagementDrawer } from "../components/admin/AdminManagementDrawer";
import { AdminSummary } from "../components/admin/AdminSummary";
import { AlertMessage } from "../components/common/AlertMessage";
import { EmptyState } from "../components/common/EmptyState";
import { LoadingState } from "../components/common/LoadingState";
import { AppHeader } from "../components/layout/AppHeader";
import { PageContainer } from "../components/layout/PageContainer";
import { getSession, logout } from "../services/authService";
import {
  getAllBollards,
  updateAdminBollard,
  updateGeminiAccess,
  updateLight,
} from "../services/bollardService";
import type { AdminBollardDraft } from "../types/admin";
import type { Bollard } from "../types/bollard";
import { getSubscriptionStatus } from "../utils/bollard";

type AdminFilter = "all" | "online" | "offline" | "expiring" | "expired";

export function AdminPage() {
  const navigate = useNavigate();
  const session = getSession();
  const [bollards, setBollards] = useState<Bollard[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<AdminFilter>("all");
  const [managedId, setManagedId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busyLightIds, setBusyLightIds] = useState<Set<string>>(() => new Set());
  const [busyGeminiIds, setBusyGeminiIds] = useState<Set<string>>(() => new Set());

  const hasPendingWrite = busyLightIds.size > 0 || busyGeminiIds.size > 0;

  const loadBollards = useCallback(async (showLoading = true) => {
    if (showLoading) setStatus("loading");
    try {
      const items = await getAllBollards();
      setBollards(items);
      setError("");
      setStatus("ready");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load bollards.");
      if (showLoading) setStatus("error");
    }
  }, []);

  useEffect(() => {
    let inFlight = false;
    void loadBollards();

    const poll = async () => {
      if (
        inFlight ||
        document.visibilityState !== "visible" ||
        hasPendingWrite
      ) {
        return;
      }

      inFlight = true;
      try {
        await loadBollards(false);
      } finally {
        inFlight = false;
      }
    };

    const timer = window.setInterval(() => void poll(), 15_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void poll();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [hasPendingWrite, loadBollards]);

  const visibleBollards = useMemo(() => {
    const query = search.trim().toLowerCase();

    return bollards.filter((bollard) => {
      const matchesSearch =
        !query ||
        bollard.id.toLowerCase().includes(query) ||
        bollard.name.toLowerCase().includes(query) ||
        bollard.location.toLowerCase().includes(query);

      if (!matchesSearch) return false;

      if (filter === "online") return bollard.status === "online";
      if (filter === "offline") return bollard.status === "offline";

      const subscriptionStatus = getSubscriptionStatus(
        bollard.subscription.available
          ? bollard.subscription.daysRemaining
          : null,
      );

      if (filter === "expiring") return subscriptionStatus === "expiring-soon";
      if (filter === "expired") return subscriptionStatus === "expired";
      return true;
    });
  }, [bollards, filter, search]);

  const managedBollard =
    bollards.find((bollard) => bollard.id === managedId) ?? null;

  if (!session) return null;

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const replaceBollard = (confirmed: Bollard) => {
    setBollards((current) =>
      current.map((item) => (item.id === confirmed.id ? confirmed : item)),
    );
  };

  const handleSave = async (
    bollardId: string,
    draft: AdminBollardDraft,
  ): Promise<boolean> => {
    setError("");

    try {
      const currentBollard = bollards.find((item) => item.id === bollardId);
      if (!currentBollard) {
        throw new Error("The selected bollard is no longer available.");
      }

      const confirmed = await updateAdminBollard(currentBollard, draft);
      replaceBollard(confirmed);
      return true;
    } catch (reason) {
      const message =
        reason instanceof Error
          ? reason.message
          : "The backend did not save the requested changes.";
      setError(message);

      try {
        const refreshed = await getAllBollards();
        setBollards(refreshed);
        setStatus("ready");
      } catch {
        // Keep the last backend-confirmed values already displayed.
      }

      return false;
    }
  };

  const handleQuickLight = async (bollard: Bollard, enabled: boolean) => {
    if (busyLightIds.has(bollard.id)) return;

    setBusyLightIds((current) => new Set(current).add(bollard.id));
    setError("");

    try {
      const confirmed = await updateLight(bollard, {
        lightEnabled: enabled,
        color: bollard.color,
      });
      replaceBollard(confirmed);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The physical light command failed.",
      );
      await loadBollards(false);
    } finally {
      setBusyLightIds((current) => {
        const next = new Set(current);
        next.delete(bollard.id);
        return next;
      });
    }
  };

  const handleQuickGemini = async (bollard: Bollard, enabled: boolean) => {
    if (busyGeminiIds.has(bollard.id)) return;

    setBusyGeminiIds((current) => new Set(current).add(bollard.id));
    setError("");

    try {
      const confirmed = await updateGeminiAccess(bollard, enabled);
      replaceBollard(confirmed);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The Gemini access change failed.",
      );
      await loadBollards(false);
    } finally {
      setBusyGeminiIds((current) => {
        const next = new Set(current);
        next.delete(bollard.id);
        return next;
      });
    }
  };

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      await loadBollards(false);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FB]">
      <div className="hidden md:block">
        <AppHeader session={session} onLogout={handleLogout} />
      </div>

      <header className="sticky top-0 z-30 border-b border-white/60 bg-[#EEF3FA]/95 px-4 pb-3 pt-[calc(10px+env(safe-area-inset-top))] backdrop-blur-xl md:hidden">
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[17px] bg-gradient-to-br from-blue-500 to-indigo-700 text-white shadow-[0_12px_26px_rgba(37,99,235,0.26)]">
            <Zap size={22} fill="currentColor" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-blue-600">Arcot Smart Bollard</p>
            <p className="mt-1 truncate text-base font-black text-slate-950">Admin · {bollards.length} {bollards.length === 1 ? "Bollard" : "Bollards"}</p>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="grid h-11 w-11 place-items-center rounded-2xl border border-slate-200 bg-white text-slate-600 shadow-sm"
            aria-label="Log out"
          >
            <LogOut size={19} aria-hidden="true" />
          </button>
        </div>
      </header>

      <main>
        <PageContainer className="py-6 sm:py-8 lg:py-10">
          <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary-blue">
                Admin Console
              </p>
              <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
                Smart Bollard Management
              </h1>
              <p className="mt-2 hidden max-w-2xl text-sm leading-6 text-slate-500 sm:block sm:text-base">
                Monitor devices and manage Light, Gemini and subscription access without exposing advanced editing on every fleet card.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleManualRefresh()}
              disabled={refreshing || hasPendingWrite}
              className="inline-flex min-h-11 w-fit items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                size={17}
                aria-hidden="true"
                className={refreshing ? "animate-spin" : ""}
              />
              Refresh
            </button>
          </section>

          {error ? (
            <div className="mt-5">
              <AlertMessage tone="error">{error}</AlertMessage>
            </div>
          ) : null}

          <div className="mt-6">
            {status === "loading" ? (
              <LoadingState message="Loading Smart Bollards…" />
            ) : status === "error" ? (
              <div className="space-y-4">
                <AlertMessage tone="error">
                  {error || "Unable to load bollards."}
                </AlertMessage>
                <button
                  type="button"
                  onClick={() => void loadBollards()}
                  className="min-h-11 rounded-xl bg-primary-blue px-5 font-semibold text-white"
                >
                  Retry
                </button>
              </div>
            ) : bollards.length === 0 ? (
              <EmptyState message="No Smart Bollards were returned by the backend." />
            ) : (
              <>
                <AdminSummary bollards={bollards} />

                <section className="mt-5 flex flex-col gap-3 rounded-[18px] border border-slate-200 bg-white p-3 shadow-[0_8px_24px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center">
                  <label className="relative min-w-0 flex-1">
                    <span className="sr-only">Search Bollards</span>
                    <Search
                      size={17}
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search Bollard ID, name or location"
                      className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm font-medium text-slate-800 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100"
                    />
                  </label>

                  <label className="relative sm:w-48">
                    <span className="sr-only">Filter Bollards</span>
                    <SlidersHorizontal
                      size={16}
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <select
                      value={filter}
                      onChange={(event) =>
                        setFilter(event.target.value as AdminFilter)
                      }
                      className="h-11 w-full appearance-none rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm font-bold text-slate-700 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100"
                    >
                      <option value="all">All statuses</option>
                      <option value="online">Online</option>
                      <option value="offline">Offline</option>
                      <option value="expiring">Expiring soon</option>
                      <option value="expired">Expired</option>
                    </select>
                  </label>
                </section>

                {visibleBollards.length === 0 ? (
                  <div className="mt-6">
                    <EmptyState message="No Smart Bollards match the current search/filter." />
                  </div>
                ) : (
                  <section className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {visibleBollards.map((bollard) => (
                      <AdminBollardCard
                        key={bollard.id}
                        bollard={bollard}
                        ordinal={bollards.findIndex((item) => item.id === bollard.id) + 1}
                        busyLight={busyLightIds.has(bollard.id)}
                        busyGemini={busyGeminiIds.has(bollard.id)}
                        onToggleLight={(enabled) =>
                          void handleQuickLight(bollard, enabled)
                        }
                        onToggleGemini={(enabled) =>
                          void handleQuickGemini(bollard, enabled)
                        }
                        onManage={() => setManagedId(bollard.id)}
                      />
                    ))}
                  </section>
                )}
              </>
            )}
          </div>
        </PageContainer>
      </main>

      <AdminManagementDrawer
        bollard={managedBollard}
        ordinal={managedBollard ? bollards.findIndex((item) => item.id === managedBollard.id) + 1 : 1}
        open={managedBollard !== null}
        onClose={() => setManagedId(null)}
        onSave={handleSave}
      />
    </div>
  );
}
