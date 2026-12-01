import { useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Mail, Trash2, UserPlus, X } from "lucide-react";
import type { KanbanBoard, KanbanTask, TeamRole } from "@/types/kanban";
import { TEAM_ROLES, roleLabel, canManageTeam, boardHasMember } from "@/utils/kanbanTeam";
import { initials } from "@/utils/kanban";
import { teamApi, type TeamDetail } from "@/lib/teamApi";
import { useToast } from "@/hooks/use-toast";

interface Props {
  open: boolean;
  onClose: () => void;
  team: TeamDetail;
  boards: KanbanBoard[];
  tasks: KanbanTask[];
  doneColumnIds: Set<string>;
  onChanged: () => void;
}

export const KanbanTeamMembersDialog = ({ open, onClose, team, boards, tasks, doneColumnIds, onChanged }: Props) => {
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<TeamRole>("developer");
  const [busy, setBusy] = useState(false);
  const isBoss = canManageTeam(team.myRole);

  const stats = useMemo(() => {
    const map = new Map<string, { open: number; boards: number }>();
    team.members.forEach((m) => {
      const mine = tasks.filter((t) => t.assigneeIds.includes(m.id) && !doneColumnIds.has(t.columnId) && !t.archived);
      const onBoards = boards.filter((b) => (b.memberIds || []).includes(m.id)).length;
      map.set(m.id, { open: mine.length, boards: onBoards });
    });
    return map;
  }, [team.members, tasks, boards, doneColumnIds]);

  const invite = async () => {
    if (!email.trim()) return;
    setBusy(true);
    const result = await teamApi.invite(team.id, email.trim(), role);
    setBusy(false);
    if (!result.ok) {
      toast({ title: "Could not add", description: result.error, variant: "destructive" });
      return;
    }
    toast({
      title: result.data.status === "joined" ? "Added to the team" : "Invite sent",
      description:
        result.data.status === "joined"
          ? `${email.trim()} can open this team now.`
          : "They join as soon as they sign up and confirm this same email.",
    });
    setEmail("");
    onChanged();
  };

  const changeRole = async (userId: string, next: TeamRole) => {
    const result = await teamApi.setRole(team.id, userId, next);
    if (!result.ok) toast({ title: "Could not change role", description: result.error, variant: "destructive" });
    onChanged();
  };

  const removeMember = async (userId: string, name: string) => {
    if (!window.confirm(`Remove ${name} from the team?`)) return;
    const result = await teamApi.remove(team.id, { userId });
    if (!result.ok) toast({ title: "Could not remove", description: result.error, variant: "destructive" });
    onChanged();
  };

  const cancelInvite = async (inviteEmail: string) => {
    await teamApi.remove(team.id, { inviteEmail });
    onChanged();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-primary" />
            {team.name} · {team.members.length} people
          </DialogTitle>
        </DialogHeader>

        {isBoss && (
          <div className="space-y-2 rounded-lg border border-border/60 p-3">
            <Label className="text-xs">Add a person by their real email</Label>
            <div className="flex flex-wrap gap-2">
              <Input
                type="email"
                placeholder="name@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && void invite()}
                className="min-w-[12rem] flex-1"
              />
              <Select value={role} onValueChange={(v) => setRole(v as TeamRole)}>
                <SelectTrigger className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TEAM_ROLES.map((r) => (
                    <SelectItem key={r.id} value={r.id}>{r.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button type="button" onClick={() => void invite()} disabled={busy || !email.trim()}>
                Add
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              They must sign up with this same email and confirm it. Temporary or fake emails are blocked.
            </p>
          </div>
        )}

        <div className="space-y-1.5">
          {team.members.map((m) => {
            const s = stats.get(m.id);
            const isMe = m.id === team.myUserId;
            return (
              <div key={m.id} className="flex items-center gap-2 rounded-lg border border-border/50 p-2">
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                  style={{ backgroundColor: m.color }}
                >
                  {initials(m.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {m.name} {isMe && <span className="text-xs text-muted-foreground">(you)</span>}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">{m.email}</p>
                </div>
                <span className="hidden text-[11px] text-muted-foreground sm:inline">
                  {s?.open ?? 0} open · {s?.boards ?? 0} boards
                </span>
                {isBoss ? (
                  <Select value={m.role} onValueChange={(v) => void changeRole(m.id, v as TeamRole)}>
                    <SelectTrigger className="h-8 w-28 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TEAM_ROLES.map((r) => (
                        <SelectItem key={r.id} value={r.id}>{r.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium">{roleLabel(m.role)}</span>
                )}
                {isBoss && !isMe && (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-red-500"
                    onClick={() => void removeMember(m.id, m.name)}
                    type="button"
                    title="Remove"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            );
          })}
        </div>

        {isBoss && team.invites.length > 0 && (
          <div className="space-y-1.5">
            <Label className="text-xs">Waiting for them to sign up</Label>
            {team.invites.map((i) => (
              <div key={i.email} className="flex items-center gap-2 rounded-lg border border-dashed border-border/60 p-2 text-sm">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <span className="flex-1 truncate">{i.email}</span>
                <span className="text-[11px] text-muted-foreground">{roleLabel(i.role)}</span>
                <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => void cancelInvite(i.email)} type="button">
                  <X className="h-3 w-3" />
                </Button>
              </div>
            ))}
          </div>
        )}

        <p className="text-[11px] text-muted-foreground">
          {boards.filter((b) => (b.kind || "project") === "project").length} projects ·{" "}
          {boards.filter((b) => b.kind === "product").length} products ·{" "}
          {boards.filter((b) => boardHasMember(b, team.myUserId)).length} you can see
        </p>
      </DialogContent>
    </Dialog>
  );
};
