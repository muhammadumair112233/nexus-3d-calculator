<div align="center">

# 🧮 NEXUS 3D Calculator

### *Precision mathematics, floating in a 3D universe.*

A futuristic scientific calculator with a glassmorphism body, raised 3D keys,
a searchable history with **PDF and spreadsheet export**, and an animated
3D "math universe" behind it all.

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![No dependencies](https://img.shields.io/badge/dependencies-none-8A2BE2?style=for-the-badge)

**[🚀 Live Demo](#-live-demo)** · **[✨ Features](#-features)** · **[⚙️ Installation](#️-installation-and-usage)** · **[📸 Screenshots](#-screenshots)**

![NEXUS 3D Calculator in dark mode, with scientific keys and history](screenshots/desktop-dark.jpg)

</div>

---

## 📑 Table of Contents

- [Project Overview](#-project-overview)
- [Features](#-features)
- [Technologies Used](#️-technologies-used)
- [Project Structure](#-project-structure)
- [Installation and Usage](#️-installation-and-usage)
- [Keyboard Shortcuts](#️-keyboard-shortcuts)
- [Screenshots](#-screenshots)
- [Live Demo](#-live-demo)
- [Deployment (GitHub Pages)](#-deployment-github-pages)
- [Customization](#-customization)
- [Browser Support and Privacy](#-browser-support-and-privacy)
- [Future Improvements](#-future-improvements)
- [Developer](#-developer)

---

## 🌌 Project Overview

**NEXUS** is a futuristic 3D scientific calculator that pairs a polished,
interactive interface with a capable math engine. It runs entirely in the
browser and is built with **plain HTML, CSS and JavaScript**: no frameworks,
no libraries, no build step.

Highlights:

- 🧠 **A hand-written expression parser** (no `eval()`) with operator
  precedence, brackets, functions and clear error messages
- 🎨 **Advanced CSS**: 3D transforms, glassmorphism, theme variables,
  smooth animations and responsive layouts from small phones to wide desktops
- 💾 **App features**: history saved in the browser, search, PDF / CSV / TXT
  export, keyboard control and screen-reader support

---

## ✨ Features

### ➕ Basic Arithmetic

| Feature | Example |
| --- | --- |
| Addition, subtraction, multiplication, division | `+ − × ÷` |
| Correct order of operations | `2 + 3 × 4` = **14** |
| Brackets, closed automatically on `=` | `(2 + 3` = **5** |
| Implied multiplication | `2(3 + 4)` = **14**, `2π` |
| Phone-style percent | `200 + 10%` = **220** |
| Accurate decimals | `0.1 + 0.2` = **0.3** |
| Sign toggle, delete, all clear | `±`, `DEL`, `AC` |

Errors stay inside the display with a plain message, for example
*"Can't divide by zero"*, *"√ needs a number of 0 or more"*,
*"log needs a number above 0"* or *"tan(90°) is undefined"*.

### 🔬 Scientific Mode

Press **SCI** to show the 20 scientific keys.

| Category | Functions |
| --- | --- |
| 📐 Trigonometry | `sin`, `cos`, `tan` |
| 🔄 Inverse trigonometry | `sin⁻¹`, `cos⁻¹`, `tan⁻¹` |
| 📊 Logarithms | `log` (base 10), `ln` (natural) |
| ⚡ Powers | `x²`, `x³`, `xʸ` |
| √ Roots | `√` (square root), `∛` (cube root) |
| ❗ Other | `x!` (factorial), `|x|` (absolute value), `1/x` (reciprocal) |
| π Constants | `π`, `e` |
| ( ) Grouping | `(` and `)` |

- **DEG / RAD switch** in the display, remembered between visits
- **Exact results at right angles** in DEG mode: `cos(90°)` = 0, `sin(180°)` = 0
- Trigonometry entries in history are tagged with the angle unit used

### 🕘 Calculation History

- Keeps the **last 30 calculations**, saved in the browser (survives a reload)
- Date and time on each entry ("Today", "Yesterday" or the date)
- 🔁 **Restore**: click an entry to bring it back and keep calculating
- 🔍 **Search** by expression or result (`1234` finds `1,234.5`)
- 🗑️ Delete single entries, or clear all with an in-panel confirmation
- 🔄 Stays in sync between two open tabs of the calculator

### 📤 Export

| Format | Description |
| --- | --- |
| 📄 **PDF report** | A4 table with a title band and page numbers, generated in pure JavaScript |
| 📊 **CSV spreadsheet** | Opens in Excel, Google Sheets or Numbers |
| 📝 **Plain text** | Readable anywhere |

When a search is active, only the matching entries are exported.

### 🎨 Design and Experience

- 🌠 **Animated 3D math background**: floating symbols on three depth layers
  plus rising particles, with mouse parallax
- 🧊 The calculator **tilts toward the mouse**; a light reflection slides over the glass
- ⌨️ Keys rise on hover and sink when pressed
- 🌗 **Dark and light themes** with a circular reveal animation (choice is saved)
- 📋 Copy the result with one click
- 📱 **Responsive**: phones (portrait and landscape), tablets, laptops and desktops

### ♿ Accessibility

- Every control has a readable name for screen readers
- Actions are announced: "Copied 42", "History cleared", "PDF file downloaded"
- Full keyboard control, including arrow keys between calculator keys
- Larger tap targets on touch screens
- Respects the system **reduce motion** setting

---

## 🛠️ Technologies Used

| Technology | Used for |
| --- | --- |
| **HTML5** | Page structure, accessible controls (`aria-*`, `inert`, `<output>`) |
| **CSS3** | 3D transforms, glassmorphism, custom properties (themes), animations, media queries |
| **JavaScript (ES2020+)** | Expression parser, history, PDF/CSV/TXT export, keyboard handling, background |
| **localStorage** | Saves history, theme, scientific mode and angle unit |
| **View Transitions API** | Circular theme-switch animation (falls back gracefully where unsupported) |
| **Clipboard API** | Copy-result button |
| **Google Fonts** | *Orbitron* (logo) and *Space Grotesk* (interface) |

> 💡 **Zero dependencies.** The PDF file is written byte by byte by the
> `historyToPdf()` function in `js/script.js`; no PDF library is used.

---

## 📁 Project Structure

```
NEXUS 3D Calculator/
├── index.html          # Page structure: background, calculator, history panel
├── css/
│   └── style.css       # Design, themes, 3D effects, animations, responsive layouts
├── js/
│   └── script.js       # Parser, calculator, history, exports, keyboard, background
├── assets/
│   └── favicon.svg     # Browser tab icon
├── screenshots/        # Images used in this README
│   ├── desktop-dark.jpg
│   ├── desktop-light.jpg
│   └── mobile.jpg
├── .gitignore          # Files Git should not track
├── .nojekyll           # Tells GitHub Pages to serve files as they are
└── README.md
```

---

## ⚙️ Installation and Usage

> Only a web browser is required. There is nothing to install or build.

### 1️⃣ Download or clone the repository

**Option A: Download ZIP**

1. On the GitHub page of this project, click **Code → Download ZIP**.
2. Extract the ZIP file.

**Option B: Clone with Git**

```bash
git clone https://github.com/<your-username>/nexus-3d-calculator.git
cd nexus-3d-calculator
```

### 2️⃣ Open the project in VS Code

1. Open **Visual Studio Code**.
2. Choose **File → Open Folder…** and select the project folder.

Or, from a terminal inside the folder:

```bash
code .
```

### 3️⃣ Run it with Live Server

1. Open the **Extensions** panel (`Ctrl + Shift + X`).
2. Search for **Live Server** (by Ritwick Dey) and click **Install**.
3. Right-click `index.html` and choose **Open with Live Server**.
4. The calculator opens at `http://127.0.0.1:5500/`.

> **Alternatives:** double-click `index.html` to open it directly (everything
> works), or run `python -m http.server 8000` and visit <http://localhost:8000>.
> A local server behaves exactly like the live website (e.g. the modern clipboard API).

### 4️⃣ Use the calculator

1. **Calculate**: click the keys or type on your keyboard; press `=` or `Enter`.
2. **Scientific mode**: click **SCI**, then pick **DEG** or **RAD** in the display.
3. **History**: every result is saved. Click an entry to restore it, use the
   search box to find one, or hover and click **×** to delete it.
4. **Export**: click the **download** button in History and choose PDF, CSV or text.
5. **Theme**: click the **sun / moon** button to switch between dark and light.
6. **Copy**: click **Copy** in the display to copy the current result.

---

## ⌨️ Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `0`–`9`, `.` or `,` | Digits, decimal point |
| `+` `-` `*` `/` `^` | Operators, power |
| `(` `)` | Brackets |
| `%` | Percent |
| `!` | Factorial |
| `r` / `s` / `p` | √ / x² / π |
| `Enter` or `=` | Equals |
| `Backspace` | Delete the last character |
| `Escape` or `Delete` | Clear all (or close an open menu) |
| `←` `↑` `→` `↓` | Move between keys |
| `Delete` on a history entry | Delete that entry |

---

## 📸 Screenshots

### 🌙 Dark Theme (scientific mode and history)

![Dark theme with scientific keys and history](screenshots/desktop-dark.jpg)

### ☀️ Light Theme

![Light theme with scientific keys and history](screenshots/desktop-light.jpg)

### 📱 Scientific Mode on a Phone

<p align="center">
  <img src="screenshots/mobile.jpg" alt="Scientific mode on a phone" width="300">
</p>

### 🧮 Main Calculator Interface (basic mode)

> 📷 *Screenshot coming soon.* Add it as `screenshots/basic-mode.jpg`.

<!-- ![Basic calculator interface](screenshots/basic-mode.jpg) -->

### 🕘 Calculation History (search and export)

> 📷 *Screenshot coming soon.* Add it as `screenshots/history.jpg`.

<!-- ![History panel with search and export menu](screenshots/history.jpg) -->

---

## 🚀 Live Demo

> 🔗 **Coming soon:** `https://<your-username>.github.io/nexus-3d-calculator/`

<!-- Replace the line above with your real GitHub Pages link after deploying. -->

---

## 🌐 Deployment (GitHub Pages)

The project is a static website with relative paths, so GitHub Pages can host it for free.

1. **Create a repository** on GitHub, for example `nexus-3d-calculator`
   (use dashes, not spaces). Leave it **Public**, and do **not** add a README,
   `.gitignore` or license, because the project already has them.
2. **Upload the code** from inside the project folder:

   ```bash
   git init
   git add .
   git commit -m "Initial commit: NEXUS 3D Calculator"
   git branch -M main
   git remote add origin https://github.com/<your-username>/nexus-3d-calculator.git
   git push -u origin main
   ```

3. **Enable Pages**: open **Settings → Pages**, set **Source** to
   **Deploy from a branch**, choose **main** and **/ (root)**, then **Save**.
4. After a minute or two the site is live at
   `https://<your-username>.github.io/nexus-3d-calculator/`.

Every later push to `main` republishes the site automatically. If a change
doesn't appear, reload without the cache with `Ctrl + Shift + R`.

---

## 🎛️ Customization

| What | Where |
| --- | --- |
| Number of background symbols | `UNIVERSE.symbolCount` in `js/script.js` |
| Drift speed / distance | `UNIVERSE.duration` / `UNIVERSE.travel` |
| Which symbols float | `UNIVERSE.symbols` |
| History length | `HISTORY_LIMIT` in `js/script.js` |
| Symbol colours per theme | `--symbol-tone-1` … `--symbol-tone-5` in `css/style.css` |
| Symbol strength per theme | `--symbol-intensity` in `css/style.css` |
| Brightness per depth layer | `--layer-opacity` in `css/style.css` |
| Mouse parallax amount | `--parallax` in `css/style.css` |

---

## 🔒 Browser Support and Privacy

- Works in current versions of **Chrome, Edge, Firefox and Safari**, on desktop and mobile.
- Works offline too, falling back to system fonts.
- Your history is stored **only in your own browser** (localStorage). It is
  never sent anywhere, and clearing your browser data removes it.

---

## 🔮 Future Improvements

> ⚠️ These are **planned ideas only** and are **not implemented yet**.

- [ ] Memory keys (`M+`, `M−`, `MR`, `MC`)
- [ ] Hyperbolic functions (`sinh`, `cosh`, `tanh`)
- [ ] Logarithm with a custom base and nth root
- [ ] Gradians as a third angle unit
- [ ] Installable Progressive Web App (PWA) with offline caching
- [ ] Importing a previously exported history file
- [ ] Automated unit tests for the expression parser

---

## 👨‍💻 Developer

<div align="center">

**NEXUS 3D Calculator** was designed and developed as a frontend
development project focused on clean code, accessibility and modern UI design.

| | |
| --- | --- |
| 👤 **Developer** | *Your Name* |
| 🐙 **GitHub** | [@your-username](https://github.com/your-username) |
| 💼 **LinkedIn** | *Add your profile link* |

⭐ If you like this project, consider giving it a star on GitHub!

</div>
