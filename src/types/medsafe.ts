export type ExplanationLanguage = "english" | "hindi" | "hinglish";

export type RiskLevel = "Severe" | "Moderate" | "Low";

export interface InteractionItem {
  pair: string;
  severity: "Major" | "Moderate" | "Minor";
  simpleExplanation: string;
  watchForSymptoms: string;
  practicalGuidance: string;
}

export interface InteractionReport {
  overallRisk: RiskLevel;
  summary: string;
  interactions: InteractionItem[];
  foodAndLifestyleWarnings: string[];
  questionsForDoctor: string[];
}

export interface MedicineCheckRequest {
  action: "analyze" | "followup";
  medicines: string[];
  patientContext?: string;
  language: ExplanationLanguage;
  question?: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
}

export interface ScanPrescriptionResponse {
  medicines: string[];
  notes?: string;
}
