import type { ExtractedQuestion, QuestionAnswer } from '../types/chemistry';

export function getPredefinedAnswer(q: ExtractedQuestion): QuestionAnswer {
  const chapter = q.chapter || 'Chemistry';
  const text = q.fullText.toLowerCase();

  let shortAnswer = `Detailed solution for ${chapter} (${q.year} ${q.examType}, Q${q.questionNumber}):`;
  let keyFormula = `Key Concept: Core principles and reaction mechanisms of ${chapter}.`;
  let steps: string[] = [
    `1. Identify given parameters and chemical equations relevant to ${chapter}.`,
    `2. Apply standard stoichiometric relations, Nernst equations, rate laws, or IUPAC nomenclature rules.`,
    `3. Perform precise calculation or rationalized reasoning for ${q.marks}-mark evaluation.`,
    `4. Final result verified according to CBSE Class 12 Chemistry marking scheme guidelines.`
  ];

  if (q.questionType === 'MCQ' || q.options?.length) {
    shortAnswer = `Correct Option based on standard NCERT evaluation.`;
    keyFormula = `Concept: Direct application of ${chapter} chemical properties.`;
    steps = [
      `1. Analyze given statements or assertion-reason options.`,
      `2. Evaluate stability, reactivity order, or thermodynamic/kinetic feasibility.`,
      `3. Select the correct option corresponding to NCERT Chemistry textbook standards.`
    ];
  } else if (text.includes('define') || text.includes('state')) {
    shortAnswer = `Precise definition and physical/chemical significance.`;
    keyFormula = `Standard Definition & Key Terminology`;
    steps = [
      `1. State the exact scientific definition according to NCERT Chemistry Class 12.`,
      `2. Provide mathematical expression or standard unit if applicable.`,
      `3. Give one illustrative example or chemical reaction.`
    ];
  } else if (chapter.includes('Electrochemistry')) {
    shortAnswer = `Nernst equation & cell potential calculation.`;
    keyFormula = `E_cell = E°_cell - (0.0591 / n) log([Product]/[Reactant])`;
    steps = [
      `1. Write balanced oxidation and reduction half-cell reactions.`,
      `2. Determine number of electrons transferred (n) and standard cell potential E°_cell.`,
      `3. Substitute concentrations into Nernst equation at 298 K to compute E_cell in Volts.`
    ];
  } else if (chapter.includes('Solutions')) {
    shortAnswer = `Colligative property & van't Hoff factor application.`;
    keyFormula = `ΔT_b = i · K_b · m  |  π = i · c · R · T`;
    steps = [
      `1. Identify solute dissociation/association factor (i).`,
      `2. Calculate molality (m) or molar concentration (c).`,
      `3. Apply colligative property formula to find boiling point elevation, freezing point depression, or osmotic pressure.`
    ];
  } else if (chapter.includes('Chemical Kinetics')) {
    shortAnswer = `Rate constant & integrated rate equation.`;
    keyFormula = `k = (2.303 / t) log([R]₀ / [R])  |  t₁/₂ = 0.693 / k (for 1st order)`;
    steps = [
      `1. Determine reaction order from units of rate constant k or experimental data table.`,
      `2. Apply integrated rate expression for first/zero order kinetics.`,
      `3. Solve for required time t or concentration [R].`
    ];
  } else if (chapter.includes('Haloalkanes') || chapter.includes('Alcohols') || chapter.includes('Aldehydes')) {
    shortAnswer = `Reaction mechanism & organic synthesis pathway.`;
    keyFormula = `Nucleophilic substitution (S_N1/S_N2) / Named Reaction mechanism`;
    steps = [
      `1. Identify functional groups and reagent characteristics (electrophile/nucleophile/oxidizing agent).`,
      `2. Draw step-by-step reaction mechanism (carbocation intermediate for S_N1 / concerted transition state for S_N2).`,
      `3. Write balanced chemical equation with correct IUPAC names and reaction conditions.`
    ];
  } else if (chapter.includes('Coordination')) {
    shortAnswer = `Crystal Field Theory & IUPAC nomenclature / isomerism.`;
    keyFormula = `CFSE = -0.4 Δ_t (t₂g) + 0.6 Δ_t (e_g) + n · P`;
    steps = [
      `1. Determine central metal oxidation state and d-electron configuration.`,
      `2. Check spectrochemical series (strong field vs weak field ligands).`,
      `3. Write systematic IUPAC name and determine magnetic moment or optical/geometrical isomerism.`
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
