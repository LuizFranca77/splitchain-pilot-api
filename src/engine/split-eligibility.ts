import { isCbsIbsActive, isStfLegacyBridge, LEGAL_REFERENCES_2026, MEI_DAS_FEE_2027_2028, NANO_MAX_ANNUAL_REVENUE_BRL, PHASE1_B2B_SPLIT_METHODS, TAX_RULE_BUNDLE_VERSION, type PaymentMethodB2B, type RegimeTributario } from "../config/tax-rules";
export interface SplitEligibilityInput { effectiveDateISO: string; regime: RegimeTributario; isNaturalPerson?: boolean; annualRevenueBrl?: number; method?: PaymentMethodB2B; hybridWindowActive?: boolean; isB2BOperation?: boolean; }
export interface SplitEligibilityResult { ruleVersion: string; legalReferences: readonly string[]; effectiveDateISO: string; stfBridgeActive: boolean; cbsIbsActive: boolean; splitEligible: boolean; pisCofinsRetention465Extinct: boolean; mandatoryInvoiceAllOperations: boolean; creditMode: "none" | "capped_das" | "full_regular" | "legacy_bridge"; reason: string; meiFee?: { totalEmbeddedBrl: number; cbsShareBrl: number; ibsShareBrl: number }; }
export function evaluateSplitEligibility(input: SplitEligibilityInput): SplitEligibilityResult {
  const stfBridgeActive = isStfLegacyBridge(input.effectiveDateISO);
  const cbsIbsActive = isCbsIbsActive(input.effectiveDateISO);
  const isB2B = input.isB2BOperation ?? true;
  const pisCofinsRetention465Extinct = cbsIbsActive;
  if (input.regime === "nanoempreendedor" && (input.isNaturalPerson ?? true) && (input.annualRevenueBrl ?? 0) < NANO_MAX_ANNUAL_REVENUE_BRL) {
    return { ruleVersion: TAX_RULE_BUNDLE_VERSION, legalReferences: LEGAL_REFERENCES_2026, effectiveDateISO: input.effectiveDateISO, stfBridgeActive, cbsIbsActive, splitEligible: false, pisCofinsRetention465Extinct, mandatoryInvoiceAllOperations: false, creditMode: "none", reason: "NANO_NON_TAXPAYER_NO_SPLIT" };
  }
  if (input.regime === "mei") {
    return { ruleVersion: TAX_RULE_BUNDLE_VERSION, legalReferences: LEGAL_REFERENCES_2026, effectiveDateISO: input.effectiveDateISO, stfBridgeActive, cbsIbsActive, splitEligible: false, pisCofinsRetention465Extinct, mandatoryInvoiceAllOperations: MEI_DAS_FEE_2027_2028.mandatoryInvoiceAllOperations, creditMode: "none", reason: "MEI_EXCLUDED_FROM_SPLIT_AND_HYBRID", meiFee: { totalEmbeddedBrl: MEI_DAS_FEE_2027_2028.totalEmbeddedBrl, cbsShareBrl: MEI_DAS_FEE_2027_2028.cbsShareBrl, ibsShareBrl: MEI_DAS_FEE_2027_2028.ibsShareBrl } };
  }
  if (stfBridgeActive) {
    return { ruleVersion: TAX_RULE_BUNDLE_VERSION, legalReferences: LEGAL_REFERENCES_2026, effectiveDateISO: input.effectiveDateISO, stfBridgeActive, cbsIbsActive, splitEligible: false, pisCofinsRetention465Extinct, mandatoryInvoiceAllOperations: false, creditMode: "legacy_bridge", reason: "STF_TRANSITION_HOLD_UNTIL_2027_03_01" };
  }
  if (input.regime === "simples_padrao") {
    return { ruleVersion: TAX_RULE_BUNDLE_VERSION, legalReferences: LEGAL_REFERENCES_2026, effectiveDateISO: input.effectiveDateISO, stfBridgeActive, cbsIbsActive, splitEligible: false, pisCofinsRetention465Extinct, mandatoryInvoiceAllOperations: false, creditMode: "capped_das", reason: "SIMPLES_INSIDE_DAS_CAPPED_CREDIT" };
  }
  if (input.regime === "simples_hibrido" && !input.hybridWindowActive) {
    return { ruleVersion: TAX_RULE_BUNDLE_VERSION, legalReferences: LEGAL_REFERENCES_2026, effectiveDateISO: input.effectiveDateISO, stfBridgeActive, cbsIbsActive, splitEligible: false, pisCofinsRetention465Extinct, mandatoryInvoiceAllOperations: false, creditMode: "capped_das", reason: "SIMPLES_HYBRID_WINDOW_INACTIVE" };
  }
  if (!isB2B) {
    return { ruleVersion: TAX_RULE_BUNDLE_VERSION, legalReferences: LEGAL_REFERENCES_2026, effectiveDateISO: input.effectiveDateISO, stfBridgeActive, cbsIbsActive, splitEligible: false, pisCofinsRetention465Extinct, mandatoryInvoiceAllOperations: false, creditMode: "full_regular", reason: "NON_B2B_OUT_OF_PHASE1_SCOPE" };
  }
  if (!input.method || !PHASE1_B2B_SPLIT_METHODS.has(input.method)) {
    return { ruleVersion: TAX_RULE_BUNDLE_VERSION, legalReferences: LEGAL_REFERENCES_2026, effectiveDateISO: input.effectiveDateISO, stfBridgeActive, cbsIbsActive, splitEligible: false, pisCofinsRetention465Extinct, mandatoryInvoiceAllOperations: false, creditMode: "full_regular", reason: "PAYMENT_METHOD_OUT_OF_PHASE1_MANUAL" };
  }
  return { ruleVersion: TAX_RULE_BUNDLE_VERSION, legalReferences: LEGAL_REFERENCES_2026, effectiveDateISO: input.effectiveDateISO, stfBridgeActive, cbsIbsActive, splitEligible: cbsIbsActive, pisCofinsRetention465Extinct, mandatoryInvoiceAllOperations: false, creditMode: "full_regular", reason: cbsIbsActive ? "ELIGIBLE_PHASE1_B2B_SPLIT" : "PRE_TRANSITION_WINDOW" };
}
