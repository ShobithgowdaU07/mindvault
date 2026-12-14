/**
 * Backward Chaining Inference Engine.
 *
 * Classical-AI Technique: Goal-directed (top-down) backward chaining with
 * recursive sub-goal resolution, variable unification, binding propagation,
 * cycle detection, and complete proof-tree construction.
 *
 * Important architectural rule (Section 8.4 & Section 9):
 * When constructing a proof tree, base facts are grounded ONLY in `extracted`
 * facts so that even if forward chaining pre-materialized an inferred fact in
 * SQLite, backward chaining still expands the full deductive proof chain from
 * goal -> rule -> sub-goals -> base extracted facts.
 */
import type {
  EnrichedFact,
  ProofTraceNode,
  RuleRow,
  TriplePattern,
} from '../db/models.ts';
import { isVariable } from './forward_chaining.ts';

export interface BackwardStepRecord {
  step_number: number;
  rule_id: number | null;
  rule_name: string | null;
  facts_used: number[];
  fact_produced_id: number | null;
  goal: TriplePattern;
  bindings: Record<string, string>;
  status: 'matched_fact' | 'rule_applied' | 'subgoal_failed' | 'derived';
  message: string;
  depth: number;
}

export interface BackwardProofResult {
  bindings: Record<string, string>;
  resolvedTriple: {
    subject: string;
    predicate: string;
    object: string;
  };
  baseFacts: EnrichedFact[];
  proofNode: ProofTraceNode;
}

export interface BackwardChainingOutcome {
  proved: boolean;
  proofs: BackwardProofResult[];
  steps: BackwardStepRecord[];
}

function formatTriple(t: { subject: string; predicate: string; object: string }): string {
  return `(${t.subject}, ${t.predicate}, ${t.object})`;
}

function substituteGoal(
  goal: TriplePattern,
  bindings: Record<string, string>,
): TriplePattern {
  return {
    subject: isVariable(goal.subject) && bindings[goal.subject] ? bindings[goal.subject] : goal.subject,
    predicate: goal.predicate,
    object: isVariable(goal.object) && bindings[goal.object] ? bindings[goal.object] : goal.object,
  };
}

/**
 * Unify a query goal against a rule's conclusion pattern, producing variable
 * bindings for the rule's own variables (renamed with a depth suffix to avoid
 * variable capture across recursive calls) plus a mapping back to the goal's variables.
 */
function unifyGoalWithConclusion(
  goal: TriplePattern,
  conclusion: TriplePattern,
  suffix: string,
): {
  ruleBindings: Record<string, string>;
  goalVarMapping: Record<string, string>;
  scopedConditionsPrefix: string;
} | null {
  if (goal.predicate !== conclusion.predicate) return null;

  const ruleBindings: Record<string, string> = {};
  const goalVarMapping: Record<string, string> = {};

  const scopedSubj = isVariable(conclusion.subject) ? `${conclusion.subject}${suffix}` : conclusion.subject;
  const scopedObj = isVariable(conclusion.object) ? `${conclusion.object}${suffix}` : conclusion.object;

  // Subject unification
  if (!isVariable(goal.subject)) {
    if (isVariable(conclusion.subject)) {
      ruleBindings[scopedSubj] = goal.subject;
    } else if (goal.subject.toLowerCase() !== conclusion.subject.toLowerCase()) {
      return null;
    }
  } else {
    if (isVariable(conclusion.subject)) {
      goalVarMapping[goal.subject] = scopedSubj;
    } else {
      goalVarMapping[goal.subject] = conclusion.subject;
    }
  }

  // Object unification
  if (!isVariable(goal.object)) {
    if (isVariable(conclusion.object)) {
      const existing = ruleBindings[scopedObj];
      if (existing && existing.toLowerCase() !== goal.object.toLowerCase()) {
        return null;
      }
      ruleBindings[scopedObj] = goal.object;
    } else if (goal.object.toLowerCase() !== conclusion.object.toLowerCase()) {
      return null;
    }
  } else {
    if (isVariable(conclusion.object)) {
      goalVarMapping[goal.object] = scopedObj;
    } else {
      goalVarMapping[goal.object] = conclusion.object;
    }
  }

  return {
    ruleBindings,
    goalVarMapping,
    scopedConditionsPrefix: suffix,
  };
}

function scopePatternVariables(pattern: TriplePattern, suffix: string): TriplePattern {
  return {
    subject: isVariable(pattern.subject) ? `${pattern.subject}${suffix}` : pattern.subject,
    predicate: pattern.predicate,
    object: isVariable(pattern.object) ? `${pattern.object}${suffix}` : pattern.object,
  };
}

export function runBackwardChaining(
  goal: TriplePattern,
  extractedFacts: EnrichedFact[],
  allFacts: EnrichedFact[],
  rules: RuleRow[],
  maxDepth = 4,
): BackwardChainingOutcome {
  const steps: BackwardStepRecord[] = [];
  let stepCounter = 1;

  function findFactIdInDb(triple: { subject: string; predicate: string; object: string }): number | null {
    const match = allFacts.find(
      (f) =>
        f.predicate === triple.predicate &&
        f.subject_name.toLowerCase() === triple.subject.toLowerCase() &&
        f.object_name.toLowerCase() === triple.object.toLowerCase(),
    );
    return match ? match.id : null;
  }

  function proveGoal(
    currentGoal: TriplePattern,
    bindings: Record<string, string>,
    depth: number,
    visited: Set<string>,
    stopOnFirst = false,
  ): BackwardProofResult[] {
    const concreteGoal = substituteGoal(currentGoal, bindings);
    const goalKey = `${concreteGoal.subject.toLowerCase()}|${concreteGoal.predicate}|${concreteGoal.object.toLowerCase()}`;

    if (depth > maxDepth || visited.has(goalKey)) {
      return [];
    }

    const nextVisited = new Set(visited);
    nextVisited.add(goalKey);

    const results: BackwardProofResult[] = [];

    const isGroundGoal = !isVariable(concreteGoal.subject) && !isVariable(concreteGoal.object);
    const shouldStopEarly = isGroundGoal || stopOnFirst;

    // (a) Base case: check if goal matches any directly EXTRACTED fact
    for (const fact of extractedFacts) {
      if (fact.predicate !== concreteGoal.predicate) continue;

      const nextBindings = { ...bindings };
      let matched = true;

      if (isVariable(concreteGoal.subject)) {
        nextBindings[concreteGoal.subject] = fact.subject_name;
      } else if (concreteGoal.subject.toLowerCase() !== fact.subject_name.toLowerCase()) {
        matched = false;
      }

      if (matched) {
        if (isVariable(concreteGoal.object)) {
          const existing = nextBindings[concreteGoal.object];
          if (existing && existing.toLowerCase() !== fact.object_name.toLowerCase()) {
            matched = false;
          } else {
            nextBindings[concreteGoal.object] = fact.object_name;
          }
        } else if (concreteGoal.object.toLowerCase() !== fact.object_name.toLowerCase()) {
          matched = false;
        }
      }

      if (matched) {
        const currentStep = stepCounter++;
        const resolved = {
          subject: fact.subject_name,
          predicate: fact.predicate,
          object: fact.object_name,
        };
        const citation = `${fact.document_filename}${fact.page_number ? `, p.${fact.page_number}` : ''}${fact.source_sentence ? ` — "${fact.source_sentence}"` : ''}`;

        steps.push({
          step_number: currentStep,
          rule_id: null,
          rule_name: null,
          facts_used: [fact.id],
          fact_produced_id: fact.id,
          goal: concreteGoal,
          bindings: nextBindings,
          status: 'matched_fact',
          message: `Matched extracted base fact #${fact.id}: ${formatTriple(resolved)}`,
          depth,
        });

        results.push({
          bindings: nextBindings,
          resolvedTriple: resolved,
          baseFacts: [fact],
          proofNode: {
            step_number: currentStep,
            chaining_type: 'backward',
            goal: formatTriple(concreteGoal),
            status: 'base_fact',
            rule_name: null,
            rule_description: null,
            bindings: nextBindings,
            fact_id: fact.id,
            fact_triple: formatTriple(resolved),
            source_citation: citation,
            children: [],
          },
        });

        if (shouldStopEarly) {
          return results;
        }
      }
    }

    // (b) Recursive case: try rules whose conclusion unifies with concreteGoal
    if (depth < maxDepth) {
      for (const rule of rules) {
        if (shouldStopEarly && results.length > 0) break;

        const suffix = `_d${depth}_r${rule.id}_${stepCounter}`;
        const unified = unifyGoalWithConclusion(concreteGoal, rule.conclusion_pattern, suffix);
        if (!unified) continue;

        const scopedConditions = rule.condition_pattern.map((c) =>
          scopePatternVariables(c, suffix),
        );

        const beforeRuleLen = steps.length;
        const beforeRuleCounter = stepCounter;

        const ruleEntryStep = stepCounter++;
        steps.push({
          step_number: ruleEntryStep,
          rule_id: rule.id,
          rule_name: rule.name,
          facts_used: [],
          fact_produced_id: null,
          goal: concreteGoal,
          bindings: unified.ruleBindings,
          status: 'rule_applied',
          message: `Trying rule "${rule.name}" for goal ${formatTriple(concreteGoal)}`,
          depth,
        });

        // Prove all sub-goals in conjunction, threading variable bindings
        const subGoalChains = proveConjunction(
          scopedConditions,
          0,
          unified.ruleBindings,
          depth + 1,
          nextVisited,
          shouldStopEarly,
        );

        let producedForRule = 0;

        for (const chain of subGoalChains) {
          const finalGoalBindings: Record<string, string> = { ...bindings };
          for (const [gVar, mapped] of Object.entries(unified.goalVarMapping)) {
            finalGoalBindings[gVar] = mapped.startsWith('?')
              ? chain.bindings[mapped] || mapped
              : mapped;
          }

          const finalSubj = isVariable(concreteGoal.subject)
            ? finalGoalBindings[concreteGoal.subject]
            : concreteGoal.subject;
          const finalObj = isVariable(concreteGoal.object)
            ? finalGoalBindings[concreteGoal.object]
            : concreteGoal.object;

          if (!finalSubj || !finalObj) continue;
          if (finalSubj.toLowerCase() === finalObj.toLowerCase()) continue;

          const resolved = {
            subject: finalSubj,
            predicate: concreteGoal.predicate,
            object: finalObj,
          };

          const existingFactId = findFactIdInDb(resolved);
          const derivedStep = stepCounter++;
          const baseIds = Array.from(new Set(chain.baseFacts.map((f) => f.id)));

          steps.push({
            step_number: derivedStep,
            rule_id: rule.id,
            rule_name: rule.name,
            facts_used: baseIds,
            fact_produced_id: existingFactId,
            goal: resolved,
            bindings: finalGoalBindings,
            status: 'derived',
            message: `Proved ${formatTriple(resolved)} via rule "${rule.name}"`,
            depth,
          });

          results.push({
            bindings: finalGoalBindings,
            resolvedTriple: resolved,
            baseFacts: chain.baseFacts,
            proofNode: {
              step_number: derivedStep,
              chaining_type: 'backward',
              goal: formatTriple(concreteGoal),
              status: 'inferred_by_rule',
              rule_name: rule.name,
              rule_description: rule.description,
              bindings: finalGoalBindings,
              fact_id: existingFactId,
              fact_triple: formatTriple(resolved),
              source_citation: null,
              children: chain.childNodes,
            },
          });
          producedForRule += 1;

          if (shouldStopEarly) {
            return results;
          }
        }

        // Prune dead-end speculative steps if this rule branch produced no valid derivation
        if (producedForRule === 0) {
          steps.length = beforeRuleLen;
          stepCounter = beforeRuleCounter;
        }
      }
    }

    return results;
  }

  function proveConjunction(
    conditions: TriplePattern[],
    index: number,
    bindings: Record<string, string>,
    depth: number,
    visited: Set<string>,
    stopOnFirst = false,
  ): {
    bindings: Record<string, string>;
    baseFacts: EnrichedFact[];
    childNodes: ProofTraceNode[];
  }[] {
    if (index >= conditions.length) {
      return [{ bindings, baseFacts: [], childNodes: [] }];
    }

    const head = conditions[index];
    const isLastCondition = index === conditions.length - 1;
    const headConcrete = substituteGoal(head, bindings);
    const headIsGround =
      !isVariable(headConcrete.subject) && !isVariable(headConcrete.object);

    const headProofs = proveGoal(
      head,
      bindings,
      depth,
      visited,
      stopOnFirst && (isLastCondition || headIsGround),
    );
    const combined: {
      bindings: Record<string, string>;
      baseFacts: EnrichedFact[];
      childNodes: ProofTraceNode[];
    }[] = [];

    for (const hp of headProofs) {
      const tailChains = proveConjunction(
        conditions,
        index + 1,
        hp.bindings,
        depth,
        visited,
        stopOnFirst,
      );
      for (const tc of tailChains) {
        combined.push({
          bindings: tc.bindings,
          baseFacts: [...hp.baseFacts, ...tc.baseFacts],
          childNodes: [hp.proofNode, ...tc.childNodes],
        });
        if (stopOnFirst) {
          return combined;
        }
      }
    }

    return combined;
  }

  const rawProofs = proveGoal(goal, {}, 0, new Set(), false);

  // Deduplicate identical resolved triples, preferring shorter/cleaner proofs
  const seenTriples = new Set<string>();
  const uniqueProofs: BackwardProofResult[] = [];
  for (const p of rawProofs) {
    const key = `${p.resolvedTriple.subject.toLowerCase()}|${p.resolvedTriple.predicate}|${p.resolvedTriple.object.toLowerCase()}`;
    if (!seenTriples.has(key)) {
      seenTriples.add(key);
      uniqueProofs.push(p);
    }
  }

  return {
    proved: uniqueProofs.length > 0,
    proofs: uniqueProofs,
    steps,
  };
}
