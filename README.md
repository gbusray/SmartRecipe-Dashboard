# SmartRecipe Dashboard

> **Part of the SmartRecipe Ecosystem** — Senior Graduation Project (*Comparative Analysis of CNN Architectures and LLM-Based Intelligent Recipe Assistant*, Project ID: `27111402`) at Erciyes University, Department of Computer Engineering.

[![Angular](https://img.shields.io/badge/Angular-21.2.21-DD0031?style=flat&logo=angular&logoColor=white)](https://angular.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=flat&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Vitest](https://img.shields.io/badge/Tested_with-Vitest-6E9F18?style=flat&logo=vitest&logoColor=white)](https://vitest.dev/)

---

## 🔗 SmartRecipe Ecosystem

SmartRecipe is structured into three modular repositories separating computer vision evaluation, backend persistence/LLM orchestration, and the client interface:

| Module | Repository | Tech Stack | Role |
| :--- | :--- | :--- | :--- |
| **Frontend UI (Current)** | [`SmartRecipe-Dashboard`](https://github.com/gbusray/SmartRecipe-Dashboard) | Angular, TypeScript, Tailwind CSS | Interactive dashboard, profile & dietary restrictions, CNN Engine view, EN/TR i18n |
| **Backend API** | [`SmartRecipe-Backend`](https://github.com/gbusray/SmartRecipe-Backend) | Python, FastAPI, PostgreSQL | RESTful API, PostgreSQL profile & restriction persistence, LLM recipe orchestration |
| **CNN Vision Engine** | [`SmartRecipe-CNN-Evaluator`](https://github.com/gbusray/SmartRecipe-CNN-Evaluator) | PyTorch, Torchvision, Matplotlib | Food-101 benchmarking (`ResNet-50`, `EfficientNet-B1`, `MobileNetV3-Large`, `DenseNet-121`, `VGG-16`) |

---

## ✨ Key Features

- **Dietary & Allergen Profile Management:** Searchable dietary restriction catalog, custom restriction tag creation, and real-time persistence synced with the FastAPI/PostgreSQL backend.
- **CNN Engine Benchmark View:** Interactive comparison across five evaluated Food-101 convolutional architectures (`ResNet-50`, `EfficientNet-B1`, `MobileNetV3-Large`, `DenseNet-121`, `VGG-16`) with model selection controls.
- **Intelligent Recipe Chat & Filtering:** Conversational recipe assistant interface with dynamic recipe category filters, editable prompts, and personalized allergen exclusions.
- **Bilingual Interface (EN / TR):** Centralized internationalization (`i18n`) dictionary supporting instant English and Turkish language switching across UI labels and dietary tags.
- **Responsive UX/UI Architecture:** Modular standalone Angular components styled with Tailwind CSS for seamless desktop and mobile layouts.

---

## 📁 Project Structure

```text
SmartRecipe-Dashboard/
├── src/
│   ├── app/
│   │   ├── components/       # Reusable UI & navigation components (sidebar, cards, badges)
│   │   ├── pages/            # Core views (dashboard, cnn-engine, profile, auth)
│   │   ├── services/         # API integration, state management, and i18n dictionary
│   │   └── models/           # TypeScript interfaces for profiles, restrictions, and CNN metrics
│   ├── assets/               # Static assets and icons
│   └── styles.css            # Global Tailwind CSS configuration
├── angular.json              # Angular CLI 21.2.21 workspace configuration
└── package.json              # Project dependencies and scripts
```

---

## 🚀 Getting Started

### Prerequisites
- **Node.js** (LTS recommended) and **npm**
- **Angular CLI** (`21.2.21`)
- Running instance of [`SmartRecipe-Backend`](https://github.com/gbusray/SmartRecipe-Backend) on `http://localhost:8000` for profile persistence and API endpoints.

### Installation & Local Development

1. **Clone the repository:**
   ```bash
   git clone https://github.com/gbusray/SmartRecipe-Dashboard.git
   cd SmartRecipe-Dashboard
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Start the development server:**
   ```bash
   ng serve
   ```
   Open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

---

## 🛠 Angular CLI Commands

### Code Scaffolding
Generate a new component, directive, pipe, or service using Angular CLI schematics:
```bash
ng generate component component-name
# Run `ng generate --help` for a complete list of available schematics
```

### Production Build
Compile and optimize the project into the `dist/` directory:
```bash
ng build
```

### Unit Testing
Execute unit tests with the [Vitest](https://vitest.dev/) test runner:
```bash
ng test
```

### End-to-End Testing
Run end-to-end tests (requires configuring your preferred e2e testing framework):
```bash
ng e2e
```

---

## 📚 Additional Resources

- [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli)
- [Tailwind CSS Documentation](https://tailwindcss.com/docs)
- [Vitest Documentation](https://vitest.dev/)
