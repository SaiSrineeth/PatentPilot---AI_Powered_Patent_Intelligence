import OpenAI from "openai";
import { Patent } from "@/types/patent";
import { Compound } from "@/types/compound";

function getFeatherlessClient() {
  const key = (process.env.FEATHERLESS_API_KEY || "").trim();

  if (!key) {
    throw new Error("FEATHERLESS_API_KEY is not set in environment variables");
  }

  return new OpenAI({
    apiKey: key,
    baseURL: "https://api.featherless.ai/v1",
  });
}

export async function analyzePatents(
  compound: Compound,
  patents: Patent[],
  target?: string,
  disease?: string,
  description?: string
): Promise<Patent[]> {

  // Take up to 10 patents for deeper analysis
  const candidatePatents = patents.slice(0, 10);

  const prompt = `
You are an expert pharmaceutical patent analyst with deep knowledge of drug chemistry, IP law, and biochemical mechanisms.

Evaluate ALL candidate patents and return ONLY the 5 most relevant patents.

IMPORTANT RULES:
- Return ONLY valid JSON.
- Do NOT include markdown.
- Do NOT include explanations outside JSON.
- The response MUST start with '[' and end with ']'.

COMPOUND
Name: ${compound.name}
Molecular Formula: ${compound.molecularFormula}
Canonical SMILES: ${compound.canonicalSmiles}
Synonyms: ${(compound.synonyms ?? []).slice(0, 10).join(", ")}

Target: ${target || "Not Provided"}
Disease: ${disease || "Not Provided"}
Description: ${description || "Not Provided"}

CANDIDATE PATENTS
${candidatePatents.map((p, i) => `
Patent ${i + 1}
Patent Number: ${p.patentNumber}
Title: ${p.title}
Assignee: ${p.assignee}
Publication Date: ${p.publicationDate}
Abstract: ${(p.abstract ?? "").substring(0, 600)}
`).join("\n")}

Return EXACTLY 5 objects in this JSON format:

[
  {
    "patentNumber": "US-XXXXXXX",
    "translatedAbstract": "English abstract",
    "score": 82,
    "confidence": 76,
    "summary": "Detailed explanation",
    "chemicalOverlap": "Chemical overlap explanation",
    "therapeuticOverlap": "Therapeutic overlap explanation",
    "patentType": "Composition of Matter",
    "riskLevel": "Medium"
  }
]
`;

  const response = await getFeatherlessClient().chat.completions.create({
    model: "Qwen/Qwen2.5-7B-Instruct",
    temperature: 0.2,
    messages: [{ role: "user", content: prompt }],
  });

  const text = response.choices[0].message.content ?? "[]";

  console.log("========== FEATHERLESS RAW RESPONSE ==========");
  console.log(text);
  console.log("==============================================");

  // Remove markdown fences if present
  const cleaned = text
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

  // Extract first JSON array anywhere in response
  const match = cleaned.match(/\[[\s\S]*\]/);

  if (!match) {
    throw new Error("No JSON array found in Featherless response.");
  }

  const jsonOnly = match[0];

  let rankings: any[] = [];

  try {
    rankings = JSON.parse(jsonOnly);

    if (!Array.isArray(rankings)) {
      throw new Error("Response is not a JSON array");
    }
  } catch (error) {
    console.log("========== CLEANED JSON ==========");
    console.log(jsonOnly);
    console.log("==================================");
    throw new Error("Featherless returned an invalid JSON response.");
  }

  // Build map of candidate patents by number
  const patentMap = new Map(candidatePatents.map((p) => [p.patentNumber, p]));

  // Map AI rankings back to patent objects
  const rankedPatents: Patent[] = rankings
    .slice(0, 5)
    .map((ai: any) => {
      const original = patentMap.get(ai.patentNumber);

      if (!original) {
        // Fuzzy fallback
        const fuzzy = candidatePatents.find((p) =>
          p.patentNumber.includes(ai.patentNumber) ||
          ai.patentNumber.includes(p.patentNumber)
        );

        if (!fuzzy) return null;

        return buildPatent(fuzzy, ai);
      }

      return buildPatent(original, ai);
    })
    .filter(Boolean) as Patent[];

  // Pad with remaining candidates if AI returned fewer than 5
  if (rankedPatents.length < 5) {
    const usedNumbers = new Set(rankedPatents.map((p) => p.patentNumber));

    const remaining = candidatePatents.filter(
      (p) => !usedNumbers.has(p.patentNumber)
    );

    for (const extra of remaining) {
      if (rankedPatents.length >= 5) break;

      rankedPatents.push({
        ...extra,
        relevanceScore: 0,
        confidence: 0,
      });
    }
  }

  return rankedPatents;
}

function buildPatent(original: Patent, ai: any): Patent {
  return {
    ...original,
    abstract:
      ai.translatedAbstract?.trim()
        ? ai.translatedAbstract
        : original.abstract,

    relevanceScore: ai.score ?? 0,
    confidence: ai.confidence ?? 0,

    aiExplanation: `${ai.summary ?? ""}

Chemical Overlap: ${ai.chemicalOverlap ?? "Not provided"}

Therapeutic Overlap: ${ai.therapeuticOverlap ?? "Not provided"}

Patent Type: ${ai.patentType ?? "Not provided"}

Risk Level: ${ai.riskLevel ?? "Not provided"}`,
  };
}