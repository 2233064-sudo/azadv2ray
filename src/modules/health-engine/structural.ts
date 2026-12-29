import { parseConfigUri } from "../config-engine/parse";

export type StructuralStatus = "review" | "invalid";
export function structuralCheck(uri: string): { status: StructuralStatus; reason: string } {
  try {
    parseConfigUri(uri);
    return { status: "review", reason: "ساختار URI قابل‌خواندن است؛ اتصال واقعی هنوز آزمایش نشده است." };
  } catch (error) {
    return { status: "invalid", reason: error instanceof Error ? error.message : "Invalid URI" };
  }
}
