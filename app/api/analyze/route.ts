import { NextRequest, NextResponse } from "next/server";
import { analyzeMolecule } from "@/core/analysisPipeline";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let body: {
    smiles?: unknown;
    target?: unknown;
    disease?: unknown;
    description?: unknown;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  try {
    const smiles = typeof body?.smiles === "string" ? body.smiles.trim() : "";
    const target = typeof body?.target === "string" ? body.target.trim() : undefined;
    const disease = typeof body?.disease === "string" ? body.disease.trim() : undefined;
    const description =
      typeof body?.description === "string" ? body.description.trim() : "";

    if (!smiles) {
      return NextResponse.json(
        { error: "SMILES is required" },
        { status: 400 }
      );
    }

    if (!description) {
      return NextResponse.json(
        { error: "Molecule description is required" },
        { status: 400 }
      );
    }

    const result = await analyzeMolecule(
      smiles,
      target,
      disease,
      description
    );

    return NextResponse.json(result);
  } catch (error: unknown) {
    console.error("Analyze API Error:", error);
    const message = error instanceof Error ? error.message : String(error);

    return NextResponse.json(
      {
        error: message,
        details: message,
      },
      {
        status: 500,
      }
    );
  }
}