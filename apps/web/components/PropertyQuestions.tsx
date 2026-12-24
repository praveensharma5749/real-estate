"use client";
import type { ListingInput } from "@re/shared";
import type { Meta, Question } from "@/lib/types";
import { SectionHeading, Segmented, cn } from "./ui";

// CHG-013: optional property questions (LST-025..028). Questions and options are master data (LST-026).
type Answers = ListingInput["answers"];

/** The groups with only the questions this category sees, empty groups left out (A31). */
function groupsFor(meta: Meta, categoryId: number | undefined) {
  return meta.questionSections
    .map((s) => ({ ...s, questions: s.questions.filter((q) => categoryId !== undefined && q.categoryIds.includes(categoryId)) }))
    .filter((s) => s.questions.length);
}

/** The options chosen after a tap: tapping a chosen option clears it; "None" never stands with other options (LST-025, LST-026). */
function toggle(q: Question, current: number[], optionId: number): number[] {
  if (current.includes(optionId)) return current.filter((o) => o !== optionId);
  if (!q.multiple) return [optionId];
  const none = q.options.find((o) => o.isNone)?.id;
  return optionId === none ? [optionId] : [...current.filter((o) => o !== none), optionId];
}

/** The questions on the Property details step (LST-025). */
export function QuestionsForm({ meta, categoryId, answers, onChange, errors }: {
  meta: Meta; categoryId: number | undefined; answers: Answers; onChange: (a: Answers) => void; errors: Record<string, string>;
}) {
  const chosen = (id: number) => answers.find((a) => a.questionId === id)?.optionIds ?? [];
  function choose(q: Question, optionId: number) {
    const next = toggle(q, chosen(q.id), optionId);
    const rest = answers.filter((a) => a.questionId !== q.id);
    onChange(next.length ? [...rest, { questionId: q.id, optionIds: next }] : rest);
  }
  return (
    <>
      {groupsFor(meta, categoryId).map((g) => (
        <section key={g.id} className="space-y-4 border-t border-line pt-7">
          <div className="flex items-center justify-between gap-3">
            <SectionHeading>{g.name}</SectionHeading>
            <span className="text-xs font-medium text-muted">{g.questions.filter((q) => chosen(q.id).length).length} of {g.questions.length} answered</span>
          </div>
          <div className="divide-y divide-line rounded-2xl border border-line">
            {g.questions.map((q) => {
              const err = errors[`answers.${answers.findIndex((a) => a.questionId === q.id)}`];
              return (
                <div key={q.id} className="flex flex-col gap-2 p-4 md:flex-row md:items-center md:justify-between">
                  <p className="text-sm font-medium">{q.text}{q.multiple && <span className="font-normal text-muted"> (choose all that apply)</span>}</p>
                  <Segmented size="sm" label={q.text} className="shrink-0 flex-wrap self-start md:self-auto"
                    value={q.multiple ? chosen(q.id) : chosen(q.id)[0]} onChange={(v) => choose(q, v)}
                    options={q.options.map((o) => ({ value: o.id, label: o.label }))} />
                  {err && <p className="text-[13px] text-red-600" role="alert">{err}</p>}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}

/** Answered questions by group; nothing when none are answered (LST-028). */
export function QuestionAnswers({ meta, categoryId, answers, className }: { meta: Meta; categoryId: number | undefined; answers: Answers; className?: string }) {
  const byQuestion = new Map(answers.map((a) => [a.questionId, a.optionIds]));
  const groups = groupsFor(meta, categoryId).map((g) => ({
    ...g,
    rows: g.questions.flatMap((q) => {
      const ids = byQuestion.get(q.id);
      return ids?.length ? [[q.text, q.options.filter((o) => ids.includes(o.id)).map((o) => o.label).join(", ")] as const] : [];
    }),
  })).filter((g) => g.rows.length);
  if (!groups.length) return null;
  return (
    <div className={cn("divide-y divide-line", className)}>
      {groups.map((g) => (
        <div key={g.id} className="py-4 first:pt-0 last:pb-0">
          <h3 className="text-sm font-semibold text-brand-800">{g.name}</h3>
          <dl className="mt-2 space-y-2 text-sm">
            {g.rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
          </dl>
        </div>
      ))}
    </div>
  );
}

/** True when at least one answer would be shown. */
export const hasAnswers = (meta: Meta, categoryId: number | undefined, answers: Answers) =>
  groupsFor(meta, categoryId).some((g) => g.questions.some((q) => answers.some((a) => a.questionId === q.id && a.optionIds.length)));
