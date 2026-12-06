# Scripts

Scripts that make files from the dataset or check the site's numbers. None of them changes the five dataset files in `data/`. Run them from the repository root.

- `make_site_data.py` makes `data/site_data.json`, the data file the site reads, from `data/college_town_home_sales.csv`. It needs only Python 3.

  ```
  python3 scripts/make_site_data.py
  ```

- `verify_answers.py` computes the Q1 to Q6 answers two independent ways (pandas on the CSV, and plain Python on `data/site_data.json`) and says whether they agree. It writes nothing and needs pandas.

  ```
  python3 scripts/verify_answers.py
  ```

If the site reads a file a script made, both are committed. GitHub Pages publishes the files as they are, with no build step.
