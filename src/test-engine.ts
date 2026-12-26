import { evaluateSplitEligibility } from "./engine/split-eligibility";
import { resolveBenefitPrecedenceArt7A } from "./engine/benefit-resolver";

console.log("=== 1. NANOEMPREENDEDOR (< 40.500) ===");
console.log(evaluateSplitEligibility({
  effectiveDateISO: "2027-03-10",
  regime: "nanoempreendedor",
  isNaturalPerson: true,
  annualRevenueBrl: 35000,
  method: "pix",
  isB2BOperation: true
}));

console.log("\n=== 2. MEI EM 2027 ===");
console.log(evaluateSplitEligibility({
  effectiveDateISO: "2027-03-10",
  regime: "mei",
  method: "boleto",
  isB2BOperation: true
}));

console.log("\n=== 3. PONTE STF (JAN/FEV 2027) ===");
console.log(evaluateSplitEligibility({
  effectiveDateISO: "2027-01-15",
  regime: "regular",
  method: "pix",
  isB2BOperation: true
}));

console.log("\n=== 4. REGIME REGULAR B2B VIA PIX (A PARTIR DE 01/03/2027) ===");
console.log(evaluateSplitEligibility({
  effectiveDateISO: "2027-03-01",
  regime: "regular",
  method: "pix",
  isB2BOperation: true
}));

console.log("\n=== 5. PRECEDÊNCIA DE BENEFÍCIOS (ART. 7A) ===");
console.log(resolveBenefitPrecedenceArt7A({
  issueDateISO: "2027-03-15",
  paymentDateISO: "2027-03-10",
  applicableBenefits: ["isencao", "aliquota_zero", "diferimento"]
}));
