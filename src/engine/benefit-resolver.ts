import { BENEFIT_PRECEDENCE_ART_7A, type BenefitCode } from "../config/tax-rules";
export interface BenefitResolutionInput { issueDateISO: string; paymentDateISO?: string; applicableBenefits: readonly BenefitCode[]; }
export interface BenefitResolutionResult { effectiveDateISO: string; appliedFirstEvent: "issue_date" | "payment_date"; winningBenefit: BenefitCode | null; precedenceOrder: readonly BenefitCode[]; ignoredBenefits: BenefitCode[]; }
export function resolveAdvancePaymentDate(issueDateISO: string, paymentDateISO?: string) {
  return (!paymentDateISO || issueDateISO <= paymentDateISO) ? { effectiveDateISO: issueDateISO, appliedFirstEvent: "issue_date" as const } : { effectiveDateISO: paymentDateISO, appliedFirstEvent: "payment_date" as const };
}
export function resolveBenefitPrecedenceArt7A(input: BenefitResolutionInput): BenefitResolutionResult {
  const { effectiveDateISO, appliedFirstEvent } = resolveAdvancePaymentDate(input.issueDateISO, input.paymentDateISO);
  const set = new Set<BenefitCode>(input.applicableBenefits);
  const winningBenefit = BENEFIT_PRECEDENCE_ART_7A.find((b) => set.has(b)) ?? null;
  return { effectiveDateISO, appliedFirstEvent, winningBenefit, precedenceOrder: BENEFIT_PRECEDENCE_ART_7A, ignoredBenefits: input.applicableBenefits.filter((b) => b !== winningBenefit) };
}
