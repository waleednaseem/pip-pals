import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Moon, Pill, BedDouble, Dumbbell } from "lucide-react";
import { DreamJournal } from "./DreamJournal";
import { MedicationTracker } from "./MedicationTracker";
import { WeeklySleepTracker } from "./WeeklySleepTracker";
import { GymTracker } from "./GymTracker";

export const MentalHealthHub = () => {
  return (
    <div className="min-w-0 max-w-full space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center"
          style={{background: "linear-gradient(135deg, hsl(270 80% 65% / 0.15) 0%, hsl(199 100% 50% / 0.15) 100%)", border: "1px solid hsl(270 80% 65% / 0.25)"}}>
          <BedDouble className="h-4 w-4 text-[hsl(270_80%_72%)]" />
        </div>
        <div>
          <h2 className="text-base font-semibold gradient-text-purple">Mental Health</h2>
          <p className="text-xs text-muted-foreground">Dreams, medications, sleep & gym tracker</p>
        </div>
      </div>

      <Tabs defaultValue="dreams" className="w-full min-w-0">
        <TabsList className="flex h-auto w-full min-w-0 flex-wrap gap-1 rounded-xl border border-border bg-muted p-1">
          <TabsTrigger value="dreams" className="min-w-[calc(50%-0.25rem)] flex-1 gap-1.5 rounded-lg text-xs data-[state=active]:bg-primary/10 data-[state=active]:text-primary sm:min-w-[100px]">
            <Moon className="h-3.5 w-3.5" />
            Dreams
          </TabsTrigger>
          <TabsTrigger value="medications" className="min-w-[calc(50%-0.25rem)] flex-1 gap-1.5 rounded-lg text-xs data-[state=active]:bg-primary/10 data-[state=active]:text-primary sm:min-w-[100px]">
            <Pill className="h-3.5 w-3.5" />
            Medications
          </TabsTrigger>
          <TabsTrigger value="sleep" className="min-w-[calc(50%-0.25rem)] flex-1 gap-1.5 rounded-lg text-xs data-[state=active]:bg-primary/10 data-[state=active]:text-primary sm:min-w-[100px]">
            <BedDouble className="h-3.5 w-3.5" />
            Sleep
          </TabsTrigger>
          <TabsTrigger value="gym" className="min-w-[calc(50%-0.25rem)] flex-1 gap-1.5 rounded-lg text-xs data-[state=active]:bg-primary/10 data-[state=active]:text-primary sm:min-w-[100px]">
            <Dumbbell className="h-3.5 w-3.5" />
            Gym
          </TabsTrigger>
        </TabsList>

        <TabsContent value="dreams" className="mt-4">
          <DreamJournal />
        </TabsContent>

        <TabsContent value="medications" className="mt-4">
          <MedicationTracker />
        </TabsContent>

        <TabsContent value="sleep" className="mt-4">
          <WeeklySleepTracker />
        </TabsContent>

        <TabsContent value="gym" className="mt-4">
          <GymTracker />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default MentalHealthHub;
