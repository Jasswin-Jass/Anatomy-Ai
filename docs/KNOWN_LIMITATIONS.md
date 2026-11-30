# Known Limitations — Anatomy AI

1. **Educational Tool Only (Not a Medical Device):**
   - Anatomy AI does not diagnose diseases, identify the definitive cause of pain, prescribe medication, or replace a qualified healthcare professional.
   - Disclaimers do not eliminate legal liability; formal legal and clinical review is required before any public deployment.

2. **Male Reference Anatomy Only (Current Phase):**
   - The active 3D model is an adult male reference anatomy (`BodyParts3D 4.0`).
   - General skeletal muscle anatomy (location, action, innervation) is often applicable across sexes, but male geometry does not represent female-specific anatomical variation, pelvic/reproductive differences, or pregnancy-related anatomy.
   - The female anatomy model is marked as **"Female Anatomy Model - Coming in a Future Update"**.

3. **Mesh Granularity:**
   - BodyParts3D provides 2,234 individual meshes; where a structure is represented as a combined mesh in the source dataset, it cannot be subdivided into smaller independent meshes without modifying source geometry.

4. **Incomplete Muscle Reference Coverage:**
   - Detailed origin/insertion/innervation/blood supply fields are populated only where verified from OpenStax Anatomy and Physiology 2e. Other structures intentionally store `NULL` for unpopulated fields rather than fabricating data.

5. **AI Model Limitations:**
   - Local inference uses `medgemma:latest` via Ollama. LLM outputs may still be incomplete or inaccurate, which is why deterministic pre- and post-AI safety checks are enforced independently.
   - Local inference improves data locality, but does not by itself guarantee complete privacy or security without HTTPS, production access controls, and regular security audits.
