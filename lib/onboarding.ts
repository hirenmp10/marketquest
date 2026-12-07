import { z } from "zod";

export const onboardingSteps = 16;
export const knowledgeLevels = ["Beginner", "Some experience", "Confident"] as const;
export const learningGoals = ["Manage my allowance", "Understand markets", "Build a savings habit", "Learn business basics", "Practise trading", "Understand the economy"] as const;
export const learningInterests = ["Personal finance", "Investing", "Trading", "Economics", "Business"] as const;
export const learningTimes = ["5", "10", "15", "20", "30"] as const;
export const lessonDifficulties = ["Guided", "Balanced", "Challenge"] as const;
export const learningContexts = ["School and family", "Teen projects", "First income", "Household and business"] as const;

export const onboardingChoices = z.object({
  level: z.enum(knowledgeLevels),
  goal: z.enum(learningGoals),
  interests: z.array(z.enum(learningInterests)).max(learningInterests.length),
  minutes: z.enum(learningTimes),
  difficulty: z.enum(lessonDifficulties),
  context: z.enum(learningContexts).optional(),
}).strict();
export type OnboardingChoices = z.infer<typeof onboardingChoices>;
export const onboardingProgress = z.object({
  step: z.number().int().min(0).max(onboardingSteps - 1),
  status: z.enum(["active", "paused", "complete", "skipped"]),
  revision: z.number().int().nonnegative(),
}).strict();
export const firstOnboarding = { step: 0, status: "active", revision: 0 } as const;
export const onboardingCommand = z.object({
  revision: z.number().int().nonnegative().nullable(),
  step: onboardingProgress.shape.step,
  status: onboardingProgress.shape.status,
  choices: onboardingChoices.optional(),
}).strict();

export function readOnboarding(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    return onboardingProgress.safeParse(JSON.parse(value)).data ?? null;
  } catch {
    return null;
  }
}
