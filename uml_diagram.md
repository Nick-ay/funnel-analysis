# FunnelInsight - UML Class Diagram & Architecture

This document outlines the logical design, data entities, functional modules, and their relationships in the **FunnelInsight** project.

## Class Diagram (Mermaid)

```mermaid
classDiagram
    direction TB

    %% Data Entities
    class RawEvent {
        +String User_ID
        +String Session_ID
        +String Event
        +String Timestamp
        +String Device
        +String Region
        +String Channel
        +String Product_Category
        +Number Revenue
        +String Bounce_Flag
    }

    class Session {
        +String Session_ID
        +String User_ID
        +String Timestamp
        +String DateStr
        +String Device
        +String Region
        +String Channel
        +String Product_Category
        +Set Stages
        +Number Revenue
        +Number Duration
    }

    class FilterSet {
        +String Device
        +String Region
        +String Channel
        +String Product_Category
    }

    class FunnelSummary {
        +Object counts
        +Number totalRevenue
        +Number visitors
        +Number conversions
        +Number conversionRate
        +Number averageOrderValue
        +Number bounceRate
    }

    %% Functional Modules (Represented as controller/helper classes)
    class DataProcessor {
        +rawData : Array~RawEvent~
        +sessions : Array~Session~
        +loadDataset()
        +processData()
    }

    class FunnelAnalyzer {
        +getFilteredSessions(FilterSet) Array~Session~
        +calculateFunnel(Array~Session~) FunnelSummary
    }

    class ChartRenderer {
        +distributionChart : Chart
        +trendChart : Chart
        +renderFunnelVisual(Object, String)
        +updateDistributionChart(Array~Session~, String)
        +updateTrendChart(Array~Session~, String)
    }

    class DashboardController {
        +activeTab : String
        +activeTheme : String
        +dashboardFilters : FilterSet
        +cohortAFilters : FilterSet
        +cohortBFilters : FilterSet
        +initTheme()
        +setTheme(String)
        +setupEventListeners()
        +switchTab(String)
        +renderOverviewTab()
        +renderComparisonTab()
        +renderInsightsTab()
    }

    class HTTPServer {
        +PORT : Number
        +DIRECTORY : String
        +Handler : SimpleHTTPRequestHandler
        +open_browser()
        +main()
    }

    %% Relationships and Interactions
    DataProcessor "1" ..> "*" RawEvent : Parses from CSV
    DataProcessor "1" --> "*" Session : Reconstructs & Instantiates
    FunnelAnalyzer ..> Session : Reads for analysis
    FunnelAnalyzer ..> FilterSet : Filters by attributes
    FunnelAnalyzer ..> FunnelSummary : Calculates metrics
    DashboardController --> DataProcessor : Triggers load & parse
    DashboardController --> FunnelAnalyzer : Requests analysis calculations
    DashboardController --> ChartRenderer : Requests UI visual updates
    DashboardController "1" *-- "3" FilterSet : Manages filter states
    HTTPServer ..> DashboardController : Serves client assets (HTML/CSS/JS)
```

---

## Detailed Component Relations

### 1. Data Entities (Model Layer)
*   **`RawEvent`**: Represents a single event row parsed from `funnel_analysis_data.csv`. These events are granular (e.g. `Browse` or `Add to Cart`) and contain independent, randomized properties.
*   **`Session`**: Represents a consolidated user session journey. It groups raw events by `Session_ID` and maps the static segments (Device, Region, Channel, Product Category) from the initial `Browse` event across all events in that session. This ensures consistent funnel behavior.
*   **`FilterSet`**: Holds a set of active dimension values (e.g. `Device = Mobile`, `Region = North`) used to query and filter the sessions array.
*   **`FunnelSummary`**: Holds computed metrics (conversions, drops, revenues, AOV) for a filtered cohort.

### 2. Functional Controllers (Controller & View Layer)
*   **`DataProcessor`** (in `app.js`):
    *   *Relation to Models*: Receives `RawEvent` objects from PapaParse and transforms them into `Session` objects.
    *   *Relation to Controllers*: Runs once on boot and saves the global `sessions` collection for use by the analyzer.
*   **`FunnelAnalyzer`** (in `app.js`):
    *   *Relation to Models*: Reads the global `sessions` collection, applies a `FilterSet`, and produces a `FunnelSummary` or category group breakdown.
    *   *Relation to Controllers*: Called by the `DashboardController` whenever a filter is changed or a tab is switched.
*   **`ChartRenderer`** (in `app.js`):
    *   *Relation to UI*: Renders standard Chart.js instances (doughnut and line charts) and generates the custom HTML/CSS funnel bars in the DOM.
*   **`DashboardController`** (in `app.js`):
    *   *Role*: The central orchestrator. It manages user events (dropdown selections, theme switches, tab clicks) and updates the dashboard filters. It coordinates data querying through `FunnelAnalyzer` and updates the view via `ChartRenderer`.
*   **`HTTPServer`** (in `run_dashboard.py`):
    *   *Role*: The hosting wrapper. It runs a local Python TCP socket server to host these static file assets and launches the browser to display the GUI.
