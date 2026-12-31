import { useAtomValue } from "@effect/atom-react";
import {
  arrayElementsEqual,
  parseThreadKey,
  threadKey,
} from "@t3tools/client-runtime/state/entities";
import { presentThreadShell } from "@t3tools/client-runtime/state/models";
import { selectEnvironmentQueryData } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { threadFamilyRowsMissingFromShell } from "@t3tools/client-runtime/state/threads";
import type {
  EnvironmentId,
  OrchestrationV2ThreadShell,
  ScopedThreadRef,
} from "@t3tools/contracts";
import { AsyncResult, Atom } from "effect/reactivity";

import { appAtomRegistry } from "../../rpc/atomRegistry";
import { environmentShell } from "../../state/shell";
import { environmentThreadShells, threadFamilies } from "../../state/threads";

// A family row keeps one presentation, so an unchanged family keeps its array.
const presentedFamilyRows = new WeakMap<OrchestrationV2ThreadShell, EnvironmentThreadShell>();
const presentFamilyRow = (environmentId: EnvironmentId, thread: OrchestrationV2ThreadShell) => {
  const presented = presentedFamilyRows.get(thread) ?? presentThreadShell(environmentId, thread);
  presentedFamilyRows.set(thread, presented);
  return presented;
};

export const childThreadFamilyAtomFamily = Atom.family((key: string) => {
  const ref = parseThreadKey(key);
  let previous: ReadonlyArray<EnvironmentThreadShell> = [];
  return Atom.make((get) => {
    const threads = get(environmentThreadShells.environmentThreadsAtom(ref.environmentId));
    const rootId =
      threads.find((thread) => thread.id === ref.threadId)?.lineage.rootThreadId ?? ref.threadId;
    const family = selectEnvironmentQueryData(
      get(threadFamilies.familyAtom(ref.environmentId, ref.threadId)),
    );
    const shell = AsyncResult.getOrElse(
      get(environmentShell.stateAtom(ref.environmentId)),
      () => null,
    );
    const isChild = ({ lineage }: OrchestrationV2ThreadShell) =>
      lineage.relationshipToParent === "subagent" || lineage.sideChat === true;
    const inShell = threads.filter((thread) => thread.lineage.rootThreadId === rootId);
    const live = inShell.filter(isChild).map(
      (thread) =>
        get(
          environmentThreadShells.quietThreadShellAtom({
            environmentId: ref.environmentId,
            threadId: thread.id,
          }),
        ) ?? presentFamilyRow(ref.environmentId, thread),
    );
    const finished =
      family === null || shell === null
        ? []
        : threadFamilyRowsMissingFromShell({
            shellThreads: inShell,
            families: [family],
            removedAt: shell.removedAt,
          })
            .filter(isChild)
            .map((thread) => presentFamilyRow(ref.environmentId, thread));
    const next = [...live, ...finished];
    if (arrayElementsEqual(previous, next)) return previous;
    previous = next;
    return next;
  }).pipe(Atom.withLabel(`web-child-thread-family:${key}`));
});

/**
 * Every side chat and subagent in a thread's family, finished subagents included. The shell leaves
 * those out, so this reads the family once per connection. The rows stay out of the shared thread
 * list.
 */
export function useChildThreadFamily(ref: ScopedThreadRef): ReadonlyArray<EnvironmentThreadShell> {
  return useAtomValue(childThreadFamilyAtomFamily(threadKey(ref)));
}

export function readChildThreadFamily(ref: ScopedThreadRef): ReadonlyArray<EnvironmentThreadShell> {
  return appAtomRegistry.get(childThreadFamilyAtomFamily(threadKey(ref)));
}
