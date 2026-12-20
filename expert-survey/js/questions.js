// Expert Validation Questionnaire, instrument version 1.3 (December 2026).
// Wording follows the v1.3 document verbatim. Change it only together with the instrument and the IRB file.
export const VERSION = 'v1.3';

export const A = [
  { id: 'A1', text: 'Primary domain', options: ['Urban planning / design', 'GIS & spatial analysis', 'Urban computation / data science', 'Other', 'Prefer not to say'] },
  { id: 'A2', text: 'Years of professional experience', options: ['5–14', '15+', 'Prefer not to say'] },
  { id: 'A3', text: 'Primary sector', options: ['Academic / research', 'Public agency', 'Private practice / consultancy', 'Prefer not to say'] },
  { id: 'A4', text: 'Have you personally applied or reviewed a land use compatibility matrix in professional work?', options: ['Yes, routinely', 'Yes, occasionally', 'No'] },
  { id: 'A5', text: 'Self-rated familiarity with machine learning methods', options: ['None', 'Basic', 'Working', 'Advanced'] },
];

export const SCALE_B = ['Not relevant', 'Somewhat relevant', 'Quite relevant', 'Highly relevant'];
export const B = [
  { id: 'B1', text: 'Functional diversity (20%): the mix of distinct land use categories present' },
  { id: 'B2', text: 'Activity complementarity (20%): the degree to which co-located uses support one another' },
  { id: 'B3', text: 'Conflict minimization (20%): the absence of measured nuisance outcomes (crime, crashes, PM2.5)' },
  { id: 'B4', text: 'Accessibility synergy (15%): shared network access to services and transit' },
  { id: 'B5', text: 'Socioeconomic integration (10%): the balance of owner-occupied and renter-occupied housing (tenure mix)' },
  { id: 'B6', text: 'Infrastructure efficiency (15%): the fit between development intensity and infrastructure capacity' },
];
export const B7 = 'Is any dimension essential to compatibility that the index omits? If so, name it.';

export const C = [
  { id: 'C1', text: 'Residential (low density) – Industrial (light)' },
  { id: 'C2', text: 'Residential (high density) – Commercial (regional), transit-served' },
  { id: 'C3', text: 'Mixed-use – Institutional' },
  { id: 'C4', text: 'Residential (low density) – Commercial (local), transit-served' },
  { id: 'C5', text: 'Residential (medium density) – Commercial (neighborhood), transit-served' },
];

export const RESULTS = [
  'Model fit: R² = 0.874 on a held-out test set, after functional diversity was removed from the index and land use entropy was removed from the predictors, so that no predictor also defines the outcome. The uncorrected baseline fit was R² = 0.895.',
  'Land use entropy is the leading predictor. When functional diversity is removed from the index but entropy is kept as a predictor, entropy accounts for 47.2% of feature importance (63.7% in the uncorrected baseline).',
  'Built environment morphology (height, volume, coverage, compactness, elongation) contributes about 0.3% of importance in the uncorrected baseline.',
  'In the base matrix, most use pairs score between 1.8 and 2.0 on the 0–4 scale, and genuinely incompatible pairs are rare. Residential–Industrial pairs average 1.86.',
  'Compatibility is context-conditional. In transit-oriented contexts, 45 of 55 use pairs can be estimated from observed data, with a matrix mean of 2.19. In auto-dependent suburban and in industrial contexts, only 1 of 55 pairs can be estimated. In the published matrices, pairs that could not be estimated (fewer than 10 co-occurring blocks) are shown at a flagged neutral default of 2.0. Please read those cells as insufficient evidence, not as measured scores.',
  'The design is cross-sectional, and the index reflects the dimensions chosen above. The scores describe associations in existing neighborhoods. They are not estimates of what a rezoning would cause.',
];

export const SCALE_5 = ['Strongly disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly agree'];
export const D = [
  { id: 'D1', text: 'Compatibility scores derived from measured block outcomes are a useful complement to scores derived from professional judgment.' },
  { id: 'D2', text: 'The finding that land use entropy is the leading predictor (47.2% of importance after circularity adjustment) is consistent with what I observe in practice.' },
  { id: 'D3', text: 'The finding that building morphology contributes almost nothing (about 0.3%) to the predicted index is plausible.' },
  { id: 'D4', text: 'The finding that most use pairs score only moderately below neutral, including Residential–Industrial at 1.86, is credible.' },
  { id: 'D5', text: 'Reporting context-specific matrices (TOD, urban core, suburban, industrial, mixed suburban) rather than one universal matrix is the correct analytical choice.' },
  { id: 'D6', text: 'An R² of 0.874, after circularity adjustment, is adequate evidence that this index follows learnable empirical patterns.' },
  { id: 'D7', text: 'I am concerned that training on blocks shaped by existing zoning builds current regulatory bias into the results.' },
  { id: 'D8', text: 'I am concerned that land use entropy is part of the index and also a predictor in the uncorrected baseline model.' },
];
export const D_NOTE = 'D7 and D8 are reverse-coded and are scored inversely in analysis. They are included so the instrument does not read as uniformly affirming.';

export const E = [
  { id: 'E1', text: 'The matrix is presented in a form a planner could read and apply without specialist training.' },
  { id: 'E2', text: 'The matrix could be used in development review to support or challenge a specific proposal.' },
  { id: 'E3', text: 'The observed attribute ranges among high-scoring blocks (entropy, building height, coverage, residential share) could inform zoning and comprehensive plan instruments.' },
  { id: 'E4', text: 'A planning department with modest data capacity could reproduce this analysis for its own jurisdiction.' },
  { id: 'E5', text: 'I would consult this matrix alongside existing local compatibility standards.' },
  { id: 'E6', text: 'The narrow spread of scores (most pairs between 1.8 and 2.0) limits the matrix\u2019s ability to discriminate between proposals.' },
  { id: 'E7', text: 'Sparse empirical coverage in suburban and industrial contexts (1 of 55 pairs each) limits usefulness in those settings.' },
];
export const E_NOTE = 'E6 and E7 are reverse-coded.';

export const F = [
  { id: 'F1', text: 'Treating compatibility as a dependent variable to be estimated, rather than an input to be assumed, is a genuine departure from existing practice.' },
  { id: 'F2', text: 'I am not aware of an existing tool that derives compatibility standards this way at metropolitan scale.' },
  { id: 'F3', text: 'This work would change how I approach a compatibility assessment.' },
  { id: 'F4', text: 'This approach is likely to be adopted by planning practice within the next decade.' },
];

export const G = [
  { id: 'G1', text: 'What is the single strongest objection a skeptical planner would raise against this matrix?' },
  { id: 'G2', text: 'Under what specific conditions would you decline to rely on it?' },
  { id: 'G3', text: 'What one change would most improve its usefulness in practice?' },
];

// Column order of the response sheet (must match Code.gs).
export const FIELDS = [
  'version',
  ...A.map(q => q.id), ...B.map(q => q.id), 'B7', ...C.map(q => q.id),
  ...D.map(q => q.id), ...E.map(q => q.id), ...F.map(q => q.id), ...G.map(q => q.id),
  'read_article_before_submit',
];
