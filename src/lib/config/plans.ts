/**
 * The rows of the plan comparison — one list, read by both places that show
 * it: the `/pricing` page and `UpgradeDialog`. Each kept its own copy, and both
 * copies sold « Langue du résumé » on the paid plans: a setting with no screen
 * and no effect (`userProfiles.summaryLanguage` is written "auto" and never
 * read). Every row here must be true in all three columns; the labels live in
 * `upgrade.features.<row>.<tier>`.
 */
export const PLAN_FEATURES = ['creators', 'summaries', 'digest', 'export'] as const;

export type PlanFeature = (typeof PLAN_FEATURES)[number];
