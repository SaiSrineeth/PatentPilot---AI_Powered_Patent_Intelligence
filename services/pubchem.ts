import { Compound } from "@/types/compound";

const BASE_URL = "https://pubchem.ncbi.nlm.nih.gov/rest/pug";

async function fetchJson(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`PubChem request failed (${res.status})`);
  return res.json();
}

export async function getCompound(smiles: string): Promise<Compound> {
  try {
    const cidData = await fetchJson(
      `${BASE_URL}/compound/smiles/${encodeURIComponent(smiles)}/cids/JSON`
    );
    const cid = cidData.IdentifierList.CID[0];

    const propertyData = await fetchJson(
      `${BASE_URL}/compound/cid/${cid}/property/MolecularFormula,CanonicalSMILES,ConnectivitySMILES,IUPACName/JSON`
    );
    const property = propertyData.PropertyTable.Properties[0];

    let synonyms: string[] = [];
    try {
      const synonymData = await fetchJson(
        `${BASE_URL}/compound/cid/${cid}/synonyms/JSON`
      );
      synonyms = synonymData.InformationList.Information[0]?.Synonym ?? [];
    } catch {
      synonyms = [];
    }

    const commonName =
      synonyms.find(
        (s) => /^[A-Za-z\s-]{4,25}$/.test(s) && !/\d/.test(s)
      ) || property.IUPACName;

    return {
      cid,
      name: commonName,
      molecularFormula: property.MolecularFormula,
      canonicalSmiles:
        property.CanonicalSMILES?.trim() ||
        property.ConnectivitySMILES?.trim() ||
        smiles,
      synonyms,
    };
  } catch {
    throw new Error(
      "Compound not found. The provided SMILES may be invalid or not recognized by PubChem. Please verify the SMILES string or obtain it from a trusted source such as PubChem or ChEBI."
    );
  }
}