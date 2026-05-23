# 📊 Funnel Analysis Dashboard

> An interactive web dashboard for visualizing and analyzing user conversion funnels — powered by Python data generation and a clean JavaScript frontend.

![Language breakdown](https://img.shields.io/github/languages/top/Nick-ay/funnel-analysis?color=f7df1e)
![Repo size](https://img.shields.io/github/repo-size/Nick-ay/funnel-analysis)
![Last commit](https://img.shields.io/github/last-commit/Nick-ay/funnel-analysis)
![Stars](https://img.shields.io/github/stars/Nick-ay/funnel-analysis?style=social)

---

## 🚀 What is this?

This project provides an end-to-end **funnel analysis tool** that lets you:

- 🔁 **Generate realistic funnel data** using a Python script
- 📈 **Visualize drop-off rates** at each stage of a conversion funnel
- 🖥️ **Explore an interactive dashboard** served locally via a lightweight Python server
- 🏗️ **Understand the architecture** through a UML diagram

Whether you're a data analyst, product manager, or developer, this tool gives you a clear picture of where users drop off — and where to focus your optimization efforts.

---

## 🗂️ Project Structure

```
funnel-analysis/
│
├── 📄 index.html                  # Main dashboard UI
├── 🎨 styles.css                  # Dashboard styling
├── ⚙️  app.js                      # Frontend logic & chart rendering
│
├── 🐍 Funnel_data_generator.py    # Generates synthetic funnel data
├── 📊 funnel_analysis_data.csv    # Sample/generated dataset
│
├── 🚀 run_dashboard.py            # Local server launcher
├── 🖼️  profile_avatar.png          # UI asset
└── 📐 uml_diagram.md              # Architecture / UML documentation
```

---

## ⚡ Quick Start

### Prerequisites

- Python 3.7+
- A modern web browser (Chrome, Firefox, Edge)

### 1. Clone the repository

```bash
git clone https://github.com/Nick-ay/funnel-analysis.git
cd funnel-analysis
```

### 2. (Optional) Generate fresh data

```bash
python Funnel_data_generator.py
```

This produces `funnel_analysis_data.csv` with simulated funnel stage data.

### 3. Launch the dashboard

```bash
python run_dashboard.py
```

Then open your browser and navigate to:

```
http://localhost:8000
```

---

## 📸 Screenshots

> *(Add a screenshot of your dashboard here!)*

```
Tip: Press F12 → right-click → "Capture screenshot" in Chrome DevTools,
then drop it here as screenshot.png
```

---

## 🔍 How It Works

```
Data Generation          Frontend
──────────────────       ──────────────────────────────
Funnel_data_            ┌─────────────┐
generator.py   ──CSV──▶ │  app.js     │──renders──▶ Charts & KPIs
                        │  index.html │
                        │  styles.css │
                        └─────────────┘
                               ▲
                        run_dashboard.py
                        (local HTTP server)
```

The Python generator creates realistic multi-stage funnel data (e.g., Visit → Sign Up → Checkout → Purchase). The frontend reads the CSV and renders conversion rates, drop-off percentages, and stage-by-stage breakdowns.

---

## 📐 Architecture

See [`uml_diagram.md`](./uml_diagram.md) for the full UML breakdown of data flow and component relationships.

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | HTML5, CSS3, JavaScript (Vanilla) |
| Data Generation | Python 3 |
| Data Format | CSV |
| Local Server | Python `http.server` |

---

## 💡 Use Cases

- **Product teams** tracking signup or onboarding funnel health
- **Marketing analysts** measuring ad-to-conversion drop-off
- **Developers** learning how to build data dashboards from scratch
- **Students** exploring funnel analysis concepts hands-on

---

## 🤝 Contributing

Contributions are welcome! Feel free to:

1. Fork the repo
2. Create a feature branch (`git checkout -b feature/your-feature`)
3. Commit your changes (`git commit -m 'Add some feature'`)
4. Push to the branch (`git push origin feature/your-feature`)
5. Open a Pull Request

---

## 👤 Author

**Nick-ay**
- GitHub: [@Nick-ay](https://github.com/Nick-ay)

---

## ⭐ Show Your Support

If this project helped you, please consider giving it a ⭐ on GitHub — it means a lot!

---

## 📄 License

This project is open source. Feel free to use, modify, and distribute it.
