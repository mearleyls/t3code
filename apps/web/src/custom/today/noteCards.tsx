// oxlint-disable t3code/no-untranslated-copy -- private fork, English only
import { Empty, TodayCard } from "../TodayCard";

// Note cards: the scratchpad and the personal tasks.

export function ScratchpadCard() {
  return (
    <TodayCard id="scratchpad" title="Scratchpad">
      <Empty>Not built yet.</Empty>
    </TodayCard>
  );
}

export function PersonalTasksCard() {
  return (
    <TodayCard id="personal-tasks" title="Personal tasks">
      <Empty>Not built yet.</Empty>
    </TodayCard>
  );
}
