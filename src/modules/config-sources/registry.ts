import type { SourceDefinition } from "../../types";

export const SOURCE_REGISTRY: SourceDefinition[] = [
  {
    id: "proxy-atlas",
    name: "Proxy Atlas",
    repository: "aradava/proxy-atlas",
    branch: "main",
    licenseStatus: "unknown",
    enabled: false,
    priority: 20
  },
  {
    id: "azadnet-clash",
    name: "AzadNet Clash",
    repository: "AzadNetCH/Clash",
    branch: "main",
    licenseStatus: "unknown",
    enabled: false,
    priority: 30
  },
  {
    id: "zeus",
    name: "ZEUS",
    repository: "panel-zeus/Z-E-U-S",
    branch: "main",
    licenseStatus: "restricted",
    enabled: false,
    priority: 90
  }
];

export function publishableSources(): SourceDefinition[] {
  return SOURCE_REGISTRY.filter(s => s.enabled && s.licenseStatus === "approved")
    .sort((a, b) => a.priority - b.priority);
}
