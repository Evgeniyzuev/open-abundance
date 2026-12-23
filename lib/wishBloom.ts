// «Острова»: a wish blooms with every step the person has really taken toward it. Steps are the person's own tasks that were made
// for that wish (the WOOP plan and «Шаги к …» keep the wish id); each ticked step counts. Cosmetic: nothing is paid or opened.
// Pure and tested in test:trail-scene.

export type BloomTask = { deleted?: boolean; completed?: boolean; subtasks?: string[]; doneSubtasks?: number[]; plan?: { wishId?: string } };

/** 0..1: the share of the wish's steps that are done (a task without steps counts as one step). */
export function bloomOf(tasks: BloomTask[], wishId: string): number {
  let done = 0;
  let total = 0;
  for (const task of tasks) {
    if (task.deleted || task.plan?.wishId !== wishId) continue;
    const steps = task.subtasks?.length ?? 0;
    if (steps > 0) {
      total += steps;
      done += Math.min(steps, new Set(task.doneSubtasks ?? []).size);
    } else {
      total += 1;
      done += task.completed ? 1 : 0;
    }
  }
  return total ? done / total : 0;
}

export type BloomStage = "seed" | "sprout" | "bud" | "bloom";

export function bloomStage(fraction: number, wishDone: boolean): BloomStage {
  if (wishDone || fraction >= 1) return "bloom";
  if (fraction >= 0.5) return "bud";
  if (fraction > 0) return "sprout";
  return "seed";
}
