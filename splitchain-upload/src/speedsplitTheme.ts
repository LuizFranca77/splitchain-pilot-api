import rawConfig from "./config/speedsplittax.config.json";

export interface SpeedSplitTaxConfig {
brand?: {
name?: string;
deprecated_names?: string[];
sibling_platforms?: {
  condominiums?: string;
  audit_architecture?: string;
};
descriptors?: {
  "pt-BR"?: string[];
  en?: string[];
};
target_audience?: string[];
governance?: {
  registry_br?: string;
  inpi_classes?: string[];
  status?: string;
  regulatory_note?: string;
};
};
}

const config = rawConfig as SpeedSplitTaxConfig;

export function getBrandConfig() {
const brand = config.brand ?? {};
return {
name: brand.name ?? "SpeedSplitTax",
taglinePt: brand.descriptors?.["pt-BR"]?.[0] ?? "Split payment e conciliação fiscal.",
taglineEn: brand.descriptors?.en?.[0] ?? "Real-time tax settlement and accounting.",
regulatoryNote: brand.governance?.regulatory_note ?? "",
condominiumPlatform: brand.sibling_platforms?.condominiums ?? "SplitCondo 80/20 IA",
auditArchitecture: brand.sibling_platforms?.audit_architecture ?? "Tubo de Cristal (SIGO-AV)",
};
}

export function applySpeedSplitTokens(target: HTMLElement = document.documentElement): void {
const cssVars: Record<string, string> = {
"--ss-primary": "#0f3d2e",
"--ss-accent": "#16a34a",
"--ss-surface": "#ffffff",
"--ss-text": "#0f172a",
"--ss-border": "#cbd5e1",
"--ss-max-width": "1200px",
"--ss-font-sans": 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
};

for (const [key, value] of Object.entries(cssVars)) {
target.style.setProperty(key, value);
}
}
