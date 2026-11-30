# Data Source Attribution & Licensing

Anatomy AI strictly uses legally accessible, openly licensed anatomical datasets and educational resources. Each anatomical record in the PostgreSQL database references its `KnowledgeSource` record.

## 1. 3D Male Reference Anatomy — BodyParts3D 4.0
- **Source:** BodyParts3D, © The Database Center for Life Science (DBCLS)
- **License:** Creative Commons Attribution 4.0 International (CC BY 4.0)
- **License URL:** https://creativecommons.org/licenses/by/4.0/
- **Dataset URL:** https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html
- **Publication:** Mitsuhashi et al. (2009), *Nucleic Acids Research*, https://doi.org/10.1093/nar/gkn613
- **Commercial Use:** Permitted under CC BY 4.0 with attribution.
- **Usage in Anatomy AI:** Source of truth for all 2,234 male 3D mesh structures, stable structure IDs (`FJ...`), FMA concept mappings, and anatomical system groupings.

## 2. Standardized Anatomical Terminology — Foundational Model of Anatomy (FMA)
- **Source:** Foundational Model of Anatomy Ontology, Structural Informatics Group, University of Washington
- **License:** CC BY 4.0
- **URL:** http://si.washington.edu/projects/fma
- **Commercial Use:** Permitted under CC BY 4.0 with attribution.
- **Usage in Anatomy AI:** Standardized FMA concept identifiers (`FMA...`), concept hierarchies, and structure naming.

## 3. Muscle & Physiological Reference Data — OpenStax Anatomy and Physiology 2e
- **Source:** OpenStax, *Anatomy and Physiology 2e*, Rice University
- **License:** CC BY 4.0
- **URL:** https://openstax.org/details/books/anatomy-and-physiology-2e
- **Commercial Use:** Permitted under CC BY 4.0 with attribution.
- **Usage in Anatomy AI:** Verified origin, insertion, primary/secondary actions, innervation, blood supply, and synergistic/antagonistic muscle relationships for curated skeletal muscles. Missing fields remain `NULL` rather than fabricated.

## 4. Scientific Literature Metadata — NCBI PubMed E-utilities
- **Source:** National Library of Medicine (NLM)
- **License:** Public Domain / NLM API Terms (attribution required)
- **URL:** https://pubmed.ncbi.nlm.nih.gov/

## 5. Female Reference Model (Future Release)
- The female 3D anatomy model is **not** active in this phase and is marked as *"Female Anatomy Model — Coming in a Future Update"*. Its underlying HuBMAP / Visible Human Female attribution is preserved in `public/ATTRIBUTION.md`.
