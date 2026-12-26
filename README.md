# Carl's Film Stats

A static site built from `Movies_Top_20.xlsx`: diary, films, actors, directors, deceased people (born, died, age at death), franchises and remakes, all cross-linked.

## Refresh after a workbook update

```
pip install openpyxl
python3 build.py path/to/Movies_Top_20.xlsx
TMDB_KEY_FILE=~/.secrets/tmdb_key python3 fetch_images.py   # only looks up new films; key file is never committed
TMDB_KEY_FILE=~/.secrets/tmdb_key python3 fetch_details.py  # running times and genres for new films (data/details.json)
TMDB_KEY_FILE=~/.secrets/tmdb_key python3 fetch_births.py   # birth dates for new people (data/births.json)
python3 build.py path/to/Movies_Top_20.xlsx                   # merge the new image paths, running times and genres
TMDB_KEY_FILE=~/.secrets/tmdb_key python3 find_sequels.py    # refresh the Sequels to watch and franchise Ranking pages
TMDB_KEY_FILE=~/.secrets/tmdb_key python3 fetch_oscars.py     # once a year: after the Oscar nominations and after the ceremony
TMDB_KEY_FILE=~/.secrets/tmdb_key python3 link_oscar_people.py  # link Oscar nominees to people on the site (every update)
git add data/ && git commit -m "Refresh data" && git push
```

`build.py` rewrites `data/site.json`, which the other scripts read, and packs the same data into `data/core.json` and `data/more.json` (`split_data.py`), which the pages load: core first, so the site opens quickly, then the rest. `data.js` unpacks them. If you change `site.json` any other way, run `python3 split_data.py`. GitHub Pages serves the `main` branch root.

Posters and photos come from TMDB (image paths only are stored in `data/images.json`). This product uses the TMDB API but is not endorsed or certified by TMDB.

Oscar nominations and winners come from [DLu/oscar_data](https://github.com/DLu/oscar_data) (Copyright (c) 2022 David V. Lu!!, BSD 2-Clause), compiled from the Academy's awards database.
