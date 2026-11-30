import test from "node:test";
import assert from "node:assert/strict";
import { INTERVIEW_STYLE_KEYS, INTERVIEW_STYLES, buildStyleGuidance, isValidInterviewStyle, normalizeInterviewStyle } from "../lib/interview-style-policy.mjs";

test("every style changes the instructions given to the model", () => {
  const instructions = INTERVIEW_STYLE_KEYS.map(buildStyleGuidance);
  assert.equal(new Set(instructions).size, INTERVIEW_STYLE_KEYS.length);
  for (const key of INTERVIEW_STYLE_KEYS) assert.ok(INTERVIEW_STYLES[key].label && INTERVIEW_STYLES[key].description);
});

test("unknown or inherited style names fall back to professional", () => {
  for (const value of [undefined, null, 5, "", "angry", "__proto__", "toString", "constructor"]) {
    assert.equal(normalizeInterviewStyle(value), "professional");
    assert.equal(isValidInterviewStyle(value), false);
  }
  assert.equal(isValidInterviewStyle("pressure"), true);
});

test("pressure and skeptical styles stay respectful", () => {
  assert.match(buildStyleGuidance("pressure"), /professional and respectful/i);
  assert.match(buildStyleGuidance("skeptical"), /never the person/i);
});
