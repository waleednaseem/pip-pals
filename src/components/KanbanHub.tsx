import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Loader2, Plus, User, Users } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { teamApi, type RemoteKanban, type TeamDetail, type TeamSummary } from "@/lib/teamApi";
import { roleLabel } from "@/utils/kanbanTeam";
import { KanbanBoard } from "./KanbanBoard";

type Mode = "personal" | "team";
const MODE_KEY = "kanban-mode";
const TEAM_KEY = "kanban-team-id";

export const KanbanHub = () => {
  const { user, loading: authLoading } = useAuth();
  const [mode, setMode] = useState<Mode>("personal");
  const [teams, setTeams] = useState<TeamSummary[] | null>(null);
  const [teamId, setTeamId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<{ detail: TeamDetail; initial: RemoteKanban } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const attempted = useRef<string | null>(null);

  useEffect(() => {
    try {
      if (localStorage.getItem(MODE_KEY) === "team") setMode("team");
      setTeamId(localStorage.getItem(TEAM_KEY));
    } catch {
      /* ignore */
    }
  }, []);

  const chooseMode = (next: Mode) => {
    setMode(next);
    try {
      localStorage.setItem(MODE_KEY, next);
    } catch {
      /* ignore */
    }
  };

  const loadTeams = useCallback(async () => {
    const result = await teamApi.list();
    if (!result.ok) {
      setError(result.error);
      setTeams([]);
      return;
    }
    setError(null);
    setTeams(result.data.teams);
  }, []);

  const openTeam = useCallback(async (id: string) => {
    setError(null);
    setLoaded(null);
    const result = await teamApi.get(id);
    if (!result.ok) {
      setError(result.error);
      setTeamId(null);
      return;
    }
    setTeamId(id);
    try {
      localStorage.setItem(TEAM_KEY, id);
    } catch {
      /* ignore */
    }
    setLoaded({ detail: result.data.team, initial: result.data.kanban });
  }, []);

  useEffect(() => {
    if (mode !== "team" || !user) return;
    void loadTeams();
  }, [mode, user, loadTeams]);

  useEffect(() => {
    if (mode !== "team" || !user || !teams) return;
    if (loaded || teams.length === 0) return;
    const remembered = teamId && teams.some((t) => t.id === teamId) ? teamId : teams[0].id;
    if (attempted.current === remembered) return;
    attempted.current = remembered;
    void openTeam(remembered);
  }, [mode, user, teams, loaded, teamId, openTeam]);

  const createTeam = async () => {
    if (!newName.trim()) return;
    setBusy(true);
    const result = await teamApi.create(newName.trim());
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setNewName("");
    await loadTeams();
    await openTeam(result.data.id);
  };

  const reloadTeam = useCallback(async () => {
    if (!teamId) return;
    const result = await teamApi.get(teamId);
    if (result.ok) {
      setLoaded((prev) => (prev ? { ...prev, detail: result.data.team } : prev));
      void loadTeams();
    }
  }, [teamId, loadTeams]);

  const switcher = (
    <div className="inline-flex rounded-lg border border-border bg-card p-0.5" role="tablist" aria-label="Board type">
      <button
        type="button"
        role="tab"
        aria-selected={mode === "personal"}
        onClick={() => chooseMode("personal")}
        className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm ${
          mode === "personal" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
        }`}
      >
        <User className="h-3.5 w-3.5" /> My boards
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={mode === "team"}
        onClick={() => chooseMode("team")}
        className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm ${
          mode === "team" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
        }`}
      >
        <Users className="h-3.5 w-3.5" /> Team
      </button>
    </div>
  );

  let body: ReactNode;
  if (mode === "personal") {
    body = <KanbanBoard />;
  } else if (authLoading) {
    body = <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />;
  } else if (!user) {
    body = (
      <Card>
        <CardContent className="mx-auto max-w-md space-y-3 p-8 text-center">
          <h3 className="font-semibold">Sign in to work with your team</h3>
          <p className="text-sm text-muted-foreground">
            Everyone signs in with their own real email, confirmed once. Then the boss can add them.
          </p>
          <div className="flex justify-center gap-2">
            <Button asChild><Link href="/login">Log in</Link></Button>
            <Button asChild variant="outline"><Link href="/signup">Sign up</Link></Button>
          </div>
        </CardContent>
      </Card>
    );
  } else if (teams === null) {
    body = <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />;
  } else if (teams.length === 0) {
    body = (
      <Card>
        <CardContent className="mx-auto max-w-md space-y-3 p-8">
          <h3 className="text-center font-semibold">Start your team</h3>
          <p className="text-center text-sm text-muted-foreground">
            You become the boss. Then add your people by email and give each a role.
          </p>
          <div className="flex gap-2">
            <Input
              placeholder="Team name, e.g. Acme Software"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void createTeam()}
            />
            <Button type="button" onClick={() => void createTeam()} disabled={busy || !newName.trim()}>
              <Plus className="mr-1 h-4 w-4" /> Create
            </Button>
          </div>
          <p className="text-center text-xs text-muted-foreground">
            Were you invited? Sign in with the invited email and the team shows up here.
          </p>
        </CardContent>
      </Card>
    );
  } else if (!loaded) {
    body = <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />;
  } else {
    body = (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold">{loaded.detail.name}</span>
          <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-medium text-primary">
            You are {roleLabel(loaded.detail.myRole)}
          </span>
          {teams.length > 1 && (
            <select
              className="ml-auto h-8 rounded-md border border-border bg-background px-2 text-xs"
              value={loaded.detail.id}
              onChange={(e) => void openTeam(e.target.value)}
              aria-label="Switch team"
            >
              {teams.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          )}
        </div>
        <KanbanBoard
          key={loaded.detail.id}
          team={{
            detail: loaded.detail,
            initial: loaded.initial,
            onDetail: (detail) =>
              setLoaded((prev) =>
                prev && JSON.stringify(prev.detail) !== JSON.stringify(detail) ? { ...prev, detail } : prev
              ),
            reload: () => void reloadTeam(),
          }}
        />
      </div>
    );
  }

  return (
    // inline-size containment keeps the wide board row scrolling inside the page instead of stretching it
    <div className="space-y-4 min-w-0 max-w-full [contain:inline-size]">
      {switcher}
      {error && mode === "team" && <p className="text-sm text-destructive">{error}</p>}
      {body}
    </div>
  );
};

export default KanbanHub;
