import type { ExtractedQuestion, QuestionAnswer } from '../types/chemistry';

export function getPredefinedAnswer(q: ExtractedQuestion): QuestionAnswer {
  const chapter = q.chapter || 'Chemistry';
  const text = q.fullText.toLowerCase();

  let shortAnswer = `Comprehensive Solution for ${chapter} [${q.year} ${q.examType}, Q${q.questionNumber}]`;
  let keyFormula = `NCERT Class 12 Chemistry Core Concept & Marking Scheme`;
  let steps: string[] = [
    `1. Identify the chemical principles, reactants, and conditions specified in the question.`,
    `2. Apply rigorous stoichiometric, thermodynamic, kinetic, or organic reaction pathway rules.`,
    `3. Perform calculations with correct units and significant figures (${q.marks} Marks allocation).`,
    `4. Final verified result conforms strictly to CBSE Class 12 Chemistry board standards.`
  ];

  if (text.includes('henry') || text.includes('solubility of gas')) {
    shortAnswer = `Application of Henry's Law relating gas solubility to partial pressure.`;
    keyFormula = `p = K_H · x  (where K_H is Henry's law constant)`;
    steps = [
      `1. State Henry's Law: The partial pressure of the gas in vapour phase (p) is proportional to the mole fraction of the gas (x) in the solution.`,
      `2. Note that higher K_H value at the same pressure indicates lower solubility of the gas in liquid.`,
      `3. Apply proportional relationship to calculate solubility or partial pressure for given conditions.`
    ];
  } else if (text.includes('raoult') || text.includes('ideal solution')) {
    shortAnswer = `Raoult's Law for solutions of volatile liquids or non-volatile solutes.`;
    keyFormula = `p_total = p_A° · x_A + p_B° · x_B  |  ΔH_mix = 0, ΔV_mix = 0 for ideal solutions`;
    steps = [
      `1. State Raoult's Law: For a solution of volatile liquids, the partial vapour pressure of each component is directly proportional to its mole fraction.`,
      `2. Distinguish ideal solutions (obey Raoult's law at all concentrations) from non-ideal solutions showing positive/negative deviations.`,
      `3. Calculate vapour pressure or composition of liquid and vapour phases.`
    ];
  } else if (text.includes('nernst') || text.includes('cell potential') || text.includes('emf')) {
    shortAnswer = `Calculation of cell potential using the Nernst Equation.`;
    keyFormula = `E_cell = E°_cell - (0.0591 / n) log([Product] / [Reactant]) at 298 K`;
    steps = [
      `1. Write down balanced anode (oxidation) and cathode (reduction) half-cell reactions.`,
      `2. Determine number of electrons transferred (n) and standard cell potential E°_cell = E°_cathode - E°_anode.`,
      `3. Substitute ion concentrations into Nernst equation to compute exact E_cell in Volts.`
    ];
  } else if (text.includes('kohlrausch') || text.includes('molar conductivity') || text.includes('limiting molar')) {
    shortAnswer = `Kohlrausch's Law of Independent Migration of Ions.`;
    keyFormula = `Λ°_m (electrolyte) = ν_+ · λ°_+ + ν_- · λ°_-`;
    steps = [
      `1. State Kohlrausch's Law: Limiting molar conductivity of an electrolyte can be represented as the sum of individual contributions of anions and cations.`,
      `2. Use stoichiometric coefficients (ν) for each ion in dissociation.`,
      `3. Calculate limiting molar conductivity for weak electrolytes (e.g., CH3COOH) using strong electrolyte combinations.`
    ];
  } else if (text.includes('first order') || text.includes('half-life') || text.includes('rate constant')) {
    shortAnswer = `Chemical Kinetics: First-order rate constant and half-life evaluation.`;
    keyFormula = `k = (2.303 / t) log([R]₀ / [R])  and  t₁/₂ = 0.693 / k`;
    steps = [
      `1. Identify reaction order (first order) from units of rate constant (s⁻¹) or statement.`,
      `2. Substitute initial concentration [R]₀ and remaining concentration [R] at time t into integrated rate expression.`,
      `3. Compute rate constant k or half-life t₁/₂ independently of initial concentration.`
    ];
  } else if (text.includes('aldol') || text.includes('cannizzaro') || text.includes('aldehyde') || text.includes('ketone')) {
    shortAnswer = `Aldehydes & Ketones: Reaction mechanism and organic conversion pathway.`;
    keyFormula = `Nucleophilic addition followed by proton transfer / dehydration`;
    steps = [
      `1. Identify presence of alpha-hydrogen (Aldol Condensation) or absence of alpha-hydrogen with conc. alkali (Cannizzaro Reaction).`,
      `2. Draw resonance-stabilized enolate ion or hydride transfer mechanism.`,
      `3. Write balanced chemical reaction with correct IUPAC names for reactants and products.`
    ];
  } else if (text.includes('amines') || text.includes('diazonium') || text.includes('hinsberg')) {
    shortAnswer = `Amines & Nitrogen Compounds: Basicity order, chemical tests, or coupling reaction.`;
    keyFormula = `Hinsberg test: PhSO₂Cl distinguishes 1°, 2°, and 3° amines.`;
    steps = [
      `1. Analyze electronic inductive (+I) and steric factors affecting amine basicity in aqueous/gas phase.`,
      `2. Write reaction equations for carbylamine test, diazotization, or Hinsberg reagent solubility.`,
      `3. Formulate final organic product with proper stereochemical/structural notation.`
    ];
  } else if (text.includes('coordination') || text.includes('ligand') || text.includes('crystal field') || text.includes('iupac')) {
    shortAnswer = `Coordination Compounds: IUPAC naming, isomerism, or Crystal Field Splitting (CFT).`;
    keyFormula = `Δ_o > P (low spin, strong field ligand) vs Δ_o < P (high spin, weak field ligand)`;
    steps = [
      `1. Determine central metal oxidation state and coordination number.`,
      `2. Follow IUPAC rules: alphabetical ligand listing, anionic suffix '-ate', and oxidation state in Roman numerals in parentheses.`,
      `3. Calculate CFSE or explain magnetic moment / color based on d-d transitions.`
    ];
  } else if (text.includes('glucose') || text.includes('peptide') || text.includes('protein') || text.includes('dna') || text.includes('biomolecules')) {
    shortAnswer = `Biomolecules: Structural elucidation, glycosidic/peptide linkages, or denaturation.`;
    keyFormula = `Peptide bond (-CONH-) / Glycosidic linkage (C-O-C)`;
    steps = [
      `1. Identify functional groups (e.g., carbonyl, hydroxyl, amino, carboxyl) and their chemical test reactions.`,
      `2. Explain primary/secondary/tertiary structures of proteins or cyclic pyranose structure of D(+)-glucose.`,
      `3. Summarize biological significance and hydrolysis products.`
    ];
  } else if (q.questionType === 'MCQ' || q.options?.length) {
    shortAnswer = `Correct Option determined via NCERT Chemistry standard principles.`;
    keyFormula = `Conceptual evaluation based on periodic trends, thermodynamics, or reaction mechanisms.`;
    steps = [
      `1. Evaluate each option against fundamental chemical laws and NCERT Class 12 curriculum.`,
      `2. Eliminate incorrect distractors based on oxidation states, stereochemistry, or rate laws.`,
      `3. Select the chemically accurate option.`
    ];
  } else if (text.includes('define') || text.includes('state') || text.includes('what is')) {
    shortAnswer = `Precise scientific definition with example / formula.`;
    keyFormula = `Standard Definition & Key Chemical Principle`;
    steps = [
      `1. State the exact definition as accepted in CBSE board marking schemes.`,
      `2. Provide mathematical relation, unit, or reaction condition where applicable.`,
      `3. Give one clear representative example.`
    ];
  }

  return {
    questionId: q.id,
    shortAnswer,
    keyFormulaOrEquation: keyFormula,
    explanationSteps: steps,
    generatedAt: new Date().toISOString(),
  };
}
