# casio-fx82es-calculator
Casio fx-82ES scientific calculator replica built with HTML5, CSS3 and vanilla JavaScript, with SHIFT/ALPHA keys, fractions, trigonometry, memory variables and keyboard support.

# Casio fx-82ES Scientific Calculator (Web)

A browser-based replica of the **Casio fx-82ES** scientific calculator, built with **HTML5, CSS3 and vanilla JavaScript**. No frameworks, no dependencies.

> Unofficial educational project. Not affiliated with or endorsed by Casio.

## Features

- Real key layout with **SHIFT** (yellow) and **ALPHA** (red) functions
- Two-line display: editable expression and result, with cursor, REPLAY keys (◀ ▶ ▲ ▼) and INS/overwrite mode
- Basic operators: `+ − × ÷`, `^`, `x²`, `x³`, `x⁻¹`, `√`, `∛`, `ˣ√`, `x!`, `nPr`, `nCr`, `%`, `Abs`, `Ran#`
- Trigonometry: `sin cos tan`, inverse (`sin⁻¹ cos⁻¹ tan⁻¹`) and hyperbolic (`hyp`)
- Logarithms: `log`, `ln`, `10ˣ`, `eˣ`
- Fractions (`a⁄b`, mixed numbers), `S⇔D`, DMS (`° ′ ″`), `ENG`
- Angle modes: DEG / RAD / GRA (MODE and SETUP)
- Memory: variables `A–F, X, Y, M`, `STO`, `RCL`, `M+`, `M−`, `Ans`, `CALC`
- Math ERROR / Syntax ERROR with cursor jump to the error position
- Keyboard support, responsive layout, works offline

## How to run

1. Clone the repository
   ```bash
   git clone https://github.com/<your-username>/casio-fx82es-calculator.git
   cd casio-fx82es-calculator
   ```
2. Open `index.html` in any modern browser.
   Or run a local server: `python -m http.server 8000` and open http://localhost:8000

## Using SHIFT and ALPHA

- Press **SHIFT**, then a key, to use the yellow function above it (e.g. `SHIFT` + `sin` = sin⁻¹).
- Press **ALPHA**, then a key, to use the red letter above it (e.g. `ALPHA` + `(−)` = A).
- Store a value: `SHIFT` + `RCL` (STO), then press the variable key.
- Recall a variable: `RCL`, then press the variable key.

## Keyboard shortcuts

| Key | Action |
|---|---|
| 0-9 . + - * / | Numbers and operators |
| Enter | = |
| Backspace | DEL |
| Esc | AC |
| Arrow keys | REPLAY pad |
| ( ) ^ ! % | Brackets, power, factorial, percent |
| s c t | sin cos tan |
| l n r p e a | log, ln, square root, π, e, Ans |

## Project structure

```
casio-fx82es-calculator/
├── index.html
├── style.css
├── engine.js          # calculation engine (parser and formatting)
├── script.js          # keypad, display and UI logic
├── tests/
│   └── engine.test.js
├── README.md
└── LICENSE
```

## Tests

```bash
node tests/engine.test.js
```

## Deploy on GitHub Pages

Settings → Pages → Branch: `main` → `/ (root)` → Save.

## License

MIT License
