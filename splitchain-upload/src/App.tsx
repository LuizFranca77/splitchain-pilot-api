import { useEffect } from "react";
import { applySpeedSplitTokens, getBrandConfig } from "./speedsplitTheme";
import { PilotLeadsPanel } from "./PilotLeadsPanel";

export function App() {
const brand = getBrandConfig();

useEffect(() => {
applySpeedSplitTokens();
}, []);

return (
<main
  style={{
    maxWidth: "var(--ss-max-width, 1200px)",
    margin: "0 auto",
    padding: "24px",
    color: "var(--ss-text, #0f172a)",
    backgroundColor: "var(--ss-surface, #ffffff)",
    fontFamily: "var(--ss-font-sans, sans-serif)",
  }}
>
  <header
    style={{
      display: "flex",
      flexWrap: "wrap",
      justifyContent: "space-between",
      gap: "12px",
      paddingBottom: "16px",
      marginBottom: "24px",
      borderBottom: "1px solid var(--ss-border, #cbd5e1)",
    }}
  >
    <div>
      <h1 style={{ margin: 0, color: "var(--ss-primary, #0f3d2e)" }}>
        {brand.name}
      </h1>
      <p style={{ margin: "6px 0 0" }}>{brand.taglinePt}</p>
    </div>
    <small style={{ color: "var(--ss-accent, #16a34a)" }}>
      {brand.taglineEn}
    </small>
  </header>

  <PilotLeadsPanel />

  {brand.regulatoryNote && (
    <footer
      style={{
        marginTop: "24px",
        paddingTop: "12px",
        borderTop: "1px solid var(--ss-border, #cbd5e1)",
        fontSize: "0.875rem",
      }}
    >
      {brand.regulatoryNote}
    </footer>
  )}
</main>
);
}

export default App;
