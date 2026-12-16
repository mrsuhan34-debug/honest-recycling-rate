import fs from 'node:fs';
import path from 'node:path';
import { trainAndEvaluateAll } from '../src/engine/evaluation';
import { makeDemoCity } from '../src/engine/generator';
import { runAudit } from '../src/engine/audit';

const start = Date.now();
console.log('Training IRLS ridge logistic models (900 synthetic cities) and evaluating on 2,000 held-out cities...');
const { models, evaluation } = trainAndEvaluateAll({
  trainCount: 900,
  balancedCount: 600,
  lowPrevCount: 900,
  stressCount: 500,
});

const outPath = path.resolve(process.cwd(), 'src/engine/pretrainedArtifacts.json');
fs.writeFileSync(outPath, JSON.stringify({ models, evaluation }, null, 2), 'utf-8');

const elapsedSec = ((Date.now() - start) / 1000).toFixed(2);
console.log(`\nSaved pretrained models & evaluation results to ${outPath} in ${elapsedSec}s`);
console.log(`\nDISCLAIMER: ${evaluation.disclaimer}\n`);

for (const set of [evaluation.balanced, evaluation.lowPrevalence10, evaluation.stressNoisy]) {
  console.log(`=== ${set.name} (n=${set.nCities}) ===`);
  console.log(
    `  Precision: ${set.precision.toFixed(3)} | Recall: ${set.recall.toFixed(3)} | F1: ${set.f1.toFixed(3)} | AUROC: ${set.auroc.toFixed(4)} | FPR: ${set.fpr.toFixed(4)}`
  );
  console.log(
    `  Brier: ${set.brierScore.toFixed(4)} | ECE: ${set.ece.toFixed(4)} | 90% CI Coverage: ${(set.coverage90 * 100).toFixed(1)}%`
  );
  console.log(
    `  MAE Reported: ${set.maeReportedPts.toFixed(2)} pts -> MAE Adjusted: ${set.maeAdjustedPts.toFixed(2)} pts`
  );
  for (const fr of set.perFraudRecall) {
    console.log(
      `    - ${fr.label}: any-mix ${(fr.anyMixRecall * 100).toFixed(1)}% (${fr.anyMixTotal}) | isolated ${(fr.isolatedRecall * 100).toFixed(1)}% (${fr.isolatedTotal})`
    );
  }
}

// Verify headline demo numbers right away!
const demoInflated = makeDemoCity({ inflation: 0.41, doubleCount: 0, digitManipulation: 0, seed: 7, population: 142000 });
const auditInflated = runAudit(demoInflated.monthly, demoInflated.ledger, 0.5, models);

const demoClean = makeDemoCity({ inflation: 0, doubleCount: 0, digitManipulation: 0, seed: 7, population: 142000 });
const auditClean = runAudit(demoClean.monthly, demoClean.ledger, 0.5, models);

console.log('\n=== Headline Demo Verification (seed=7, pop=142,000) ===');
console.log(
  `Clean city:    True ${(demoClean.groundTruth.trueRecyclingRate * 100).toFixed(1)}% | Reported ${(auditClean.adjusted.reportedRate * 100).toFixed(1)}% | Adjusted ${(auditClean.adjusted.medianRate * 100).toFixed(1)}% ± ${auditClean.adjusted.plusMinusPctPoints.toFixed(1)} | Risk ${auditClean.risk.score0to100} (${auditClean.risk.band})`
);
console.log(
  `Inflated 41%:  True ${(demoInflated.groundTruth.trueRecyclingRate * 100).toFixed(1)}% | Reported ${(auditInflated.adjusted.reportedRate * 100).toFixed(1)}% | Adjusted ${(auditInflated.adjusted.medianRate * 100).toFixed(1)}% ± ${auditInflated.adjusted.plusMinusPctPoints.toFixed(1)} | CI [${(auditInflated.adjusted.ciLow90 * 100).toFixed(1)}%, ${(auditInflated.adjusted.ciHigh90 * 100).toFixed(1)}%] | Risk ${auditInflated.risk.score0to100} (${auditInflated.risk.band}) | z=${auditInflated.massBalance.zScore.toFixed(2)} | Benford MAD=${auditInflated.digits.benford.mad?.toFixed(4)} | Last-digit p=${auditInflated.digits.lastDigit.pValue?.toFixed(3)}`
);
