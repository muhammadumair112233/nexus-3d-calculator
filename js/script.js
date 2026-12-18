"use strict";

/* ==========================================================================
   NEXUS 3D Calculator: script.js

   How it is organised:
     1. Settings and state      what the calculator remembers
     2. Token helpers
     3. Input handlers          one function per kind of key
     4. Calculation engine      a small parser: no eval()
     5. Formatting              numbers and expressions as nice text
     6. History                 saved in localStorage
     7. Rendering               draws the state on the screen
     8. Copy result
     9. Theme and scientific mode
    10. Keys: mouse, touch and keyboard
    11. Background universe     floating 3D symbols and particles
    12. Pointer effects         mouse parallax and 3D tilt
    13. Start

   The big idea: the expression is stored as a list of "tokens".
     2 × (3 + 4)²   is stored as   ["2", "×", "(", "3", "+", "4", ")", "²"]
   The input handlers only ever build sensible lists, and the engine turns
   a list into a number.
   ========================================================================== */


/* ----- 1. Settings and state ----- */

const BINARY_OPERATORS = ["+", "−", "×", "÷", "^"]; // go BETWEEN two values: 2 + 3
const POSTFIX_OPERATORS = ["²", "³", "!"];          // go AFTER a value: 5², 2³, 5!

// Functions go BEFORE a value. √ and ∛ are written like √9; all the others
// open a bracket straight away: sin(30), log(100). "abs" is shown as |x|.
const ROOT_FUNCTIONS = ["√", "∛"];
const TRIG_FUNCTIONS = ["sin", "cos", "tan"];
const INVERSE_TRIG_FUNCTIONS = ["sin⁻¹", "cos⁻¹", "tan⁻¹"];
const FUNCTIONS = [
  ...ROOT_FUNCTIONS, "log", "ln", "abs", ...TRIG_FUNCTIONS, ...INVERSE_TRIG_FUNCTIONS,
];
const CONSTANTS = { π: Math.PI, e: Math.E };

// The two angle units for sin, cos, tan and their inverses.
const ANGLE_UNITS = {
  deg: { label: "DEG", name: "degrees", toRadians: Math.PI / 180 },
  rad: { label: "RAD", name: "radians", toRadians: 1 },
};

// 170! is the largest factorial a JavaScript number can hold (about 7e306).
const MAX_FACTORIAL = 170;

// A JavaScript number can only hold about 15–17 exact digits.
const MAX_DIGITS = 15;

// Results are rounded to this many significant digits. That hides the tiny
// errors computers make with decimals (0.1 + 0.2 = 0.30000000000000004).
const RESULT_PRECISION = 12;

const HISTORY_LIMIT = 30;

// Names under which settings are saved in the browser (localStorage).
const STORAGE_KEYS = {
  history: "nexus.history",
  theme: "nexus.theme",
  scientific: "nexus.scientific",
  angle: "nexus.angle",
};

const state = {
  angleUnit: "deg",      // "deg" or "rad": how sin, cos and tan read angles
  tokens: [],            // the expression being typed
  lastEquation: "",      // shown small above the result, e.g. "12 + 3 ="
  justEvaluated: false,  // true right after "=", so the next digit starts fresh
  error: "",             // a message such as "Cannot divide by zero"
  history: [],           // [{ expression: "2 + 3", result: "5" }, ...] newest first
};

/** An error that is safe to show to the user (unlike a bug in our code). */
class CalculatorError extends Error {}

const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");


/* ----- 2. Token helpers ----- */

// Numbers are stored as text, so "5." and "0.50" keep what you typed.
const isNumber = (token) => typeof token === "string" && /^-?[\d.]/.test(token);
const isConstant = (token) => typeof token === "string" && /^-?[πe]$/.test(token);
const isValue = (token) => isNumber(token) || isConstant(token);
const isBinaryOperator = (token) => BINARY_OPERATORS.includes(token);
const isPostfix = (token) => POSTFIX_OPERATORS.includes(token);
const isFunction = (token) => FUNCTIONS.includes(token);
/** sin, log, |x| and the rest open a bracket; √ and ∛ do not. */
const opensBracket = (name) => isFunction(name) && !ROOT_FUNCTIONS.includes(name);

const lastToken = () => state.tokens[state.tokens.length - 1];
const setLastToken = (value) => { state.tokens[state.tokens.length - 1] = value; };
const countDigits = (text) => text.replace(/\D/g, "").length;

/** True when the expression ends in something finished: 5, π, ")", "²" or "!". */
function endsWithValue(tokens = state.tokens) {
  const last = tokens[tokens.length - 1];
  return isValue(last) || last === ")" || isPostfix(last);
}

/** How many "(" are still waiting for their ")". */
function countOpenBrackets(tokens = state.tokens) {
  let open = 0;
  for (const token of tokens) {
    if (token === "(") open += 1;
    if (token === ")") open -= 1;
  }
  return open;
}

/** Clears the calculation. History is kept on purpose. */
function resetState() {
  state.tokens = [];
  state.lastEquation = "";
  state.justEvaluated = false;
  state.error = "";
}

/** After "=", typing a new number should begin a new calculation. */
function startFreshIfEvaluated() {
  if (state.justEvaluated) resetState();
}

/** Operators, x² and 1/x CONTINUE from a result instead of replacing it. */
function continueFromResult() {
  state.justEvaluated = false;
  state.lastEquation = "";
}

/** Before a new value: after 2, π, ")" or "²" we add "×", so 2π means 2 × π. */
function prepareForNewValue() {
  startFreshIfEvaluated();
  if (endsWithValue()) state.tokens.push("×");
}

/** "5." is unfinished: tidy it to "5" before an operator or bracket. */
function tidyLastNumber() {
  const last = lastToken();
  if (isNumber(last) && last.endsWith(".")) setLastToken(last.slice(0, -1));
}


/* ----- 3. Input handlers -----
   Each handler only allows changes that keep the expression sensible.
   This is "preventing invalid expressions": the user simply cannot type
   things like "5 + × 3", "1.2.3" or ")(". */

function inputDigit(digit) {
  startFreshIfEvaluated();
  const current = lastToken();

  if (!isNumber(current)) {
    prepareForNewValue(); // ")" then 5 gives ") × 5"
    state.tokens.push(digit);
    return;
  }

  if (current.includes("e")) return;              // never type into 1e+21
  if (countDigits(current) >= MAX_DIGITS) return; // too long to stay exact

  if (current === "0") setLastToken(digit);              // "0" then 5 -> "5"
  else if (current === "-0") setLastToken("-" + digit);  // "-0" then 5 -> "-5"
  else setLastToken(current + digit);
}

function inputDecimal() {
  startFreshIfEvaluated();
  const current = lastToken();

  if (!isNumber(current)) {
    prepareForNewValue();
    state.tokens.push("0."); // "." on its own becomes "0."
    return;
  }

  // One point per number. "e" appears in very large results like 1e+21.
  if (current.includes(".") || current.includes("e")) return;
  setLastToken(current + ".");
}

function inputOperator(operator) {
  const last = lastToken();
  // Nothing to operate on yet, or "(×" / "√+" which make no sense
  if (last === undefined || last === "(" || isFunction(last)) return;

  // After "=", the result becomes the first number of the new calculation.
  continueFromResult();

  if (isBinaryOperator(last)) {
    setLastToken(operator); // changed your mind: "5 +" then × gives "5 ×"
    return;
  }

  tidyLastNumber();
  state.tokens.push(operator);
}

function inputOpenBracket() {
  prepareForNewValue(); // 2 then "(" gives "2 × ("
  state.tokens.push("(");
}

function inputCloseBracket() {
  // Only close a bracket that is open, and never an empty one: "()".
  if (state.justEvaluated || countOpenBrackets() === 0 || !endsWithValue()) return;
  tidyLastNumber();
  state.tokens.push(")");
}

/** x², x³ and x!: they act on the value just before them. */
function inputPostfix(symbol) {
  if (!endsWithValue()) return;
  // "5!!" would look like the (different) double factorial: not allowed.
  if (symbol === "!" && lastToken() === "!") return;
  continueFromResult();
  tidyLastNumber();
  state.tokens.push(symbol);
}

/** √, ∛, sin, log, |x| and the others. On a result they wrap it:
    81 then √ gives √81, and 30 then sin gives sin(30). */
function inputFunction(name) {
  if (state.justEvaluated) {
    const result = lastToken();
    resetState();
    state.tokens = opensBracket(name) ? [name, "(", result, ")"] : [name, result];
    return;
  }

  prepareForNewValue();
  state.tokens.push(name);
  if (opensBracket(name)) state.tokens.push("(");
}

function inputConstant(name) {
  prepareForNewValue(); // 2 then π gives "2 × π"
  state.tokens.push(name);
}

/** 1/x is written as "^ -1" (x to the power −1), so it works on anything:
    a number, a bracket group, even a result. */
function inputReciprocal() {
  if (!endsWithValue()) return;
  continueFromResult();
  tidyLastNumber();

  const count = state.tokens.length;
  if (state.tokens[count - 2] === "^" && state.tokens[count - 1] === "-1") {
    state.tokens.length = count - 2; // 1/x twice gives x back
    return;
  }
  state.tokens.push("^", "-1");
}

function deleteLast() {
  // A finished result is not edited; DEL clears it instead.
  if (state.justEvaluated) {
    resetState();
    return;
  }

  const last = lastToken();
  if (last === undefined) return;

  // Numbers lose one character at a time ("123" -> "12")...
  if (isNumber(last) && !last.includes("e")) {
    const shorter = last.slice(0, -1);
    if (shorter === "" || shorter === "-") state.tokens.pop();
    else setLastToken(shorter);
    return;
  }

  // ...everything else goes as a whole.
  state.tokens.pop();

  // "sin(", "log(" and "|" were typed with one key, so they go together.
  if (last === "(" && opensBracket(lastToken())) {
    state.tokens.pop();
  }
}

function toggleSign() {
  const last = lastToken();

  if (isValue(last)) {
    setLastToken(last.startsWith("-") ? last.slice(1) : "-" + last);
    // A changed result no longer matches the old equation line above it.
    state.lastEquation = "";
    return;
  }

  // A finished group like (2 + 3), 4² or 5!: use "−" in front of it instead.
  if (last === ")" || isPostfix(last)) return;

  // No number yet: start a negative one. Typing 5 next gives -5.
  state.tokens.push("-0");
}

/* Percent works like on a phone calculator:
     50 × 10 %   ->  50 × 0.1         (10% as a number)
     200 + 10 %  ->  200 + 20         (10% OF 200, so the answer is 220) */
function inputPercent() {
  const last = lastToken();
  if (!isNumber(last)) return;

  const index = state.tokens.length - 1;
  const value = Number(last);
  const operatorBefore = state.tokens[index - 1];

  let percentValue;
  if (operatorBefore === "+" || operatorBefore === "−") {
    const base = evaluateTokens(leftOperand(index - 1));
    percentValue = (base * value) / 100;
  } else {
    percentValue = value / 100;
  }

  setLastToken(numberToToken(roundResult(percentValue)));
  state.lastEquation = "";
}

/** The part of the expression that the operator at operatorIndex works on,
    staying inside the current bracket: in "5 × (200 + 10%" that is "200". */
function leftOperand(operatorIndex) {
  let depth = 0;
  let start = 0;
  for (let i = operatorIndex - 1; i >= 0; i -= 1) {
    const token = state.tokens[i];
    if (token === ")") depth += 1;
    if (token === "(") {
      if (depth === 0) { start = i + 1; break; }
      depth -= 1;
    }
  }
  return state.tokens.slice(start, operatorIndex);
}

function calculate() {
  if (state.justEvaluated) return;

  const tokens = completeExpression(state.tokens);
  if (tokens.length === 0) return;

  const result = evaluateTokens(tokens);
  const equation = formatExpression(tokens);

  state.lastEquation = equation + " =";
  state.tokens = [numberToToken(result)];
  state.justEvaluated = true;

  // sin(30) means something different in DEG and RAD, so history notes it.
  const usesAngles = tokens.some(
    (token) => TRIG_FUNCTIONS.includes(token) || INVERSE_TRIG_FUNCTIONS.includes(token)
  );
  addToHistory(equation, state.tokens[0], { angle: usesAngles ? state.angleUnit : null });
}

/** Makes an unfinished expression complete, the way people mean it:
      "5 +"      ->  "5"           (a dangling operator is dropped)
      "(2 + 3"   ->  "(2 + 3)"     (open brackets are closed)          */
function completeExpression(tokens) {
  const complete = tokens.map((token) =>
    isNumber(token) && token.endsWith(".") ? token.slice(0, -1) : token
  );

  const isUnfinished = (token) =>
    isBinaryOperator(token) || token === "(" || isFunction(token);
  while (complete.length > 0 && isUnfinished(complete[complete.length - 1])) {
    complete.pop();
  }

  for (let open = countOpenBrackets(complete); open > 0; open -= 1) {
    complete.push(")");
  }
  return complete;
}


/* ----- 4. Calculation engine (no eval!) -----
   eval() would run ANY text as JavaScript code, which is unsafe and hard
   to control. Instead we read the tokens with a "recursive descent parser":
   one small function per level of precedence. Each level first asks the
   STRONGER level for its values, which is what makes × happen before +.

     parseSum       + −             weakest: done last
     parseProduct   × ÷
     parsePower     ^               2^3^2 = 2^(3^2), right to left
     parsePostfix   ²  ³  !
     parseValue     5  π  ( )  √ ∛ sin log |x| ...   strongest: done first

   Example: 2 + 3 × 4
     parseSum asks parseProduct for a value  -> 2
     sees "+", asks parseProduct again       -> parseProduct reads 3 × 4 = 12
     2 + 12 = 14                                                           */
function evaluateTokens(tokens) {
  if (tokens.length === 0) return 0;
  let position = 0;
  const peek = () => tokens[position];
  const next = () => tokens[position++];

  function parseSum() {
    let total = parseProduct();
    while (peek() === "+" || peek() === "−") {
      const operator = next();
      const right = parseProduct();
      total = addPrecisely(total, operator === "+" ? right : -right);
    }
    return total;
  }

  function parseProduct() {
    let total = parsePower();
    while (peek() === "×" || peek() === "÷") {
      const operator = next();
      const right = parsePower();
      if (operator === "×") {
        total *= right;
      } else {
        if (right === 0) throw new CalculatorError("Can't divide by zero");
        total /= right;
      }
    }
    return total;
  }

  function parsePower() {
    const base = parsePostfix();
    if (peek() !== "^") return base;
    next();
    return power(base, parsePower()); // calls itself: right to left
  }

  function parsePostfix() {
    let value = parseValue();
    while (isPostfix(peek())) {
      const symbol = next();
      if (symbol === "²") value *= value;
      else if (symbol === "³") value = value * value * value;
      else value = factorial(value);
    }
    return value;
  }

  function parseValue() {
    const token = next();
    if (token === undefined) throw new CalculatorError("The expression is incomplete");

    if (isNumber(token)) return Number(token);

    if (isConstant(token)) {
      const value = CONSTANTS[token.replace("-", "")];
      return token.startsWith("-") ? -value : value;
    }

    if (token === "(") {
      const value = parseSum(); // a whole new expression inside the brackets
      if (next() !== ")") throw new CalculatorError("The brackets don't match");
      return value;
    }

    if (isFunction(token)) return applyFunction(token, parseValue());

    throw new CalculatorError("That expression isn't valid");
  }

  const result = parseSum();
  if (position < tokens.length) throw new CalculatorError("That expression isn't valid");
  return roundResult(result);
}

function power(base, exponent) {
  if (base === 0 && exponent < 0) throw new CalculatorError("Can't divide by zero");
  const result = base ** exponent;
  // (−8)^0.5 has no real answer: JavaScript gives NaN ("not a number")
  if (Number.isNaN(result)) throw new CalculatorError("No real answer for this power");
  return result;
}

/** Every prefix function. Each checks its "domain" (the inputs it accepts)
    first, so the user sees a clear message instead of NaN or Infinity. */
function applyFunction(name, value) {
  switch (name) {
    case "√":
      if (value < 0) throw new CalculatorError("√ needs a number of 0 or more");
      return Math.sqrt(value);
    case "∛":
      return Math.cbrt(value); // fine for negatives: ∛−8 = −2
    case "log":
    case "ln":
      if (value <= 0) throw new CalculatorError(`${name} needs a number above 0`);
      return name === "log" ? Math.log10(value) : Math.log(value);
    case "abs":
      return Math.abs(value);
    case "sin":
    case "cos":
    case "tan":
      return trigonometry(name, value);
    default:
      return inverseTrigonometry(name, value);
  }
}

/** n! = 1 × 2 × 3 × ... × n, only for whole numbers 0, 1, 2, ...
    A tiny tolerance accepts results like 3.0000000000000004, which are
    whole numbers that picked up a binary rounding error on the way. */
function factorial(value) {
  const whole = Math.round(value);
  if (value < 0 || Math.abs(value - whole) > 1e-9) {
    throw new CalculatorError("x! needs a whole number: 0, 1, 2, ...");
  }
  if (whole > MAX_FACTORIAL) throw new CalculatorError("The result is too large");

  let result = 1;
  for (let n = 2; n <= whole; n += 1) result *= n;
  return result;
}

/* sin, cos and tan.
   JavaScript's Math.sin works in RADIANS (a full turn is 2π), so in DEG
   mode we convert first: radians = degrees × π / 180.

   The catch: π cannot be stored exactly in binary, so Math.cos(90° in
   radians) gives 0.0000000000000000612 instead of 0, and tan(90°) gives a
   huge number instead of "undefined". So:
     - in DEG mode, whole multiples of 90° get their exact textbook answer
     - in RAD mode, an answer that is only rounding noise counts as 0 */
const EXACT_QUARTER_TURNS = {
  //     0°   90°   180°  270°
  sin: [0,   1,    0,    -1],
  cos: [1,   0,    -1,   0],
  tan: [0,   null, 0,    null], // null: tan is undefined there
};

function trigonometry(name, angle) {
  if (state.angleUnit === "deg") {
    const turn = ((angle % 360) + 360) % 360; // e.g. −90° and 450° become 270° and 90°
    if (turn % 90 === 0) {
      const exact = EXACT_QUARTER_TURNS[name][turn / 90];
      if (exact === null) {
        throw new CalculatorError(`tan(${formatNumberToken(numberToToken(angle))}°) is undefined`);
      }
      return exact;
    }
  }

  const radians = angle * ANGLE_UNITS[state.angleUnit].toRadians;
  if (name === "tan" && isRoundingNoise(Math.cos(radians), radians)) {
    throw new CalculatorError("tan is undefined at this angle"); // tan(π/2)
  }

  const result = Math[name](radians);
  return isRoundingNoise(result, radians) ? 0 : result;
}

/** True for a value that should be 0, like sin(π) = 1.2e-16.
    Only for angles of 1 radian or more: there, sin and cos cannot be that
    small unless the true answer is 0. Tiny angles keep tiny answers. */
function isRoundingNoise(value, radians) {
  const size = Math.abs(radians);
  return size >= 1 && Math.abs(value) < 1e-12 * size;
}

/** sin⁻¹, cos⁻¹ and tan⁻¹ answer with an ANGLE, in the selected unit. */
function inverseTrigonometry(name, value) {
  if (name !== "tan⁻¹" && (value < -1 || value > 1)) {
    // sin and cos only ever give answers from −1 to 1
    throw new CalculatorError(`${name} needs a number from −1 to 1`);
  }
  const radians =
    name === "sin⁻¹" ? Math.asin(value) :
    name === "cos⁻¹" ? Math.acos(value) :
    Math.atan(value);
  return radians / ANGLE_UNITS[state.angleUnit].toRadians;
}

/* Computers store decimals in binary, so 0.1 + 0.2 - 0.3 gives
   0.0000000000000000555 instead of 0. Rounding the RESULT cannot fix that:
   the error is the whole result. So we round each addition by the size of
   the numbers going IN: with 0.3 involved, digits beyond the 15th
   significant digit are noise and get dropped. */
function addPrecisely(a, b) {
  const sum = a + b;
  const largest = Math.max(Math.abs(a), Math.abs(b));
  if (largest === 0 || !Number.isFinite(sum)) return sum;

  const SAFE_DIGITS = 15;
  const decimals = SAFE_DIGITS - 1 - Math.floor(Math.log10(largest));
  if (decimals < 0 || decimals > 100) return sum; // toFixed only allows 0–100
  return Number(sum.toFixed(decimals));
}

function roundResult(value) {
  if (!Number.isFinite(value)) throw new CalculatorError("The result is too large");
  const rounded = Number.parseFloat(value.toPrecision(RESULT_PRECISION));
  return rounded === 0 ? 0 : rounded; // turns -0 into 0
}

/** Stores a number as a token. Very large or tiny numbers use e-notation. */
function numberToToken(value) {
  const size = Math.abs(value);
  if (size >= 1e15 || (size > 0 && size < 1e-9)) return value.toExponential();
  return String(value);
}


/* ----- 5. Formatting ----- */

/** "-1234.50" -> "−1,234.50". Keeps a trailing "." or "0" while typing. */
function formatNumberToken(token) {
  const isNegative = token.startsWith("-");
  const sign = isNegative ? "−" : "";
  // Only remove a LEADING minus; 1e-11 has a minus we must keep.
  const unsigned = isNegative ? token.slice(1) : token;

  if (unsigned.includes("e")) {
    // 1.5e+21 -> 1.5e21 (shorter and easier to read)
    return sign + unsigned.replace("e+", "e");
  }

  const [whole, decimals] = unsigned.split(".");
  // Put a comma every 3 digits, counted from the right.
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return sign + grouped + (decimals !== undefined ? "." + decimals : "");
}

function formatToken(token, index, tokens) {
  if (isValue(token)) {
    const text = isNumber(token) ? formatNumberToken(token) : token.replace("-", "−");
    // (−3)² is 9, but "−3²" would look like −9: show the brackets.
    const next = tokens[index + 1];
    const needsBrackets = token.startsWith("-") && (isPostfix(next) || next === "^");
    return needsBrackets ? `(${text})` : text;
  }
  if (token === "^") return "^";
  if (isBinaryOperator(token)) return ` ${token} `;
  return token; // ( ) ² ³ ! √ ∛ sin log ...
}

/** Absolute value is stored as abs( ... ) but shown the math way: |−5|.
    A stack remembers, for every open bracket, whether it belongs to abs,
    so the matching ")" can be drawn as "|" too. */
function formatExpression(tokens) {
  const bracketIsAbs = [];
  return tokens
    .map((token, index) => {
      if (token === "abs") return "";
      if (token === "(") {
        const isAbs = tokens[index - 1] === "abs";
        bracketIsAbs.push(isAbs);
        return isAbs ? "|" : "(";
      }
      if (token === ")") return bracketIsAbs.pop() ? "|" : ")";
      return formatToken(token, index, tokens);
    })
    .join("")
    .trim();
}


/* ----- 6. History -----
   localStorage keeps text in the browser, even after it is closed.
   Reading or writing it can fail (private mode, storage full, a blocked
   site), so every access is wrapped in try/catch: the calculator must keep
   working even when saving does not. */

function readSetting(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSetting(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not saved, but this visit still works normally.
  }
}

/* Every history entry is saved like this:
     {
       id:         "lq2x8k-3-a9f1"   a unique name, to delete exactly this one
       expression: "sin(30)"          as it was shown
       result:     "0.5"              the plain number, as text
       time:       1797503602042      when: milliseconds since 1 Jan 1970
       angle:      "deg"              "deg"/"rad" if it used trig, else null
     }
   Older versions saved only expression and result. loadHistory() fills
   in the rest, so history saved before this upgrade still works. */

const historyView = {
  query: "", // what is typed in the search box
};

let idCounter = 0;
function createId() {
  idCounter += 1;
  return `${Date.now().toString(36)}-${idCounter}-${Math.random().toString(36).slice(2, 6)}`;
}

function loadHistory() {
  try {
    const saved = JSON.parse(readSetting(STORAGE_KEYS.history) ?? "[]");
    if (!Array.isArray(saved)) return [];
    // Saved data could be old or edited by hand: keep only valid entries,
    // and rebuild each one from known fields only.
    return saved
      .filter((entry) => typeof entry?.expression === "string" && isNumber(entry?.result))
      .slice(0, HISTORY_LIMIT)
      .map((entry) => ({
        id: typeof entry.id === "string" ? entry.id : createId(),
        expression: entry.expression,
        result: entry.result,
        time: Number.isFinite(entry.time) ? entry.time : null,
        angle: entry.angle === "deg" || entry.angle === "rad" ? entry.angle : null,
      }));
  } catch {
    return []; // not valid JSON
  }
}

function saveHistory() {
  writeSetting(STORAGE_KEYS.history, JSON.stringify(state.history));
}

function addToHistory(expression, result, { angle = null } = {}) {
  state.history.unshift({ id: createId(), expression, result, time: Date.now(), angle });
  state.history.length = Math.min(state.history.length, HISTORY_LIMIT);
  saveHistory();
  renderHistory({ animateNewest: true });
}

const findEntry = (id) => state.history.find((entry) => entry.id === id);

/** Clicking a card restores that calculation: its equation and result. */
function useHistoryEntry(id) {
  const entry = findEntry(id);
  if (!entry) return;
  resetState();
  state.tokens = [entry.result];
  state.lastEquation = entry.expression + " =";
  state.justEvaluated = true;
  render();
  playResultAnimation();

  const card = elements.historyList.querySelector(`.history__item[data-id="${CSS.escape(id)}"]`);
  if (card) restartAnimation(card, "is-restored");

  // On phones the history is BELOW the calculator: bring the display into view.
  const box = elements.display.getBoundingClientRect();
  if (box.top < 0 || box.bottom > window.innerHeight) {
    elements.display.scrollIntoView({
      behavior: prefersReducedMotion.matches ? "auto" : "smooth",
      block: "center",
    });
  }
}

/** Deletes one entry. Its card first shrinks away, then the list redraws. */
function deleteHistoryEntry(id) {
  const index = state.history.findIndex((entry) => entry.id === id);
  if (index === -1) return;

  const [removed] = state.history.splice(index, 1);
  saveHistory();
  announce(`Deleted ${removed.expression} = ${formatNumberToken(removed.result)}`);

  const item = elements.historyList.querySelector(`li[data-id="${CSS.escape(id)}"]`);
  // Was the keyboard on this card? Then keep it in the list afterwards.
  const hadFocus = Boolean(item?.contains(document.activeElement));
  const position = item ? [...elements.historyList.children].indexOf(item) : 0;

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    renderHistory();
    if (hadFocus) focusCardAt(position);
  };

  if (!item || prefersReducedMotion.matches) {
    finish();
    return;
  }
  item.classList.add("is-removing");
  item.addEventListener("animationend", finish, { once: true });
  setTimeout(finish, 500); // in case the animation never runs
}

/** After a delete, the keyboard moves to the card that took its place. */
function focusCardAt(position) {
  const cards = elements.historyList.querySelectorAll(".history__item");
  const card = cards[Math.min(position, cards.length - 1)];
  (card ?? elements.historySearch).focus?.();
}

/* ---- Clear all, with a confirmation step ---- */

function openClearConfirm() {
  if (state.history.length === 0) return;
  closeExportMenu();
  const count = state.history.length;
  elements.clearConfirmText.textContent =
    `Delete all ${count} ${count === 1 ? "calculation" : "calculations"}?`;
  elements.clearConfirm.hidden = false;
  elements.clearHistoryButton.setAttribute("aria-expanded", "true");
  elements.clearCancel.focus(); // the SAFE choice gets the focus
}

function closeClearConfirm({ returnFocus = false } = {}) {
  if (elements.clearConfirm.hidden) return false;
  elements.clearConfirm.hidden = true;
  elements.clearHistoryButton.setAttribute("aria-expanded", "false");
  if (returnFocus) elements.clearHistoryButton.focus();
  return true;
}

function clearHistory() {
  state.history = [];
  saveHistory();
  closeClearConfirm();
  setSearch("");
  renderHistory();
  announce("History cleared");
  // The clear button is now disabled, so keyboard focus goes to the panel
  document.getElementById("history").focus({ preventScroll: true });
}

/* ---- Search ----
   "1234" should find "1,234.5", and "-5" should find "−5" (the display
   uses the real minus sign). So both sides are "normalised" first:
   lower case, no spaces, no thousands commas, one kind of minus. */

const normaliseForSearch = (text) =>
  text.toLowerCase().replace(/[\s,]/g, "").replace(/−/g, "-");

function matchesSearch(entry, query) {
  if (!query) return true;
  return [entry.expression, entry.result, formatNumberToken(entry.result)]
    .some((field) => normaliseForSearch(field).includes(query));
}

function visibleHistory() {
  const query = normaliseForSearch(historyView.query);
  return state.history.filter((entry) => matchesSearch(entry, query));
}

function setSearch(text) {
  historyView.query = text;
  if (elements.historySearch.value !== text) elements.historySearch.value = text;
}

/* ---- Dates and times ----
   Intl.DateTimeFormat writes dates the way the visitor's language and
   country expect ("17 Dec" or "Dec 17", 14:32 or 2:32 PM). */

const formats = {
  // "numeric", not "2-digit": "2:52 PM" or "14:52", never "02:52 PM"
  time: new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }),
  day: new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" }),
  dayWithYear: new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" }),
  full: new Intl.DateTimeFormat(undefined, { dateStyle: "full", timeStyle: "medium" }),
};

/** "Today, 14:32", "Yesterday, 09:10" or "12 Dec, 18:05". */
function formatWhen(time, now = new Date()) {
  const date = new Date(time);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);

  let day;
  if (date >= startOfToday) day = "Today";
  else if (date >= startOfYesterday) day = "Yesterday";
  else if (date.getFullYear() === now.getFullYear()) day = formats.day.format(date);
  else day = formats.dayWithYear.format(date);

  return `${day}, ${formats.time.format(date)}`;
}

/* ---- Export ----
   The file is made in the browser (a "Blob") and downloaded through a
   temporary link. Nothing is uploaded anywhere. */

const pad = (number) => String(number).padStart(2, "0");
const localDate = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const localTime = (date) => `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;

/** One CSV cell: always in quotes, with inner quotes doubled.
    A cell starting with = + - or @ can run as a FORMULA when a spreadsheet
    opens the file ("CSV injection"), so such text gets a ' in front.
    Plain numbers like -5 are safe and stay numbers. */
function csvCell(value) {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text) && !/^-?\d/.test(text)) text = "'" + text;
  return `"${text.replace(/"/g, '""')}"`;
}

function historyToCsv(entries) {
  const rows = [["Date", "Time", "Expression", "Result", "Angle unit"]];
  for (const entry of entries) {
    const date = entry.time === null ? null : new Date(entry.time);
    rows.push([
      date ? localDate(date) : "",
      date ? localTime(date) : "",
      entry.expression,
      entry.result,
      entry.angle ? ANGLE_UNITS[entry.angle].label : "",
    ]);
  }
  // ﻿ (a "byte order mark") tells Excel the file is UTF-8, so
  // symbols like × ÷ √ π show correctly. \r\n is the standard CSV line end.
  return "﻿" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

function historyToText(entries, exportedAt) {
  const lines = [
    "NEXUS 3D Calculator - History",
    `Exported: ${formats.full.format(exportedAt)}`,
    `Calculations: ${entries.length}`,
    "",
  ];
  entries.forEach((entry, index) => {
    const when = entry.time === null ? "Date not saved" : formats.full.format(new Date(entry.time));
    const unit = entry.angle ? `  [${ANGLE_UNITS[entry.angle].label}]` : "";
    lines.push(`${index + 1}. ${when}${unit}`);
    lines.push(`   ${entry.expression} = ${formatNumberToken(entry.result)}`);
    lines.push("");
  });
  return lines.join("\r\n");
}

/* ---- PDF export, written by hand (no library) ----
   A PDF file is a list of numbered "objects" (pages, fonts, drawing
   instructions) plus a table of where each one starts (the "xref").
   This writes a small, valid A4 report: a purple title band, a striped
   table and page numbers.

   It uses Helvetica, one of the 14 fonts every PDF reader has BUILT IN,
   so no font file has to be embedded. Those fonts only know the
   Windows-1252 ("WinAnsi") characters: × ÷ ² ³ ° exist, but − √ ∛ π ⁻¹
   do not, so they are written with plain letters (sqrt, cbrt, pi, ^-1). */

const PDF_PAGE = { width: 595.28, height: 841.89, margin: 40 }; // A4, in points (1/72 inch)

const PDF_REPLACEMENTS = [
  ["−", "-"], ["√", "sqrt "], ["∛", "cbrt "], ["π", "pi"], ["⁻¹", "^-1"],
  [" ", " "], [" ", " "], // the thin spaces some languages put in times
];

// Windows-1252 characters outside Latin-1, with their byte value
const WIN_ANSI_EXTRAS = {
  "€": 0x80, "…": 0x85, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94,
  "•": 0x95, "–": 0x96, "—": 0x97, "™": 0x99,
};

/** Text as WinAnsi bytes (one character = one byte). Unknown: "?". */
function toWinAnsi(text) {
  let plain = text;
  for (const [from, to] of PDF_REPLACEMENTS) plain = plain.split(from).join(to);
  let bytes = "";
  for (const char of plain) {
    const code = char.codePointAt(0);
    if ((code >= 32 && code < 127) || (code >= 160 && code <= 255)) bytes += String.fromCharCode(code);
    else if (WIN_ANSI_EXTRAS[char]) bytes += String.fromCharCode(WIN_ANSI_EXTRAS[char]);
    else bytes += "?";
  }
  return bytes;
}

// Helvetica character widths (thousandths of the font size) for ASCII
// 32–126, from the font's official metrics. Needed to right-align numbers
// and to shorten text that would not fit its column.
const HELVETICA_WIDTHS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const HELVETICA_EXTRA_WIDTHS = { 0xd7: 584, 0xf7: 584, 0xb2: 333, 0xb3: 333, 0xb0: 400, 0xb7: 278, 0x85: 1000 };

/** Width in points of WinAnsi text at a font size. */
function pdfTextWidth(bytes, size) {
  let units = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    const code = bytes.charCodeAt(i);
    units += code >= 32 && code <= 126 ? HELVETICA_WIDTHS[code - 32] : HELVETICA_EXTRA_WIDTHS[code] ?? 556;
  }
  return (units / 1000) * size;
}

/** Shortens text with "…" until it fits maxWidth. */
function fitPdfText(bytes, size, maxWidth) {
  if (pdfTextWidth(bytes, size) <= maxWidth) return bytes;
  const ellipsis = String.fromCharCode(0x85);
  let cut = bytes;
  while (cut.length > 0 && pdfTextWidth(cut + ellipsis, size) > maxWidth) cut = cut.slice(0, -1);
  return cut + ellipsis;
}

/** Builds the PDF and returns its bytes. */
function historyToPdf(entries, exportedAt) {
  const { width: W, height: H, margin: M } = PDF_PAGE;
  const BAND = 74;                    // height of the title band
  const ROW = 22;                     // height of one table row
  const TABLE_TOP = H - M - BAND - 22;
  const ROWS_PER_PAGE = Math.floor((TABLE_TOP - ROW - (M + 14)) / ROW);
  const col = { index: M + 10, when: M + 36, expression: M + 172, resultRight: W - M - 56, unit: W - M - 42 };

  const colour = {
    band: [0.357, 0.247, 0.851], stripe: [0.22, 0.74, 0.97], white: [1, 1, 1],
    head: [0.93, 0.91, 0.99], headText: [0.24, 0.17, 0.55], zebra: [0.972, 0.968, 1],
    line: [0.89, 0.88, 0.95], text: [0.12, 0.11, 0.23], muted: [0.42, 0.41, 0.55],
    result: [0.3, 0.18, 0.75], unit: [0.04, 0.47, 0.74],
  };

  const n = (value) => (Math.round(value * 100) / 100).toString();
  const rgb = (c) => c.map(n).join(" ");
  const escape = (bytes) => bytes.replace(/[\\()]/g, "\\$&");
  const rect = (x, y, w, h, c) => `${rgb(c)} rg ${n(x)} ${n(y)} ${n(w)} ${n(h)} re f`;
  const text = (bytes, x, y, size, font, c) =>
    `BT /${font} ${size} Tf ${rgb(c)} rg ${n(x)} ${n(y)} Td (${escape(bytes)}) Tj ET`;
  const textRight = (bytes, right, y, size, font, c) =>
    text(bytes, right - pdfTextWidth(bytes, size), y, size, font, c);
  const hLine = (x1, x2, y, c) => `${rgb(c)} RG 0.5 w ${n(x1)} ${n(y)} m ${n(x2)} ${n(y)} l S`;

  const pages = [];
  for (let start = 0; start < entries.length; start += ROWS_PER_PAGE) {
    pages.push(entries.slice(start, start + ROWS_PER_PAGE));
  }

  const exported = toWinAnsi(`Exported ${formats.full.format(exportedAt)}`);
  const total = toWinAnsi(`${entries.length} ${entries.length === 1 ? "calculation" : "calculations"}`);

  const streams = pages.map((pageEntries, pageIndex) => {
    const ops = [];
    // Title band with a thin neon stripe under it
    ops.push(rect(M, H - M - BAND, W - 2 * M, BAND, colour.band));
    ops.push(rect(M, H - M - BAND - 3, W - 2 * M, 3, colour.stripe));
    ops.push(text(toWinAnsi("NEXUS 3D Calculator"), M + 20, H - M - 34, 20, "F2", colour.white));
    ops.push(text(toWinAnsi("Calculation history"), M + 20, H - M - 54, 10.5, "F1", colour.white));
    ops.push(textRight(exported, W - M - 20, H - M - 34, 8.5, "F1", colour.white));
    ops.push(textRight(total, W - M - 20, H - M - 50, 8.5, "F2", colour.white));

    // Table header
    ops.push(rect(M, TABLE_TOP - ROW, W - 2 * M, ROW, colour.head));
    const headY = TABLE_TOP - ROW + 7.5;
    ops.push(text("#", col.index, headY, 8, "F2", colour.headText));
    ops.push(text("DATE & TIME", col.when, headY, 8, "F2", colour.headText));
    ops.push(text("EXPRESSION", col.expression, headY, 8, "F2", colour.headText));
    ops.push(textRight("RESULT", col.resultRight, headY, 8, "F2", colour.headText));
    ops.push(text("UNIT", col.unit, headY, 8, "F2", colour.headText));

    // Rows
    pageEntries.forEach((entry, rowIndex) => {
      const number = pageIndex * ROWS_PER_PAGE + rowIndex + 1;
      const y = TABLE_TOP - ROW * (rowIndex + 2);
      if (rowIndex % 2 === 1) ops.push(rect(M, y, W - 2 * M, ROW, colour.zebra));
      ops.push(hLine(M, W - M, y, colour.line));

      const baseline = y + 7.5;
      // On paper "Today" means nothing: always the full date
      const date = entry.time === null ? null : new Date(entry.time);
      const when = date ? `${localDate(date)}  ${formats.time.format(date)}` : "-";
      const result = toWinAnsi(formatNumberToken(entry.result));
      const resultWidth = Math.min(pdfTextWidth(result, 10), 150);
      const expressionSpace = col.resultRight - resultWidth - 14 - col.expression;

      ops.push(text(String(number), col.index, baseline, 8.5, "F1", colour.muted));
      ops.push(text(fitPdfText(toWinAnsi(when), 8.5, col.expression - col.when - 8), col.when, baseline, 8.5, "F1", colour.muted));
      ops.push(text(fitPdfText(toWinAnsi(entry.expression), 10, expressionSpace), col.expression, baseline, 10, "F1", colour.text));
      ops.push(textRight(fitPdfText(result, 10, 150), col.resultRight, baseline, 10, "F2", colour.result));
      if (entry.angle) ops.push(text(ANGLE_UNITS[entry.angle].label, col.unit, baseline, 8, "F2", colour.unit));
    });

    // Footer
    ops.push(text(toWinAnsi("NEXUS 3D Calculator"), M, M - 6, 8, "F1", colour.muted));
    ops.push(textRight(`Page ${pageIndex + 1} of ${pages.length}`, W - M, M - 6, 8, "F1", colour.muted));
    return ops.join("\n");
  });

  // Objects: 1 catalog, 2 page list, 3–4 fonts, then content + page pairs, then info
  const objects = [];
  const add = (body) => objects.push(body); // returns the new object's number
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add(""); // the page list, filled in once the page numbers are known
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const pageIds = streams.map((stream) => {
    const contentId = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    return add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`
    );
  });
  objects[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
  const stamp = `${localDate(exportedAt).replace(/-/g, "")}${localTime(exportedAt).replace(/:/g, "")}`;
  const infoId = add(`<< /Title (NEXUS 3D Calculator history) /Producer (NEXUS 3D Calculator) /CreationDate (D:${stamp}) >>`);

  // Write the file, remembering where each object starts (byte offsets)
  let file = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
  const offsets = objects.map((body, index) => {
    const offset = file.length;
    file += `${index + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xrefOffset = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  file += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${infoId} 0 R >>\n`;
  file += `startxref\n${xrefOffset}\n%%EOF\n`;

  return Uint8Array.from(file, (char) => char.charCodeAt(0));
}

const EXPORT_FORMATS = {
  pdf: { label: "PDF", type: "application/pdf", build: historyToPdf },
  csv: { label: "CSV", type: "text/csv;charset=utf-8", build: historyToCsv },
  txt: { label: "TXT", type: "text/plain;charset=utf-8", build: historyToText },
};

/** Exports what the list shows: everything, or only the search matches. */
function exportHistory(format) {
  const entries = visibleHistory();
  const spec = EXPORT_FORMATS[format];
  if (entries.length === 0 || !spec) return;
  const now = new Date();
  downloadFile(`nexus-history-${localDate(now)}.${format}`, spec.build(entries, now), spec.type);
  closeExportMenu({ returnFocus: true });
  announce(`${spec.label} file with ${entries.length} ${entries.length === 1 ? "calculation" : "calculations"} downloaded`);
}

/** Saves text or bytes as a file. */
function downloadFile(fileName, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000); // free the memory
}

function openExportMenu() {
  closeClearConfirm();
  const count = visibleHistory().length;
  const searching = historyView.query.trim() !== "";
  elements.exportMenuTitle.textContent = searching
    ? `Export ${count} ${count === 1 ? "match" : "matches"}`
    : `Export ${count} ${count === 1 ? "calculation" : "calculations"}`;
  elements.exportMenu.hidden = false;
  elements.exportButton.setAttribute("aria-expanded", "true");
  elements.exportMenu.querySelector(".history__menu-item")?.focus();
}

function closeExportMenu({ returnFocus = false } = {}) {
  if (elements.exportMenu.hidden) return false;
  elements.exportMenu.hidden = true;
  elements.exportButton.setAttribute("aria-expanded", "false");
  if (returnFocus) elements.exportButton.focus();
  return true;
}

/** Escape closes whichever history popup is open. True if one was. */
function closeHistoryPopups() {
  return closeExportMenu({ returnFocus: true }) || closeClearConfirm({ returnFocus: true });
}


/* ----- 7. Rendering -----
   Rendering never changes the state, it only shows it. Handlers change the
   state, then render() draws everything again. Keeping these apart is what
   makes the app easy to reason about. */

const root = document.documentElement;

const elements = {
  app: document.getElementById("app"),
  display: document.getElementById("display"),
  keys: document.getElementById("keys"),
  scientificPad: document.getElementById("scientific-keypad"),
  expression: document.getElementById("expression"),
  value: document.getElementById("display-value"),
  copyButton: document.getElementById("copy-button"),
  copyLabel: document.getElementById("copy-label"),
  scientificToggle: document.getElementById("scientific-toggle"),
  angleToggle: document.getElementById("angle-toggle"),
  themeToggle: document.getElementById("theme-toggle"),
  themeColor: document.querySelector('meta[name="theme-color"]'),
  historyList: document.getElementById("history-list"),
  historyEmpty: document.getElementById("history-empty"),
  historyCount: document.getElementById("history-count"),
  clearHistoryButton: document.getElementById("clear-history"),
  clearConfirm: document.getElementById("clear-confirm"),
  clearConfirmText: document.getElementById("clear-confirm-text"),
  clearCancel: document.getElementById("clear-cancel"),
  clearConfirmButton: document.getElementById("clear-confirm-button"),
  exportButton: document.getElementById("export-history"),
  exportMenu: document.getElementById("export-menu"),
  exportMenuTitle: document.getElementById("export-menu-title"),
  historySearchBox: document.getElementById("history-search-box"),
  historySearch: document.getElementById("history-search"),
  historyNoResults: document.getElementById("history-no-results"),
  historyNoResultsText: document.getElementById("history-no-results-text"),
  historySearchClear: document.getElementById("history-search-clear"),
  announcer: document.getElementById("announcer"),
  operatorKeys: document.querySelectorAll('.key[data-action="operator"]'),
};

function render() {
  const { value } = elements;

  if (state.error) {
    value.textContent = state.error;
    value.classList.add("is-error");
    value.removeAttribute("data-size");
  } else {
    const text = state.tokens.length ? formatExpression(state.tokens) : "0";
    value.textContent = text;
    value.classList.remove("is-error");
    value.dataset.size = pickFontSize(text.length);
  }

  elements.expression.textContent = state.lastEquation;
  elements.copyButton.disabled = Boolean(state.error);

  // Light up the operator that is waiting for its next number.
  const waitingOperator = isBinaryOperator(lastToken()) ? lastToken() : null;
  elements.operatorKeys.forEach((key) => {
    key.classList.toggle("is-active", key.dataset.value === waitingOperator);
  });

  // Always show the end of a long expression, where you are typing.
  value.scrollLeft = value.scrollWidth;
}

function pickFontSize(length) {
  if (length > 24) return "xs";
  if (length > 16) return "sm";
  if (length > 10) return "md";
  return "lg";
}

/** Builds the history list. Uses textContent (never innerHTML) for saved
    text, so nothing stored in the browser can inject HTML into the page. */
function renderHistory({ animateNewest = false } = {}) {
  const total = state.history.length;
  const entries = visibleHistory();
  const now = new Date();

  const items = entries.map((entry) => {
    const item = createElement("li", "");
    item.dataset.id = entry.id;
    if (animateNewest && entry === state.history[0]) item.classList.add("is-new");

    // The card: click it to restore the calculation
    const card = createElement("button", "history__item");
    card.type = "button";
    card.dataset.id = entry.id;
    card.title = "Restore this calculation";

    const meta = createElement("span", "history__meta");
    const time = createElement("time", "history__time");
    if (entry.time === null) {
      time.textContent = "Saved earlier";
    } else {
      const date = new Date(entry.time);
      time.dateTime = date.toISOString();
      time.textContent = formatWhen(entry.time, now);
      time.title = formats.full.format(date);
    }
    meta.append(time);
    if (entry.angle) {
      meta.append(createElement("span", "history__unit", ANGLE_UNITS[entry.angle].label));
    }

    const result = formatNumberToken(entry.result);
    card.append(
      meta,
      createElement("span", "history__expression", entry.expression),
      createElement("span", "history__result", result),
    );

    // The small delete button, beside the card (a button cannot hold another)
    const remove = createElement("button", "history__delete");
    remove.type = "button";
    remove.dataset.id = entry.id;
    remove.title = "Delete";
    remove.setAttribute("aria-label", `Delete ${entry.expression} = ${result}`);
    remove.innerHTML = // fixed icon markup, never user text
      '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>';

    item.append(card, remove);
    return item;
  });

  elements.historyList.replaceChildren(...items);

  // Which message shows: none, "no history yet", or "no matches"
  const searching = historyView.query.trim() !== "";
  const noMatches = total > 0 && entries.length === 0;
  elements.historyEmpty.hidden = total > 0;
  elements.historySearchBox.hidden = total === 0;
  elements.historyNoResults.hidden = !noMatches;
  if (noMatches) {
    elements.historyNoResultsText.textContent = `Nothing matches “${historyView.query.trim()}”.`;
  }

  elements.historyCount.textContent = searching ? `${entries.length}/${total}` : String(total);
  elements.historyCount.setAttribute(
    "aria-label",
    searching ? `${entries.length} of ${total} calculations match` : `${total} saved calculations`,
  );
  elements.clearHistoryButton.disabled = total === 0;
  elements.exportButton.disabled = entries.length === 0;

  if (total === 0) {
    closeClearConfirm();
    closeExportMenu();
  }
}

/** document.createElement plus a class and text, in one line. */
function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

/** Tells screen-reader users what just happened ("Result copied").
    Emptied first, so the same message twice is still read twice. */
let announceFrame;
function announce(message) {
  elements.announcer.textContent = "";
  cancelAnimationFrame(announceFrame);
  announceFrame = requestAnimationFrame(() => { elements.announcer.textContent = message; });
}

/** Restarts a CSS animation, even if it is already playing. */
function restartAnimation(element, className) {
  element.classList.remove(className);
  void element.offsetWidth; // reading the size makes the browser "forget" the old animation
  element.classList.add(className);
}

function playResultAnimation() {
  elements.value.classList.remove("animate-error");
  restartAnimation(elements.value, "animate-result");
  restartAnimation(elements.display, "is-flashing"); // the light bar glows
}

function playErrorAnimation() {
  elements.value.classList.remove("animate-result");
  restartAnimation(elements.value, "animate-error");
}


/* ----- 8. Copy result ----- */

/** A result is copied as a plain number ("-1234.5"), ready to paste into
    a spreadsheet. A half-typed expression is copied as shown. */
function getCopyText() {
  if (state.tokens.length === 0) return "0";
  if (state.tokens.length === 1 && isNumber(state.tokens[0])) return state.tokens[0];
  return formatExpression(state.tokens);
}

async function copyResult() {
  if (state.error) return;
  const text = getCopyText();

  let copied = false;
  try {
    // The modern way. Needs a "secure" page: https or localhost.
    await navigator.clipboard.writeText(text);
    copied = true;
  } catch {
    copied = copyWithFallback(text); // e.g. when opened as a file:// page
  }
  showCopyFeedback(copied ? "Copied" : "Copy failed");
  announce(copied ? `Copied ${text}` : "Copy failed");
}

/** The older way to copy: select text in a hidden textarea. */
function copyWithFallback(text) {
  const helper = document.createElement("textarea");
  helper.value = text;
  helper.setAttribute("readonly", "");
  helper.style.cssText = "position:fixed;opacity:0;pointer-events:none";
  document.body.append(helper);
  helper.select();
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }
  helper.remove();
  return copied;
}

let copyFeedbackTimer;
function showCopyFeedback(message) {
  elements.copyLabel.textContent = message;
  elements.copyButton.classList.toggle("is-copied", message === "Copied");
  clearTimeout(copyFeedbackTimer);
  copyFeedbackTimer = setTimeout(() => {
    elements.copyLabel.textContent = "Copy";
    elements.copyButton.classList.remove("is-copied");
  }, 1600);
}


/* ----- 9. Theme and scientific mode ----- */

function applyTheme(theme) {
  const isLight = theme === "light";
  root.dataset.theme = theme;
  elements.themeToggle.setAttribute("aria-pressed", String(isLight));
  elements.themeToggle.setAttribute("aria-label", isLight ? "Switch to dark theme" : "Switch to light theme");
  elements.themeColor?.setAttribute("content", isLight ? "#eceef8" : "#07070c");
}

/* The theme change is animated with the View Transitions API: the browser
   takes a picture of the old page, we change the theme, and CSS reveals the
   new page in a growing circle that starts at the theme button.
   Browsers without it simply switch instantly. */
function toggleTheme() {
  const nextTheme = root.dataset.theme === "light" ? "dark" : "light";
  const change = () => {
    applyTheme(nextTheme);
    writeSetting(STORAGE_KEYS.theme, nextTheme);
  };

  if (!document.startViewTransition || prefersReducedMotion.matches) {
    change();
    return;
  }

  const box = elements.themeToggle.getBoundingClientRect();
  root.style.setProperty("--reveal-x", `${Math.round(box.left + box.width / 2)}px`);
  root.style.setProperty("--reveal-y", `${Math.round(box.top + box.height / 2)}px`);
  document.startViewTransition(change);
}

function setScientific(isOn, { save = true } = {}) {
  elements.app.classList.toggle("is-scientific", isOn);
  elements.scientificToggle.setAttribute("aria-pressed", String(isOn));
  // inert: hidden keys cannot be clicked, focused with Tab or read aloud.
  elements.scientificPad.inert = !isOn;
  if (save) writeSetting(STORAGE_KEYS.scientific, isOn ? "on" : "off");
}

/** DEG or RAD. The value lives in state, where the trig functions read it;
    the button only shows it. A new unit applies to the next "=". */
function setAngleUnit(unit, { save = true } = {}) {
  state.angleUnit = ANGLE_UNITS[unit] ? unit : "deg";
  const current = ANGLE_UNITS[state.angleUnit];
  const other = ANGLE_UNITS[state.angleUnit === "deg" ? "rad" : "deg"];
  elements.angleToggle.dataset.angle = state.angleUnit;
  elements.angleToggle.setAttribute("aria-label", `Angle unit: ${current.name}. Switch to ${other.name}`);
  if (save) writeSetting(STORAGE_KEYS.angle, state.angleUnit);
}

function toggleAngleUnit() {
  setAngleUnit(state.angleUnit === "deg" ? "rad" : "deg");
  announce(`Angle unit: ${ANGLE_UNITS[state.angleUnit].name}`);
}


/* ----- 10. Keys: mouse, touch and keyboard ----- */

const handlers = {
  digit: inputDigit,
  decimal: inputDecimal,
  operator: inputOperator,
  clear: resetState,
  delete: deleteLast,
  sign: toggleSign,
  percent: inputPercent,
  equals: calculate,
  "open-bracket": inputOpenBracket,
  "close-bracket": inputCloseBracket,
  postfix: inputPostfix,
  function: inputFunction,
  constant: inputConstant,
  reciprocal: inputReciprocal,
};

/** Every key press, from mouse, touch or keyboard, goes through here. */
function handleKey(action, value) {
  // After an error, the next key press starts a clean calculation.
  if (state.error) resetState();

  try {
    handlers[action]?.(value);
  } catch (error) {
    // Only show errors we created on purpose. Anything else is a bug and
    // should be visible in the console, not hidden.
    if (!(error instanceof CalculatorError)) throw error;
    state.lastEquation = formatExpression(state.tokens);
    state.tokens = [];
    state.justEvaluated = false;
    state.error = error.message;
  }

  render();

  if (state.error) playErrorAnimation();
  else if (action === "equals" && state.justEvaluated) playResultAnimation();
}

// The key under the pointer when the press started.
// Why we need it: a "click" only reaches a button if the press AND the
// release happen on that same button. Our keys move while pressed (they sink,
// and the calculator tilts), so the release can land on the keypad between
// two keys. The browser then sends the click to the keypad itself, and we
// use this remembered key instead of losing the press.
let pressedKey = null;

// "Event delegation": ONE listener handles all 40 buttons of both keypads.
// closest(".key") finds the button even if you click its text.
elements.keys.addEventListener("click", (event) => {
  const key = event.target.closest(".key") ?? pressedKey;
  pressedKey = null;
  if (!key) return;
  handleKey(key.dataset.action, key.dataset.value);
});

// On touch screens :active is unreliable, so add a class while pressed.
elements.keys.addEventListener("pointerdown", (event) => {
  pressedKey = event.target.closest(".key");
  if (!pressedKey) return;

  // Tell CSS where the press happened (in % of the key), so the light
  // flash (.key::after) starts right under the finger or cursor.
  const box = pressedKey.getBoundingClientRect();
  const x = ((event.clientX - box.left) / box.width) * 100;
  const y = ((event.clientY - box.top) / box.height) * 100;
  pressedKey.style.setProperty("--press-x", `${x.toFixed(1)}%`);
  pressedKey.style.setProperty("--press-y", `${y.toFixed(1)}%`);

  pressedKey.classList.add("is-pressed");
});
["pointerup", "pointercancel", "pointerout"].forEach((type) => {
  elements.keys.addEventListener(type, (event) => {
    event.target.closest(".key")?.classList.remove("is-pressed");
  });
});
// A cancelled press (e.g. the page scrolled on a phone) must not "click" later.
elements.keys.addEventListener("pointercancel", () => { pressedKey = null; });

/* Arrow keys move the keyboard focus between keys, like on a grid.
   Instead of hard-coding rows and columns (which differ per layout), it
   looks at where the keys really are on screen and picks the closest one
   in that direction. Hidden (inert) scientific keys are skipped. */
const ARROW_DIRECTIONS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

elements.keys.addEventListener("keydown", (event) => {
  const direction = ARROW_DIRECTIONS[event.key];
  const current = event.target.closest(".key");
  if (!direction || !current) return;
  event.preventDefault(); // no page scrolling
  nearestKey(current, direction)?.focus();
});

function nearestKey(from, [dx, dy]) {
  const centre = (element) => {
    const box = element.getBoundingClientRect();
    return [box.left + box.width / 2, box.top + box.height / 2];
  };
  const [fromX, fromY] = centre(from);
  let best = null;
  let bestScore = Infinity;

  for (const key of elements.keys.querySelectorAll(".key")) {
    if (key === from || key.closest("[inert]")) continue;
    const [x, y] = centre(key);
    const ahead = (x - fromX) * dx + (y - fromY) * dy;              // distance in that direction
    const aside = Math.abs((x - fromX) * dy) + Math.abs((y - fromY) * dx); // how far off the line
    if (ahead <= 4) continue;                                     // must really be that way
    const score = ahead + aside * 3;                              // prefer keys in line
    if (score < bestScore) {
      best = key;
      bestScore = score;
    }
  }
  return best;
}

elements.copyButton.addEventListener("click", copyResult);
elements.themeToggle.addEventListener("click", toggleTheme);
elements.scientificToggle.addEventListener("click", () => {
  setScientific(!elements.app.classList.contains("is-scientific"));
});
elements.angleToggle.addEventListener("click", toggleAngleUnit);
/* ---- History panel ---- */

// One listener for every card and delete button (event delegation again)
elements.historyList.addEventListener("click", (event) => {
  const remove = event.target.closest(".history__delete");
  if (remove) {
    deleteHistoryEntry(remove.dataset.id);
    return;
  }
  const card = event.target.closest(".history__item");
  if (card) useHistoryEntry(card.dataset.id);
});

elements.historySearch.addEventListener("input", () => {
  setSearch(elements.historySearch.value);
  renderHistory();
});
elements.historySearchClear.addEventListener("click", () => {
  setSearch("");
  renderHistory();
  elements.historySearch.focus();
});

elements.clearHistoryButton.addEventListener("click", () => {
  if (elements.clearConfirm.hidden) openClearConfirm();
  else closeClearConfirm();
});
elements.clearCancel.addEventListener("click", () => closeClearConfirm({ returnFocus: true }));
elements.clearConfirmButton.addEventListener("click", clearHistory);

elements.exportButton.addEventListener("click", () => {
  if (elements.exportMenu.hidden) openExportMenu();
  else closeExportMenu();
});
elements.exportMenu.addEventListener("click", (event) => {
  const option = event.target.closest("[data-format]");
  if (option) exportHistory(option.dataset.format);
});

// Menu keyboard pattern: arrows and Home/End move, Tab leaves (and closes).
elements.exportMenu.addEventListener("keydown", (event) => {
  const items = [...elements.exportMenu.querySelectorAll(".history__menu-item")];
  const index = items.indexOf(document.activeElement);
  const moves = {
    ArrowDown: items[(index + 1) % items.length],
    ArrowUp: items[(index - 1 + items.length) % items.length],
    Home: items[0],
    End: items[items.length - 1],
  };
  if (event.key === "Tab") {
    closeExportMenu();
    return;
  }
  const target = moves[event.key];
  if (target) {
    event.preventDefault();
    target.focus();
  }
});

// A press anywhere outside the export menu closes it.
document.addEventListener("pointerdown", (event) => {
  if (!event.target.closest(".history__export")) closeExportMenu();
});

// History changed in ANOTHER tab of this calculator: show the same list.
window.addEventListener("storage", (event) => {
  if (event.key !== STORAGE_KEYS.history) return;
  state.history = loadHistory();
  renderHistory();
});

// Coming back to the tab later: "Today" may have become "Yesterday".
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") renderHistory();
});

/* Keyboard support. Each keyboard key maps to [action, value], the same
   pair the buttons carry in their data attributes. */
const KEYBOARD_SHORTCUTS = {
  "+": ["operator", "+"],
  "-": ["operator", "−"],
  "*": ["operator", "×"],
  "/": ["operator", "÷"],
  "^": ["operator", "^"],
  ".": ["decimal"],
  ",": ["decimal"],
  "%": ["percent"],
  "(": ["open-bracket"],
  ")": ["close-bracket"],
  "=": ["equals"],
  Enter: ["equals"],
  Backspace: ["delete"],
  Delete: ["clear"],
  Escape: ["clear"],
  "!": ["postfix", "!"],
  r: ["function", "√"],
  s: ["postfix", "²"],
  p: ["constant", "π"],
};

function shortcutFor(key) {
  if (/^\d$/.test(key)) return ["digit", key];
  return KEYBOARD_SHORTCUTS[key] ?? KEYBOARD_SHORTCUTS[key.toLowerCase()];
}

document.addEventListener("keydown", (event) => {
  // Leave browser shortcuts like Ctrl+C and Ctrl+R alone.
  if (event.ctrlKey || event.metaKey || event.altKey) return;

  // Typing in the search box is typing, not calculating.
  if (event.target.closest?.("input, textarea, select, [contenteditable]")) return;

  // Escape first closes an open export menu or clear confirmation.
  if (event.key === "Escape" && closeHistoryPopups()) {
    event.preventDefault();
    return;
  }

  // Delete on a focused history card deletes that card.
  const focusedCard = event.target.closest?.(".history__item");
  if (event.key === "Delete" && focusedCard) {
    event.preventDefault();
    deleteHistoryEntry(focusedCard.dataset.id);
    return;
  }

  const shortcut = shortcutFor(event.key);
  if (!shortcut) return;

  // Enter on a focused button already "clicks" that button.
  if (event.key === "Enter" && event.target.closest?.("button")) return;

  event.preventDefault(); // e.g. stop "/" opening quick-find in Firefox
  const [action, value] = shortcut;
  handleKey(action, value);
  flashKey(action, value);
});

/** Shows the matching on-screen key going down, for keyboard presses. */
function flashKey(action, value) {
  let selector = `.key[data-action="${action}"]`;
  if (value) selector += `[data-value="${CSS.escape(value)}"]`;
  const key = document.querySelector(selector);
  if (!key) return;
  key.classList.add("is-pressed");
  setTimeout(() => key.classList.remove("is-pressed"), 130);
}


/* ----- 11. Background universe -----
   JavaScript only CREATES the symbols, once, with random settings stored
   in CSS variables (--x, --size, --duration, ...). CSS does all the moving.
   CSS animations run on the graphics card, so this costs almost nothing
   after the first moment. Change the numbers here to tune the background. */
const UNIVERSE = {
  symbols: ["+", "−", "×", "÷", "=", "√", "%", "π", "x²"],
  symbolCount: { large: 34, small: 14 },   // desktop / phone
  particleCount: { large: 18, small: 8 },
  // Depth layers, farthest first. "share" = part of all symbols.
  layers: [
    { name: "far",  share: 0.45, size: [26, 46] },
    { name: "mid",  share: 0.35, size: [36, 66] },
    { name: "near", share: 0.20, size: [62, 110] },
  ],
  duration: [24, 48],      // seconds for one drift (slower = calmer)
  travel: { x: 7, y: 10 }, // how far a symbol drifts, in % of the screen
  // Number of colour tones. The COLOURS live in style.css
  // (--symbol-tone-1 to 5), one set per theme, so switching the theme
  // recolours every symbol instantly without touching JavaScript.
  tones: 5,
};

const random = (min, max) => min + Math.random() * (max - min);
const randomTone = () => String(1 + Math.floor(Math.random() * UNIVERSE.tones));

/** Mixes a list into random order (the Fisher–Yates shuffle). */
function shuffle(list) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function setVariables(element, variables) {
  for (const [name, value] of Object.entries(variables)) {
    element.style.setProperty(`--${name}`, value);
  }
}

function buildUniverse() {
  const universe = document.getElementById("universe");
  if (!universe) return;

  const isSmallScreen = window.matchMedia("(max-width: 700px)").matches;
  const symbolCount = UNIVERSE.symbolCount[isSmallScreen ? "small" : "large"];
  const particleCount = UNIVERSE.particleCount[isSmallScreen ? "small" : "large"];

  // A fragment collects new elements off-screen, then adds them in one go.
  const fragments = {};
  for (const layer of UNIVERSE.layers) fragments[layer.name] = document.createDocumentFragment();

  // Pure randomness makes clumps. Instead we cut the screen into a grid of
  // cells and put each symbol at a random spot inside its own cell.
  const columns = Math.ceil(Math.sqrt(symbolCount * 1.6));
  const rows = Math.ceil(symbolCount / columns);
  const cells = shuffle([...Array(columns * rows).keys()]).slice(0, symbolCount);

  let layerIndex = 0;
  let layerEnd = UNIVERSE.layers[0].share * symbolCount;

  cells.forEach((cell, i) => {
    while (i >= layerEnd && layerIndex < UNIVERSE.layers.length - 1) {
      layerIndex += 1;
      layerEnd += UNIVERSE.layers[layerIndex].share * symbolCount;
    }
    const layer = UNIVERSE.layers[layerIndex];

    const symbol = document.createElement("span");
    symbol.className = "math-symbol";
    symbol.textContent = UNIVERSE.symbols[i % UNIVERSE.symbols.length];
    symbol.dataset.tone = randomTone(); // CSS turns this into a theme colour

    const duration = random(...UNIVERSE.duration);
    setVariables(symbol, {
      x: `${(((cell % columns) + random(0.15, 0.85)) / columns) * 100}%`,
      y: `${((Math.floor(cell / columns) + random(0.15, 0.85)) / rows) * 100}%`,
      size: `${random(...layer.size).toFixed(0)}px`,
      duration: `${duration.toFixed(1)}s`,
      // A negative delay starts the animation part-way through, so the
      // symbols are already spread out the moment the page opens.
      delay: `${(-random(0, duration)).toFixed(1)}s`,
      dx: `${random(-UNIVERSE.travel.x, UNIVERSE.travel.x).toFixed(1)}vw`,
      dy: `${random(-UNIVERSE.travel.y, UNIVERSE.travel.y).toFixed(1)}vh`,
      rx: `${random(-40, 40).toFixed(0)}deg`,
      ry: `${random(-55, 55).toFixed(0)}deg`,
      rz: `${random(-25, 25).toFixed(0)}deg`,
    });
    fragments[layer.name].append(symbol);
  });

  // Particles: tiny glowing dots that rise and glint now and then.
  for (let i = 0; i < particleCount; i += 1) {
    const particle = document.createElement("span");
    particle.className = "particle";
    particle.dataset.tone = randomTone();
    const duration = random(9, 18);
    setVariables(particle, {
      x: `${random(2, 98).toFixed(1)}%`,
      y: `${random(10, 100).toFixed(1)}%`,
      size: `${random(2, 4).toFixed(1)}px`,
      duration: `${duration.toFixed(1)}s`,
      delay: `${(-random(0, duration)).toFixed(1)}s`,
      drift: `${random(-40, 40).toFixed(0)}px`,
      rise: `${random(60, 160).toFixed(0)}px`,
    });
    fragments[i % 2 ? "near" : "mid"].append(particle);
  }

  for (const layerElement of universe.querySelectorAll("[data-layer]")) {
    layerElement.append(fragments[layerElement.dataset.layer]);
  }
}


/* ----- 12. Pointer effects: parallax and 3D tilt -----
   JavaScript turns the mouse position into two numbers from -1 to 1:
   --pointer-x and --pointer-y. CSS uses them for:
     - the calculator's tilt
     - the glass reflection
     - the background layers and glows (near layers move more than far)
     - a gentle drift of the history panel
   They are written ONLY on those elements (see @property in style.css):
   writing them on <html> made every element's style be recalculated.
   Only for a real mouse, and never when the user asked for reduced motion. */
const POINTER_TARGETS =
  ".universe__layer, .ambient__glow, .calculator, .calculator__glare, .history";

function setupPointerEffects() {
  const hasMouse = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (!hasMouse || prefersReducedMotion.matches) return;

  const targets = [...document.querySelectorAll(POINTER_TARGETS)];
  let pointer = { x: 0, y: 0 };
  let shown = { x: "0.000", y: "0.000" };
  let frameRequested = false;

  // requestAnimationFrame: update at most once per screen refresh.
  function applyPointer() {
    frameRequested = false;
    const x = pointer.x.toFixed(3);
    const y = pointer.y.toFixed(3);
    if (x === shown.x && y === shown.y) return; // nothing changed: no work
    shown = { x, y };
    for (const target of targets) {
      target.style.setProperty("--pointer-x", x);
      target.style.setProperty("--pointer-y", y);
    }
  }

  window.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    pointer = {
      x: (event.clientX / window.innerWidth) * 2 - 1,
      y: (event.clientY / window.innerHeight) * 2 - 1,
    };
    if (!root.classList.contains("is-pointer-active")) root.classList.add("is-pointer-active");
    if (!frameRequested) {
      frameRequested = true;
      requestAnimationFrame(applyPointer);
    }
  }, { passive: true });

  // Mouse left the window: everything glides back to the centre.
  root.addEventListener("mouseleave", () => {
    pointer = { x: 0, y: 0 };
    root.classList.remove("is-pointer-active");
    requestAnimationFrame(applyPointer);
  });
}


/* ----- 13. Start ----- */
state.history = loadHistory();
saveHistory(); // stores ids for entries saved by older versions
applyTheme(readSetting(STORAGE_KEYS.theme) === "light" ? "light" : "dark");
setScientific(readSetting(STORAGE_KEYS.scientific) === "on", { save: false });
setAngleUnit(readSetting(STORAGE_KEYS.angle) ?? "deg", { save: false });
buildUniverse();
setupPointerEffects();
renderHistory();
render();

// Switch transitions back on after the first frames are drawn.
requestAnimationFrame(() => {
  requestAnimationFrame(() => root.classList.remove("is-loading"));
});
