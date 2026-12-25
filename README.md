# Omid Mansourihanis — Academic Portfolio

Source for my personal academic website: **https://omid-mansourihanis.github.io/**

The site presents my research in geospatial machine learning, urban analytics, spatial justice, and sustainable development, along with my publications, professional experience, education, map presentations, and CV.

## Structure

```
.
├── index.html                              # The entire site (HTML, CSS, and a small script)
├── portfolio/
│   ├── index.html                          # Mapping and Research Portfolio (generated page)
│   └── img/                                # Portfolio figures and thumbnails
├── look-away/                              # How long can you look away: the time for a glance on the way to a corner, at 11,843 approaches in Greater Boston
├── leaf-light/                             # Leaf light: when the sun reaches a window through a tree, for 700 buildings next to Stanford
├── letter-and-view/                        # The letter and the view: who gets the notice about a planned data center in San José, and who would see it
├── read-a-neighborhood/                    # Read a neighborhood: every Chicago block in five levels on seven design qualities
├── same-trees/                             # Same trees, other corners: what Bogotá's new trees could do for mental health elsewhere
├── lift-a-neighborhood/                    # Lift a neighborhood: a 3D model of Chicago whose neighborhoods can be pulled out
├── one-address/                            # One address, many windows: what a 500 m circle knows about the view from a window
├── data-center-neighbors/                  # Same megawatts, different neighbors: who lives next to a data center, and what a move changes
├── draw-a-neighborhood/                    # Draw a neighborhood: where the design of Chicago's blocks changes
├── sit-here/                               # Sit Here: map of sun and shade on New York's street benches
├── street-nvp/                             # Street Nature View Potential map (Bay Area)
├── window-nvp/                             # Window Nature View Potential in 3D (Bay Area)
├── zoning-nvp/                             # SB 79 station zoning and window views; uses the three.js copy in sari-zoning-3d/vendor
├── sari-zoning-3d/                         # Sari Building Rules in 3D (English in en/, Persian at the root)
├── forward-view-lab/index.html            # Forward View Lab: interactive 3D rays (English, Persian at #fa); uses the three.js copy in sari-zoning-3d/vendor
├── simulations/
│   └── covid-nowruz-sari/index.html        # Interactive COVID-19 and Nowruz simulation (standalone page)
└── assets/
    ├── documents/
    │   └── Omid-Mansourihanis-CV.pdf       # Academic CV linked from the site
    ├── images/                             # Video poster images
    └── videos/                             # Videos shown in Selected Visualizations and Projects (MP4, H.264)
```

The home page is a single static page with no build step and no external dependencies. GitHub Pages serves it directly from the `main` branch.

## Updating the site

- **Publications:** each paper is an `<article class="publication">` in the `#publications` section. Set `data-type` to `published` or `review` (the latter covers manuscripts in review and preprints) so the filter buttons work, and use a matching `status` badge (`published`, `review`, or `preprint`). When you add or move a paper, update the counts in the stats bar near the top of the page as well.
- **Selected Visualizations and Projects:** put the MP4 in `assets/videos/` and a 16:9 poster image in `assets/images/`, then copy the `<article class="animation">` block in the `#animations` section. Keep each video under about 50 MB. GitHub warns above 50 MB and rejects files over 100 MB.
- **CV:** replace `assets/documents/Omid-Mansourihanis-CV.pdf` with the new file and keep the same filename so existing links keep working.
- **Preview locally:** open `index.html` in a browser, or run `python3 -m http.server` in this folder and visit http://localhost:8000.

## Contact

- Email: [omansour@ttu.edu](mailto:omansour@ttu.edu)
- [Google Scholar](https://scholar.google.com/citations?user=GrMkyjQAAAAJ&hl=en) · [ORCID](https://orcid.org/0009-0007-3009-2902) · [LinkedIn](https://www.linkedin.com/in/omid-mansourihanis14ab784/) · [ResearchGate](https://www.researchgate.net/profile/Omid-Mansourihanis)
