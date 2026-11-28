# guillaume-beaudouin-git.github.io

Source of [guillaume-beaudouin-git.github.io](https://guillaume-beaudouin-git.github.io/): one page that presents five
research projects, with a chart the reader can question for four of them.

| Project | Repository | What the page draws |
|---|---|---|
| French electricity | [electricite-france](https://github.com/Guillaume-Beaudouin-Git/electricite-france) | the demand model's response to temperature, its yearly out-of-sample errors, the share of perfect-foresight revenue a battery captures |
| EU carbon auctions | [encheres-carbone](https://github.com/Guillaume-Beaudouin-Git/encheres-carbone) | the cover ratio by year |
| Market regimes | [regime-lab](https://github.com/Guillaume-Beaudouin-Git/regime-lab) | the calm and stress days of five models against NBER recessions |
| OAT-Bund spread | [ecart-oat-bund](https://github.com/Guillaume-Beaudouin-Git/ecart-oat-bund) | the observed change and the part specific to France |
| Trading research | [proof-of-edge](https://github.com/Guillaume-Beaudouin-Git/proof-of-edge) | nothing: links only |

## Where the numbers come from

No number is typed by hand into a chart. `tools/build_data.py` reads the result files of the four study repositories
from local clones and writes `assets/data.js` (loaded by the page) and `data/site-data.json` (the same content, for
reading). `data/site-data.json` records, for each repository, the commit the files were read at; the page prints it
under each project.

The script refuses to write when a check fails:

- the auctions add up to 2,876;
- the states file of regime-lab holds every weekday of its window, so that a day index gives a date;
- the recession months used for the shading give the 435 recession days and, for each of the five models, the
  balanced accuracy that regime-lab publishes in `docs/artifacts/temoin_nber.txt`;
- the path of the OAT-Bund decomposition ends on the published change;
- the post hoc platform control of encheres-carbone (added on 28 November 2026) still rests on one year: leaving out
  that year brings |t| below 1, leaving out any other keeps it above 1.6;
- the OAT-Bund placebos (added to that repository on 28 November 2026) still say what the page says of them: no
  earlier date reaches the French part, zero stays outside the widened intervals, which remain too narrow, and
  Belgium's part is half the French one, with an interval that excludes zero before widening and not after;
- twenty-six sentences of `index.html` that repeat a figure of the result files still match the data (the list is
  in `prose()`).

The last check is there because the page copies figures that live elsewhere. When a study is re-run, run the script
again: if one of those figures has moved, it names the sentences to rewrite. The other figures in the text of the
page (most of those in the limits listed under each project, for instance) are quoted from the READMEs and are not
checked by the script: re-read them against the README when it changes.

```
git clone https://github.com/Guillaume-Beaudouin-Git/electricite-france clones/electricite-france
git clone https://github.com/Guillaume-Beaudouin-Git/encheres-carbone   clones/encheres-carbone
git clone https://github.com/Guillaume-Beaudouin-Git/regime-lab         clones/regime-lab
git clone https://github.com/Guillaume-Beaudouin-Git/ecart-oat-bund     clones/ecart-oat-bund
python3 tools/build_data.py --repos clones
```

Python 3.9 or later, standard library only. `clones/` is not versioned.

Two things are not in the result files and are written in the script or the page instead: the degree-day bases of
the demand model (15 °C and 22 °C, from the README of electricite-france), and the sentences of the page, which
follow the English summaries of the repositories.

## How the page is made

A static page: `index.html`, one stylesheet, one script, no library and no build step. Each chart is an SVG rebuilt
at the width of its container. The fonts are served from this repository, so the page sets no cookie and loads
nothing from a third party. `.nojekyll` tells GitHub Pages to serve the files as they are.

To read it locally, open `index.html` in a browser.

## Data and licences

The code of this repository is under the MIT licence. The numbers in `assets/data.js` and `data/site-data.json` are
derived from sources that keep their own terms, listed in each study repository:

- electricite-france: RTE éCO2mix via ODRE (Licence Ouverte), Open-Meteo (CC BY 4.0), Energy-Charts by Fraunhofer ISE
  from Bundesnetzagentur / SMARD (CC BY 4.0);
- encheres-carbone: EEX AG, EUA primary auction reports, © EEX AG. Only yearly aggregates are published here, for
  non-commercial research; the MIT licence does not cover them;
- regime-lab: Yahoo Finance, FRED, ALFRED, Ken French's data library, NBER recession dates;
- ecart-oat-bund: Eurostat, long-term interest rates for convergence purposes.

The fonts in `assets/fonts/` are IBM Plex Sans, IBM Plex Mono and Bricolage Grotesque, under the SIL Open Font
License 1.1 (texts in the same folder).

## How this repository was built

I create and manage AI coding agents that write and review the code; I set the objective and the validation rules,
and decide what is kept. The agents are Claude Code sessions; here they also wrote the page and this README.
