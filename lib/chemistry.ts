export interface SmilesValidationResult {
  valid: boolean;
  error?: string;
}

export const EXAMPLE_SMILES = [
  { name: "Aspirin", smiles: "CC(=O)Oc1ccccc1C(=O)O" },
  { name: "Caffeine", smiles: "Cn1cnc2c1c(=O)n(C)c(=O)n2C" },
  { name: "Ethanol", smiles: "CCO" },
] as const;

const BRACKET_ELEMENTS = new Set([
  "H", "He", "Li", "Be", "B", "C", "N", "O", "F", "Ne",
  "Na", "Mg", "Al", "Si", "P", "S", "Cl", "Ar", "K", "Ca",
  "Sc", "Ti", "V", "Cr", "Mn", "Fe", "Co", "Ni", "Cu", "Zn",
  "Ga", "Ge", "As", "Se", "Br", "Kr", "Rb", "Sr", "Y", "Zr",
  "Nb", "Mo", "Tc", "Ru", "Rh", "Pd", "Ag", "Cd", "In", "Sn",
  "Sb", "Te", "I", "Xe", "Cs", "Ba", "Pt", "Au", "Hg", "Pb",
  "Bi", "b", "c", "n", "o", "p", "s", "se", "as", "*",
]);

const BOND_CHARS = new Set(["-", "=", "#", "$", ":", "/", "\\", "."]);

/**
 * Structural SMILES tokenizer and syntax validator.
 * Checks empty/whitespace input, atom tokens, bracket expressions,
 * branch parentheses, bond placement, and ring closure pairing.
 */
export function validateSmiles(raw: string): SmilesValidationResult {
  if (!raw || !raw.trim()) {
    return { valid: false, error: "Please enter a SMILES string." };
  }

  const trimmed = raw.trim();
  if (/\s/.test(trimmed)) {
    return {
      valid: false,
      error: "SMILES string cannot contain spaces or line breaks.",
    };
  }

  let atomCount = 0;
  let lastToken: "start" | "atom" | "bond" | "open" | "close" | "ring" = "start";
  const branchStack: number[] = [];
  const openRings = new Map<string, number>();

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];

    // Bracket atom: [...]
    if (ch === "[") {
      const end = trimmed.indexOf("]", i + 1);
      if (end === -1) {
        return { valid: false, error: `Unclosed bracket "[" at position ${i + 1}.` };
      }
      const inside = trimmed.slice(i + 1, end);
      if (!inside) {
        return { valid: false, error: `Empty bracket atom "[]" at position ${i + 1}.` };
      }
      const elemMatch = inside.match(/^\d*([A-Z][a-z]?|[bcnops\*]|se|as)/);
      if (!elemMatch || !BRACKET_ELEMENTS.has(elemMatch[1])) {
        return {
          valid: false,
          error: `Invalid atom expression "[${inside}]" at position ${i + 1}.`,
        };
      }
      if (!/^\d*([A-Z][a-z]?|[bcnops\*]|se|as)(@{1,2})?(H\d*)?([+-]\d*|[+-]+)?(:\d+)?$/.test(inside)) {
        return {
          valid: false,
          error: `Invalid syntax inside bracket atom "[${inside}]" at position ${i + 1}.`,
        };
      }
      atomCount++;
      lastToken = "atom";
      i = end;
      continue;
    }

    if (ch === "]") {
      return { valid: false, error: `Unexpected closing bracket "]" at position ${i + 1}.` };
    }

    // Branches: ( ... )
    if (ch === "(") {
      if (lastToken === "start" || lastToken === "open" || lastToken === "bond") {
        return {
          valid: false,
          error: `Invalid branch start "(" at position ${i + 1}. A branch must follow an atom.`,
        };
      }
      branchStack.push(atomCount);
      lastToken = "open";
      continue;
    }

    if (ch === ")") {
      if (branchStack.length === 0) {
        return { valid: false, error: `Unmatched closing parenthesis ")" at position ${i + 1}.` };
      }
      const atomsBeforeBranch = branchStack.pop()!;
      if (atomCount === atomsBeforeBranch || lastToken === "bond" || lastToken === "open") {
        return {
          valid: false,
          error: `Empty or incomplete branch before ")" at position ${i + 1}.`,
        };
      }
      lastToken = "close";
      continue;
    }

    // Bonds
    if (BOND_CHARS.has(ch)) {
      if (ch === ".") {
        if (lastToken === "start" || lastToken === "open" || lastToken === "bond") {
          return { valid: false, error: `Misplaced fragment separator "." at position ${i + 1}.` };
        }
      } else if (lastToken === "start" || lastToken === "bond") {
        return { valid: false, error: `Unexpected bond "${ch}" at position ${i + 1}.` };
      }
      lastToken = "bond";
      continue;
    }

    // Ring closures: 0-9 or %10-%99
    if (ch === "%") {
      const digits = trimmed.slice(i + 1, i + 3);
      if (!/^\d{2}$/.test(digits)) {
        return {
          valid: false,
          error: `Invalid two-digit ring closure at position ${i + 1}. Expected %10-%99.`,
        };
      }
      if (lastToken === "start" || lastToken === "open" || lastToken === "bond") {
        return { valid: false, error: `Ring closure "%${digits}" must follow an atom.` };
      }
      openRings.set(digits, (openRings.get(digits) ?? 0) + 1);
      lastToken = "ring";
      i += 2;
      continue;
    }

    if (ch >= "0" && ch <= "9") {
      if (lastToken === "start" || lastToken === "open") {
        return { valid: false, error: `Ring closure "${ch}" at position ${i + 1} must follow an atom.` };
      }
      openRings.set(ch, (openRings.get(ch) ?? 0) + 1);
      lastToken = "ring";
      continue;
    }

    // Two-letter organic halogens: Cl, Br
    const two = trimmed.slice(i, i + 2);
    if (two === "Cl" || two === "Br") {
      atomCount++;
      lastToken = "atom";
      i += 1;
      continue;
    }

    // Single-letter organic & aromatic subset atoms + wildcard
    if ("BCNOPSFIbcnops*".includes(ch)) {
      atomCount++;
      lastToken = "atom";
      continue;
    }

    return {
      valid: false,
      error: `Invalid character "${ch}" at position ${i + 1}.`,
    };
  }

  if (atomCount === 0) {
    return { valid: false, error: "SMILES string must contain at least one atom." };
  }

  if (branchStack.length > 0) {
    return { valid: false, error: "Unclosed branch parenthesis \"(\" in SMILES string." };
  }

  if (lastToken === "bond") {
    return { valid: false, error: "SMILES string cannot end with a bond symbol." };
  }

  for (const [ring, count] of openRings.entries()) {
    if (count % 2 !== 0) {
      return {
        valid: false,
        error: `Unclosed ring number "${ring}" in SMILES string.`,
      };
    }
  }

  return { valid: true };
}

export interface ElementContribution {
  symbol: string;
  count: number;
  atomicWeight: number;
  mass: number;
}

export interface LipinskiResult {
  mw: number;
  logP: number;
  hbd: number;
  hba: number;
  rotBonds: number;
  tpsa: number;
  formula: string;
  elements: ElementContribution[];
  aromaticRings: number;
  violations: number;
  pass: boolean;
  mwPass: boolean;
  logPPass: boolean;
  hbdPass: boolean;
  hbaPass: boolean;
}

export interface ADMEProperty {
  level: "High" | "Moderate" | "Low" | "Good" | "Poor";
  explanation: string;
}

export interface ADMEResult {
  absorption: ADMEProperty;
  distribution: ADMEProperty;
  metabolism: ADMEProperty;
  excretion: ADMEProperty;
  summary: string;
}

const ATOMIC_WEIGHTS: Record<string, number> = {
  C: 12.011,
  H: 1.008,
  O: 15.999,
  N: 14.007,
  S: 32.06,
  P: 30.974,
  F: 18.998,
  Cl: 35.453,
  Br: 79.904,
  I: 126.904,
};

export function calculateLipinski(smiles: string): LipinskiResult {
  const clean = smiles.trim();
  if (!clean) throw new Error("Empty SMILES string");

  // Parse elements
  const elementCounts: Record<string, number> = { C: 0, H: 0, O: 0, N: 0, S: 0, F: 0, Cl: 0, Br: 0, I: 0 };
  
  // Count C, O, N, S, F, Cl, Br, I from SMILES
  for (let i = 0; i < clean.length; i++) {
    const char = clean[i];
    if (char === "C" || char === "c") elementCounts.C++;
    else if (char === "O" || char === "o") elementCounts.O++;
    else if (char === "N" || char === "n") elementCounts.N++;
    else if (char === "S" || char === "s") elementCounts.S++;
    else if (char === "F") elementCounts.F++;
    else if (char === "C" && clean[i + 1] === "l") { elementCounts.Cl++; i++; }
    else if (char === "B" && clean[i + 1] === "r") { elementCounts.Br++; i++; }
    else if (char === "I") elementCounts.I++;
  }

  // Estimate hydrogens based on valence
  const estimatedH = Math.max(0, elementCounts.C * 2 + 2 - (clean.match(/=/g) || []).length * 2 - (clean.match(/#/g) || []).length * 4);
  elementCounts.H = estimatedH;

  const elements: ElementContribution[] = Object.entries(elementCounts)
    .filter(([_, count]) => count > 0)
    .map(([symbol, count]) => ({
      symbol,
      count,
      atomicWeight: ATOMIC_WEIGHTS[symbol] || 12.0,
      mass: count * (ATOMIC_WEIGHTS[symbol] || 12.0),
    }));

  const mw = elements.reduce((sum, el) => sum + el.mass, 0);

  // HBD: OH and NH groups
  const hbdMatches = clean.match(/O[Hh]|N[Hh]|\[OH\]|\[NH\]|\[NH2\]/g) || [];
  const hbd = Math.max(hbdMatches.length, (clean.match(/O/g) || []).length > 0 ? 1 : 0);

  // HBA: N + O count
  const hba = elementCounts.N + elementCounts.O;

  // LogP estimation
  const cCount = elementCounts.C;
  const oCount = elementCounts.O;
  const nCount = elementCounts.N;
  const haloCount = elementCounts.F + elementCounts.Cl + elementCounts.Br + elementCounts.I;
  const logP = Math.max(-1.5, Math.min(6.5, cCount * 0.25 + haloCount * 0.5 - oCount * 0.3 - nCount * 0.4));

  // TPSA estimation
  const tpsa = Math.round(oCount * 17.07 + nCount * 12.03 + hbd * 10.5);

  // Rotatable bonds
  const rotBonds = Math.max(0, (clean.match(/-/g) || []).length + Math.floor(cCount / 3));

  // Aromatic rings
  const aromaticRings = (clean.match(/c1|c2|c3|c4/g) || []).length;

  // Formula string
  const formula = Object.entries(elementCounts)
    .filter(([_, count]) => count > 0)
    .map(([sym, cnt]) => `${sym}${cnt > 1 ? cnt : ""}`)
    .join("");

  const mwPass = mw <= 500;
  const logPPass = logP <= 5;
  const hbdPass = hbd <= 5;
  const hbaPass = hba <= 10;

  let violations = 0;
  if (!mwPass) violations++;
  if (!logPPass) violations++;
  if (!hbdPass) violations++;
  if (!hbaPass) violations++;

  return {
    mw,
    logP,
    hbd,
    hba,
    rotBonds,
    tpsa,
    formula,
    elements,
    aromaticRings,
    violations,
    pass: violations <= 1,
    mwPass,
    logPPass,
    hbdPass,
    hbaPass,
  };
}

export function predictADME(lipinski: LipinskiResult): ADMEResult {
  const highAbs = lipinski.tpsa <= 140 && lipinski.logP >= 0 && lipinski.logP <= 3;
  const goodDist = lipinski.mw <= 400 && lipinski.logP <= 4;
  const modMet = lipinski.rotBonds <= 10;
  const goodExc = lipinski.mw <= 350;

  return {
    absorption: {
      level: highAbs ? "High" : "Moderate",
      explanation: highAbs
        ? "Favourable TPSA and lipophilicity suggest good gastrointestinal permeability."
        : "Moderate oral absorption expected based on molecular weight and polar surface area.",
    },
    distribution: {
      level: goodDist ? "Good" : "Moderate",
      explanation: goodDist
        ? "Favourable plasma protein binding and tissue distribution predicted."
        : "Moderate volume of distribution predicted; plasma protein binding may be elevated.",
    },
    metabolism: {
      level: modMet ? "Moderate" : "Low",
      explanation: modMet
        ? "Moderate metabolic stability expected with standard CYP450 substrate affinity."
        : "Higher metabolic clearance expected due to flexible rotatable bonds.",
    },
    excretion: {
      level: goodExc ? "Good" : "Moderate",
      explanation: goodExc
        ? "Renal and hepatic clearance mechanisms expected to clear compound effectively."
        : "Biliary excretion pathway likely dominant due to higher molecular mass.",
    },
    summary: highAbs && goodDist
      ? "Compound exhibits strong drug-like pharmacokinetic characteristics suitable for oral administration."
      : "Compound exhibits acceptable pharmacokinetic profile with minor parameters requiring optimization.",
  };
}
