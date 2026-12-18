// oxlint-disable t3code/no-untranslated-copy -- private fork, English only
import { Empty, TodayCard } from "../TodayCard";

// GitHub and Jira cards: pull requests by me, the review queue and my tickets.

export function AuthoredPullsCard() {
  return (
    <TodayCard id="authored" title="Authored by me">
      <Empty>Not built yet.</Empty>
    </TodayCard>
  );
}

export function ReviewQueueCard() {
  return (
    <TodayCard id="review-queue" title="Review queue">
      <Empty>Not built yet.</Empty>
    </TodayCard>
  );
}

export function JiraCard() {
  return (
    <TodayCard id="jira" title="Tickets assigned to me">
      <Empty>Not built yet.</Empty>
    </TodayCard>
  );
}
