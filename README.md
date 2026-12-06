# College Town Home Sales

An interactive data website about 35,442 home sales around 11 US university campuses, collected in March 2026. It answers ten questions about prices, time on the market, property tax and distance to campus, and lets visitors explore the sales themselves.

**Live site:** https://jaquelinechavezruiz-beep.github.io/college-town-home-sales/

## What the site answers

**Questions 1 to 6 (the whole dataset)**

1. Which city has the highest median sale price?
2. Which city's mean sale price is furthest above its median?
3. Which cities change rank when sales outside $10,000 to $5,000,000 are removed?
4. How did each campus area's median price change from 2024 to 2025?
5. Which campus areas sell homes slowest and fastest?
6. Which campus area has the highest property tax burden?

**Questions 7 to 10 (you choose the settings)**

7. For a chosen number of bedrooms, which city has the lowest median sale price?
8. For a chosen price range, which city has the shortest median days on market?
9. For a chosen city and year, how many sales were recorded in each month?
10. For a chosen campus area, budget and number of bedrooms, how far from campus are the homes?

**Explore the sales**

- Filters for campus area or city, sale year, bedrooms, price range, distance to campus (slider and boxes), basement and fireplace. A blank value in the data is shown as "Unknown", never as "No".
- Key numbers that update with the filters: number of sales, median sale price, median days on market and median miles to campus.
- A map of campus areas or cities, a bar chart and a histogram, all driven by the same filters.
- A side-by-side comparison of two areas.
- A sortable, paged table of the individual sales that match.
- A "Copy link" button that saves the current filters in the web address, so a view can be shared.

**Insights**

- *Data quality:* why prices need a rule, with a table of mean and median price by city before and after the rule.
- *Working with a coding agent:* what I learned building the site with an AI coding agent.

**Data & methods** explains every rule behind the numbers: the price rule, how days on market is calculated, how missing values are handled, and how the answers were checked.

## The price rule

The range from $10,000 to $5,000,000 is a scope rule, not a claim that every price outside it is wrong. It removes clear errors, such as a $0 sale, and a few very high sales, some of which may be real luxury homes (the highest, $81.5 million in Athens, is an extreme outlier). Unless a question says otherwise, the site uses only sales from $10,000 to $5,000,000 (both included). Q2, the all-rows ranking in Q3, and Q9 use all rows because they ask for it. The "Data & methods" section on the site has the full list of rules.

## How it was built

- Built with **Claude Code on the web**, an AI coding agent connected to this repository, using Claude Sonnet 5.5. It wrote the code and opened a pull request for each change. I wrote the prompts, reviewed every pull request, and tested each change on the live site. The prompts, what the agent produced, and the mistakes we caught are recorded in [`AGENT_LOG.md`](AGENT_LOG.md).
- **Plain HTML, CSS and JavaScript**, with no build step: `index.html`, `css/site.css` and the scripts in `js/`.
- Libraries loaded from cdnjs with a script tag: [Chart.js](https://www.chartjs.org/) (with the datalabels plugin) for charts, [Leaflet](https://leafletjs.com/) for the map with [OpenStreetMap](https://www.openstreetmap.org/copyright) tiles, and [noUiSlider](https://refreshless.com/nouislider/) for the distance slider. The font is Inter from Google Fonts.
- **GitHub Pages** publishes the repository as it is, through `.github/workflows/pages.yml`, each time `main` is updated.
- **Every number is computed in the browser** from `data/site_data.json`. No figure on the site is typed in by hand.
- **Numbers were checked** against independent pandas calculations on the original CSV. `scripts/verify_answers.py` does this for Q1 to Q6, and a separate Claude chat ran its own pandas calculations for the other answers and filter settings before I approved each step.

## The data

The dataset is `data/college_town_home_sales.csv`, and the same data is also in the Excel, SQLite, DuckDB and Parquet files in `data/`. These five files are never edited. [`docs/data_description_sheet.md`](docs/data_description_sheet.md) describes every column and its known problems.

`data/site_data.json` is the small file the site reads. `scripts/make_site_data.py` makes it from the CSV. It keeps the columns the site needs and all rows, writes blank values as `null` (never 0), and does not apply the price rule, because the site applies it. To make the file again, run this from the repository root (it needs only Python 3):

```
python3 scripts/make_site_data.py
```

To rerun the check of Q1 to Q6 (it needs pandas and writes nothing):

```
python3 scripts/verify_answers.py
```

## Citation

College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte Foundation Center for Business Emerging Technologies. Data collected March 2026.
